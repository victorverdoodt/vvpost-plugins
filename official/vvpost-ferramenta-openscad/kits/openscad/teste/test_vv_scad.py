"""Testes do vv-scad: python3 -m unittest discover -s teste (na pasta kits/openscad). Os que geram geometria precisam
do openscad no PATH (ou VV_OPENSCAD) e ficam de fora sem ele."""
import importlib.machinery
import importlib.util
import itertools
import json
import os
import re
import shutil
import tempfile
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
_loader = importlib.machinery.SourceFileLoader("vv_scad", os.path.join(AQUI, "..", "vv-scad"))
_spec = importlib.util.spec_from_loader("vv_scad", _loader)
vv = importlib.util.module_from_spec(_spec)
_loader.exec_module(vv)

EXEMPLO = os.path.join(AQUI, "exemplo.scad")
TEM_OPENSCAD = bool(shutil.which(os.environ.get("VV_OPENSCAD", "openscad")))
if os.environ.get("VV_EXIGIR_OPENSCAD") and not TEM_OPENSCAD:
    raise RuntimeError("VV_EXIGIR_OPENSCAD: o openscad precisa estar no PATH")


def caixa_svg(texto, grupo="vv-contorno"):
    """A caixa dos traços de um grupo do SVG."""
    trecho = texto.split(f'class="{grupo}"', 1)[1].split("</g><g class=\"vv-c", 1)[0]
    nums = [float(n) for d in re.findall(r'\sd="([^"]*)"', trecho) for n in vv.NUM.findall(d)]
    return vv.caixa(nums)


class Leitura(unittest.TestCase):
    def test_explodir(self):
        self.assertEqual(vv.ler_explodir("tampa:0,0,30; base:0,0,-10"), {"tampa": [0, 0, 30], "base": [0, 0, -10]})
        self.assertEqual(vv.ler_explodir(None), {})
        for ruim in ("tampa", ":0,0,1", "tampa:0,0", "tampa:a,b,c"):
            with self.assertRaises(vv.Falha, msg=ruim):
                vv.ler_explodir(ruim)

    def test_chamadas(self):
        self.assertEqual(vv.ler_chamadas("A:tampa,B:furo"), [("A", "tampa"), ("B", "furo")])
        for ruim in ("A", "A:", ":furo", "ABCD:furo"):
            with self.assertRaises(vv.Falha, msg=ruim):
                vv.ler_chamadas(ruim)

    def test_girar_como_o_openscad(self):
        # rotate([-90, 0, 0]) leva o +z para o +y; rotate([0, 0, 90]) leva o +x para o +y.
        for p, rot, esperado in (
            ((0, 0, 1), [[-90, 0, 0]], (0, 1, 0)),
            ((1, 0, 0), [[0, 0, 90]], (0, 1, 0)),
            ((1, 0, 0), [[0, 90, 0]], (0, 0, -1)),
            ((1, 2, 3), [], (1, 2, 3)),
        ):
            for a, b in zip(vv.girar(p, rot), esperado):
                self.assertAlmostEqual(a, b, places=9)


class Baloes(unittest.TestCase):
    def test_nao_sobrepoem_e_ficam_fora(self):
        # Seis pontos quase no mesmo lugar, à direita: os balões descem um abaixo do outro, fora da caixa.
        pontos = [(chr(65 + i), 80 + i * 0.1, 50 + i * 0.2) for i in range(6)] + [("Z", 5, 50)]
        svg, extra = vv.chamadas_svg(pontos, 0, 0, 100, 100, (0, 0, 110, 100))
        baloes = [(float(x), float(y), float(r)) for x, y, r in re.findall(r'<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([-\d.]+)" style', svg)]
        self.assertEqual(len(baloes), 7)
        for (x1, y1, r1), (x2, y2, r2) in itertools.combinations(baloes, 2):
            self.assertGreaterEqual(((x1 - x2) ** 2 + (y1 - y2) ** 2) ** 0.5, r1 + r2)
        for x, _, r in baloes:
            self.assertTrue(x - r > 110 or x + r < 0, f"balão dentro do desenho em x={x}")
        self.assertIn(">Z</text>", svg)
        self.assertLess(extra[0], 0)
        self.assertGreater(extra[2], 110)

    def test_rotulo_escapado(self):
        svg, _ = vv.chamadas_svg([("<", 1, 1)], 0, 0, 10, 10, (0, 0, 10, 10))
        self.assertIn(">&lt;</text>", svg)


def cubo(x0=0, y0=0, z0=0, lado=10):
    """Os 12 triângulos de um cubo, como o STL traz (cada triângulo com as coordenadas dele)."""
    import numpy as np

    v = np.array(list(itertools.product((0, 1), repeat=3)), dtype=float) * lado + (x0, y0, z0)
    faces = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
    return v[np.array(faces)]


