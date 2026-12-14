# Ferramenta OpenSCAD

O OpenSCAD sem tela no worker do VVBuilder, com o `vv-scad`, que devolve tudo em JSON para o agente e para os kits. É
uma **ferramenta**: não sabe de domínio. Kits como o de prototipagem e o de gamedev a usam pela regra deles.

## Editor de `.scad` no VVPost

A partir do VVPost 0.5.31-beta, os arquivos `.scad` do projeto abrem num editor próprio quando você clica neles no
Explorador:

- O código fica à esquerda e a prévia 3D à direita: arraste para girar e use a roda para aproximar. Cada peça tem uma
  cor.
- **Prévia** (Ctrl+Enter) gera a malha no OpenSCAD fixado deste plugin, no Docker da máquina e sem rede. O texto ainda
  não salvo também entra, e os `include`/`use` acham os arquivos ao lado.
- O painel **Parâmetros** traz os `vv:param` do modelo:
  - **Testar valores** regera só a prévia;
  - **Gravar no arquivo** troca as atribuições no código e salva;
  - **Valores do arquivo** volta aos valores do arquivo.
- O seletor de peças mostra uma `vv:parte` por vez ou todas.
- **Salvar** (Ctrl+S) grava pelo mesmo caminho do editor de texto. **Abrir como texto**, na barra da aba, volta ao
  editor de sempre.
- **Novo arquivo** com o nome terminando em `.scad` já nasce na convenção abaixo.

Na primeira prévia, o VVPost monta a imagem `kits/openscad/Dockerfile.ferramenta` nesta máquina, o que leva alguns
minutos. As seguintes levam segundos.

## No worker do VVBuilder

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `openscad`. Marcada, a próxima
subida a monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use openscad`.

## O que vem na camada

- OpenSCAD 2026.12.12 (snapshot fixado por hash, com o backend manifold: bem mais rápido que o CGAL do 2021.01 do Debian em modelo grande) e a tela virtual (`xvfb`) para o PNG;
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
| `vv-scad contorno modelo.scad --saida vista.svg [--vista lado\|frente\|topo\|iso...] [--cotas comprimento,altura] [--partes a]` | O contorno do modelo numa vista, em traço e SVG vetorial, com as cotas do envelope e os arquivos que o modelo leu (`entradas`) |

Todo comando escreve JSON no stdout. O erro sai com o código 1 e traz `erro` e `dica`, por exemplo a lista das partes
que o modelo anuncia quando o pedido cita outra. A montagem da camada roda os comandos num modelo de teste
(`kits/openscad/teste/exemplo.scad`) e falha se algum não der o esperado.

## Figura no documento (renderer `vista`)

Com a ferramenta ligada, o design da documentação do VVPost (0.5.36-beta em diante) gera a figura do modelo no lugar de
uma imagem pronta. No cabeçalho do documento:

```yaml
figuras: vvpost-ferramenta-openscad/vista
modelo: montagem.scad
```

e, na capa ou na moldura, `{{> figura vista=lado estilo=traco cotas=comprimento,altura}}`. O renderer roda o
`vv-scad contorno` na imagem da ferramenta e devolve o SVG; o VVPost refaz a figura só quando o `.scad` ou um arquivo que
ele inclui muda. Vistas: `lado`, `lado-esquerdo`, `frente`, `traseira`, `topo`, `baixo` e `iso`; `parte=` desenha uma
parte só. Por enquanto só o estilo `traco` (o contorno da projeção, com os furos que atravessam).
