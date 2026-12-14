"""O oráculo de projeto da ferramenta re: as rotas (vvre/oraculo_servico.py) no serviço do projeto do worker
(servico_projeto_srv.py) com um Ghidra de mentira, o worker que o sobe e repassa (servico_projeto.py), o portão
(/oraculo/<token>) e o MCP oraculo. De ponta a ponta: o MCP pergunta, o portão confere o token, o worker põe o item do
job e o serviço responde. Pede o worker do vvbuilder-community no caminho (test/rodar.mjs o baixa):

    PYTHONPATH=<vvbuilder-community>/worker:kits/re/python python3 -m unittest discover tests
"""

import json
import os
import stat
import sys
import tempfile
import threading
import time
import unittest
import urllib.request
from unittest import mock

import vvre_ext  # noqa: F401 - registra o oráculo no worker, como o kit na imagem
from vvbuilder_worker import gateway, manifest, mcps, sandbox, steps
from vvbuilder_worker import servico_projeto as oraculo, servico_projeto_srv as srv
from vvre import ext_oraculo, oraculo_mcp, oraculo_servico as servico

HEADLESS = r'''#!/usr/bin/env python3
import sys
a = sys.argv
i = a.index("-postScript")
modo, alvo, saida = a[i + 2], a[i + 3], a[i + 4]
open(saida, "w").write(f"// {modo} {alvo} em {a[1]} {a[2]}\nint f(void) {{ return 0; }}\n")
'''


def executavel(pasta, nome, texto):
    p = os.path.join(pasta, nome)
    with open(p, "w") as f:
        f.write(texto.replace("/usr/bin/env python3", sys.executable))
    os.chmod(p, os.stat(p).st_mode | stat.S_IEXEC)
    return p


