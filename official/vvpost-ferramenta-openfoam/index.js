// @ts-check
'use strict'

// Ferramenta só de kit: o OpenFOAM e o vv-foam vão para o worker do VVBuilder pelo kit em kits/openfoam
// (contributes.kits). O que o kit instala e as notas para o agente ficam no kit.json; o processo do plugin não faz nada.
// Os modelos de caso de outros kits chegam pelo ponto de extensão "modelos" e pela camada deles (depende ["openfoam"]).
module.exports = {}
