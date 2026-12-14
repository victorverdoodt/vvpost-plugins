# Ferramenta Plano de corte

Planos de corte em escala 1:1 sem tela no worker do VVBuilder, com o `vv-corte`. Ele lê as peças 2D, encaixa nas
chapas e grava, por chapa, o DXF e o SVG em camadas para a máquina (laser, fresa, plotter de recorte) e o PDF para
imprimir em tamanho real e colar no material. Tudo sai em JSON para o agente e para os kits. É uma **ferramenta**: não
sabe de domínio. Kits de aeromodelos de foam, maquetes, caixas ou moldes a usam pela regra deles e trazem as próprias
chapas.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `plano-corte`. Marcada, a próxima
subida a monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use plano-corte`.

## O que vem na camada

- [ezdxf](https://github.com/mozman/ezdxf) 1.4 (MIT), [Shapely](https://github.com/shapely/shapely) 2.2 (BSD) e
  matplotlib 3.11 num venv próprio (`/opt/vv-corte/venv`), instalados do PyPI só por roda, com o hash de cada pacote
  conferido (`kits/plano-corte/requirements.txt`, `pip --require-hashes`);
- `vv-corte`, que roda nesse venv sem tocar no Python do worker;
- a pasta `/opt/vv-corte/chapas` para as chapas dos kits.

## Comandos

| Comando | Faz |
| --- | --- |
| `vv-corte importar projecao.dxf --saida pecas.json [--escala 1] [--tolerancia 0.05] [--camada-vinco X] [--camada-decoracao Y]` | As peças de um DXF: junta as `LINE` soltas (como as que o OpenSCAD exporta) e lê polilinhas, arcos, círculos, elipses e splines. Contorno fechado vira peça, contorno dentro dela vira furo (e dentro do furo, peça de novo), e o texto dentro dela dá o nome. Camadas com VINCO, DOBRA ou FOLD no nome são vinco; com DECOR ou GRAV, decoração; CHAPA e TEXTO são ignoradas |
| `vv-corte medir pecas.json` | Por peça e no total: área, comprimento de corte (contorno e furos), comprimento de vinco e tamanho |
| `vv-corte encaixar pecas.json --chapa 600x900 --saida plano.json [--folga 3] [--margem 5] [--rotacoes 0,90,180,270] [--max-chapas N] [--passo 5]` | Distribui as peças, com as quantidades, nas chapas: a maior primeiro, no canto mais baixo e mais à esquerda em que cabe, sem encostar nas outras a menos da folga, girando pelas rotações permitidas (a peça pode ter as dela). Devolve as chapas usadas, o aproveitamento de cada uma e o que não coube |
| `vv-corte exportar plano.json --saida pasta [--formatos dxf,svg,pdf] [--pdf folhas\|chapa] [--papel A4] [--orientacao auto] [--sobreposicao 10] [--verso]` | Por chapa, `chapa-01.dxf`, `.svg` e `.pdf`. Também aceita as peças soltas, que saem onde estão numa chapa só |
| `vv-corte chapas` | As chapas nomeadas dos kits e os papéis |
| `vv-corte versao` | As versões das bibliotecas e as chapas instaladas |

`--chapa` aceita `largura x altura` em mm, um papel (`A4` a `A0`, `carta`) ou o id de uma chapa de kit. Todo comando
escreve JSON no stdout. O erro sai com o código 1 e traz `erro` e `dica`.

## As peças

Em milímetros, com x para a direita e y para cima:

```json
{
  "pecas": [
    {
      "nome": "caixa",
      "quantidade": 1,
      "contorno": [[0, 40], [40, 40], [40, 0], [140, 0], [140, 40], [180, 40], [180, 100], [140, 100], [140, 140], [40, 140], [40, 100], [0, 100]],
      "furos": [],
      "vincos": [[[40, 40], [40, 100]], { "pontos": [[40, 40], [140, 40]], "tipo": "monte" }],
      "decoracao": [{ "pontos": [[80, 60], [100, 60], [100, 80], [80, 80]], "fechado": true, "cor": "#e0a020", "preencher": true }],
      "textos": [{ "texto": "TOPO", "pos": [90, 120], "altura": 8 }],
      "rotacoes": [0, 180]
    }
  ]
}
```

- `contorno` é o corte de fora, fechado e sem se cruzar; `furos` são cortes dentro dele.
- `vincos` são as dobras ou o meio-corte, tracejados; `tipo` `vale` (o padrão) ou `monte` muda o traço.
- `decoracao` se desenha ou grava sem cortar, com cor e preenchimento opcionais; `textos` vão na mesma camada.
- Cada peça ganha o nome dela como rótulo (`"rotulo": false` tira). Com mais de uma cópia, o rótulo diz qual
  (`aleta (2/3)`).

## As saídas

- **DXF** em mm (`$INSUNITS` 4), com as camadas `CORTE` (vermelho), `VINCO` (azul, tracejado), `DECORACAO` (verde),
  `TEXTO` e `CHAPA` (o contorno da chapa). O `importar` lê esse DXF de volta.
- **SVG** com as mesmas camadas, como grupos do Inkscape e com cor por camada, que é como os programas de corte a
  laser separam as operações. O tamanho do SVG é o da chapa em mm.
- **PDF** vetorial em 1:1. Com `--pdf chapa`, uma página do tamanho da chapa, para plotter ou gráfica. Com `--pdf
  folhas` (o padrão), a chapa dividida em folhas do `--papel`. A primeira página é o mapa da montagem, fora de escala.
  Cada folha traz a sobreposição com a vizinha, a linha tracejada onde ela começa, cruzes de registro e o rótulo da
  posição (`L1 C2`, com os vizinhos). As folhas vazias não saem, e a orientação (retrato ou paisagem) é a que pede
  menos folhas. Toda folha tem uma régua de 100 mm: imprima em tamanho real, sem ajustar à página, e confira.
- `--verso` grava também a decoração espelhada (`chapa-01-verso.*`), para imprimir ou gravar no lado de trás.

## Chapas de outros kits (ponto de extensão `chapas`)

Uma chapa é um JSON com `id`, `descricao`, `largura` e `altura` em mm e, opcionais, `margem` e `folga`. Com ela,
`vv-corte encaixar --chapa <id>` usa o tamanho, a margem e a folga do material sem o agente precisar saber os números.

Um kit traz as chapas dele assim: no manifesto, `requires` com `vvpost-ferramenta-plano-corte` e
`contributes.extends` no ponto `chapas`; na camada, `depende: ["plano-corte"]` no `kit.json` e os arquivos copiados
para `/opt/vv-corte/chapas/<id>.json`.

A montagem desta camada confere cada comando com o que ele tem de dar: as medidas das peças de exemplo, o encaixe
numa chapa só, os três formatos com frente e verso (o tamanho das páginas do PDF e as camadas do DXF), o PDF do
tamanho da chapa, o DXF exportado lido de volta com os mesmos nomes e vincos, um DXF de `LINE` soltas como o do
OpenSCAD (`kits/plano-corte/teste/`) e uma chapa de kit. Falha se algum der fora.
