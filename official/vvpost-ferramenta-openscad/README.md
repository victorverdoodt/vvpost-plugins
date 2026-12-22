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
| `vv-scad contorno modelo.scad --saida vista.svg [--vista lado\|frente\|topo\|iso...] [--cotas comprimento,altura] [--partes a,b] [--estilo traco\|cor] [--explodir "tampa:0,0,30"] [--chamadas A:tampa,B:furo] [--arestas internas\|ocultas]` | O contorno do modelo numa vista, em SVG vetorial, com as cotas do envelope, a vista explodida, os balões de chamada, as arestas internas e ocultas e os arquivos que o modelo leu (`entradas`) |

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
parte só, ou várias separadas por vírgula.

### Explodida, chamadas e cor

```markdown
{{> figura vista=iso estilo=cor explodir=tampa:0,0,30;base:0,0,-10 chamadas=A:tampa,B:furo}}
```

- `explodir=parte:dx,dy,dz;...` desloca cada parte, em mm e nos eixos do modelo. A figura passa a ter uma projeção por
  parte, desenhada da mais funda para a mais perto, então a peça da frente cobre o traço da de trás.
- `chamadas=A:tampa,B:furo` põe um balão com a letra (até 3 caracteres) para cada alvo, fora do desenho e das cotas,
  sem sobrepor outro balão, com a linha até o ponto. O alvo é uma parte (aponta o centro dela) ou uma âncora
  (`vv:ancora`), que acompanha a parte que a contém, ou a mais perto. Alvo que o modelo não anuncia é erro, com a lista
  do que existe.
- `estilo=traco` (padrão) desenha só o contorno; com várias partes, cada uma tem o fundo da página. `estilo=cor` pinta
  cada parte com um tom claro, na ordem em que o modelo as anuncia.
- O tema do documento troca as cores por CSS: `--vv-figura-cor-1` a `--vv-figura-cor-8` e `--vv-figura-fundo`.

### Arestas internas e ocultas

```markdown
{{> figura vista=iso arestas=internas}}
{{> figura vista=frente arestas=ocultas cotas=comprimento,altura}}
```

Sem `arestas=`, a figura é a silhueta da projeção, com os furos que atravessam na direção da vista.

- `arestas=internas` desenha também as arestas que se veem dentro da silhueta: as vivas (as duas faces vizinhas
  fazem mais de 30 graus) e o contorno das superfícies curvas, como a lateral de um cilindro. O traço é mais fino que o
  da silhueta.
- `arestas=ocultas` põe também as arestas escondidas, tracejadas, como no desenho técnico. A escondida que cai em cima
  de uma que se vê não sai.
- Na explodida, as arestas de cada parte ficam no grupo dela, e a parte da frente cobre as de trás.
- O tema troca o traço pelas classes `vv-arestas` e `vv-ocultas`.
- No terminal, `--angulo-arestas` muda os 30 graus. Suba o valor se as facetas de um cilindro com `$fn` baixo aparecerem.
