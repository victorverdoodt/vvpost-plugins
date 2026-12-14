# Ferramenta OpenSCAD

O OpenSCAD sem tela no worker do VVBuilder, com o `vv-scad`, que devolve tudo em JSON para o agente e para os kits. É
uma **ferramenta**: não sabe de domínio. Kits como o de prototipagem e o de gamedev a usam pela regra deles.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `openscad`. Marcada, a próxima
subida a monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use openscad`.

## O que vem na camada

- OpenSCAD (o do Debian trixie) e a tela virtual (`xvfb`) para o PNG;
- `vv-scad`, com `trimesh` num ambiente Python próprio (`/opt/openscad`).

## A convenção do modelo

O `vv-scad` lê o que o modelo anuncia por `echo`:

```openscad
echo("vv:param", "largura", largura);        // um parâmetro e o valor usado
echo("vv:parte", "base");                   // uma peça que a variável de partes desenha sozinha
echo("vv:ancora", "furo", [10, 0, 5]);      // um ponto 3D com nome (chamadas, cotas)

if (parte == "todas" || parte == "base") base();
```

## Comandos

| Comando | Faz |
| --- | --- |
| `vv-scad params modelo.scad [-D k=v]` | Os parâmetros, as partes e as âncoras que o modelo anuncia |
| `vv-scad exportar modelo.scad --saida out/stl [--var parte] [--partes a,b] [--formato stl\|3mf]` | Uma malha por parte, com o SHA-256 de cada uma |
| `vv-scad malha out/stl/*.stl` | Confere cada malha: fechada, orientada, volume, área, envelope e corpos |
| `vv-scad vista modelo.scad --saida vista.png [--partes a] [--ortho] [--camera ...]` | PNG do modelo ou de uma parte, sem tela |

Todo comando escreve JSON no stdout. O erro sai com o código 1 e traz `erro` e `dica`, por exemplo a lista das partes
que o modelo anuncia quando o pedido cita outra. A montagem da camada roda os quatro comandos num modelo de teste
(`kits/openscad/teste/exemplo.scad`) e falha se algum não der o esperado.