class Arestas(unittest.TestCase):
    def test_cubo_tem_12_arestas_e_nenhuma_diagonal(self):
        e = vv.arestas_da_malha(cubo(), 30)
        self.assertEqual(len(e), 12)
        # Cada aresta do cubo é paralela a um eixo: muda uma coordenada só.
        for a, b in e.tolist():
            self.assertEqual(sum(abs(p - q) > 1e-9 for p, q in zip(a, b)), 1)

    def test_angulo_corta_as_facetas(self):
        import numpy as np

        # Duas faces dobradas de 20 graus: com o limiar de 30 a dobra não sai, com 10 sai.
        t = math_tri(20)
        self.assertEqual(sum(1 for a, b in vv.arestas_da_malha(t, 30).tolist() if abs(a[1] - b[1]) > 1e-9 and a[0] == b[0] == 0), 0)
        self.assertEqual(sum(1 for a, b in vv.arestas_da_malha(t, 10).tolist() if abs(a[1] - b[1]) > 1e-9 and a[0] == b[0] == 0), 1)
        self.assertTrue(np.all(np.isfinite(vv.arestas_da_malha(t, 10))))

    def test_visiveis_pelo_triangulo_da_frente(self):
        import numpy as np

        tri = np.array([[[0, 0, 5], [10, 0, 5], [0, 10, 5]]], dtype=float)
        pts = np.array([[1, 1, 0], [1, 1, 6], [9, 9, 0], [1, 1, 5]], dtype=float)
        # Atrás do triângulo, na frente dele, fora dele e em cima dele (a própria face não esconde).
        self.assertEqual(vv.visiveis(pts, tri, 1e-6).tolist(), [False, True, True, True])

    def test_oculta_em_cima_da_visivel_nao_sai(self):
        # Dois cubos, um atrás do outro na linha de quem vê: a aresta de trás cai sobre a da frente e não vira tracejado.
        import numpy as np

        tri = np.concatenate([cubo(z0=0), cubo(z0=-20)])
        arestas = np.concatenate([vv.arestas_da_malha(cubo(z0=0), 30), vv.arestas_da_malha(cubo(z0=-20), 30)])
        vis, oc = vv.arestas_svg(arestas, tri, True)
        self.assertTrue(vis)
        self.assertEqual(oc, "")


def math_tri(graus):
    """Duas faces que dividem a aresta x = 0 (de y 0 a 10), a segunda dobrada de `graus`."""
    import math

    import numpy as np

    c, s = math.cos(math.radians(graus)), math.sin(math.radians(graus))
    return np.array([[[0, 0, 0], [0, 10, 0], [-10, 0, 0]], [[0, 0, 0], [10 * c, 0, 10 * s], [0, 10, 0]]], dtype=float)


