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

module.exports = {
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
