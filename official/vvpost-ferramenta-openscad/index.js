'use strict'
// O editor de .scad (contributes.pages[].editor): a página pede a prévia e os parâmetros, e este processo roda o
// vv-scad na ferramenta openscad (contributes.tools), no Docker da máquina, sem rede.

const NOME = /^[A-Za-z0-9_]+$/

function falha(message, code) {
  return Object.assign(new Error(message), { code })
}

/** -D nome=valor para cada parâmetro sobrescrito (texto vira string do OpenSCAD). */
function defs(overrides) {
  const out = []
  for (const [k, v] of Object.entries(overrides || {})) {
    if (!NOME.test(k)) throw falha(`parâmetro inválido: ${k}`, 'INVALID')
    const valor = typeof v === 'string' ? JSON.stringify(v) : typeof v === 'boolean' || typeof v === 'number' ? String(v) : JSON.stringify(v)
    out.push('-D', `${k}=${valor}`)
  }
  return out
}

/** O modelo: o arquivo da aba em /work ou, com o texto não salvo, a cópia em /in (os include e use acham o resto pelo OPENSCADPATH). */
function alvo(params) {
  const file = String(params.file || '')
  if (!/\.scad$/i.test(file) || file.startsWith('/') || file.split('/').includes('..')) throw falha('abra um arquivo .scad do projeto', 'INVALID')
  const barra = file.lastIndexOf('/')
  const nome = file.slice(barra + 1)
  const pasta = barra < 0 ? '' : file.slice(0, barra)
  const texto = typeof params.source === 'string' ? params.source : null
  return {
    modelo: texto === null ? file : `/in/${nome}`,
    env: ['env', 'HOME=/tmp', `OPENSCADPATH=/work/${pasta}`],
    ...(texto !== null && { input: { [nome]: texto } })
  }
}

async function vvScad(ctx, sub, params, extra) {
  const a = alvo(params)
  const r = await ctx.tools.run('openscad', [...a.env, 'vv-scad', sub, a.modelo, ...extra, ...defs(params.overrides)], a.input ? { input: a.input } : undefined)
  let json = null
  try {
    json = JSON.parse(r.stdout)
  } catch {
    json = null
  }
  if (r.code !== 0 || !json) throw falha((json && json.erro) || r.stderr.trim().split('\n').slice(-3).join('\n') || 'o OpenSCAD falhou', 'OPENSCAD')
  return { json, files: r.files }
}

const VISTAS = ['lado', 'lado-esquerdo', 'frente', 'traseira', 'topo', 'baixo', 'iso']
const COTAS = ['comprimento', 'largura', 'altura']
const ESTILOS = ['traco', 'cor']
const ARESTAS = ['contorno', 'internas', 'ocultas']
const NUMERO = '-?\\d+(?:\\.\\d+)?'
// explodir=tampa:0,0,30;base:0,0,-10 e chamadas=A:tampa,B:furo (o atributo da figura não tem espaço).
const EXPLODIR = new RegExp(`^[\\w-]+:${NUMERO},${NUMERO},${NUMERO}$`)
const CHAMADA = /^[\w-]{1,3}:[\w.-]+$/

/**
 * A vista de um modelo para o {{> figura ...}} do design do documento (contributes.renderers): o VVPost manda os
 * atributos da diretiva (vista, estilo, cotas, parte, explodir, chamadas, arestas) e os campos do cabeçalho do documento
 * (modelo: o .scad). Sai o contorno em SVG vetorial e os arquivos que o modelo leu (o VVPost refaz só quando um deles
 * muda). Com explodir, chamadas, estilo=cor ou várias partes, uma projeção por parte, com os balões. arestas=internas
 * desenha também as arestas vivas que se veem; arestas=ocultas, mais as escondidas, tracejadas.
 */
async function vista(ctx) {
  const attrs = (ctx.params && ctx.params.attrs) || {}
  const fields = (ctx.params && ctx.params.fields) || {}
  const file = String(attrs.modelo || fields.modelo || '')
  if (!file) throw falha('o documento não diz o modelo: ponha modelo: <arquivo.scad> no cabeçalho, ou modelo=... na figura', 'INVALID')
  const nome = String(attrs.vista || 'lado')
  if (!VISTAS.includes(nome)) throw falha(`vista desconhecida: ${nome} (vistas: ${VISTAS.join(', ')})`, 'INVALID')
  const estilo = String(attrs.estilo || 'traco')
  if (!ESTILOS.includes(estilo)) throw falha(`estilo desconhecido: ${estilo} (estilos: ${ESTILOS.join(', ')})`, 'INVALID')
  const arestas = String(attrs.arestas || 'contorno')
  if (!ARESTAS.includes(arestas)) throw falha(`arestas desconhecidas: ${arestas} (use ${ARESTAS.join(', ')})`, 'INVALID')
  const cotas = attrs.cotas ? String(attrs.cotas).split(',').filter(Boolean) : []
  const fora = cotas.filter((c) => !COTAS.includes(c))
  if (fora.length) throw falha(`cota desconhecida: ${fora.join(', ')} (use ${COTAS.join(', ')})`, 'INVALID')
  const explodir = attrs.explodir ? String(attrs.explodir).split(';').filter(Boolean) : []
  const ruim = explodir.find((e) => !EXPLODIR.test(e))
  if (ruim) throw falha(`explodir: ${ruim} (use parte:dx,dy,dz em mm, separados por ponto e vírgula)`, 'INVALID')
  const chamadas = attrs.chamadas ? String(attrs.chamadas).split(',').filter(Boolean) : []
  const errada = chamadas.find((c) => !CHAMADA.test(c))
  if (errada) throw falha(`chamada: ${errada} (use rótulo:parte ou rótulo:âncora, rótulo com até 3 caracteres)`, 'INVALID')
  const extra = [
    '--vista', nome, '--saida', '/out/vista.svg',
    ...(estilo !== 'traco' ? ['--estilo', estilo] : []),
    ...(cotas.length ? ['--cotas', cotas.join(',')] : []),
    ...(attrs.parte ? ['--partes', String(attrs.parte)] : []),
    ...(explodir.length ? ['--explodir', explodir.join(';')] : []),
    ...(chamadas.length ? ['--chamadas', chamadas.join(',')] : []),
    ...(arestas !== 'contorno' ? ['--arestas', arestas] : [])
  ]
  const { json, files } = await vvScad(ctx, 'contorno', { file }, extra)
  const svg = files.find((f) => f.path === 'vista.svg')
  if (!svg) throw falha('o vv-scad não gravou a vista', 'OPENSCAD')
  return { svg: Buffer.from(svg.data, 'base64').toString('utf8'), inputs: json.entradas || [], avisos: json.avisos || [] }
}

module.exports = {
  renderers: {
    vista: { render: vista }
  },
  pages: {
    editor: {
      async call(ctx) {
        const params = ctx.params || {}
        if (ctx.method === 'params') return (await vvScad(ctx, 'params', params, [])).json
        if (ctx.method === 'render') {
          const extra = ['--saida', '/out/m', ...(params.parte ? ['--partes', String(params.parte)] : [])]
          const { json, files } = await vvScad(ctx, 'exportar', params, extra)
          const malhas = files.filter((f) => /\.stl$/i.test(f.path)).map((f) => ({ parte: f.path.replace(/^m\//, '').replace(/\.stl$/i, ''), stl: f.data }))
          return { params: json.params, ancoras: json.ancoras, avisos: json.avisos, malhas }
        }
        throw falha(`método desconhecido: ${ctx.method}`, 'INVALID')
      }
    }
  }
}
