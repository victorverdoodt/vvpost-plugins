'use strict'
// O renderer vista (index.js) com o vv-scad de verdade no lugar do contêiner da ferramenta: node --test renderer.test.js
// (precisa do openscad no PATH; VV_PYTHON escolhe o python que roda o vv-scad).
const test = require('node:test')
const assert = require('node:assert')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const PLUGIN = path.resolve(__dirname, '..', '..', '..')
const VV_SCAD = path.resolve(__dirname, '..', 'vv-scad')
const { renderers } = require(path.join(PLUGIN, 'index.js'))
const temOpenscad = spawnSync('openscad', ['--version']).status === 0
if (process.env.VV_EXIGIR_OPENSCAD && !temOpenscad) throw new Error('VV_EXIGIR_OPENSCAD: o openscad precisa estar no PATH')

/** ctx.tools.run como o VVPost: o comando roda com /work na pasta do plugin e /out numa pasta temporária. */
function ctx(attrs, chamadas = []) {
  return {
    params: { attrs, fields: { modelo: 'kits/openscad/teste/exemplo.scad' } },
    tools: {
      async run(tool, args) {
        chamadas.push(args)
        const out = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-out-'))
        const i = args.indexOf('vv-scad')
        const argv = args.slice(i + 1).map((a) => (a.startsWith('/out/') ? path.join(out, a.slice(5)) : a))
        const r = spawnSync(process.env.VV_PYTHON || 'python3', [VV_SCAD, ...argv], { cwd: PLUGIN, encoding: 'utf8' })
        const files = fs.existsSync(path.join(out, 'vista.svg')) ? [{ path: 'vista.svg', data: fs.readFileSync(path.join(out, 'vista.svg')).toString('base64') }] : []
        fs.rmSync(out, { recursive: true, force: true })
        return { code: r.status, stdout: r.stdout, stderr: r.stderr, files }
      }
    }
  }
}

test('atributos errados param antes do contêiner', async () => {
  for (const [attrs, msg] of [
    [{ estilo: 'aquarela' }, /estilo desconhecido/],
    [{ explodir: 'tampa:0,0' }, /explodir: tampa:0,0/],
    [{ explodir: 'tampa:0,0,1;base' }, /explodir: base/],
    [{ chamadas: 'ABCD:tampa' }, /chamada: ABCD:tampa/],
    [{ chamadas: 'A' }, /chamada: A/],
    [{ cotas: 'diagonal' }, /cota desconhecida/],
    [{ arestas: 'todas' }, /arestas desconhecidas/]
  ]) {
    const chamadas = []
    await assert.rejects(renderers.vista.render(ctx(attrs, chamadas)), msg)
    assert.equal(chamadas.length, 0)
  }
})

test('explodida com chamadas e cor', { skip: !temOpenscad && 'sem openscad no PATH' }, async () => {
  const chamadas = []
  const r = await renderers.vista.render(ctx({ vista: 'iso', estilo: 'cor', explodir: 'tampa:0,0,25', chamadas: 'A:tampa,B:furo', cotas: 'comprimento' }, chamadas))
  assert.deepEqual(chamadas[0].slice(chamadas[0].indexOf('--vista')), [
    '--vista', 'iso', '--saida', '/out/vista.svg', '--estilo', 'cor', '--cotas', 'comprimento', '--explodir', 'tampa:0,0,25', '--chamadas', 'A:tampa,B:furo'
  ])
  assert.equal((r.svg.match(/class="vv-parte"/g) || []).length, 2)
  assert.match(r.svg, /class="vv-chamadas"/)
  assert.match(r.svg, /--vv-figura-cor-2/)
})

test('a vista simples segue igual: só o traço', { skip: !temOpenscad && 'sem openscad no PATH' }, async () => {
  const r = await renderers.vista.render(ctx({ vista: 'lado' }))
  assert.match(r.svg, /class="vv-contorno" fill="none"/)
  assert.doesNotMatch(r.svg, /vv-parte|vv-chamadas/)
})

test('alvo de chamada que o modelo não tem volta o erro do vv-scad', { skip: !temOpenscad && 'sem openscad no PATH' }, async () => {
  await assert.rejects(renderers.vista.render(ctx({ chamadas: 'A:gaveta' })), /gaveta não é parte nem âncora/)
})


test('arestas=ocultas passa ao vv-scad e sai tracejado', { skip: !temOpenscad && 'sem openscad no PATH' }, async () => {
  const chamadas = []
  const r = await renderers.vista.render(ctx({ vista: 'iso', arestas: 'ocultas' }, chamadas))
  assert.deepEqual(chamadas[0].slice(chamadas[0].indexOf('--vista')), ['--vista', 'iso', '--saida', '/out/vista.svg', '--arestas', 'ocultas'])
  assert.match(r.svg, /class="vv-arestas"/)
  assert.match(r.svg, /class="vv-ocultas"/)
})
