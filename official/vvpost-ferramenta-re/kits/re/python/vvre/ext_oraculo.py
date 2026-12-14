"""O oráculo de projeto como extensão do worker do VVBuilder (worker/vvbuilder_worker/extensoes.py no community): o
motor não o conhece, a ferramenta re o registra quando o kit está na imagem.

Usa os pontos do motor de ponta a ponta: a seção `oraculo` do vvbuilder.json, as rotas ghidra e recomp no serviço do
projeto (servico_projeto.py), a rota /oraculo do portão, o MCP oraculo no passo cujo projeto o tem no ar e a conta do
passo no resultado.

Os kits que estendem a ferramenta (o ponto "oraculo" do vvpost-plugin.json) chamam estender() ao serem importados: uma
parte nova da seção (o "emulador" do kit de PS1), o módulo das rotas no serviço, o das ferramentas do MCP oraculo, as
rotas com o que o job exige, e a nota para o agente.
"""

from __future__ import annotations

import os

from vvbuilder_worker import extensoes, preparo, servico_projeto

# A pasta deste pacote: vai no PYTHONPATH do MCP no sandbox e do serviço do projeto.
PASTA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SERVIDOR = {
    "command": "python3",
    "args": ["-P", "-s", "-m", "vvre.oraculo_mcp"],
    "env": {"PYTHONPATH": PASTA},
    "lugar": "ferramentas",
    "repassar": ["VVBUILDER_ORACULO_URL"],
    # Do projeto (do_projeto): liga porque o projeto o declara, e o núcleo nunca o tira por ocioso (nucleo_mcp.py).
    "do_projeto": True,
    # Liga sozinho no passo cujo projeto tem oráculo no ar, para qualquer modelo e fora do modo de investigação: nada sai
    # da máquina, o serviço só responde com o Ghidra e o jogo do próprio projeto.
    "padrao": False,
    "todos": True,
    "nota": ("MCP oraculo (ligado neste passo): o serviço do projeto com o Ghidra já analisado, fora do seu sandbox. Para "
             "decompilar ou ver xrefs, use primeiro as ferramentas dele; rode o analyzeHeadless aqui só se o oráculo falhar "
             "(cada abertura leva minutos e memória). ghidra(modo, alvo, n): decompilar, desmontar, xrefs ou simbolos "
             "(alvo: endereço 0x80012345, nome de função ou filtro com *); sem programa, responde o executável principal e "
             "os overlays que cobrem o endereço, cada um com o nome dele. recomp(alvo, segmento): o C gerado da "
             "recompilação para f_<SEG>_<ENDEREÇO>, com quem a chama e o que ela chama (quando o projeto liga "
             "oraculo.recomp)."),
    "atalho": ("Neste passo há o MCP oraculo, do projeto: para a função da recompilação use recomp(alvo), em vez de abrir o "
               "C gerado no build-cache; para o binário, ghidra(modo, alvo). A nota dele, no fim, diz como."),
}

CAMPOS = {"ghidra": ("preparo", "pasta", "projeto", "programa"), "recomp": ("preparo", "gerado")}

# O que os kits acrescentam (estender): parte da seção -> (campos, validar(valor, arquivo)); módulos do MCP; notas.
_partes: dict[str, tuple[tuple[str, ...], object]] = {}
_mcp: list[tuple[str, str]] = []
_notas: list[tuple[str, object]] = []


def estender(*, parte: str | None = None, campos: tuple[str, ...] = (), validar=None, servico: str | None = None,
             mcp: str | None = None, pasta: str | None = None, rotas: dict | None = None, nota: str = "",
             nota_se=None) -> None:
    """O ponto "oraculo" da ferramenta: o kit acrescenta uma parte à seção oraculo (com os campos e a validação dela),
    o módulo das rotas dele no serviço, o das ferramentas do MCP, as rotas e a nota. pasta é a do pacote do kit (o
    worker a põe no PYTHONPATH do serviço e do MCP); nota_se(task) diz quando a nota vale (padrão: sempre)."""
    if parte:
        _partes[parte] = (tuple(campos), validar)
    if servico:
        extensoes.servico_modulos.append((servico, pasta))
    if mcp:
        _mcp.append((mcp, pasta or ""))
    if rotas:
        extensoes.servico_rotas.update(rotas)
    if nota:
        _notas.append((nota, nota_se))


