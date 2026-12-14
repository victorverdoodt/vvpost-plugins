"""O MCP oraculo (stdio): as ferramentas ghidra e recomp, e as dos kits que estendem a ferramenta re (o rodar_jogo do
kit de PS1), que perguntam ao oráculo do projeto (ext_oraculo.py) pelo portão.

Roda dentro do sandbox, iniciado pela CLI do agente (o servidor "oraculo" que ext_oraculo.py registra). O endereço do
portão, com o token do job, vem em VVBUILDER_ORACULO_URL. Um arquivo que uma ferramenta grava (o PNG da captura) fica
dentro da pasta do job (VVBUILDER_VISAO_RAIZ, destino_png), nunca fora dela.
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request

FERRAMENTAS = [
    {"name": "ghidra",
     "description": ("Consulta o projeto do Ghidra já analisado do jogo: decompilar (o C da função), desmontar (n instruções), "
                     "xrefs (quem referencia o endereço) ou simbolos (filtro com * e ?)."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["modo", "alvo"],
                     "properties": {"modo": {"type": "string", "enum": ["decompilar", "desmontar", "xrefs", "simbolos"]},
                                    "alvo": {"type": "string", "description": "0x80012345, nome de função ou filtro"},
                                    "n": {"type": "integer", "description": "limite de linhas (padrão 40)"},
                                    "programa": {"type": "string", "description": (
                                        "um overlay do projeto (CARDGAME.PRO); sem ele, o executável principal e os "
                                        "overlays que cobrem o endereço, cada resposta com o nome do programa")}}}},
    {"name": "recomp",
     "description": ("O C gerado da recompilação que de fato roda: a função f_<SEG>_<ENDEREÇO> (do executável principal ou "
                     "de um overlay), com quem a chama (direto e por chamada indireta, como dw3_call) e o que ela chama. Use quando o Ghidra não "
                     "tiver a rotina, ou para ver o código que o override vai substituir."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["alvo"],
                     "properties": {"alvo": {"type": "string", "description": "0x800A387C ou f_CARDGAME_800A387C"},
                                    "segmento": {"type": "string", "description": "MAIN, CARDGAME, FIGHTSTG... (filtra)"},
                                    "corpo": {"type": "boolean", "description": "false: só chamadores e chamados"}}}},
]


def _extensoes(argv: list[str]) -> list:
    """Os módulos das ferramentas que os kits acrescentam (--com <módulo>, pelo ponto "oraculo" da ferramenta re): cada
    um tem ferramentas(argv) -> [ferramenta] e atender(nome, args, raiz) -> texto."""
    import importlib
    return [importlib.import_module(argv[i + 1]) for i, a in enumerate(argv[:-1]) if a == "--com"]


def ferramentas(argv: list[str]) -> list[dict]:
    return [*FERRAMENTAS, *(f for m in _extensoes(argv) for f in m.ferramentas(argv))]


def chamar(rota: str, corpo: dict, timeout: float = 900) -> dict:
    url = os.environ.get("VVBUILDER_ORACULO_URL")
    if not url:
        raise ValueError("o oráculo não está ligado neste passo (sem VVBUILDER_ORACULO_URL)")
    req = urllib.request.Request(f"{url}/{rota}", json.dumps(corpo).encode(), {"Content-Type": "application/json"}, method="POST")
    # Direto ao portão: ele está na rede do sandbox, fora do proxy de saída.
    abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open
    try:
        with abrir(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            raise ValueError(json.loads(e.read()).get("erro") or str(e)) from None
        except json.JSONDecodeError:
            raise ValueError(str(e)) from None
    except (TimeoutError, urllib.error.URLError) as e:
        if isinstance(e, urllib.error.URLError) and not isinstance(e.reason, TimeoutError):
            raise
        raise ValueError(f"o oráculo não respondeu em {timeout:g} s; o pedido foi largado") from None


def destino_png(pedido: str | None, raiz: str) -> str:
    raiz = os.path.realpath(raiz)
    nome = pedido or os.path.join(".vvbuilder", "oraculo", f"quadro-{int(time.time() * 1000)}.png")
    alvo = os.path.realpath(os.path.join(raiz, nome))
    if os.path.commonpath([raiz, alvo]) != raiz or not alvo.lower().endswith(".png"):
        raise ValueError("png: um caminho .png dentro da pasta do job")
    return alvo


def ghidra(args: dict) -> str:
    r = chamar("ghidra", {k: args[k] for k in ("modo", "alvo", "n", "programa") if k in args})
    return f"{r.get('texto', '')}\n(oráculo: {r.get('segundos', '?')} s)"


def recomp(args: dict) -> str:
    r = chamar("recomp", {k: args[k] for k in ("alvo", "segmento", "corpo") if k in args})
    return f"{r.get('texto', '')}\n(oráculo: {r.get('segundos', '?')} s)"


def responder(msg: dict, raiz: str, argv: list[str] | None = None) -> dict | None:
    """A resposta JSON-RPC à mensagem (None para notificação)."""
    metodo, mid = msg.get("method"), msg.get("id")
    if mid is None:
        return None
    if metodo == "initialize":
        versao = (msg.get("params") or {}).get("protocolVersion") or "2025-06-18"
        res = {"protocolVersion": versao, "capabilities": {"tools": {}}, "serverInfo": {"name": "oraculo", "version": "1"}}
    elif metodo == "tools/list":
        res = {"tools": ferramentas(argv or [])}
    elif metodo == "tools/call":
        p = msg.get("params") or {}
        nome, args = p.get("name"), p.get("arguments") or {}
        if nome not in [f["name"] for f in ferramentas(argv or [])]:
            return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32602, "message": f"ferramenta desconhecida: {nome}"}}
        try:
            if nome in ("ghidra", "recomp"):
                texto = ghidra(args) if nome == "ghidra" else recomp(args)
            else:
                dono = next(m for m in _extensoes(argv or []) if nome in [f["name"] for f in m.ferramentas(argv or [])])
                texto = dono.atender(nome, args, raiz)
            res = {"content": [{"type": "text", "text": texto}]}
        except (ValueError, OSError, KeyError) as e:
            res = {"content": [{"type": "text", "text": f"{nome}: {e}"}], "isError": True}
    elif metodo == "ping":
        res = {}
    else:
        return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": f"método desconhecido: {metodo}"}}
    return {"jsonrpc": "2.0", "id": mid, "result": res}


def main() -> None:
    raiz = os.environ.get("VVBUILDER_VISAO_RAIZ") or os.getcwd()
    for linha in sys.stdin:
        if not linha.strip():
            continue
        try:
            msg = json.loads(linha)
        except ValueError:
            continue
        if isinstance(msg, dict) and (resposta := responder(msg, raiz, sys.argv[1:])) is not None:
            sys.stdout.write(json.dumps(resposta) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
