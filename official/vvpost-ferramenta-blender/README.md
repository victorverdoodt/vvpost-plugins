# Ferramenta Blender

O Blender 4.2 LTS sem tela no worker do VVBuilder, com o `vv-blender`, que devolve JSON para o agente e para os kits.
É uma **ferramenta**: não sabe de domínio. Kits como o de prototipagem e o de gamedev a usam pela regra deles.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `blender`. Marcada, a próxima
subida a monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use blender`.

## O que vem na camada

- O Blender oficial de download.blender.org (4.2 LTS), conferido pelo SHA-256 publicado, em `/opt/blender`;
- as bibliotecas do X e do GL que ele carrega mesmo sem tela;
- `vv-blender`.

## Comandos

| Comando | Faz |
| --- | --- |
| `vv-blender render a.stl b.obj --saida vista.png [--estilo cor\|traco\|cor+traco] [--azimute -135 --elevacao 25] [--ortho] [--tamanho 1600,1200] [--fundo transparente] [--cores '#rrggbb,...']` | PNG de uma ou mais malhas (STL, OBJ, PLY, glTF/GLB), uma cor por malha, enquadradas sozinhas |
| `vv-blender script cena.py -- argumentos` | Um script Python do Blender sem tela |
| `vv-blender versao` | A versão do Blender da imagem |

O worker não tem GPU: o render é o Cycles na CPU, com semente fixa. No estilo `traco`, as faces ficam brancas e o
Freestyle desenha a silhueta, as bordas e os vincos em preto, como numa ilustração técnica. O erro sai com o código 1 e
traz `erro` e `dica`. A montagem da camada confere a versão e faz um render pequeno em cor e outro em traço.

Cada chamada pode rodar até 30 minutos (`prazo_max_s` no `kit.json`), porque um render na CPU passa fácil dos 14
minutos padrão do MCP kit. Pelo relay, a chamada segue rodando enquanto o chat espera com `aguardar-resultado`.
