"""O oráculo de projeto, do lado de dentro: as rotas da ferramenta re no serviço do projeto do worker do VVBuilder
(servico_projeto_srv.py no vvbuilder-community, que confere a chave do worker e passa o pedido para ROTAS).

Roda no contêiner do serviço, sem rota para fora, com o projeto do Ghidra já analisado (o preparo), a entrada só
leitura e o caderno do projeto. A configuração é a seção oraculo do vvbuilder.json, em SERVICO_CONFIG["oraculo"]. Um
kit que estende a ferramenta (ponto "oraculo") põe as rotas dele no mesmo serviço e usa o que está aqui (CONFIG, RAIZ,
ENTRADA, CADERNOS, NOME, Recusa, contagem): o kit de PS1 traz o emulador (rodar, explorar).

    POST /ghidra  {"modo": "decompilar|desmontar|xrefs|simbolos", "alvo": "0x80012345 | nome | filtro*", "n": 40,
                   "programa": "CARDGAME.PRO"}  (sem programa: o principal e os overlays que cobrem o endereço)
    POST /recomp  {"alvo": "0x800A387C | f_CARDGAME_800A387C", "segmento": "CARDGAME"}  (o C gerado, oraculo_recomp.py)

O Ghidra roda no analyzeHeadless com o projeto copiado para /oraculo (o original fica só leitura), -readOnly e
-noanalysis, o script VVOraculo.java. Nenhum pedido muda o estado de outro: agentes em paralelo não se atrapalham.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time

from . import oraculo_recomp

CONFIG = (json.loads(os.environ.get("SERVICO_CONFIG") or "{}") or {}).get("oraculo") or {}
RAIZ = os.environ.get("ORACULO_RAIZ") or "/oraculo"
PREPARO = os.environ.get("VVBUILDER_PREPARO") or "/preparo"
ENTRADA = os.environ.get("VVBUILDER_ENTRADA") or "/entrada"
CADERNOS = os.environ.get("ORACULO_CADERNOS") or "/cadernos"
SCRIPTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ghidra")
HEADLESS = os.environ.get("ORACULO_HEADLESS") or "analyzeHeadless"
TEXTO_MAX = 60_000
_ghidra = threading.Semaphore(int(os.environ.get("ORACULO_GHIDRAS") or "2"))
_copia = threading.Lock()
contagem = {"ghidra": 0, "erros": 0, "desde": time.time()}
NOME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,80}")


class Recusa(ValueError):
    """Pedido inválido: volta 400 com a mensagem."""


# ------------------------------------------------------------------ Ghidra

def projeto_ghidra() -> tuple[str, str]:
    """A cópia gravável do projeto do Ghidra (o analyzeHeadless grava o lock), feita uma vez por geração do preparo."""
    g = CONFIG.get("ghidra") or {}
    if not g:
        raise Recusa("o oráculo deste projeto não tem Ghidra (oraculo.ghidra no vvbuilder.json)")
    origem = os.path.realpath(os.path.join(PREPARO, g.get("preparo") or "ghidra", g.get("pasta") or ""))
    destino = os.path.join(RAIZ, "ghidra")
    marca = os.path.join(RAIZ, "ghidra.origem")
    with _copia:
        atual = open(marca).read() if os.path.exists(marca) else ""
        if atual != origem or not os.path.isdir(destino):
            if not os.path.isdir(origem):
                raise Recusa(f"o projeto do Ghidra não está pronto em {origem} (o preparo rodou?)")
            shutil.rmtree(destino, ignore_errors=True)
            shutil.copytree(origem, destino, symlinks=False)
            with open(marca, "w") as f:
                f.write(origem)
    return destino, str(g.get("projeto") or "")


def comando_ghidra(pasta: str, projeto: str, modo: str, alvo: str, saida: str, n: int, programa: str | None = None,
                   pasta_projeto: str = "", varios: bool = False) -> list[str]:
    """O analyzeHeadless de um pedido. Com pasta_projeto e varios, roda em todos os programas da pasta do projeto (os
    overlays de um slot): o script junta as respostas, cada uma com o nome do programa, e cala os que não têm o alvo."""
    g = CONFIG.get("ghidra") or {}
    cmd = [HEADLESS, pasta, projeto + pasta_projeto]
    if varios:
        cmd += ["-process"]
    elif programa or g.get("programa"):
        cmd += ["-process", str(programa or g["programa"])]
    return cmd + ["-readOnly", "-noanalysis", "-scriptPath", SCRIPTS, "-postScript", "VVOraculo.java", modo, alvo, saida, str(n),
                  *(["varios"] if varios else [])]


def overlays(pasta: str) -> list[dict]:
    """O overlays.json que o preparo do repositório deixa no projeto: [{"programa", "pasta", "base", "tamanho"}], cada
    overlay importado na base do slot dele, numa pasta do projeto por slot (/mode, /stage)."""
    try:
        with open(os.path.join(pasta, "overlays.json"), encoding="utf-8") as f:
            dados = json.load(f)
    except (OSError, ValueError):
        return []
    lista = dados.get("overlays") if isinstance(dados, dict) else dados
    out = []
    for o in lista if isinstance(lista, list) else []:
        try:
            base = int(str(o["base"]), 0)
            tam = int(str(o["tamanho"]), 0)
            out.append({"programa": str(o["programa"]), "pasta": "/" + str(o.get("pasta") or "").strip("/"), "base": base, "tamanho": tam})
        except (KeyError, TypeError, ValueError):
            continue
    return out


def _pastas_do_alvo(lista: list[dict], modo: str, alvo: str, achou: bool) -> list[str]:
    """As pastas de overlay que entram na resposta: as que cobrem o endereço; em simbolos, todas; com um nome que o
    principal não achou, todas."""
    pastas = sorted({o["pasta"] for o in lista})
    if modo == "simbolos":
        return pastas
    try:
        a = int(alvo, 16) if re.fullmatch(r"(0x)?[0-9A-Fa-f]{1,8}", alvo) else None
    except ValueError:
        a = None
    if a is not None:
        return sorted({o["pasta"] for o in lista if o["base"] <= a < o["base"] + o["tamanho"]})
    return [] if achou else pastas


def _rodar_ghidra(cmd: list[str], saida: str) -> str:
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=int(os.environ.get("ORACULO_GHIDRA_TIMEOUT") or "300"),
                       env={**os.environ, "MAXMEM": os.environ.get("ORACULO_GHIDRA_MAXMEM") or "2G"})
    if not os.path.exists(saida):
        raise RuntimeError(f"o Ghidra não respondeu (saiu com {r.returncode}): {(r.stdout + r.stderr)[-1500:]}")
    return open(saida, encoding="utf-8", errors="replace").read()


def ghidra(pedido: dict) -> dict:
    modo = str(pedido.get("modo") or "")
    if modo not in ("decompilar", "desmontar", "xrefs", "simbolos"):
        raise Recusa("modo: decompilar, desmontar, xrefs ou simbolos")
    alvo = str(pedido.get("alvo") or "").strip()
    if not alvo or len(alvo) > 200 or not re.fullmatch(r"[A-Za-z0-9_.:*?@$-]+", alvo):
        raise Recusa("alvo: um endereço (0x80012345), um nome de função ou, em simbolos, um filtro com * e ?")
    programa = str(pedido.get("programa") or "").strip() or None
    if programa and not NOME.fullmatch(programa):
        raise Recusa("programa: o nome de um programa do projeto (CARDGAME.PRO)")
    n = max(1, min(int(pedido.get("n") or 40), 500))
    pasta, projeto = projeto_ghidra()
    lista = overlays(pasta)
    inicio = time.time()
    with _ghidra, tempfile.TemporaryDirectory(dir=os.path.join(RAIZ, "tmp")) as tmp:
        if programa:
            o = next((o for o in lista if o["programa"].lower() == programa.lower()), None)
            saida = os.path.join(tmp, "resposta.txt")
            texto = _rodar_ghidra(comando_ghidra(pasta, projeto, modo, alvo, saida, n, o["programa"] if o else programa,
                                                 o["pasta"] if o else ""), saida)
        else:
            saida = os.path.join(tmp, "resposta.txt")
            texto = _rodar_ghidra(comando_ghidra(pasta, projeto, modo, alvo, saida, n), saida)
            achou = not texto.startswith("ERRO") and texto.strip() != ""
            extras = []
            for i, p in enumerate(_pastas_do_alvo(lista, modo, alvo, achou)):
                s = os.path.join(tmp, f"overlay-{i}.txt")
                open(s, "w").close()  # o script acrescenta; vazio = nenhum overlay da pasta tem o alvo
                t = _rodar_ghidra(comando_ghidra(pasta, projeto, modo, alvo, s, n, pasta_projeto=p, varios=True), s)
                if t.strip():
                    extras.append(t)
            if extras:
                principal = f"== {(CONFIG.get('ghidra') or {}).get('programa') or 'principal'}\n{texto}" if achou else ""
                texto = principal + "".join(extras)
    contagem["ghidra"] += 1
    return {"texto": texto[:TEXTO_MAX] + ("\n… (cortado)" if len(texto) > TEXTO_MAX else ""), "segundos": round(time.time() - inicio, 1)}


def recomp(pedido: dict) -> dict:
    """O C gerado da recompilação (oraculo_recomp.py): a função no endereço, com quem a chama e o que ela chama."""
    c = CONFIG.get("recomp") or {}
    if not c:
        raise Recusa("o oráculo deste projeto não tem o C da recompilação (oraculo.recomp no vvbuilder.json)")
    alvo = str(pedido.get("alvo") or "").strip()
    segmento = str(pedido.get("segmento") or "").strip() or None
    if not alvo or not re.fullmatch(r"[A-Za-z0-9_]{1,80}", alvo) or (segmento and not re.fullmatch(r"[A-Za-z0-9_]{1,40}", segmento)):
        raise Recusa("alvo: o endereço (0x800A387C) ou o nome (f_CARDGAME_800A387C); segmento: MAIN, CARDGAME...")
    pasta = oraculo_recomp.pasta_gerada(PREPARO, c)
    if not pasta:
        raise Recusa(f"o C gerado não está no preparo {c.get('preparo')} ({c.get('gerado')}): o preparo rodou?")
    inicio = time.time()
    texto = oraculo_recomp.consultar(oraculo_recomp.indice(pasta), alvo, segmento, corpo=pedido.get("corpo", True) is not False)
    contagem["recomp"] = contagem.get("recomp", 0) + 1
    return {"texto": texto[:TEXTO_MAX] + ("\n… (cortado)" if len(texto) > TEXTO_MAX else ""), "segundos": round(time.time() - inicio, 1)}


# ------------------------------------------------------------------ rotas do serviço do projeto


ROTAS = {
    "ghidra": lambda pedido, _largou: ghidra(pedido),
    "recomp": lambda pedido, _largou: recomp(pedido),
}


def estado() -> dict:
    return {"contagem": contagem, "ghidra": bool(CONFIG.get("ghidra")), "recomp": bool(CONFIG.get("recomp"))}