@unittest.skipUnless(TEM_OPENSCAD, "sem openscad no PATH")
class Contorno(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def contorno(self, *args, modelo=EXEMPLO):
        saida = os.path.join(self.tmp, "x.svg")
        a = vv_args(["contorno", modelo, "--saida", saida, *args])
        out = vv.cmd_contorno(a)
        with open(saida, encoding="utf-8") as f:
            return out, f.read()

    def test_sem_partes_continua_so_o_traco(self):
        out, svg = self.contorno("--vista", "iso", "--cotas", "comprimento,altura")
        self.assertIn('class="vv-contorno" fill="none"', svg)
        self.assertNotIn("vv-parte", svg)
        self.assertNotIn("partes", out)

    def test_caixa_de_cada_vista_e_a_dos_cantos_projetados(self):
        # Um bloco: a caixa do contorno é a caixa dos 8 cantos girados como a vista (confere girar e o y do SVG).
        modelo = os.path.join(self.tmp, "bloco.scad")
        with open(modelo, "w") as f:
            f.write("translate([3, -2, 1]) cube([40, 20, 5]);\n")
        cantos = list(itertools.product((3, 43), (-2, 18), (1, 6)))
        for vista, rot in vv.VISTAS.items():
            _, svg = self.contorno("--vista", vista, modelo=modelo)
            pts = [vv.no_plano(c, rot) for c in cantos]
            esperado = (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))
            for a, b in zip(caixa_svg(svg), esperado):
                self.assertAlmostEqual(a, b, delta=0.01, msg=vista)

    def test_explodida_com_chamadas(self):
        out, svg = self.contorno("--vista", "frente", "--explodir", "tampa:0,0,15;base:0,0,-5", "--chamadas", "A:tampa,B:furo")
        self.assertEqual([p["parte"] for p in out["partes"]], ["base", "tampa"])
        self.assertEqual(svg.count('class="vv-parte"'), 2)
        self.assertIn('data-parte="tampa"', svg)
        self.assertIn("fill:var(--vv-figura-fundo,#fff)", svg)
        chamadas = {c["rotulo"]: c for c in out["chamadas"]}
        # O furo é âncora da base (dentro do envelope dela) e desce junto: topo da base em z = 5 - 5 = 0.
        self.assertEqual(chamadas["B"]["parte"], "base")
        self.assertAlmostEqual(chamadas["B"]["ponto"][1], 0, delta=0.01)
        # O centro da tampa (fechada em z 5..7) sobe 15: z = 21, y do SVG = -21.
        self.assertAlmostEqual(chamadas["A"]["ponto"][1], -21, delta=0.01)
        self.assertIn('class="vv-chamadas"', svg)
        self.assertEqual(len(re.findall(r">[AB]</text>", svg)), 2)

    def test_cor_por_parte_e_ordem_de_profundidade(self):
        _, svg = self.contorno("--vista", "topo", "--estilo", "cor", "--explodir", "tampa:0,0,30")
        cores = re.findall(r'data-parte="(\w+)" style="fill:var\(--vv-figura-cor-(\d)', svg)
        # Visto de cima, a tampa (mais alta) vem por último, por cima da base, e cada parte guarda a cor dela.
        self.assertEqual(cores, [("base", "1"), ("tampa", "2")])

    def test_arestas_internas_e_ocultas(self):
        out, svg = self.contorno("--vista", "iso")
        self.assertNotIn("vv-arestas", svg)
        self.assertNotIn("arestas", out)
        # Fechado, o exemplo é um bloco: as arestas vivas da frente saem, e o furo da base, coberto pela tampa, só
        # aparece tracejado no modo ocultas.
        out, svg = self.contorno("--vista", "iso", "--arestas", "internas")
        self.assertIn('class="vv-arestas"', svg)
        self.assertNotIn("vv-ocultas", svg)
        self.assertGreater(out["arestas"]["visiveis"], 0)
        self.assertEqual(out["arestas"]["ocultas"], 0)
        out, svg = self.contorno("--vista", "iso", "--arestas", "ocultas")
        self.assertIn('class="vv-ocultas"', svg)
        self.assertIn('stroke-dasharray="3 2"', svg)
        self.assertGreater(out["arestas"]["ocultas"], 0)
        # As arestas ficam dentro da caixa do contorno.
        dentro = caixa_svg(svg)
        nums = [float(n) for d in re.findall(r'class="vv-(?:arestas|ocultas)" d="([^"]*)"', svg) for n in vv.NUM.findall(d)]
        x0, y0, x1, y1 = vv.caixa(nums)
        self.assertGreaterEqual(x0, dentro[0] - 0.01)
        self.assertGreaterEqual(y0, dentro[1] - 0.01)
        self.assertLessEqual(x1, dentro[2] + 0.01)
        self.assertLessEqual(y1, dentro[3] + 0.01)

    def test_arestas_por_parte_na_explodida(self):
        # Aberta, a tampa sai de cima e o furo da base aparece cheio, dentro do grupo da base (a tampa por cima cobre).
        out, svg = self.contorno("--vista", "iso", "--arestas", "internas", "--estilo", "cor", "--explodir", "tampa:0,0,25")
        grupos = re.findall(r'data-parte="(\w+)"[^>]*>(.*?)</g>', svg, re.S)
        self.assertEqual([g for g, _ in grupos], ["base", "tampa"])
        for _, corpo in grupos:
            self.assertIn('class="vv-arestas"', corpo)
        base, tampa = (corpo for _, corpo in grupos)
        self.assertGreater(base.count("M"), tampa.count("M"))

    def test_erros(self):
        for args, trecho in (
            (["--explodir", "gaveta:0,0,1"], "gaveta"),
            (["--chamadas", "A:nada"], "não é parte nem âncora"),
            (["--estilo", "aquarela"], "estilo desconhecido"),
            (["--partes", "base,gaveta"], "gaveta"),
            (["--arestas", "todas"], "arestas desconhecidas"),
            (["--angulo-arestas", "0"], "ângulo das arestas"),
        ):
            with self.assertRaises(vv.Falha, msg=args) as ctx:
                self.contorno(*args)
            self.assertIn(trecho, ctx.exception.erro + (ctx.exception.dica or ""))


def vv_args(argv):
    """Os argumentos como o main lê (o parser do vv-scad, sem rodar o comando)."""
    capturado = {}
    original = vv.cmd_contorno

    def pega(a):
        capturado["a"] = a
        return {}

    vv.cmd_contorno = pega
    try:
        import contextlib
        import io

        with contextlib.redirect_stdout(io.StringIO()):
            vv.main(argv)
    finally:
        vv.cmd_contorno = original
    return capturado["a"]


if __name__ == "__main__":
    unittest.main()
