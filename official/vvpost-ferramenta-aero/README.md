# Ferramenta Aero (AeroSandbox + NeuralFoil)

O [AeroSandbox](https://github.com/peterdsharpe/AeroSandbox) 4.2 e o [NeuralFoil](https://github.com/peterdsharpe/NeuralFoil)
0.3 (os dois MIT) sem tela no worker do VVBuilder, com o `vv-aero`, que analisa perfis, aviões e o conjunto de motor
e hélice e devolve tudo em JSON para o agente e para os kits. É uma **ferramenta**: não sabe de domínio. Kits de
aeromodelos, drones ou planadores a usam pela regra deles (os critérios de estol, de margem e de autonomia são do kit)
e trazem os próprios modelos de avião e perfis.

É a aerodinâmica de baixa fidelidade, que responde em segundos e serve ao projeto inteiro; a
[ferramenta OpenFOAM](../vvpost-ferramenta-openfoam) é a conferência de alta fidelidade, e o `vv-aero stl` entrega
o avião pronto para ela.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `aero`. Marcada, a próxima
subida a monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use aero`.

## O que vem na camada

- AeroSandbox 4.2.10 e NeuralFoil 0.3.3 num venv próprio (`/opt/vv-aero/venv`), instalados do PyPI só por roda, com o
  hash de cada pacote conferido (`kits/aero/requirements.txt`, `pip --require-hashes`);
- `vv-aero`, que roda nesse venv sem tocar no Python do worker;
- o modelo de avião `convencional` em `/opt/vv-aero/modelos/convencional` e a pasta `/opt/vv-aero/perfis` para os
  perfis dos kits.

## Comandos

| Comando | Faz |
| --- | --- |
| `vv-aero perfil naca2412 --re 2e5[,4e5] [--alfas -4:16:1] [--ncrit 9] [--saida pasta]` | Polar do perfil pelo NeuralFoil (Cl, Cd, Cm, transição e a confiança de cada ponto) e o resumo: `Cl_max` e o alfa dele, `Cl_alfa_por_grau`, `alfa_Cl0`, `Cd_min`, o melhor Cl/Cd e o `Cm0`; com `--saida`, `perfil.json` e `perfil.png` |
| `vv-aero perfis [--busca clark]` | Os perfis por nome: os .dat dos kits e a base do UIUC que vem no AeroSandbox (mais de 2 mil) |
| `vv-aero novo aviao.json [--modelo convencional] [-p nome=valor ...]` | O JSON do avião a partir de um modelo, com as referências (área, corda média, envergadura, alongamento, carga alar) |
| `vv-aero aviao aviao.json [--velocidade 12] [--alfas -4:16:1] [--metodo aerobuildup\|vlm] [--saida pasta]` | Polar do avião inteiro (CL, CD, Cm no cg, L/D, sustentação e arrasto em N) e o resumo: `CL_max`, `CL_alfa_por_grau`, ponto neutro e `margem_estatica`, `alfa_trim`, `L_D_max`, `CD0` e, com a massa, as velocidades de estol, de melhor L/D e de equilíbrio; com `--saida`, `polar-aviao.json` e `polar-aviao.png` |
| `vv-aero estabilidade aviao.json [--alfa trim\|4] [--velocidade 12] [--beta 0]` | As derivadas de estabilidade num ponto (CLa, Cma, Cmq, CYb, Clb, Cnb, Clp, Cnr...), o ponto neutro e a margem estática; `trim` acha o alfa com Cm zero |
| `vv-aero stl aviao.json --saida aviao.stl [--escala 1000]` | STL fechado do avião (em mm por padrão), com os parâmetros prontos para o `vv-foam novo` (`escala`, `areaRef`, `compRef`, `cg`) |
| `vv-aero propulsao propulsao.json [--velocidades 0,5,10] [--acelerador 1 \| --tracao 2.5]` | Ponto de operação de motor e hélice: rpm, J, tração, correntes, potências elétrica e no eixo, eficiências do motor e da hélice e autonomia; com `--tracao`, o acelerador que dá aquela tração |
| `vv-aero modelos` | Os modelos de avião e os parâmetros de cada um, com o padrão e a descrição |
| `vv-aero versao` | As versões do AeroSandbox, do NeuralFoil e das bibliotecas, os modelos e os perfis instalados |

Todo comando escreve JSON no stdout. O erro sai com o código 1 e traz `erro` e `dica`. `--alfas` aceita uma faixa
(`-4:16:1`, com o fim incluído) ou uma lista (`-4,0,4,8`).

## O avião

Um JSON com as superfícies por seções e as fuselagens, nos eixos do AeroSandbox: x do nariz para a cauda, y para a
direita, z para cima, em metros. São os mesmos eixos do modelo `externo` do `vv-foam`, então o STL vai para o CFD
sem girar.

```json
{
  "nome": "treinador",
  "massa": 1.1,
  "cg": [0.07, 0, 0],
  "superficies": [
    { "nome": "asa", "simetrica": true, "secoes": [
      { "bordaAtaque": [0, 0, 0], "corda": 0.25, "torcao": 2, "perfil": "naca2412" },
      { "bordaAtaque": [0, 0.6, 0.03], "corda": 0.18, "torcao": 0, "perfil": "naca2412" } ] }
  ],
  "fuselagens": [
    { "nome": "fuselagem", "secoes": [ { "centro": [-0.2, 0, 0], "raio": 0.005 }, { "centro": [0.8, 0, 0], "raio": 0.01 } ] }
  ],
  "referencias": { "area": 0.26, "corda": 0.22, "envergadura": 1.2 }
}
```

- `perfil`: um NACA de 4 dígitos (`naca2412`), um nome da base (`clarky`, `e387`, `s1223`), um perfil de kit ou um
  arquivo `.dat` (Selig ou Lednicer), relativo à pasta do avião.
- Fuselagem com `raio`, ou com `largura`, `altura` e `forma` (2 é elipse; maior que 2 vai para o retângulo).
- `referencias` é opcional: sem ela, vêm da primeira superfície. `massa` é opcional e liga as velocidades e a carga alar.
- Coeficientes: CL para cima, CD na direção do vento, Cm de arfagem (nariz para cima positivo) em torno do `cg`;
  derivadas por radiano, com p, q e r adimensionais.

### Os dois métodos

- `aerobuildup` (o padrão): soma as polares dos perfis pelo NeuralFoil, a fuselagem e o estol, em segundos. Não
  modela o downwash da asa na empenagem, então a margem estática sai otimista.
- `vlm`: malha de vórtices com o downwash, mas linear, sem fuselagem e com CD só induzido.

Para a margem estática, confira pelos dois e, quando importar, pelo CFD: `vv-aero stl` e `vv-foam polar` com os
parâmetros que o `stl` devolve. A comparação e o critério de aceite ficam com o kit.

## Motor e hélice

```json
{
  "helice": { "diametro_pol": 10, "tabela": [[0.0, 0.110, 0.048], [0.3, 0.088, 0.0445], [0.6, 0.034, 0.028]] },
  "motor": { "kv": 1000, "resistencia": 0.09, "i0": 0.6, "i_max": 30 },
  "esc": { "resistencia": 0.005 },
  "bateria": { "tensao": 11.1, "resistencia": 0.02, "capacidade_mah": 2200 },
  "uso_bateria": 1.0
}
```

A tabela da hélice é `[J, Ct, Cp]` (avanço J = V/(n D)), como nos dados do fabricante; `diametro` em metros ou
`diametro_pol` em polegadas. O motor é o modelo de corrente contínua (Kv, resistência e corrente em vazio), em
equilíbrio de torque com a hélice; o ESC entra como a fração do acelerador na tensão. `uso_bateria` é a fração da
carga usada na autonomia: a reserva é critério do kit.

## Modelos e perfis de outros kits (pontos de extensão `modelos` e `perfis`)

Um modelo é uma pasta com `modelo.json`: `id`, `descricao`, `params` (cada um com `padrao` e `descricao`) e `aviao`, o
JSON do avião com `{{expressão}}` no lugar dos valores. A expressão usa os parâmetros, números, `+ - * / **` e
`sin cos tan rad graus sqrt min max abs pi`; nada além disso roda. Um texto inteiro `"{{x}}"` vira o valor (número
ou texto), e `{{x}}` no meio de um texto vira o texto do valor. Um `.dat` citado como perfil e que esteja na pasta do
modelo vai para o avião gerado pelo caminho. O modelo `convencional` desta ferramenta é o exemplo.

Um kit traz os modelos e os perfis dele assim: no manifesto, `requires` com `vvpost-ferramenta-aero` e
`contributes.extends` nos pontos `modelos` e `perfis`; na camada, `depende: ["aero"]` no `kit.json` e as pastas
copiadas para `/opt/vv-aero/modelos/<id>` e `/opt/vv-aero/perfis/<nome>.dat`.

A montagem desta camada confere cada comando com o que ele tem de dar: a polar do NACA 2412 e a de um `.dat`, o avião
do modelo `convencional` pelos dois métodos (estável, com equilíbrio e velocidade de estol na faixa), as derivadas no
equilíbrio, o STL fechado e o motor com a hélice de exemplo (`kits/aero/teste/`), e falha se algum der fora.