class Servico(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        d = self.dir.name
        for sub in ("oraculo", "cadernos/item-4", "preparo/gen-1/proj", "entrada"):
            os.makedirs(os.path.join(d, sub))
        os.symlink("gen-1", os.path.join(d, "preparo", "ghidra"))
        open(os.path.join(d, "preparo", "gen-1", "proj", "DW3.gpr"), "w").close()
        config = {"ghidra": {"preparo": "ghidra", "pasta": "proj", "projeto": "DW3", "programa": "SLUS"}}
        for alvo, nome, valor in ((srv, "CHAVE", "segredo"), (srv, "RAIZ", os.path.join(d, "oraculo"))):
            p = mock.patch.object(alvo, nome, valor)
            p.start()
            self.addCleanup(p.stop)
        p = mock.patch.dict(srv.ROTAS, servico.ROTAS)
        p.start()
        self.addCleanup(p.stop)
        for nome, valor in (("CONFIG", config), ("RAIZ", os.path.join(d, "oraculo")),
                            ("CADERNOS", os.path.join(d, "cadernos")), ("PREPARO", os.path.join(d, "preparo")),
                            ("ENTRADA", os.path.join(d, "entrada")),
                            ("HEADLESS", executavel(d, "headless", HEADLESS))):
            p = mock.patch.object(servico, nome, valor)
            p.start()
            self.addCleanup(p.stop)
        os.makedirs(os.path.join(d, "oraculo", "tmp"))
        self.srv = srv.ThreadingHTTPServer(("127.0.0.1", 0), srv.Atendente)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.addCleanup(self.srv.shutdown)
        self.porta = self.srv.server_address[1]

    def pedir(self, rota, corpo, chave="segredo"):
        req = urllib.request.Request(f"http://127.0.0.1:{self.porta}/{rota}", json.dumps(corpo).encode(),
                                     {"X-Oraculo-Chave": chave}, method="POST")
        abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open
        try:
            with abrir(req, timeout=30) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def test_sem_chave_nao_responde(self):
        self.assertEqual(self.pedir("ghidra", {"modo": "decompilar", "alvo": "0x80010000"}, chave="outra")[0], 401)

    def test_ghidra_com_a_copia_do_projeto(self):
        status, r = self.pedir("ghidra", {"modo": "decompilar", "alvo": "FUN_80012345"})
        self.assertEqual(status, 200, r)
        self.assertIn("decompilar FUN_80012345", r["texto"])
        self.assertIn(os.path.join(self.dir.name, "oraculo", "ghidra") + " DW3", r["texto"])
        self.assertTrue(os.path.exists(os.path.join(self.dir.name, "oraculo", "ghidra", "DW3.gpr")))
        self.assertEqual(self.pedir("ghidra", {"modo": "apagar", "alvo": "x"})[0], 400)
        self.assertEqual(self.pedir("ghidra", {"modo": "xrefs", "alvo": "a;rm -rf /"})[0], 400)

class DePontaAPonta(Servico):
    """O MCP no sandbox → o portão → o worker (servico_projeto.atender) → o serviço."""

    def test_mcp_portao_worker_servico(self):
        gw = gateway.ThreadingHTTPServer(("127.0.0.1", 0), gateway.Handler)
        threading.Thread(target=gw.serve_forever, daemon=True).start()
        self.addCleanup(gw.shutdown)
        token = gateway.issue(5151)
        self.addCleanup(gateway.revoke, 5151)
        with oraculo._lock:
            oraculo._ativos["7"] = {"nome": "127.0.0.1", "chave": "segredo", "versao": "v", "uso": time.time()}
            oraculo._jobs[5151] = ("7", "item-4")
        self.addCleanup(oraculo.recolher, False, True)
        url = f"http://127.0.0.1:{gw.server_address[1]}/oraculo/{token}"
        with mock.patch.object(oraculo, "PORTA", self.porta), mock.patch.dict(os.environ, {"VVBUILDER_ORACULO_URL": url}), \
                mock.patch.object(sandbox, "docker"):
            g = oraculo_mcp.ghidra({"modo": "simbolos", "alvo": "FUN_*"})
            status, r = oraculo.atender(5151, "ghidra", json.dumps({"modo": "decompilar", "alvo": "FUN_1", "item": "item-9"}).encode())
        self.assertIn("simbolos FUN_*", g)
        self.assertEqual(status, 200, r)
        self.assertEqual({k: v for k, v in oraculo.resumo_do_job(5151).items() if k != "segundos"}, {"ghidra": 2})
        self.assertIsNone(oraculo.resumo_do_job(5151))
        abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open
        with self.assertRaises(urllib.error.HTTPError) as e:
            abrir(urllib.request.Request(f"http://127.0.0.1:{gw.server_address[1]}/oraculo/errado/ghidra", b"{}", method="POST"), timeout=10)
        self.assertEqual(e.exception.code, 401)

    def test_job_sem_oraculo(self):
        self.assertEqual(oraculo.atender(999, "ghidra", b"{}")[0], 503)


class Worker(unittest.TestCase):
    TASK = {"job": {"id": 77}, "repo": {"name": "dw3"}, "projeto": {"id": 7, "item": "4"}}
    CONFIG = {"oraculo": {"ghidra": {"preparo": "ghidra", "projeto": "DW3"}}}

    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        for alvo in (oraculo, oraculo.caderno, oraculo.preparo):
            p = mock.patch.object(alvo, "DATA", self.dir.name)
            p.start()
            self.addCleanup(p.stop)
        self.addCleanup(oraculo.recolher, False, True)

    def test_sobe_uma_vez_e_registra_o_job(self):
        chamadas = []

        def docker(*args, **kw):
            chamadas.append(args)
            return mock.Mock(returncode=1 if args[0] == "inspect" else 0, stdout="", stderr="")
        with mock.patch.object(sandbox, "docker", side_effect=docker), mock.patch.object(sandbox, "mode", return_value="docker"), \
                mock.patch.object(sandbox, "ATTACH", ""), mock.patch.object(sandbox, "VOLUME", ""), mock.patch.object(sandbox, "DATA_HOST", "/host"), \
                mock.patch.object(oraculo.entrada, "pasta_repo", return_value="/data/entrada/dw3"):
            self.assertTrue(oraculo.garantir(self.TASK, self.CONFIG, lambda _: None))
            run = next(a for a in chamadas if a[0] == "run")
            # Na segunda vez o contêiner já está de pé com a mesma versão: não sobe outro.
            versao = oraculo._ativos["7"]["versao"]
            chamadas.clear()
            with mock.patch.object(sandbox, "docker", side_effect=lambda *a, **k: mock.Mock(returncode=0, stdout=f"running {versao}", stderr="")) as d2:
                self.assertTrue(oraculo.garantir({**self.TASK, "job": {"id": 78}}, self.CONFIG, lambda _: None))
                self.assertFalse(any(c.args[0] == "run" for c in d2.call_args_list))
        args = " ".join(run)
        self.assertIn("src=/host/cadernos/projeto-7,dst=/cadernos", args)
        self.assertIn("dst=/entrada,readonly", args)
        self.assertIn("vvbuilder_worker.servico_projeto_srv", args)
        self.assertIn("vvre.oraculo_servico", args)
        self.assertIn(ext_oraculo.PASTA, args)  # o PYTHONPATH do serviço acha o pacote do kit
        self.assertIn("--cap-drop ALL", args)
        # O rootfs é só leitura e o Java ignora o HOME: a configuração do Ghidra vai para a pasta gravável do oráculo.
        self.assertIn("-e XDG_CONFIG_HOME=/oraculo/home/.config", args)
        self.assertEqual(oraculo._jobs[77], ("7", "item-4"))
        self.assertEqual(oraculo._jobs[78], ("7", "item-4"))

    def test_sem_projeto_ou_sem_config(self):
        with mock.patch.object(sandbox, "mode", return_value="docker"):
            self.assertFalse(oraculo.garantir({**self.TASK, "projeto": {}}, self.CONFIG, lambda _: None))
            self.assertFalse(oraculo.garantir(self.TASK, None, lambda _: None))

    def test_recolhe_o_ocioso(self):
        with oraculo._lock:
            oraculo._ativos["8"] = {"nome": "x", "chave": "k", "versao": "v", "uso": time.time() - 10 * 3600}
            oraculo._ativos["9"] = {"nome": "y", "chave": "k", "versao": "v", "uso": time.time()}
            oraculo._jobs[1] = ("8", "item-1")
        with mock.patch.object(sandbox, "docker") as d:
            self.assertEqual(oraculo.recolher(), ["8"])
            self.assertNotIn(1, oraculo._jobs)
            self.assertEqual(oraculo.recolher(rodando=False, drenando=True), ["9"])
        self.assertEqual(d.call_count, 2)


class Ferramentas(unittest.TestCase):
    def test_mcp_entra_para_qualquer_modelo_e_fora_da_investigacao(self):
        task = {"_oraculo": True, "_mcps": mcps.do_passo({"_oraculo": True}, valor="")}
        self.assertEqual(list(task["_mcps"]), ["oraculo"])
        self.assertTrue(mcps.liberado(ext_oraculo.SERVIDOR, None))
        with mock.patch.object(steps.mecanismos, "ligado", return_value=False):
            self.assertEqual(list(steps.mcp_externos(task)), ["oraculo"])
        self.assertIn("oraculo", mcps.para("claude-sonnet", task["_mcps"]))
        self.assertNotIn("oraculo", mcps.do_passo({}, valor=""))

    def test_kit_que_estende_acrescenta_parte_ferramentas_e_nota(self):
        """O ponto "oraculo": um kit (o de PS1, com o emulador) põe uma parte na seção, as ferramentas dele no MCP e a nota."""
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "vvx_jogo_mcp.py"), "w") as f:
                f.write("FERRAMENTAS = [{'name': 'rodar_jogo', 'description': 'x', 'inputSchema': {'type': 'object'}}]\n"
                        "def ferramentas(argv):\n    return FERRAMENTAS\n"
                        "def atender(nome, args, raiz):\n    return f'{nome} {args[\"quadros\"]} em {raiz}'\n")
            sys.path.insert(0, d)
            self.addCleanup(sys.path.remove, d)
            estado = (dict(ext_oraculo._partes), list(ext_oraculo._mcp), list(ext_oraculo._notas))
            self.addCleanup(lambda: (ext_oraculo._partes.clear(), ext_oraculo._partes.update(estado[0]),
                                     ext_oraculo._mcp.__setitem__(slice(None), estado[1]),
                                     ext_oraculo._notas.__setitem__(slice(None), estado[2])))
            vistos = []
            ext_oraculo.estender(parte="emulador", campos=("bios", "iso"), validar=lambda v, a: vistos.append(v),
                                 mcp="vvx_jogo_mcp", pasta=d, nota="rodar_jogo(quadros): roda o jogo.",
                                 nota_se=lambda task: bool(task.get("emulador")))
            self.assertEqual(ext_oraculo.validar({"emulador": {"bios": "b.bin", "iso": "j.cue"}}, "v.json"),
                             {"emulador": {"bios": "b.bin", "iso": "j.cue"}})
            self.assertEqual(vistos, [{"bios": "b.bin", "iso": "j.cue"}])
            srv_ = ext_oraculo.servidor({"emulador": True})
            self.assertEqual(srv_["args"][-2:], ["--com", "vvx_jogo_mcp"])
            self.assertIn(d, srv_["env"]["PYTHONPATH"].split(":"))
            self.assertIn("rodar_jogo(quadros)", srv_["nota"])
            self.assertNotIn("rodar_jogo", ext_oraculo.servidor({})["nota"])
            argv = srv_["args"][4:]
            self.assertEqual([f["name"] for f in oraculo_mcp.ferramentas(argv)], ["ghidra", "recomp", "rodar_jogo"])
            r = oraculo_mcp.responder({"id": 1, "method": "tools/call", "params": {"name": "rodar_jogo", "arguments": {"quadros": 3}}}, "/job", argv)
            self.assertEqual(r["result"]["content"][0]["text"], "rodar_jogo 3 em /job")

    def test_png_so_dentro_da_pasta_do_job(self):
        with self.assertRaises(ValueError):
            oraculo_mcp.destino_png("../fora.png", "/tmp/job")
        with self.assertRaises(ValueError):
            oraculo_mcp.destino_png("tela.txt", "/tmp/job")
        self.assertTrue(oraculo_mcp.destino_png(None, "/tmp/job").startswith(os.path.realpath("/tmp/job")))

    def test_portao_passa_a_url(self):
        self.assertTrue(gateway.sandbox_env(99, "http://gw:8399")["VVBUILDER_ORACULO_URL"].startswith("http://gw:8399/oraculo/vvb-"))
        gateway.revoke(99)

    def test_manifesto(self):
        with tempfile.TemporaryDirectory() as d:
            def carregar(o):
                with open(os.path.join(d, "vvbuilder.json"), "w") as f:
                    json.dump({"app": {"command": ["true"]}, "oraculo": o}, f)
                return manifest.load(d)
            # "pasta": "" é a raiz do preparo, como no exemplo de vvpost/docs/vvbuilder-json.md (o DW3 caiu nele).
            self.assertEqual(carregar({"ghidra": {"preparo": "ghidra", "pasta": "", "projeto": "DW3"}}).extras["oraculo"]["ghidra"]["pasta"], "")
            for ruim in ({}, {"ghidra": {"preparo": "ghidra"}}, {"emulador": {"bios": "b", "iso": "j"}}, {"outro": {}},
                         {"ghidra": {"preparo": "", "projeto": "DW3"}}):
                with self.assertRaises(manifest.ManifestError):
                    carregar(ruim)


if __name__ == "__main__":
    unittest.main()