def validar(oraculo, arquivo: str) -> dict:
    """A seção `oraculo` do vvbuilder.json. recomp: o C gerado de uma recompilação estática, no preparo
    (oraculo_recomp.py): "gerado" é o glob da pasta. As outras partes são dos kits que estendem a ferramenta."""
    campos = {**CAMPOS, **{p: c for p, (c, _) in _partes.items()}}
    if not isinstance(oraculo, dict) or not oraculo or set(oraculo) - set(campos):
        raise ValueError(f"{arquivo}: oraculo deve ter {', '.join(campos)}")
    for parte, chaves in campos.items():
        v = oraculo.get(parte)
        if v is None:
            continue
        # "pasta": "" é a raiz do preparo (o exemplo de vvpost/docs/vvbuilder-json.md); os outros campos não ficam vazios.
        if not isinstance(v, dict) or set(v) - set(chaves) or not all(
                isinstance(x, str) and (x or k == "pasta") and not x.startswith("/") and ".." not in x for k, x in v.items()):
            raise ValueError(f"{arquivo}: oraculo.{parte} aceita {', '.join(chaves)}, como textos relativos (só a pasta pode ser vazia)")
    if "ghidra" in oraculo and not oraculo["ghidra"].get("projeto"):
        raise ValueError(f"{arquivo}: oraculo.ghidra.projeto é o nome do projeto do Ghidra (o .gpr)")
    if "recomp" in oraculo and not (oraculo["recomp"].get("preparo") and oraculo["recomp"].get("gerado")):
        raise ValueError(f"{arquivo}: oraculo.recomp precisa de preparo e gerado (o glob da pasta do C gerado)")
    for parte, (_, valida) in _partes.items():
        if parte in oraculo and callable(valida):
            valida(oraculo[parte], arquivo)
    return oraculo


def config(inner: dict) -> dict | None:
    """A seção oraculo da principal, como o preparo a leu (preparo.garantir, em "extras")."""
    return ((inner.get("_preparo") or {}).get("extras") or {}).get("oraculo")


def versao(cfg: dict, repo: str) -> str:
    """A geração do preparo do Ghidra: um preparo novo recria o serviço."""
    g = ((cfg.get("oraculo") or {}).get("ghidra") or {}).get("preparo") or "ghidra"
    link = os.path.join(servico_projeto.DATA, preparo.sub_pronto(repo), g)
    return os.readlink(link) if os.path.islink(link) else ""


def antes(task: dict, inner: dict, log) -> bool:
    """De pé antes do passo de agente, e o MCP oraculo entra na lista dele."""
    if (task.get("step") in preparo.PASSOS_AGENTE and inner.get("_preparo") and config(inner)
            and servico_projeto.garantir(task, servico_projeto.config(inner), log)):
        inner["_oraculo"] = True
        return True
    return False


def servidor(task: dict) -> dict:
    """O MCP oraculo do passo, com as ferramentas dos kits (--com) e as notas que valem para ele."""
    args, pastas = [*SERVIDOR["args"]], [PASTA]
    for modulo, pasta in _mcp:
        args += ["--com", modulo]
        if pasta and pasta not in pastas:
            pastas.append(pasta)
    if task.get("explorador"):
        args.append("--explorador")
    nota = SERVIDOR["nota"] + "".join(" " + n for n, se in _notas if se is None or se(task))
    return {**SERVIDOR, "args": args, "env": {"PYTHONPATH": ":".join(pastas)}, "nota": nota}


def no_passo(task: dict) -> dict:
    return {"oraculo": servidor(task)} if task.get("_oraculo") else {}


def depois(task: dict, inner: dict, result, log):
    if not (task.get("job") or {}).get("id"):
        return result
    conta = servico_projeto.resumo_do_job(int(task["job"]["id"]))
    if conta is None and inner.get("_oraculo"):
        # Ligado e sem nenhuma consulta: também vai no resultado, para o painel e o jobs.csv contarem os passos que o ignoraram.
        conta = {"segundos": 0.0}
    if conta and isinstance(result, dict):
        conta = {"ghidra": 0, "rodar": 0, **conta}
        partes = ", ".join(f"{v} em {k}" for k, v in sorted(conta.items()) if k != "segundos")
        log(f"[oraculo] neste passo: {partes}; {conta['segundos']:g} s no oráculo")
        result = {**result, "oraculo": conta}
    return result


def atender(job: int, rota: str, corpo: bytes, _metodo: str):
    return servico_projeto.atender(job, rota, corpo)


# Sempre registrado: com VVBUILDER_ORACULO=0, servico_projeto.garantir não sobe o serviço e o MCP não entra.
extensoes.catalogo["oraculo"] = SERVIDOR
extensoes.secoes["oraculo"] = validar
extensoes.rotas["oraculo"] = atender
extensoes.ambiente["VVBUILDER_ORACULO_URL"] = "oraculo"
extensoes.antes_do_passo.append(antes)
extensoes.mcps_do_passo.append(no_passo)
extensoes.depois_do_passo.append(depois)
extensoes.servico_config["oraculo"] = config
extensoes.servico_modulos.append(("vvre.oraculo_servico", PASTA))
extensoes.servico_rotas.update({"ghidra": {}, "recomp": {}})
extensoes.servico_versao.append(versao)
