// @ts-check
'use strict'

// Ferramenta só de kit: o vv-corte e as bibliotecas dele vão para o worker do VVBuilder pelo kit em kits/plano-corte
// (contributes.kits). O que o kit instala e as notas para o agente ficam no kit.json; o processo do plugin não faz nada.
// As chapas de outros kits chegam pelo ponto de extensão "chapas" e pela camada deles (depende ["plano-corte"]).
module.exports = {}
