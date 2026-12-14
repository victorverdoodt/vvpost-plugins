// @ts-check
'use strict'

// Ferramenta só de kit: o AeroSandbox, o NeuralFoil e o vv-aero vão para o worker do VVBuilder pelo kit em kits/aero
// (contributes.kits). O que o kit instala e as notas para o agente ficam no kit.json; o processo do plugin não faz nada.
// Os modelos de avião e os perfis de outros kits chegam pelos pontos de extensão "modelos" e "perfis" e pela camada
// deles (depende ["aero"]).
module.exports = {}
