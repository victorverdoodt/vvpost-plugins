// @ts-check
'use strict'

// Ferramenta só de kit: o Ghidra, o JDK e o oráculo de projeto vão para o worker do VVBuilder pelo kit em kits/re
// (contributes.kits), e o pacote Python do kit (kits/re/python) se registra no worker como extensão. O processo do
// plugin não faz nada. Os kits que estendem (o de PS1) chegam pelos pontos "oraculo" e "ghidra" e pela camada deles
// (depende ["re"]).
module.exports = {}
