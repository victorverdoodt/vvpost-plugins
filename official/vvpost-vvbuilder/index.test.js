// O lado do processo da página: aoVivo junta estado e filas numa resposta só, e método desconhecido falha com código.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const plugin = require('./index.js')

function ctx(respostas, method = 'aoVivo') {
  const urls = []
  return {
    urls,
    method,
    http: {
      async send(req) {
        urls.push(req.url)
        const path = req.url.split('?')[0]
        const status = path in respostas ? 200 : 404
        const body = JSON.stringify(typeof respostas[path] === 'function' ? respostas[path](req.url) : respostas[path] ?? {})
        return { status, body, json: () => JSON.parse(body) }
      }
    }
  }
}

test('aoVivo: workers, agentes prontos, rodando e o que espera alguém', async () => {
  const c = ctx({
    '/api/state': { workers: [{ name: 'w1', online: true }], agents: [{ id: 'claude-code', label: 'Claude', installed: true, configured: false, note: 'sem chave' }], repos: ['demo'] },
    '/api/jobs/page': (url) => (url.includes('awaiting') ? { rows: [{ id: 5, status: 'awaiting_approval' }] } : { rows: [{ id: 7, status: 'running' }], counts: { running: 1 } })
  })
  const r = await plugin.pages.console.call(c)
  assert.deepEqual(r.workers, [{ name: 'w1', online: true }])
  assert.deepEqual(r.agentes, [{ id: 'claude-code', label: 'Claude', pronto: false, nota: 'sem chave' }])
  assert.deepEqual(r.rodando.map((j) => j.id), [7])
  assert.deepEqual(r.esperando.map((j) => j.id), [5])
  assert.ok(c.urls.some((u) => u.includes('status=awaiting_approval,awaiting_answer,awaiting_production')))
  assert.ok(c.urls.every((u) => u.startsWith('/api/')), 'só URLs relativas ao conector')
})

test('erro HTTP vira erro com código; método desconhecido também', async () => {
  await assert.rejects(plugin.pages.console.call(ctx({})), (e) => e.code === 'HTTP_404')
  await assert.rejects(plugin.pages.console.call(ctx({}, 'outro')), (e) => e.code === 'UNKNOWN_METHOD')
})

test('explorer: a esteira (esperam, rodando, últimas), projetos e conversas, com a rota de cada item', async () => {
  const c = ctx(
    {
      '/api/jobs/page': (url) =>
        url.includes('awaiting') ? { total: 1, rows: [{ id: 5, title: 'Paginação', status: 'awaiting_approval', repo: 'loja' }] }
        : url.includes('running') ? { total: 0, rows: [] }
        : { total: 1, rows: [{ id: 3, title: 'CSV', status: 'gates_failed', repo: 'loja' }] },
      '/api/projetos': [{ id: 2, objetivo: 'Checkout com Pix', status: 'ativo', feitos: 1, total: 4 }],
      '/api/conversas': [{ id: 9, titulo: 'Como o worker escolhe o agente?', repo: 'loja' }]
    },
    'explorer'
  )
  const { items } = await plugin.pages.console.call(c)
  const de = (id) => items.find((i) => i.id === id)
  assert.deepEqual(items.map((i) => i.id), ['esperam', 'rodando', 'terminadas', 'projetos', 'conversas', 'uso', 'achados'])
  assert.equal(de('esperam').badge, '1')
  assert.equal(de('esperam').tone, 'warning')
  assert.deepEqual(de('esperam').items[0], { id: 'job-5', label: '#5 Paginação', detail: 'aguarda aprovação · loja', tone: 'warning', route: 'execucoes/5' })
  assert.equal(de('rodando').tone, undefined)
  assert.equal(de('terminadas').items[0].tone, 'danger')
  assert.equal(de('projetos').items[0].route, 'projetos/2')
  assert.equal(de('conversas').items[0].route, 'conversa/9')
  assert.ok(c.urls.every((u) => u.startsWith('/api/')), 'só URLs relativas ao conector')
})
