# Ferramenta OpenFOAM

O OpenFOAM (ESI/OpenCFD v2512) sem tela no worker do VVBuilder, com o `vv-foam`, que monta o caso a partir de um STL,
roda a malha e o solver e devolve tudo em JSON para o agente e para os kits. É uma **ferramenta**: não sabe de domínio.
Kits de aeromodelos, drones, projéteis ou carenagens a usam pela regra deles e trazem os próprios modelos de caso.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `openfoam`. Marcada, a próxima
subida a monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use openfoam`.

## O que vem na camada

- OpenFOAM v2512 do repositório oficial (`dl.openfoam.com`, pacote `openfoam2512-default` fixado), com MPI;
- `vv-foam` (Python, com `numpy` e `matplotlib` do Debian);
- o modelo de caso `externo` em `/opt/vv-foam/modelos/externo`.

## O modelo `externo`

Escoamento externo incompressível e permanente em volta de um corpo: túnel virtual com fronteira livre em todos os
lados (`freestreamVelocity` e `freestreamPressure`), malha de fundo dimensionada pelo envelope do STL, refino na
superfície, numa caixa em volta do corpo e na esteira (`snappyHexMesh`), `simpleFoam` com k-omega SST e funções de
parede, forças, coeficientes, campos médios, y+ e cortes do campo.

- **Eixos:** o vento vem de -x para +x com alfa e deriva zero, z para cima. Ponha o nariz do corpo para -x com
  `-p girar=rx,ry,rz` (graus). Alfa e deriva mudam a direção do vento, não o corpo: a mesma malha serve à polar inteira.
- **Coeficientes:** `Cd` na direção do vento, `Cl` para cima, `CmPitch` com o nariz para cima positivo, em torno do `cg`.
  Para uma asa ou um aeromodelo, passe `areaRef` (área da asa, m²), `compRef` (corda média, m) e `cg` (nas unidades
  do STL). Sem eles, os coeficientes usam o envelope do corpo e o `vv-foam` avisa.
- **Unidades:** o STL vem em mm por padrão (`escala=0.001`).

`vv-foam modelos` lista todos os parâmetros com o padrão e a descrição.

## Comandos

| Comando | Faz |
| --- | --- |
| `vv-foam novo caso/ --stl corpo.stl [--modelo externo] [-p nome=valor ...]` | O caso preenchido: domínio, malha de fundo, refino, vento e referências, com o envelope, o Reynolds e as células estimadas |
| `vv-foam rodar caso/ [--np 8] [--ate malha]` | Malha (em paralelo com `--np`) e solver; devolve os passos com o tempo de cada um, a malha (`checkMesh`), os coeficientes, as forças, o y+, os resíduos e a convergência |
| `vv-foam resultados caso/ [--media 0.2]` | Lê um caso já rodado: a média dos coeficientes no fim, a oscilação e os avisos |
| `vv-foam polar out/polar --stl corpo.stl --alfas -4,0,4,8 [-p ...] [--np 8]` | Um caso por alfa com a malha do primeiro; grava `polar.json` (com `Cl_alfa_por_grau`, `alfa_Cl0` e o melhor `Cl/Cd`) e `polar.png` |
| `vv-foam imagem caso/ --saida u.png [--corte xz\|xy\|esteira] [--campo U\|p\|UMean\|pMean]` | PNG de um corte do campo |
| `vv-foam modelos` | Os modelos de caso e os parâmetros de cada um |
| `vv-foam versao` | A versão do OpenFOAM e os modelos instalados |

Todo comando escreve JSON no stdout. O erro sai com o código 1 e traz `erro`, `dica` e, quando um passo do OpenFOAM
falha, o fim do log dele. A convergência é `residuos` (o `residualControl` parou o solver), `coeficientes estáveis`
(Cd e Cl variam menos de 2% no trecho da média) ou `não convergiu`.

O worker não tem GPU e o CFD é pesado: comece grosso (`celulasCorpo` 8 a 10, `nivelSuperficie` "3 4") e só refine se
Cd ou Cl mudarem mais de 2 a 3% entre duas malhas.

## Modelos de outros kits (ponto de extensão `modelos`)

Um modelo é uma pasta com `modelo.json` (`id`, `descricao`, `params` com `padrao` e `descricao`, `superficie` e
`passos` de malha e solver; `@` na frente de um passo o roda com MPI) e `caso/`, com os arquivos do OpenFOAM e
`{{nome}}` no lugar dos valores. Além dos parâmetros, o modelo pode citar os derivados que o `vv-foam` calcula do STL:
`x0..z1`, `nx ny nz`, `pertoMin/Max`, `esteiraMin/Max`, `dentro`, `centro`, `pontoEsteira`, `U`, `liftDir`,
`dragDir`, `pitchAxis`, `k`, `omega`, `aRef`, `lRef`, `cofr`, `nivelAresta`, `np` e `inicioMedia`.

Um kit traz os modelos dele assim: no manifesto, `requires` com `vvpost-ferramenta-openfoam` e
`contributes.extends` no ponto `modelos`; na camada, `depende: ["openfoam"]` no `kit.json` e a pasta copiada para
`/opt/vv-foam/modelos/<id>`. A montagem desta camada roda um caso pequeno do `externo` (`kits/openfoam/teste/caixa.stl`)
do STL até os coeficientes e o PNG, e falha se algum passo não der o esperado.
