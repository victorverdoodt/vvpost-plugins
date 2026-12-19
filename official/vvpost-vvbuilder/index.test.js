// O lado do processo da página: aoVivo junta estado e filas numa resposta só, e método desconhecido falha com código.
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const plugin = require('./index.js')
// Cada teste começa sem as leituras guardadas pelo anterior (o processo do plugin guarda por alguns segundos).
beforeEach(() => { plugin._esquecer(); plugin._validade(0) })

function ctx(respostas, method = 'aoVivo', params) {
  const urls = []
  const pedidos = []
  return {
    urls,
    pedidos,
    method,
    ...(params !== undefined && { params }),
    http: {
      async send(req) {
        urls.push(req.url)
        pedidos.push({ method: req.method, url: req.url, body: req.body ? (/^[[{]/.test(req.body) ? JSON.parse(req.body) : req.body) : undefined })
        const path = req.url.split('?')[0]
        const status = path in respostas ? 200 : 404
        const body = JSON.stringify(typeof respostas[path] === 'function' ? respostas[path](req.url, req) : respostas[path] ?? {})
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

const fila = {
  '/api/jobs/page': (url) =>
    url.includes('awaiting') ? { total: 1, rows: [{ id: 5, title: 'Paginação', status: 'awaiting_approval', repo: 'loja' }] }
    : url.includes('running') ? { total: 0, rows: [] }
    : { total: 2, rows: [{ id: 3, title: 'CSV', status: 'gates_failed', repo: 'loja' }, { id: 4, title: 'Filtro', status: 'delivered', repo: 'loja' }] },
  '/api/projetos': [{ id: 2, objetivo: 'Checkout com Pix', status: 'ativo', feitos: 1, total: 4 }],
  '/api/jobs/4': { job: { id: 4, status: 'delivered', result: { delivery: { vvpost: { branch: 'vvbuilder/job-4' } } } } }
}
const repo = { name: 'loja', branch: 'main', head: 'b'.repeat(40), defaultBranch: 'main', remote: 'https://github.com/x/loja.git', changes: 0 }

test('explorer: o repositório do workspace, a esteira com "Trazer para o projeto" nas entregas, projetos e uso', async () => {
  const c = ctx({ ...fila, '/api/repos/vvpost': { id: 1 }, '/api/repos/loja/vvpost': { head: 'a'.repeat(40) } }, 'explorer', { repo })
  const r = await plugin.pages.console.call(c)
  const de = (id) => r.items.find((i) => i.id === id)
  assert.deepEqual(r.items.map((i) => i.id), ['repo', 'esperam', 'rodando', 'terminadas', 'projetos', 'configurar'])
  assert.deepEqual(de('configurar').items.map((i) => i.route), ['esteira', 'etapas', 'uso'])
  assert.equal(de('repo').label, 'loja')
  assert.equal(de('repo').tone, 'warning')
  assert.deepEqual(r.sync, { url: '/api/repos/loja/vvpost', ref: 'main', since: 'a'.repeat(40) })
  assert.deepEqual(c.pedidos.find((p) => p.url === '/api/repos/vvpost').body, { name: 'loja', default_branch: 'main', remote: 'https://github.com/x/loja.git' })
  assert.deepEqual(de('esperam').items[0], { id: 'job-5', label: '#5 Paginação', detail: 'aguarda aprovação · loja', badge: 'aprovar', tone: 'warning', route: 'execucoes/5', action: { label: 'Revisar no painel Git', method: 'revisar', params: { job: 5 } } })
  assert.equal(de('terminadas').label, 'Terminadas')
  assert.equal(de('terminadas').items[0].tone, 'danger')
  // V8: o estado em texto no badge, não só na cor da bolinha.
  assert.deepEqual(de('terminadas').items.map((i) => i.badge), ['gate falhou', 'entregue'])
  assert.equal(de('projetos').items[0].badge, 'ativo')
  assert.deepEqual(de('terminadas').items[0].action, { label: 'Assumir no terminal', method: 'assumir', params: { job: 3 } })
  assert.deepEqual(de('terminadas').items[1].action, { label: 'Trazer para o projeto', method: 'trazer', params: { job: 4, branch: 'vvbuilder/job-4' } })
  assert.equal(de('projetos').items[0].route, 'projetos/2')
  assert.ok(c.urls.every((u) => u.startsWith('/api/')), 'só URLs relativas ao conector')
})

test('explorer: repositório em dia não pede sync; sem Git no workspace, o nó pede o setup', async () => {
  const emDia = await plugin.pages.console.call(ctx({ ...fila, '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: repo.head } }, 'explorer', { repo }))
  assert.equal(emDia.sync, undefined)
  assert.equal(emDia.items[0].tone, 'success')
  const semGit = await plugin.pages.console.call(ctx(fila, 'explorer', {}))
  assert.deepEqual([semGit.items[0].id, semGit.items[0].label, semGit.items[0].route], ['repo', 'Workspace sem Git', 'inicio'])
  assert.match(semGit.items[0].detail, /Inicializar repositório/)
})

test('explorer: a principal que o VVBuilder juntou vira "Trazer para o projeto", sem mandar o workspace por cima', async () => {
  const outro = 'c'.repeat(40)
  const projetos = [{ id: 2, repo: 'loja', objetivo: 'Checkout com Pix', status: 'executando', feitos: 1, total: 4 }, { id: 3, repo: 'outro', objetivo: 'x', status: 'concluido', feitos: 1, total: 1 }]
  const c = ctx({ ...fila, '/api/projetos': projetos, '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: outro, origem: 'vvbuilder', default_branch: 'main' } }, 'explorer', { repo })
  const r = await plugin.pages.console.call(c)
  // Regressão (teste do zero, 14/12): o workspace que já trouxe a principal e commitou por cima ficava preso em "traga",
  // sem mandar os commits. O app manda só se a principal do VVBuilder está na história local (onlyNew); senão, nada.
  assert.deepEqual(r.sync, { url: '/api/repos/loja/vvpost', ref: 'main', since: outro, onlyNew: true })
  const ws = r.items[0]
  assert.equal(ws.badge, 'trazer')
  assert.deepEqual(ws.items[0].action, { label: 'Trazer para o projeto', method: 'trazerPrincipal', params: { nome: 'loja' } })
  // Regressão (teste do zero até a entrega, 14/12): o nó do repositório tem o selo "trazer" e só abria o Início, que já
  // estava aberto: o clique nele parecia não fazer nada. Agora ele traz a principal, como o item de dentro.
  assert.deepEqual(ws.action, ws.items[0].action)
  assert.equal(ws.route, undefined)
  // Os projetos deste repositório ficam debaixo dele; o pedido novo também.
  assert.deepEqual(ws.items.map((i) => i.id), ['principal', 'projeto-2', 'pedir'])
  const t = await plugin.pages.console.call(ctx({}, 'trazerPrincipal', { nome: 'loja', repo: { name: 'outro', head: 'abc' } }))
  assert.deepEqual(t.receive, { url: '/api/repos/loja/vvpost/principal', branch: 'vvbuilder/principal', merge: true })
})

test('explorer: Git sem commit cadastra vazio, e o VVBuilder começa a principal', async () => {
  const semCommit = { ...repo, head: null, defaultBranch: null, branch: 'main' }
  const c = ctx({ ...fila, '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: 'd'.repeat(40), origem: 'vvbuilder' } }, 'explorer', { repo: semCommit })
  const r = await plugin.pages.console.call(c)
  assert.equal(c.pedidos.find((p) => p.url === '/api/repos/vvpost').body.vazio, true)
  assert.equal(r.sync, undefined)
  assert.equal(r.items[0].items[0].route, 'inicio')
})

test('explorer: com outra branch aberta, manda a principal que o orquestrador já tem cadastrada', async () => {
  const outra = { ...repo, branch: 'feature/x', defaultBranch: 'feature/x' }
  const r = await plugin.pages.console.call(ctx({ ...fila, '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: repo.head, default_branch: 'main' } }, 'explorer', { repo: outra }))
  assert.deepEqual(r.sync, { url: '/api/repos/loja/vvpost', ref: 'main', since: repo.head })
})

test('trazer: pede ao app a branch do job', async () => {
  const r = await plugin.pages.console.call(ctx({}, 'trazer', { job: 4, branch: 'vvbuilder/job-4' }))
  assert.deepEqual(r.receive, { url: '/api/jobs/4/vvpost?completo=1', branch: 'vvbuilder/job-4', merge: true })
})

test('chat.threads: o que espera você primeiro, depois o que roda e as conversas abertas', async () => {
  const c = ctx({
    '/api/jobs/page': (url) => (url.includes('awaiting') ? { rows: [{ id: 5, title: 'Paginação', status: 'awaiting_approval', repo: 'loja' }] } : { rows: [{ id: 7, title: 'Webhook', status: 'running', repo: 'loja', current_step: 'code-1' }] }),
    '/api/conversas': [{ id: 9, titulo: 'Como escolhe o agente?', status: 'conversa', repo: 'loja' }, { id: 8, titulo: 'velha', status: 'done' }]
  }, 'chat.threads')
  const { threads } = await plugin.pages.console.call(c)
  assert.deepEqual(threads.map((t) => t.id), ['job:5', 'job:7', 'conversa:9'])
  assert.equal(threads[0].waiting, true)
  assert.equal(threads[1].waiting, undefined)
})

test('chat.threads: execução rodando com pergunta aberta para você vai para o grupo que espera', async () => {
  const c = ctx({
    '/api/jobs/page': (url) => (url.includes('awaiting') ? { rows: [] } : { rows: [{ id: 7, title: 'Webhook', status: 'running', repo: 'loja', current_step: 'gates' }, { id: 8, title: 'Outro', status: 'running', repo: 'loja' }] }),
    '/api/jobs/7/canal': [{ id: 41, de: 'gates', para: 'pessoa', tipo: 'pergunta', estado: 'aberta', texto: 'faltam `API_TOKEN`' }],
    '/api/jobs/8/canal': [{ id: 42, de: 'revisor', para: 'fixer', tipo: 'achado', estado: 'aberta', texto: 'x' }],
    '/api/conversas': []
  }, 'chat.threads')
  const { threads } = await plugin.pages.console.call(c)
  assert.deepEqual(threads.map((t) => [t.id, !!t.waiting]), [['job:7', true], ['job:8', false]])
  assert.equal(threads[0].badge, 'responder')
})

test('chat.thread: o canal da execução, com a pergunta aberta, a citação e as ações de aprovação', async () => {
  const c = ctx({
    '/api/jobs/5': { job: { id: 5, title: 'Paginação', status: 'awaiting_approval', repo: 'loja' } },
    '/api/jobs/5/canal': [
      { id: 1, de: 'fixer', para: 'revisor', tipo: 'pergunta', texto: 'O 409 repete?', passo: 'fix-1', criado_em: '2026-12-09T01:00:00Z', anexos: [] },
      { id: 2, de: 'pessoa:vvpost', para: 'fixer', tipo: 'texto', texto: 'Não repete.', responde_a: 1, criado_em: '2026-12-09T01:01:00Z', anexos: [{ nome: 'log.txt', bytes: 10, sha256: 'x' }] },
      { id: 3, de: 'revisor', para: 'todos', tipo: 'pergunta', texto: 'E o 429?', criado_em: '2026-12-09T01:02:00Z', anexos: [] }
    ]
  }, 'chat.thread', { id: 'job:5' })
  const v = await plugin.pages.console.call(c)
  assert.equal(v.route, 'execucoes/5')
  assert.equal(v.messages[0].open, undefined, 'a pergunta respondida não fica aberta')
  assert.equal(v.messages[1].me, true)
  assert.equal(v.messages[1].quote, 'Fixer: O 409 repete?')
  assert.deepEqual(v.messages[1].attachments, [{ name: 'log.txt', size: 10 }])
  assert.equal(v.messages[2].open, true)
  assert.deepEqual(v.actions.map((a) => a.id), ['aprovar', 'pedir-mudanca', 'recusar', 'assumir'])
  assert.equal(v.compose.to[0].value, 'todos')
})

test('chat.send e chat.action: canal com resposta, resposta ao Planner e pedir mudança com o comentário', async () => {
  const c = ctx({ '/api/jobs/5/canal': {}, '/api/jobs/5/answer': {}, '/api/jobs/5/decision': {} }, 'chat.send', { id: 'job:5', text: 'Não repete.', to: 'fixer', replyTo: '3' })
  await plugin.pages.console.call(c)
  assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/jobs/5/canal', body: { texto: 'Não repete.', para: 'fixer', por: 'vvpost', responde_a: 3 } })
  const p = ctx({ '/api/jobs/5/answer': {} }, 'chat.send', { id: 'job:5', text: 'Use cursor.', replyTo: 'pergunta-planner' })
  await plugin.pages.console.call(p)
  assert.deepEqual(p.pedidos[0].body, { answer: 'Use cursor.', by: 'vvpost' })
  const m = ctx({ '/api/jobs/5/decision': {} }, 'chat.action', { id: 'job:5', action: 'pedir-mudanca', text: 'Falta o teste.' })
  await plugin.pages.console.call(m)
  assert.deepEqual(m.pedidos[0].body, { by: 'vvpost', note: 'Falta o teste.', approved: false, changes: true })
  await assert.rejects(plugin.pages.console.call(ctx({}, 'chat.action', { id: 'job:5', action: 'pedir-mudanca' })), /comentário/)
})

test('docs: regras e aprendizados de cada repositório, o do workspace primeiro', async () => {
  const c = ctx({
    '/api/repos': [{ name: 'api' }, { name: 'loja' }],
    '/api/repos/loja/memory': { entries: [{ kind: 'convencao', text: 'Datas em UTC', count: 1 }, { kind: 'gate', text: 'lint quebra', count: 3, valid_to: null }, { kind: 'revisor', text: 'velha', valid_to: '2026-01-01' }] },
    '/api/repos/api/memory': { entries: [] },
    '/api/repos/loja/codigo': { indices: [{ commit: 'c'.repeat(40), status: 'pronto', arquivos: 10, trechos: 50 }] },
    '/api/repos/api/codigo': { indices: [] }
  }, 'docs', { repo })
  const { pages } = await plugin.pages.console.call(c)
  assert.deepEqual(pages.map((p) => p.id), ['regras:loja', 'codigo:loja', 'regras:api'])
  assert.match(pages[0].markdown, /## Convenções da equipe\n\n- Datas em UTC/)
  assert.match(pages[0].markdown, /lint quebra _\(visto 3 vezes\)_/)
  assert.doesNotMatch(pages[0].markdown, /velha/)
  assert.match(pages[2].markdown, /Nada registrado/)
})

test('docs: a página Agentes e login mostra o comando para entrar e o aviso de risco, sem token nenhum', async () => {
  const c = ctx({
    '/api/repos': [],
    '/api/state': { agents: [
      { id: 'claude-code', label: 'Claude Code', installed: true, configured: true, login_cli: true, entrar: 'claude, e depois /login', keys: [] },
      { id: 'gemini', label: 'Gemini CLI', installed: true, configured: true, login_cli: true, pasta: false, entrar: 'gemini', risco: 'O Google suspende contas' },
      { id: 'opencode', label: 'OpenCode', installed: true, configured: true, keys: ['DEEPSEEK_API_KEY'] },
      { id: 'auto', label: 'Automático', installed: true, configured: true }
    ] }
  }, 'docs', {})
  const { pages } = await plugin.pages.console.call(c)
  assert.equal(pages[0].id, 'agentes')
  assert.match(pages[0].markdown, /\| Claude Code \| pronta \| login da CLI .* \| `claude, e depois \/login` \|/)
  assert.match(pages[0].markdown, /\| Gemini CLI \| falta entrar \|/)
  assert.match(pages[0].markdown, /\| OpenCode \| pronta \| chave \|/)
  assert.match(pages[0].markdown, /> \*\*Gemini CLI:\*\* O Google suspende contas/)
  assert.doesNotMatch(pages[0].markdown, /Automático/)
})

test('menu: abre a execução com o contexto do item e manda os commits que faltam', async () => {
  const c = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: null }, '/api/jobs': { id: 12 } }, 'menu', { repo, target: { kind: 'endpoint', name: 'Listar pedidos', connectorId: 'api', endpointId: 'listar' } })
  const r = await plugin.pages.console.call(c)
  const job = c.pedidos.find((p) => p.url === '/api/jobs')
  assert.equal(job.body.repo, 'loja')
  assert.equal(job.body.title, 'Endpoint Listar pedidos')
  assert.match(job.body.issue, /`listar` do conector `api`/)
  assert.match(r.message, /#12/)
  assert.deepEqual(r.sync, { url: '/api/repos/loja/vvpost', ref: 'main' })
})

test('status: o que espera você vem antes do resto', async () => {
  const r = await plugin.pages.console.call(ctx({ '/api/state': { workers: [{ online: true }] }, '/api/jobs/page': (url) => (url.includes('awaiting') ? { total: 2, rows: [] } : { total: 1, rows: [] }) }, 'status'))
  assert.deepEqual([r.text, r.tone], ['VVBuilder: 2 esperam você', 'warning'])
  const livre = await plugin.pages.console.call(ctx({ '/api/state': { workers: [{ online: true }] }, '/api/jobs/page': { total: 0, rows: [] } }, 'status'))
  assert.equal(livre.text, 'VVBuilder: livre')
})

// Histórico (contributes.pages[].history): os gates do contrato viram execuções do VVBuilder, e a história do endpoint.
const relatorio = { version: 1, startedAt: 1_765_000_000_000, durationMs: 900, environments: ['local'], scenarios: [{ connectorId: 'loja', results: [], totals: { passed: 1, failed: 0, error: 0 } }], flows: [], canceled: false }
const rodada = (iteration, extra = {}) => ({
  iteration,
  change: { key: iteration ? 'fix-' + iteration : 'code', status: 'done' },
  gates: { key: 'gates-' + iteration, status: 'done', started: '2026-12-09T02:00:00Z', finished: '2026-12-09T02:01:00Z', result: { ok: true, gates: { contract_run: { ok: true, report: relatorio } } }, ...extra }
})

test('history.runs: uma execução por rodada de gates com o contrato, com o job e o chat, sem o que o Histórico já tem', async () => {
  const agora = new Date().toISOString()
  const c = ctx(
    {
      '/api/jobs/page': { rows: [{ id: 12, title: 'Paginação', status: 'delivered', repo: 'loja', updated_at: agora }, { id: 9, title: 'Antigo', status: 'done', repo: 'loja', updated_at: '2026-01-01T00:00:00Z' }, { id: 8, title: 'Sem contrato', status: 'running', repo: 'loja' }] },
      '/api/jobs/12/rounds': [rodada(0), rodada(1), rodada(2, { status: 'running', result: null })],
      '/api/jobs/9/rounds': [rodada(0)],
      '/api/jobs/8/rounds': [{ iteration: 0, gates: { status: 'done', result: { ok: false, gates: { build: { ok: false } } } } }]
    },
    'history.runs',
    { known: ['12:0', '9:0'] }
  )
  const r = await plugin.pages.console.call(c)
  assert.deepEqual(r.runs.map((x) => x.id), ['12:1'])
  assert.deepEqual(r.runs[0].ref, { label: 'execução #12 (rodada 2)', detail: 'Paginação · loja', chat: 'job:12', route: 'execucoes/12' })
  assert.equal(r.runs[0].at, Date.parse('2026-12-09T02:01:00Z'))
  assert.equal(r.runs[0].report.startedAt, relatorio.startedAt)
  assert.equal(r.runs[0].report.version, 1)
  // O job terminado há tempo e já conhecido não é relido; o que roda é.
  assert.ok(!c.urls.includes('/api/jobs/9/rounds'))
  assert.ok(c.urls.includes('/api/jobs/8/rounds'))
  assert.ok(c.urls[0].includes('status=running,paused,awaiting_approval'))
})

test('history.runs: o relatório do runner sem startedAt nem flows é completado', async () => {
  const semData = { scenarios: [{ connectorId: 'loja', results: [], totals: { passed: 0, failed: 1, error: 0 } }] }
  const c = ctx({ '/api/jobs/page': { rows: [{ id: 3, title: 'X', status: 'gates_failed' }] }, '/api/jobs/3/rounds': [{ iteration: 0, gates: { status: 'done', started: '2026-12-09T01:00:00Z', finished: '2026-12-09T01:02:00Z', result: { ok: false, gates: { contract_run: { ok: false, report: semData } } } } }] }, 'history.runs', { known: [] })
  const [run] = (await plugin.pages.console.call(c)).runs
  assert.equal(run.report.startedAt, Date.parse('2026-12-09T01:00:00Z'))
  assert.deepEqual(run.report.flows, [])
  assert.equal(run.ref.label, 'execução #3')
})

test('history.endpoint: as pedidas no endpoint e as que rodaram os cenários dele, com o estado de agora', async () => {
  const c = ctx(
    {
      '/api/jobs/page': (url) => (url.includes('q=Listar%20pedidos') ? { rows: [{ id: 20, title: 'Endpoint Listar pedidos', status: 'awaiting_approval', repo: 'loja', updated_at: '2026-12-09T03:00:00Z' }] } : { rows: [] }),
      '/api/jobs/12': { job: { id: 12, title: 'Paginação', status: 'delivered', repo: 'loja' } },
      '/api/jobs/20': { job: { id: 20 } }
    },
    'history.endpoint',
    { target: { connectorId: 'loja', endpointId: 'pedidos', name: 'Listar pedidos', method: 'GET', path: '/pedidos' }, refs: ['12:0', '12:1', '20:0', 'lixo'] }
  )
  const { items } = await plugin.pages.console.call(c)
  assert.deepEqual(items.map((i) => [i.id, i.state, i.tone, i.chat]), [['job-20', 'aguarda aprovação', 'warning', 'job:20'], ['job-12', 'entregue', 'success', 'job:12']])
  assert.match(items[0].detail, /pedida neste endpoint e rodou/)
  assert.match(items[1].detail, /^rodou os cenários do endpoint/)
  assert.ok(c.urls.some((u) => u.includes('q=pedidos')))
  assert.ok(!c.urls.includes('/api/jobs/20'), 'o job achado na busca não é lido de novo')
})

test('assumir: o orquestrador marca o job e a resposta traz a linha do terminal', async () => {
  const comando = 'curl -fsS http://localhost:8090/api/assumir.py | python3 - 3 --url http://localhost:8090 --por VVPost'
  const c = ctx({ '/api/jobs/3/assumir': { comando } }, 'assumir', { job: 3 })
  const r = await plugin.pages.console.call(c)
  assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/jobs/3/assumir', body: { por: 'VVPost' } })
  // A linha vai num bloco com Copiar (copy), e o balão abre na conversa da execução, onde ela também fica.
  assert.deepEqual(r.copy, { label: 'Cole no terminal, na pasta do repositório', text: comando })
  assert.equal(r.chat, 'job:3')
  assert.equal(r.message, 'A execução #3 está com você.')
})

test('chat.thread: job com alguém no terminal só mostra quem está com ele e o Soltar', async () => {
  const c = ctx({
    '/api/jobs/5': { job: { id: 5, title: 'Paginação', status: 'awaiting_approval', repo: 'loja', result: { assumido: { por: 'VVPost', desde: '2026-12-09T01:00:00-03:00' } } } },
    '/api/jobs/5/canal': [],
    '/api/jobs/5/assumir': { comando: 'curl -fsS http://localhost:8090/api/assumir.py | python3 - 5 --url http://localhost:8090 --por VVPost' }
  }, 'chat.thread', { id: 'job:5' })
  const v = await plugin.pages.console.call(c)
  assert.deepEqual(v.actions.map((a) => a.id), ['soltar'])
  assert.ok(v.messages.at(-1).text.startsWith('Com VVPost no terminal'))
  // V2: a linha do terminal fica na mensagem fixa da conversa (pedida ao orquestrador quando não está guardada).
  assert.ok(v.messages.at(-1).text.includes('curl -fsS http://localhost:8090/api/assumir.py | python3 - 5'))
  assert.equal(v.compose, undefined)
  const s = ctx({ '/api/jobs/5/assumir': { ok: true } }, 'chat.action', { id: 'job:5', action: 'soltar' })
  assert.equal((await plugin.pages.console.call(s)).message, 'A execução #5 foi solta e ficou como estava.')
  assert.equal(s.pedidos[0].method, 'DELETE')
})

const aguardando = (extra = {}) => ({
  job: { id: 5, title: 'Paginação', status: 'awaiting_approval', repo: 'loja', score: 92, result: { previa_vvpost: { head: 'c'.repeat(40), base: 'main', bytes: 10 } }, ...extra }
})

test('revisar: abre a prévia do job no painel Git com as decisões; sem prévia, erro claro', async () => {
  const r = await plugin.pages.console.call(ctx({ '/api/jobs/5': aguardando() }, 'revisar', { job: 5 }))
  assert.deepEqual(r.review, {
    url: '/api/jobs/5/vvpost/previa',
    title: '#5 Paginação',
    detail: 'aguarda aprovação · score 92 · loja',
    base: 'main',
    key: '5',
    actions: [
      { id: 'aprovar', label: 'Aprovar', primary: true, text: 'optional' },
      { id: 'pedir-mudanca', label: 'Pedir mudança', text: 'required' },
      { id: 'recusar', label: 'Recusar', text: 'optional', confirm: 'Clique de novo para recusar' }
    ],
    notes: true
  })
  await assert.rejects(plugin.pages.console.call(ctx({ '/api/jobs/5': aguardando({ result: {} }) }, 'revisar', { job: 5 })), (e) => e.code === 'NO_PREVIEW')
})

test('chat: com prévia, "Revisar no painel Git" vem primeiro e a ação abre a revisão', async () => {
  const respostas = { '/api/jobs/5': aguardando(), '/api/jobs/5/canal': [] }
  const v = await plugin.pages.console.call(ctx(respostas, 'chat.thread', { id: 'job:5' }))
  assert.deepEqual(v.actions.map((a) => [a.id, !!a.primary]), [['revisar', true], ['aprovar', false], ['pedir-mudanca', false], ['recusar', false], ['assumir', false]])
  const r = await plugin.pages.console.call(ctx(respostas, 'chat.action', { id: 'job:5', action: 'revisar' }))
  assert.equal(r.review.key, '5')
  const sem = await plugin.pages.console.call(ctx({ '/api/jobs/5': aguardando({ result: {} }), '/api/jobs/5/canal': [] }, 'chat.thread', { id: 'job:5' }))
  assert.deepEqual(sem.actions.map((a) => [a.id, !!a.primary]), [['aprovar', true], ['pedir-mudanca', false], ['recusar', false], ['assumir', false]])
})

test('review.action: decide a prévia lida, com o comentário; prévia trocada ou job que andou é recusado', async () => {
  const head = 'c'.repeat(40)
  const decidir = (params, extra) => {
    const c = ctx({ '/api/jobs/5': aguardando(extra), '/api/jobs/5/decision': {} }, 'review.action', { key: '5', head, base: 'main', ...params })
    return plugin.pages.console.call(c).then((r) => ({ r, corpo: (c.pedidos.find((p) => p.method === 'POST') || {}).body }))
  }
  const ok = await decidir({ action: 'aprovar', text: 'li o diff' })
  assert.deepEqual(ok.corpo, { by: 'vvpost', note: 'li o diff', approved: true })
  assert.match(ok.r.message, /aprovada depois do diff/)
  assert.deepEqual((await decidir({ action: 'pedir-mudanca', text: 'falta o teste' })).corpo, { by: 'vvpost', note: 'falta o teste', approved: false, changes: true })
  assert.deepEqual((await decidir({ action: 'recusar' })).corpo, { by: 'vvpost', note: '', approved: false })
  await assert.rejects(decidir({ action: 'pedir-mudanca' }), (e) => e.code === 'BAD_PARAMS')
  // Notas na linha do diff: bastam para pedir mudança e vão presas à linha; em aprovar ficam no texto da decisão.
  const notes = [
    { path: 'src/a.js', line: 12, side: 'head', text: 'trate o 404', excerpt: 'return null' },
    { path: 'src/b.js', line: 3, side: 'base', text: 'por que saiu?' },
    { path: 'src/c.js', line: 0, text: 'linha inválida' }
  ]
  const comNotas = await decidir({ action: 'pedir-mudanca', notes })
  assert.deepEqual(comNotas.corpo, {
    by: 'vvpost', note: '', approved: false, changes: true,
    notas: [
      { arquivo: 'src/a.js', linha: 12, lado: 'proposta', texto: 'trate o 404', trecho: 'return null' },
      { arquivo: 'src/b.js', linha: 3, lado: 'base', texto: 'por que saiu?', trecho: '' }
    ]
  })
  assert.match(comNotas.r.message, /2 nota\(s\) no diff/)
  assert.deepEqual((await decidir({ action: 'aprovar', text: 'ok', notes: notes.slice(0, 1) })).corpo,
    { by: 'vvpost', note: 'ok\n\nNotas no diff:\n- src/a.js:12: trate o 404', approved: true })
  await assert.rejects(decidir({ action: 'aprovar', head: 'd'.repeat(40) }), (e) => e.code === 'STALE')
  await assert.rejects(decidir({ action: 'aprovar' }, { status: 'running' }), (e) => e.code === 'STALE')
})

// V1: entrega e falha não chegam em silêncio. A primeira leitura marca o que já tinha terminado; o que termina depois
// espera você (notificação e contagem) e vai para a barra de status até a conversa ser aberta.
const agoraIso = () => new Date().toISOString()
const esteira = (terminadas) => ({
  '/api/state': { workers: [{ online: true }] },
  '/api/jobs/page': (url) => (url.includes('delivered') ? { total: terminadas().length, rows: terminadas() } : { total: 0, rows: [] }),
  '/api/conversas': []
})

test('chat.threads e status: o resultado que chegou depois de abrir espera você até a conversa ser aberta', async () => {
  plugin.esquecerVistas()
  let lista = [{ id: 2, title: 'Velha', status: 'delivered', repo: 'loja', updated_at: agoraIso() }]
  const respostas = esteira(() => lista)
  const primeira = await plugin.pages.console.call(ctx(respostas, 'chat.threads'))
  assert.deepEqual(primeira.threads.map((t) => [t.id, !!t.waiting]), [['job:2', false]])
  assert.equal((await plugin.pages.console.call(ctx(respostas, 'status'))).text, 'VVBuilder: livre')

  lista = [
    { id: 4, title: 'CSV', status: 'gates_failed', repo: 'loja', updated_at: agoraIso() },
    { id: 3, title: 'Filtro', status: 'delivered', repo: 'loja', updated_at: agoraIso() },
    { id: 1, title: 'Cancelei', status: 'cancelled', repo: 'loja', updated_at: agoraIso() },
    { id: 0, title: 'Antiga', status: 'failed', repo: 'loja', updated_at: new Date(Date.now() - 7 * 3600_000).toISOString() },
    ...lista
  ]
  const { threads } = await plugin.pages.console.call(ctx(respostas, 'chat.threads'))
  assert.deepEqual(threads.map((t) => [t.id, !!t.waiting]), [['job:4', true], ['job:3', true], ['job:1', false], ['job:2', false]])
  assert.deepEqual([threads[0].badge, threads[0].tone], ['gate falhou', 'danger'])
  assert.deepEqual([threads[1].badge, threads[1].tone], ['entregue', 'success'])
  const st = await plugin.pages.console.call(ctx(respostas, 'status'))
  assert.deepEqual([st.text, st.tone], ['VVBuilder: 1 falhou · 1 entregue', 'danger'])

  // Abrir a conversa é ver o resultado.
  await plugin.pages.console.call(ctx({ '/api/jobs/4': { job: lista[0] }, '/api/jobs/4/canal': [] }, 'chat.thread', { id: 'job:4' }))
  const depois = await plugin.pages.console.call(ctx(respostas, 'chat.threads'))
  assert.deepEqual(depois.threads.filter((t) => t.waiting).map((t) => t.id), ['job:3'])
  assert.deepEqual((await plugin.pages.console.call(ctx(respostas, 'status'))).text, 'VVBuilder: 1 entregue')
})

test('status: com quem espera e resultados, cabe nos 48 caracteres da barra', async () => {
  plugin.esquecerVistas()
  let lista = []
  const respostas = {
    '/api/state': { workers: [{ online: true }] },
    '/api/jobs/page': (url) => (url.includes('delivered') ? { rows: lista } : url.includes('awaiting') ? { total: 12, rows: [] } : { total: 0, rows: [] })
  }
  await plugin.pages.console.call(ctx(respostas, 'status'))
  lista = [10, 11, 12].map((id) => ({ id, status: 'failed', updated_at: agoraIso() })).concat([13, 14].map((id) => ({ id, status: 'delivered', updated_at: agoraIso() })))
  const r = await plugin.pages.console.call(ctx(respostas, 'status'))
  assert.equal(r.text, 'VVBuilder: 12 esperam · 3 falharam · 2 entregues')
  assert.ok(r.text.length <= 48)
  assert.equal(r.tone, 'danger')
})

// V7: o erro do orquestrador chega em texto claro, sem método nem caminho.
function ctxErro(status, detail) {
  return {
    method: 'chat.action',
    params: { id: 'job:12', action: 'aprovar' },
    http: { async send() { const body = detail === undefined ? '' : JSON.stringify({ detail }); return { status, body, json: () => JSON.parse(body) } } }
  }
}

test('erros HTTP: a frase do orquestrador ou a explicação pelo status, nunca "POST /api/...: HTTP 409"', async () => {
  const msg = async (status, detail) => {
    try {
      await plugin.pages.console.call(ctxErro(status, detail))
    } catch (e) {
      assert.equal(e.code, 'HTTP_' + status)
      assert.doesNotMatch(e.message, /\/api\/|POST|GET/)
      return e.message
    }
    assert.fail('devia falhar')
  }
  assert.equal(await msg(409, 'O job não está aguardando aprovação.'), 'O job não está aguardando aprovação.')
  assert.equal(await msg(409, 'Conflict'), 'A execução mudou de estado enquanto isso: recarregue e tente de novo.')
  assert.equal(await msg(409), 'A execução mudou de estado enquanto isso: recarregue e tente de novo.')
  assert.match(await msg(404, 'Not Found'), /não achou/)
  assert.match(await msg(401), /credencial/)
  assert.equal(await msg(422, [{ msg: 'campo obrigatório', loc: ['body', 'note'] }]), 'O orquestrador não aceitou os dados do pedido. campo obrigatório')
  assert.match(await msg(502), /falhou \(HTTP 502\)/)
})

test('assumir: a resposta e a conversa dizem execução, e sem a linha do orquestrador há uma saída', async () => {
  const r = await plugin.pages.console.call(ctx({ '/api/jobs/7/assumir': { comando: null } }, 'assumir', { job: 7 }))
  assert.match(r.message, /^A execução #7 está com você\. O orquestrador não devolveu a linha/)
})

// ---- Frente D da auditoria: preparo (V4), tom de rodando (V8) e etapas (V9) ----------------------------------------

test('chat.threads: o preparo vem do /api/state, com o que fazer em cada passo que falta', async () => {
  const pronto = { workers: [{ online: true }], agents: [{ id: 'claude-code', installed: true, configured: true }] }
  const r = await plugin.pages.console.call(ctx({ ...fila, '/api/state': pronto, '/api/conversas': [] }, 'chat.threads'))
  assert.deepEqual(r.setup.map((s) => [s.id, s.done]), [['vvbuilder', true], ['agente', true]])
  assert.ok(r.threads.length > 0)
  const falta = await plugin.pages.console.call(ctx({ ...fila, '/api/state': { workers: [{ online: false }], agents: [{ id: 'auto', installed: true, configured: true }, { id: 'codex', installed: true, configured: false }] } }, 'chat.threads'))
  const de = (id) => falta.setup.find((s) => s.id === id)
  assert.equal(de('vvbuilder').done, false)
  assert.deepEqual(de('vvbuilder').action, { label: 'Abrir a Instalação', route: 'instalacao' })
  assert.equal(de('agente').done, false)
  assert.match(de('agente').detail, /pelo chat \(relay\) ou com uma CLI/)
  assert.deepEqual(de('agente').action, { label: 'Escolher os agentes', route: 'instalacao' })
})

test('chat.threads: orquestrador fora vira só o preparo; erro HTTP de quem respondeu segue com as conversas', async () => {
  const fora = { method: 'chat.threads', http: { async send() { throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'NETWORK' }) } } }
  const r = await plugin.pages.console.call(fora)
  assert.deepEqual(r.threads, [])
  assert.equal(r.setup[0].id, 'vvbuilder')
  assert.equal(r.setup[0].done, false)
  assert.match(r.setup[0].detail, /ECONNREFUSED/)
  assert.deepEqual(r.setup[0].action, { label: 'Abrir a Instalação', route: 'instalacao' })
  const semState = await plugin.pages.console.call(ctx({ ...fila }, 'chat.threads'))
  assert.equal(semState.setup, undefined)
  assert.ok(semState.threads.length > 0)
})

test('preparo: o Início da página lê a mesma lista do balão, sempre com o passo do Git do projeto escolhido', async () => {
  const pronto = { workers: [{ online: true }], agents: [{ id: 'acp-relay', installed: true }] }
  const projects = { open: 'web', shared: { state: {} }, projects: [{ id: 'web', name: 'Web', mode: 'proprio', state: { repo: true, name: 'web', head: 'abc', branch: 'main' } }, { id: 'api', name: 'API', mode: 'proprio', state: {} }] }
  const r = await plugin.pages.console.call(ctx({ '/api/state': pronto }, 'preparo', { projects }))
  assert.deepEqual(r.passos.map((p) => [p.id, p.done]), [['vvbuilder', true], ['agente', true], ['repositorio', true]])
  assert.equal(r.estado.workers.length, 1)
  // O projeto escolhido sem Git: o passo falta, com o botão que leva ao Git.
  const semGit = await plugin.pages.console.call(ctx({ '/api/state': pronto }, 'preparo', { projects, projeto: 'api' }))
  const git = semGit.passos.find((p) => p.id === 'repositorio')
  assert.equal(git.done, false)
  assert.equal(git.label, 'Projeto API num repositório Git')
  // Com o VVBuilder fora do ar, os passos dizem isso em vez de subir o erro (a página mostra o Subir).
  const fora = await plugin.pages.console.call({ method: 'preparo', params: { projects }, http: { async send() { throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'NETWORK' }) } } })
  assert.equal(fora.estado, null)
  assert.deepEqual(fora.passos.map((p) => [p.id, p.done]), [['vvbuilder', false], ['agente', false], ['repositorio', true]])
})

test('console: quatro seções no topo, com as telas de cada uma; as rotas do Explorador continuam valendo', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('// navegacao:início'), html.indexOf('// navegacao:fim'))
  const nav = new Function(`${trecho}; return { SECOES, grupoDe, telasDo, primeiraDo }`)()
  assert.deepEqual(Object.keys(nav.SECOES), ['inicio', 'execucoes', 'configurar', 'uso'])
  // Toda tela da página está numa seção (as rotas do Explorador abrem por elas).
  const telas = html.slice(html.indexOf('const TELAS = {'), html.indexOf('}', html.indexOf('const TELAS = {')))
  for (const t of ['execucoes', 'aovivo', 'projetos', 'uso', 'achados', 'instalacao', 'etapas', 'inicio', 'esteira', 'contas']) {
    assert.ok(telas.includes(t), t)
    assert.notEqual(nav.grupoDe(t) === 'inicio' && t !== 'inicio', true, t + ' cai numa seção')
  }
  assert.equal(nav.grupoDe('instalacao'), 'configurar')
  assert.equal(nav.grupoDe('aovivo'), 'execucoes')
  // Sem contêineres pelo VVPost, a Configurar abre nas contas e não mostra a Instalação.
  assert.equal(nav.primeiraDo('configurar', true), 'instalacao')
  assert.equal(nav.primeiraDo('configurar', false), 'contas')
  assert.ok(!nav.telasDo('configurar', false).some(([t]) => t === 'instalacao'))
  // Os botões do topo são as seções, e não as dez telas de antes.
  const topo = html.slice(html.indexOf('<header>'), html.indexOf('</header>'))
  assert.equal((topo.match(/data-grupo=/g) || []).length, 4)
  assert.doesNotMatch(topo, /data-tab=/)
})

test('tom: rodando tem o próprio (running), diferente do entregue', async () => {
  const c = ctx({
    '/api/state': { workers: [], agents: [] },
    '/api/jobs/page': (url) => (url.includes('running') ? { total: 1, rows: [{ id: 8, title: 'Busca', status: 'running', repo: 'loja' }] } : { total: 0, rows: [] }),
    '/api/jobs/8/canal': [],
    '/api/conversas': []
  }, 'chat.threads')
  const r = await plugin.pages.console.call(c)
  assert.equal(r.threads.find((t) => t.id === 'job:8').tone, 'running')
  const s = await plugin.pages.console.call(ctx({ '/api/state': { workers: [{ online: true }] }, '/api/jobs/page': (url) => (url.includes('running') ? { total: 2, rows: [] } : { total: 0, rows: [] }) }, 'status'))
  assert.equal(s.tone, 'running')
})

test('chat.thread: as etapas da esteira, a atual com o início da tarefa e a que falhou', async () => {
  const tasks = [
    { key: 'plan', status: 'done', claimed_at: '2026-12-09T10:00:00Z' },
    { key: 'code', status: 'done', claimed_at: '2026-12-09T10:05:00Z' },
    { key: 'gates-1', status: 'running', claimed_at: '2026-12-09T10:20:00Z' }
  ]
  const rodando = await plugin.pages.console.call(ctx({ '/api/jobs/9': { job: { id: 9, title: 'X', status: 'running', current_step: 'gates-1' }, tasks }, '/api/jobs/9/canal': [] }, 'chat.thread', { id: 'job:9' }))
  assert.deepEqual(rodando.steps, [
    { label: 'Planner', state: 'done' },
    { label: 'Coder', state: 'done' },
    { label: 'Gates', state: 'current', since: '2026-12-09T10:20:00Z' },
    { label: 'Revisor', state: 'todo' },
    { label: 'Entrega', state: 'todo' }
  ])
  const falhou = await plugin.pages.console.call(ctx({ '/api/jobs/9': { job: { id: 9, title: 'X', status: 'gates_failed', current_step: null }, tasks }, '/api/jobs/9/canal': [] }, 'chat.thread', { id: 'job:9' }))
  assert.deepEqual(falhou.steps.map((s) => s.state), ['done', 'done', 'failed', 'todo', 'todo'])
  const entregue = await plugin.pages.console.call(ctx({ '/api/jobs/9': { job: { id: 9, title: 'X', status: 'delivered' }, tasks }, '/api/jobs/9/canal': [] }, 'chat.thread', { id: 'job:9' }))
  assert.ok(entregue.steps.every((s) => s.state === 'done'))
  const semTarefas = await plugin.pages.console.call(ctx({ '/api/jobs/9': { job: { id: 9, title: 'X', status: 'queued' } }, '/api/jobs/9/canal': [] }, 'chat.thread', { id: 'job:9' }))
  assert.equal(semTarefas.steps, undefined)
})

test('regressão V6: recusar, cancelar, encerrar e aprovar sem ver o diff pedem o segundo clique', async () => {
  const com = await plugin.pages.console.call(ctx({ '/api/jobs/5': aguardando(), '/api/jobs/5/canal': [] }, 'chat.thread', { id: 'job:5' }))
  const conf = (v) => Object.fromEntries(v.actions.map((a) => [a.id, a.confirm || null]))
  assert.equal(conf(com).aprovar, 'Aprovar sem ver o diff?')
  assert.equal(conf(com).recusar, 'Clique de novo para recusar')
  assert.equal(conf(com)['pedir-mudanca'], null)
  const sem = await plugin.pages.console.call(ctx({ '/api/jobs/5': aguardando({ result: {} }), '/api/jobs/5/canal': [] }, 'chat.thread', { id: 'job:5' }))
  assert.equal(conf(sem).aprovar, null)
  const rodando = await plugin.pages.console.call(ctx({ '/api/jobs/8': { job: { id: 8, title: 'X', status: 'running' } }, '/api/jobs/8/canal': [] }, 'chat.thread', { id: 'job:8' }))
  assert.equal(conf(rodando).cancelar, 'Clique de novo para cancelar')
})

const semNada = { '/api/jobs/page': { rows: [] }, '/api/conversas': [] }

test('regressão V3: chat.threads oferece o pedido novo no repositório do workspace; sem Git, não', async () => {
  const r = await plugin.pages.console.call(ctx(semNada, 'chat.threads', { repo }))
  assert.deepEqual(r.threads, [])
  assert.deepEqual(r.create.actions.map((a) => a.id), ['enviar'])
  assert.equal(r.create.options[0].value, 'conversar')
  assert.equal(r.create.attachments.max, 10)
  assert.match(r.create.detail, /loja/)
  const sem = await plugin.pages.console.call(ctx(semNada, 'chat.threads', {}))
  assert.equal(sem.create, undefined)
})

test('regressão V3: chat.create executa ou conversa no repositório, manda os commits e abre a conversa', async () => {
  const base = { '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: null }, '/api/jobs': { id: 21 }, '/api/conversas': { id: 9 } }
  const c = ctx(base, 'chat.create', { repo, text: 'Cubra o login com cenários\n\ne faça passar', action: 'executar' })
  const r = await plugin.pages.console.call(c)
  const job = c.pedidos.find((p) => p.url === '/api/jobs')
  assert.deepEqual([job.body.title, job.body.repo], ['Cubra o login com cenários', 'loja'])
  assert.match(job.body.issue, /^Cubra o login com cenários\n\ne faça passar\n\nPedido pelo VVPost\.$/)
  assert.equal(r.chat, 'job:21')
  assert.deepEqual(r.sync, { url: '/api/repos/loja/vvpost', ref: 'main' })
  const c2 = ctx(base, 'chat.create', { repo, text: 'Como funciona a auth?', action: 'conversar' })
  const r2 = await plugin.pages.console.call(c2)
  assert.deepEqual(c2.pedidos.find((p) => p.url === '/api/conversas').body, { repo: 'loja', titulo: 'Como funciona a auth?', mensagem: 'Como funciona a auth?', por: 'vvpost' })
  assert.equal(r2.chat, 'conversa:9')
  await assert.rejects(plugin.pages.console.call(ctx(base, 'chat.create', { repo, text: '  ' })), (e) => e.code === 'BAD_PARAMS')
  await assert.rejects(plugin.pages.console.call(ctx(base, 'chat.create', { text: 'oi' })), (e) => e.code === 'NO_REPO')
})

test('regressão V5: o menu com draft só sugere o pedido, e o chat.create com o alvo dá o título do item', async () => {
  const target = { kind: 'endpoint', name: 'Listar pedidos', connectorId: 'api', endpointId: 'listar' }
  const c = ctx({}, 'menu', { repo, target, draft: true })
  const r = await plugin.pages.console.call(c)
  assert.match(r.draft, /`listar` do conector `api`/)
  assert.deepEqual(c.pedidos, [], 'o draft não abre execução nem cadastra nada')
  const c2 = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: repo.head }, '/api/jobs': { id: 22 } }, 'chat.create', { repo, text: r.draft + ' Comece pela paginação.', action: 'executar', target })
  const r2 = await plugin.pages.console.call(c2)
  const job = c2.pedidos.find((p) => p.url === '/api/jobs')
  assert.equal(job.body.title, 'Endpoint Listar pedidos')
  assert.match(job.body.issue, /Comece pela paginação\.\n\nPedido pelo VVPost \(clique direito em Endpoint Listar pedidos\)\.$/)
  assert.equal(r2.chat, 'job:22')
  assert.equal(r2.sync, undefined)
})

test('instalação: o Compose do plugin usa só as imagens do manifesto, os segredos, a porta e o grupo do socket', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const manifesto = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  const c = manifesto.contributes.pages[0].containers
  const compose = fs.readFileSync(path.join(__dirname, c.compose), 'utf8').replace(/\r\n/g, '\n')
  const imagens = [...compose.matchAll(/^\s+image:\s*(\S+)\s*$/gm)].map((m) => m[1])
  assert.deepEqual([...new Set(imagens)].sort(), [...c.images].sort())
  assert.match(compose, new RegExp('^name: ' + c.project + '$', 'm'))
  for (const s of c.secrets) assert.ok(compose.includes('${' + s), s)
  assert.ok(compose.includes('${' + c.port.variable), 'porta')
  assert.ok(compose.includes('${' + c.socketGroup.variable), 'grupo do socket')
  assert.ok(c.images.includes(c.socketGroup.image))
  assert.ok(!/^\s+build:/m.test(compose), 'sem build')
  assert.ok(!/^\s+- \.\//m.test(compose), 'sem pasta montada')
  assert.ok(compose.includes('127.0.0.1:${' + c.port.variable), 'a porta só nesta máquina')
  // A versão das imagens do VVBuilder é uma só.
  assert.equal(new Set(c.images.filter((i) => i.includes('vvbuilder-')).map((i) => i.split(':')[1])).size, 1)
})

test('instalação: o login das CLIs grava as variáveis que o Compose passa ao worker, com as pastas do login_cli.py', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const manifesto = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  const c = manifesto.contributes.pages[0].containers
  const compose = fs.readFileSync(path.join(__dirname, c.compose), 'utf8').replace(/\r\n/g, '\n')
  for (const v of [c.login.home, c.login.agents]) assert.match(compose, new RegExp(`^\\s+${v}: \\$\\{${v}:-\\}$`, 'm'), v)
  // Os ids e as pastas são os de LOGINS em worker/vvbuilder_worker/login_cli.py.
  assert.deepEqual(Object.fromEntries(c.login.options.map((o) => [o.id, o.dir])), {
    'claude-code': '.claude',
    codex: '.codex',
    gemini: '.gemini',
    'acp-copilot': '.copilot',
    opencode: '.local/share/opencode'
  })
  // A página mostra o comando de entrar de cada uma.
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  for (const o of c.login.options) assert.ok(html.includes(`'${o.id}':`) || html.includes(` ${o.id}:`), o.id)
})

test('console: a aba Etapas monta roteador.etapas e recusa o que não é cli:modelo', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  assert.match(html, /\['etapas', 'Etapas e avisos'\]/)
  const trecho = html.slice(html.indexOf('const CANDIDATO ='), html.indexOf('async function etapasTela'))
  const etapasDoFormulario = new Function(`${trecho}; return etapasDoFormulario`)()
  assert.deepEqual(etapasDoFormulario([
    { etapa: 'plan', modo: 'fixo', texto: 'codex:gpt-5, claude-code:claude-sonnet-5-5' },
    { etapa: 'code', modo: 'dificuldade', texto: 'codex' },
    { etapa: 'fix', modo: 'cota', texto: 'claude-code:claude-opus-5-5,codex:gpt-5' }
  ]), { plan: { modo: 'fixo', candidatos: ['codex:gpt-5', 'claude-code:claude-sonnet-5-5'] }, fix: { modo: 'cota', candidatos: ['claude-code:claude-opus-5-5', 'codex:gpt-5'] } })
  assert.throws(() => etapasDoFormulario([{ etapa: 'plan', modo: 'fixo', texto: 'cursor:x' }]), /não é cli:modelo/)
  assert.throws(() => etapasDoFormulario([{ etapa: 'plan', modo: 'cota', texto: '' }]), /precisa de ao menos uma CLI/)
})

test('console: a repintura periódica guarda a rolagem dos eventos e o texto digitado', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('function pintar('), html.indexOf('const STATUS ='))
  // DOM mínimo: caixas .events e campos com aria-label.
  const caixa = (topo, alto) => ({ tipo: 'events', scrollTop: topo, scrollHeight: alto, clientHeight: 320 })
  const campo = (rotulo, valor = '') => ({ tipo: 'campo', value: valor, selectionStart: valor.length, selectionEnd: valor.length,
    getAttribute: (a) => (a === 'aria-label' ? rotulo : null), focus() { doc.activeElement = this }, setSelectionRange() {} })
  const doc = { activeElement: null }
  const no = () => {
    let filhos = []
    return { replaceChildren: (...k) => { filhos = k }, contains: (x) => filhos.includes(x),
      querySelectorAll: (sel) => filhos.filter((f) => (sel === '.events' ? f.tipo === 'events' : f.tipo === 'campo')) }
  }
  const repintar = new Function('document', `${trecho}; return repintar`)(doc)
  const main = no()
  // Primeira pintura: a caixa abre no fim (eventos mais novos).
  const c1 = caixa(0, 2000)
  repintar(main, c1, campo('Comentário'))
  assert.equal(c1.scrollTop, 2000)
  // Rolou para cima e digitou: a próxima repintura mantém os dois.
  c1.scrollTop = 500
  const n1 = main.querySelectorAll('x')[0]
  n1.value = 'ajustar o README'
  doc.activeElement = n1
  const c2 = caixa(0, 2100)
  const n2 = campo('Comentário')
  repintar(main, c2, n2)
  assert.equal(c2.scrollTop, 500)
  assert.equal(n2.value, 'ajustar o README')
  assert.equal(doc.activeElement, n2)
  // Colada no fim, segue o fim quando chegam eventos.
  c2.scrollTop = 2100 - 320
  const c3 = caixa(0, 2400)
  repintar(main, c3, campo('Comentário'))
  assert.equal(c3.scrollTop, 2400)
})

test('chat.threads: workspace fora do Git e balão vazio ganha o passo que explica a falta da caixa de pedido', async () => {
  const pronto = { workers: [{ online: true }], agents: [{ id: 'claude-code', installed: true, configured: true }] }
  const vazio = { '/api/state': pronto, '/api/jobs/page': { total: 0, rows: [] }, '/api/conversas': [] }
  const r = await plugin.pages.console.call(ctx(vazio, 'chat.threads', { repo: null }))
  assert.equal(r.create, undefined)
  const passo = r.setup.find((s) => s.id === 'repositorio')
  assert.equal(passo.done, false)
  // Pelo relay nada falta, e para o balão o passo leva ao Início, onde iniciar o Git é um clique (sem terminal).
  assert.match(passo.detail, /Pelo chat \(relay\) não precisa/)
  assert.deepEqual(passo.action, { label: 'Iniciar o Git', route: 'inicio' })
  // Com repositório, a caixa de pedido volta e o passo some.
  const comRepo = await plugin.pages.console.call(ctx(vazio, 'chat.threads', { repo: { name: 'loja', head: 'abc' } }))
  assert.ok(comRepo.create)
  assert.equal(comRepo.setup.find((s) => s.id === 'repositorio'), undefined)
  // Com conversas na lista, o passo não entra (ele esconderia a lista).
  const comLista = await plugin.pages.console.call(ctx({ ...fila, '/api/state': pronto, '/api/conversas': [] }, 'chat.threads', { repo: null }))
  assert.ok(comLista.threads.length > 0)
  assert.equal(comLista.setup.find((s) => s.id === 'repositorio'), undefined)
})

test('instalação: depois do Subir o conector liga sozinho, uma vez por subida', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('// ligarSozinho:início'), html.indexOf('// ligarSozinho:fim'))
  const deveLigarSozinho = new Function(`${trecho}; return deveLigarSozinho`)()
  const subiu = {
    connector: { id: 'vvbuilder', exists: false },
    status: { url: 'http://127.0.0.1:8090', services: [{ name: 'orchestrator', state: 'running' }], op: { kind: 'up', running: false, startedAt: 1000 } }
  }
  assert.equal(deveLigarSozinho(subiu, ''), true)
  // Já tentou nesta subida: não repete (uma falha não vira laço).
  assert.equal(deveLigarSozinho(subiu, '1000'), false)
  // Ainda subindo, com erro, sem endereço, nada rodando, conector já existe ou a última operação foi outra: não liga.
  assert.equal(deveLigarSozinho({ ...subiu, status: { ...subiu.status, op: { ...subiu.status.op, running: true } } }, ''), false)
  assert.equal(deveLigarSozinho({ ...subiu, status: { ...subiu.status, op: { ...subiu.status.op, error: 'x' } } }, ''), false)
  assert.equal(deveLigarSozinho({ ...subiu, status: { ...subiu.status, url: null } }, ''), false)
  assert.equal(deveLigarSozinho({ ...subiu, status: { ...subiu.status, services: [{ state: 'exited' }] } }, ''), false)
  assert.equal(deveLigarSozinho({ ...subiu, connector: { id: 'vvbuilder', exists: true } }, ''), false)
  assert.equal(deveLigarSozinho({ ...subiu, status: { ...subiu.status, op: { ...subiu.status.op, kind: 'stop' } } }, ''), false)
  // A tela chama o connect da página quando deve.
  assert.match(html, /if \(deveLigarSozinho\(d, ligouNaSubida\)\)[\s\S]{0,120}vvpost\.containers\.connect\(\)/)
})

test('Trazer a branch: sem a principal do VVBuilder na pasta, a página pede a branch com o histórico', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('// receberJob:início'), html.indexOf('// receberJob:fim'))
  const urls = []
  const comErro = (msg) => ({ repo: { receive: async (url) => { urls.push(url); if (!url.includes('completo')) throw new Error(msg); return { branch: 'vvbuilder/job-6', head: 'f'.repeat(40) } } } })
  const falta = 'vvpost.repo.receive: o bundle não serve para este repositório (error: Repository lacks these prerequisite commits: error: 89a76726c2f9e8ce41b3da923eaeba7c57ba8a04)'
  let receberJob = new Function('vvpost', `${trecho}; return receberJob`)(comErro(falta))
  assert.equal((await receberJob(6, { branch: 'vvbuilder/job-6' })).branch, 'vvbuilder/job-6')
  assert.deepEqual(urls, ['/api/jobs/6/vvpost', '/api/jobs/6/vvpost?completo=1'])
  // Outro erro não vira segunda tentativa.
  urls.length = 0
  receberJob = new Function('vvpost', `${trecho}; return receberJob`)(comErro('a pasta não é um repositório Git'))
  await assert.rejects(receberJob(6, { branch: 'vvbuilder/job-6' }), /não é um repositório/)
  assert.deepEqual(urls, ['/api/jobs/6/vvpost'])
  // Os dois botões de Trazer a branch da página passam por ela.
  assert.equal((html.match(/await receberJob\(id, \{ branch/g) || []).length, 2)
  assert.doesNotMatch(html, /repo\.receive\(`\/api\/jobs\/\$\{id\}\/vvpost`/)
})

test('regressão: Trazer para o projeto junta num clique só e o aviso diz onde entrou ou o que ficou para o painel Git', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const juntou = new Function(`${html.slice(html.indexOf('// juntou:início'), html.indexOf('// juntou:fim'))}; return juntou`)()
  const head = 'a'.repeat(40)
  assert.deepEqual(juntou({ branch: 'vvbuilder/job-6', head, into: 'main', merged: true }, 'no workspace'),
    { texto: 'vvbuilder/job-6 entrou em main no workspace (aaaaaaaaaa): o Explorador já mostra o que chegou.', ok: true })
  const conflito = 'vvbuilder/job-6 entrou em main com conflito em docs/sdd.md: resolva os arquivos no painel Git e conclua o merge (ou desfaça o merge lá).'
  assert.deepEqual(juntou({ branch: 'vvbuilder/job-6', head, into: 'main', mergeError: conflito }, 'no workspace'), { texto: conflito, ok: false })
  // Um VVPost antes do 0.5.47-beta ignora o merge e só traz: o aviso manda juntar no balão.
  assert.match(juntou({ branch: 'vvbuilder/job-6', head }, 'no workspace').texto, /Juntar na branch atual/)
  // Os três botões da página pedem o merge junto, e nenhum se chama mais "Trazer a branch" ou "Trazer a principal".
  assert.equal((html.match(/merge: true/g) || []).length, 3)
  assert.doesNotMatch(html, /'Trazer a branch'|'Trazer a principal'/)
  const t = await plugin.pages.console.call(ctx({ '/api/jobs/4': { job: { id: 4 } } }, 'trazer', { job: 4, branch: 'vvbuilder/job-4' }))
  assert.equal(t.receive.merge, true)
})

test('chat.thread: a pergunta do Planner gravada como objeto ({text, asked, pacote}) aparece pelo texto', async () => {
  const texto = 'Este job parte de qual base? (a) integrar antes; (b) montar sobre o job #1; (c) do zero.'
  const c = ctx({
    '/api/jobs/9': { job: { id: 9, title: 'Etiquetas', status: 'awaiting_answer', repo: 'demo-api', result: { question: { text: texto, asked: 1, pacote: {} } } } },
    '/api/jobs/9/canal': []
  }, 'chat.thread', { id: 'job:9' })
  const v = await plugin.pages.console.call(c)
  const p = v.messages.find((m) => m.id === 'pergunta-planner')
  assert.equal(p.text, texto)
  // E na Console, a mesma leitura.
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  assert.doesNotMatch(html, /el\('pre', \{\}, \(j\.result && \(j\.result\.pergunta \|\| j\.result\.question\)\) \|\| ''\)/)
})

test('regressão: a pergunta do Planner e a resposta ficam na conversa depois de respondida', () => {
  // Teste do zero no PC do Victor (14/12): depois de responder, o balão ficava em "Ninguém falou ainda.".
  const events = [
    { id: 7, at: '2026-12-14T14:41:00Z', step: 'plan', kind: 'step', text: 'plan: aguardando resposta à pergunta do Planner: Qual a regra? (a) x; (b) y' },
    { id: 9, at: '2026-12-14T14:42:00Z', step: 'plan', kind: 'info', text: 'Resposta de vvpost: (b) y' },
    { id: 12, at: '2026-12-14T14:43:00Z', step: 'plan', kind: 'step', text: 'plan: aguardando resposta à pergunta do Planner: E o fuso?' }
  ]
  const feitas = plugin.perguntasRespondidas(events, true)
  assert.deepEqual(feitas.map((m) => [m.from, m.text]), [['Planner', 'Qual a regra? (a) x; (b) y'], ['Você', '(b) y']])
  assert.equal(feitas[1].me, true)
  assert.equal(feitas[1].replyTo, feitas[0].id)
  // Sem pergunta aberta (o job seguiu), a última também fica no histórico.
  assert.equal(plugin.perguntasRespondidas(events, false).length, 3)
  assert.deepEqual(plugin.perguntasRespondidas(undefined, false), [])
})

test('pergunta do Planner: opções do texto corrido viram botões no balão e respondem com a opção', async () => {
  const texto = 'Decisão: este job parte de qual base? (a) integrar antes `vvbuilder/job-1` em `main`; (b) montar este job sobre `origin/vvbuilder/job-1` agora; ou (c) criar a API do zero sobre `main`.'
  const job = { id: 4, title: 'Etiquetas', status: 'awaiting_answer', repo: 'demo-api', result: { question: { text: texto, asked: 1, pacote: { pergunta: texto, opcoes: [] } } } }
  assert.deepEqual(plugin.opcoesDaPergunta(job).map((o) => o.letra), ['a', 'b', 'c'])
  assert.equal(plugin.opcoesDaPergunta(job)[1].texto, 'montar este job sobre `origin/vvbuilder/job-1` agora')
  // As do pacote (uma por linha) valem primeiro.
  assert.deepEqual(plugin.opcoesDaPergunta({ result: { question: { text: 'x', pacote: { opcoes: ['sim', 'não'] } } } }).map((o) => o.texto), ['sim', 'não'])
  assert.deepEqual(plugin.opcoesDaPergunta({ result: { question: 'Qual o nome?' } }), [])
  // Regressão (teste do zero no PC do Victor, 14/12): a (b) que cita a (a) não vira dois botões.
  const cita = { result: { question: 'Qual a regra de horário? (a) só formato válido; (b) a regra (a) e, além dela, não pode sobrepor outro compromisso; ou (c) nenhuma.' } }
  assert.deepEqual(plugin.opcoesDaPergunta(cita), [
    { letra: 'a', texto: 'só formato válido' },
    { letra: 'b', texto: 'a regra (a) e, além dela, não pode sobrepor outro compromisso' },
    { letra: 'c', texto: 'nenhuma' }
  ])
  const respostas = { '/api/jobs/4': { job }, '/api/jobs/4/canal': [], '/api/jobs/4/answer': {} }
  const v = await plugin.pages.console.call(ctx(respostas, 'chat.thread', { id: 'job:4' }))
  assert.deepEqual(v.actions.filter((a) => a.id.startsWith('opcao-')).map((a) => a.id), ['opcao-a', 'opcao-b', 'opcao-c'])
  assert.ok(v.actions.every((a) => a.label.length <= 60))
  const c = ctx(respostas, 'chat.action', { id: 'job:4', action: 'opcao-b', text: 'o PR fica dependente' })
  const r = await plugin.pages.console.call(c)
  assert.match(r.message, /\(b\)/)
  const enviado = c.pedidos.find((p) => p.url === '/api/jobs/4/answer')
  assert.equal(enviado.body.answer, '(b) montar este job sobre `origin/vvbuilder/job-1` agora\n\no PR fica dependente')
  // A Console lê o mesmo pelo método pergunta.
  const q = await plugin.pages.console.call(ctx(respostas, 'pergunta', { job: 4 }))
  assert.equal(q.texto, texto)
  assert.equal(q.opcoes.length, 3)
})

// ---- Comandos da CLI e do MCP (contributes.commands) ---------------------------------------------------------------

const fs = require('node:fs')
const path = require('node:path')

function cmd(respostas, args) {
  const c = ctx(respostas)
  return Object.assign(c, { args })
}

test('comandos: cada item do manifesto tem o run, e o run só existe para o que o manifesto declara', () => {
  const manifesto = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  const nomes = manifesto.contributes.commands.items.map((c) => c.name)
  assert.deepEqual(Object.keys(plugin.commands).sort(), [...nomes].sort())
  for (const n of nomes) assert.equal(typeof plugin.commands[n].run, 'function', n)
  const acesso = Object.fromEntries(manifesto.contributes.commands.items.map((c) => [c.name, c.access]))
  assert.deepEqual([acesso.aprovar, acesso.recusar, acesso.cancelar, acesso.liberar, acesso.jobs], ['destructive', 'destructive', 'destructive', 'destructive', 'read'])
})

test('liberar: a conversa para de pedir aprovação e diz quantos pedidos abertos foram aprovados', async () => {
  const c = cmd({ '/api/conversas/9/liberar': { liberada: true, aprovadas: 2 } }, { id: 9 })
  const r = await plugin.commands.liberar.run(c)
  assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/conversas/9/liberar', body: { por: 'vvpost-cli' } })
  assert.match(r.text, /^Conversa #9: liberada, .* \(2 pedido\(s\) aberto\(s\) aprovado\(s\)\)\.$/)
})

test('jobs: o grupo vira os estados na query, e o texto tem uma linha por execução', async () => {
  const c = cmd({ '/api/jobs/page': { rows: [{ id: 3, status: 'awaiting_approval', title: 'Filtro', repo: 'demo' }], total: 1 } }, { status: 'esperam', limite: 5 })
  const r = await plugin.commands.jobs.run(c)
  assert.match(c.urls[0], /size=5&status=awaiting_approval,awaiting_answer,awaiting_production$/)
  assert.match(r.text, /^#3 {2}aguarda aprovação\s+Filtro {2}\(demo\)$/)
  assert.deepEqual(r.execucoes[0], { id: 3, titulo: 'Filtro', estado: 'awaiting_approval', rotulo: 'aguarda aprovação', repo: 'demo', passo: null, atualizado: null })
})

test('job: a pergunta do Planner e o comando para responder; --eventos traz o canal', async () => {
  const c = cmd(
    {
      '/api/jobs/9': { job: { id: 9, status: 'awaiting_answer', title: 'Cupom', repo: 'demo', result: { pergunta: 'Desconto em % ou R$?' } } },
      '/api/jobs/9/canal': [{ de: 'planner', tipo: 'pergunta', texto: 'Desconto em % ou R$?', criado_em: 'x' }]
    },
    { id: 9, eventos: true }
  )
  const r = await plugin.commands.job.run(c)
  assert.equal(r.pergunta, 'Desconto em % ou R$?')
  assert.match(r.text, /vvpost vvbuilder responder 9 --texto/)
  assert.equal(r.mensagens.length, 1)
})

test('job: o último resultado dos gates aparece, para a central não pedir rodada à toa', async () => {
  const gates = { ok: true, gates: { tests: { ok: true, output: 'Tests  39 passed (39)\n' }, contract_run: { ok: true, output: 'Scenarios 16\n  ✓ 16 passed' } } }
  const c = cmd({ '/api/jobs/1': { job: { id: 1, status: 'awaiting_approval', title: 'API', repo: 'r', result: { gates } } } }, { id: 1 })
  const r = await plugin.commands.job.run(c)
  assert.equal(r.gates.ok, true)
  assert.match(r.text, /Gates verdes: tests ✓, contract_run ✓/)
  const f = cmd({ '/api/jobs/2': { job: { id: 2, status: 'gates_failed', title: 'API', repo: 'r', result: { gates: { ok: false, gates: { tests: { ok: false, output: 'x\n1 failed' } } } } } } }, { id: 2 })
  assert.match((await plugin.commands.job.run(f)).text, /Gates com falha: tests ✗ \(1 failed\)/)
})

test('aprovar, pedir mudança e recusar mandam a decisão; pedir mudança sem comentário falha antes', async () => {
  const c = cmd({ '/api/jobs/4/decision': { ok: true } }, { id: 4, nota: 'ok' })
  assert.equal((await plugin.commands.aprovar.run(c)).text, '#4: aprovada.')
  assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/jobs/4/decision', body: { by: 'vvpost-cli', note: 'ok', approved: true } })
  const m = cmd({ '/api/jobs/4/decision': {} }, { id: 4, comentario: 'falta o teste' })
  await plugin.commands['pedir-mudanca'].run(m)
  assert.deepEqual(m.pedidos[0].body, { by: 'vvpost-cli', note: 'falta o teste', approved: false, changes: true })
  await assert.rejects(plugin.commands['pedir-mudanca'].run(cmd({}, { id: 4 })), /precisa do --comentario/)
  const x = cmd({ '/api/jobs/4/decision': {} }, { id: 4 })
  await plugin.commands.recusar.run(x)
  assert.deepEqual(x.pedidos[0].body, { by: 'vvpost-cli', note: '', approved: false })
})

test('pedir: usa o único repositório; com vários, pede --repo; --conversar abre conversa', async () => {
  const c = cmd({ '/api/repos': [{ name: 'demo' }], '/api/jobs': { id: 21 } }, { texto: 'Adicionar filtro por status\nna listagem' })
  const r = await plugin.commands.pedir.run(c)
  assert.equal(r.id, 21)
  assert.deepEqual(c.pedidos[1].body, { title: 'Adicionar filtro por status', issue: 'Adicionar filtro por status\nna listagem\n\nPedido pela CLI do VVPost.', repo: 'demo' })
  await assert.rejects(plugin.commands.pedir.run(cmd({ '/api/repos': [{ name: 'a' }, { name: 'b' }] }, { texto: 'x' })), /--repo: a, b/)
  const v = cmd({ '/api/conversas': { id: 2 } }, { texto: 'Como funciona o login?', repo: 'demo', conversar: true })
  assert.equal((await plugin.commands.pedir.run(v)).conversa, 2)
})

test('pedir e iniciar-projeto: modo documentacao vai ao orquestrador; código é o padrão e outro modo é recusado', async () => {
  const d = cmd({ '/api/repos': [{ name: 'demo' }], '/api/jobs': { id: 22 } }, { texto: 'Crie a documentação SDD do protótipo', modo: 'documentação' })
  await plugin.commands.pedir.run(d)
  assert.equal(d.pedidos[1].body.modo, 'documentacao')
  const c = cmd({ '/api/repos': [{ name: 'demo' }], '/api/jobs': { id: 23 } }, { texto: 'Implemente o filtro', modo: 'codigo' })
  await plugin.commands.pedir.run(c)
  assert.equal('modo' in c.pedidos[1].body, false)
  await assert.rejects(plugin.commands.pedir.run(cmd({ '/api/repos': [{ name: 'demo' }] }, { texto: 'x', modo: 'outro' })), /modo: "documentacao"/)
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  const args = (nome) => m.contributes.commands.items.find((x) => x.name === nome).args.map((a) => a.name)
  assert.ok(args('pedir').includes('modo'))
  assert.ok(args('iniciar-projeto').includes('modo'))
})

test('brief da central (C10): sem as quatro partes falha antes; com elas nas seções do texto passa e mostra as irmãs', async () => {
  const central = (respostas, args) => Object.assign(cmd(respostas, args), { origin: 'central' })
  const falta = central({ '/api/repos': [{ name: 'demo' }] }, { texto: 'API de salas', objetivo: 'salas' })
  await assert.rejects(plugin.commands.pedir.run(falta), (e) => e.code === 'BAD_PARAMS' && /precisa de pronto, area, nao-tocar/.test(e.message))
  assert.equal(falta.pedidos.length, 1, 'não chega ao orquestrador')
  const texto = 'API de salas\nObjetivo: CRUD\n- Pronto quando: cenários passam\n**Área**: src/salas/\n## Não tocar\nsrc/agenda/'
  const r = await plugin.commands.pedir.run(central({ '/api/repos': [{ name: 'demo' }], '/api/jobs': { id: 30, irmas: [{ id: 12, titulo: 'Agenda', area: 'src/salas/x.ts' }], sobreposicoes: ['#12 Agenda também mexe em src/salas/x.ts'] } }, { texto }))
  assert.deepEqual(r.irmas, [{ id: 12, titulo: 'Agenda', area: 'src/salas/x.ts' }])
  assert.match(r.text, /Frentes irmãs abertas, listadas no pedido: #12\./)
  assert.match(r.text, /Área em comum: #12 Agenda também mexe em src\/salas\/x\.ts\. Combine pela frente/)
  // A pessoa pela CLI segue sem exigência.
  const pessoa = cmd({ '/api/repos': [{ name: 'demo' }], '/api/jobs': { id: 31 } }, { texto: 'filtro' })
  assert.equal((await plugin.commands.pedir.run(pessoa)).id, 31)
})

test('travas da central: o manifesto marca o efeito de cada comando e a chamada da central leva a origem ao orquestrador', async () => {
  const manifesto = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  const efeito = Object.fromEntries(manifesto.contributes.commands.items.filter((c) => c.effect).map((c) => [c.name, c.effect]))
  assert.deepEqual(efeito, { pedir: 'start', 'iniciar-projeto': 'start', 'tentar-de-novo': 'start', aprovar: 'approve', liberar: 'reserved', cota: 'reserved' })
  const central = (respostas, args) => Object.assign(cmd(respostas, args), { origin: 'central' })
  const quatro = { objetivo: 'CRUD de salas', pronto: 'cenários de salas passam', area: 'src/salas/', 'nao-tocar': 'contrato.obk' }
  const p = central({ '/api/repos': [{ name: 'demo' }], '/api/jobs': { id: 22 } }, { texto: 'API de salas', ...quatro })
  await plugin.commands.pedir.run(p)
  assert.deepEqual(p.pedidos[1].body, {
    title: 'API de salas',
    issue: 'API de salas\n\n## Objetivo\nCRUD de salas\n\n## Pronto quando\ncenários de salas passam\n\n## Área de arquivos\nsrc/salas/\n\n## Não tocar\ncontrato.obk\n\nPedido pela central do VVPost.',
    repo: 'demo',
    origem: 'central'
  })
  const v = central({ '/api/conversas': { id: 3 } }, { texto: 'oi', repo: 'demo', conversar: true })
  await plugin.commands.pedir.run(v)
  assert.equal(v.pedidos[0].body.por, 'central')
  const a = central({ '/api/jobs/4/decision': {} }, { id: 4 })
  await plugin.commands.aprovar.run(a)
  assert.equal(a.pedidos[0].body.by, 'central')
  const t = central({ '/api/jobs/5/retry': { ok: true } }, { id: 5 })
  await plugin.commands['tentar-de-novo'].run(t)
  assert.deepEqual(t.pedidos[0].body, { by: 'central' })
  const pessoa = cmd({ '/api/jobs/5/retry': { ok: true } }, { id: 5 })
  await plugin.commands['tentar-de-novo'].run(pessoa)
  assert.deepEqual(pessoa.pedidos[0].body, { by: 'vvpost-cli' })
  // A nota e as rodadas a mais (vvbuilder-community 65): a central dá a orientação e mais correções a quem parou nos gates.
  const comNota = central({ '/api/jobs/5/retry': { ok: true } }, { id: 5, nota: 'o ambiente vvbuilder já usa {{BASE_URL}}', rodadas: 2 })
  const volta = await plugin.commands['tentar-de-novo'].run(comNota)
  assert.deepEqual(comNota.pedidos[0].body, { by: 'central', nota: 'o ambiente vvbuilder já usa {{BASE_URL}}', mais_fixes: 2 })
  assert.match(volta.text, /com a nota, 2 correção\(ões\) a mais/)
  const teto = central({ '/api/jobs/5/retry': { ok: true } }, { id: 5, rodadas: 50 })
  await plugin.commands['tentar-de-novo'].run(teto)
  assert.equal(teto.pedidos[0].body.mais_fixes, 10)
  // Os tetos da central: só a pessoa (person), mostrar ou gravar.
  assert.equal(manifesto.contributes.commands.items.find((c) => c.name === 'travas').access, 'person')
  const estado = { tetos: { simultaneas: 2, por_hora: 12, tentativas: 3, disjuntor: 5 }, abertas: 1, na_hora: 1, falhas_seguidas: 0, disjuntor_aberto: false }
  const g = cmd({ '/api/central/travas': estado }, { simultaneas: 2, disjuntor: 5 })
  assert.match((await plugin.commands.travas.run(g)).text, /^Tetos da central: 2 frentes ao mesmo tempo/)
  assert.deepEqual(g.pedidos[0], { method: 'PUT', url: '/api/central/travas', body: { by: 'vvpost-cli', simultaneas: 2, disjuntor: 5 } })
  // O disjuntor da central só a pessoa rearma: o comando é "person", nunca vira ferramenta do MCP.
  assert.equal(manifesto.contributes.commands.items.find((c) => c.name === 'rearmar').access, 'person')
  const r = cmd({ '/api/central/rearmar': { ok: true, rearmada_em: 'x' } }, {})
  await plugin.commands.rearmar.run(r)
  assert.deepEqual(r.pedidos[0], { method: 'POST', url: '/api/central/rearmar', body: { by: 'vvpost-cli' } })
})

test('erro do orquestrador chega em texto claro ao comando', async () => {
  await assert.rejects(plugin.commands.cancelar.run(cmd({}, { id: 99 })), (err) => err.code === 'HTTP_404' && /não achou/.test(err.message))
})

test('remoto no GitHub já conectado ao VVBuilder (App): usa o cadastro, sem mandar commits', async () => {
  const c = ctx({ ...fila, '/api/repos': [{ id: 9, name: 'x/loja', kind: 'github', full_name: 'X/Loja', default_branch: 'main' }] }, 'explorer', { repo })
  const r = await plugin.pages.console.call(c)
  const ws = r.items.find((i) => i.id === 'repo')
  assert.equal(ws.label, 'x/loja')
  assert.equal(ws.badge, 'GitHub')
  assert.equal(r.sync, undefined)
  assert.ok(!c.urls.includes('/api/repos/vvpost'), 'não cadastra uma cópia local')
  const pedido = ctx({ '/api/repos': [{ id: 9, name: 'x/loja', kind: 'github', full_name: 'x/loja' }], '/api/jobs': { id: 12 } }, 'chat.create', { repo, text: 'Exportar CSV', action: 'executar' })
  const out = await plugin.pages.console.call(pedido)
  assert.equal(pedido.pedidos.find((p) => p.url === '/api/jobs').body.repo, 'x/loja')
  assert.equal(out.sync, undefined)
})

test('remoto no GitHub sem App (modo local): segue mandando os commits e diz que push e PR saem do painel Git', async () => {
  const c = ctx({ ...fila, '/api/repos': [], '/api/repos/vvpost': { id: 1 }, '/api/repos/loja/vvpost': { head: 'a'.repeat(40) } }, 'explorer', { repo })
  const r = await plugin.pages.console.call(c)
  const ws = r.items.find((i) => i.id === 'repo')
  assert.equal(ws.label, 'loja')
  assert.match(ws.detail, /remoto x\/loja: push e PR pelo painel Git/)
  assert.ok(r.sync)
})

test('doGitHub: https, ssh e outros hosts', () => {
  const { doGitHub } = plugin
  assert.equal(doGitHub('https://github.com/a/b.git'), 'a/b')
  assert.equal(doGitHub('git@github.com:a/b.git'), 'a/b')
  assert.equal(doGitHub('https://gitlab.com/a/b.git'), null)
})

// ---- Destinos por projeto (ctx.params.projects, vvpost.repo.projects()) --------------------------------------------

const estado = (extra) => ({ repo: true, branch: 'main', head: 'e'.repeat(40), defaultBranch: 'main', remote: null, changes: 0, ...extra })
const workspace = (open = 'site') => ({
  root: '/ws',
  open,
  shared: { id: '/', name: 'Compartilhado', folder: '', mode: 'raiz', state: estado({ name: 'ws', head: 'b'.repeat(40) }), next: [] },
  projects: [
    { id: 'loja', name: 'Loja', folder: 'loja', mode: 'raiz', state: estado({ name: 'ws' }), next: [] },
    { id: 'site', name: 'Site', folder: 'site', mode: 'proprio', git: { pasta: 'codigo' }, state: estado({ name: 'codigo', head: 'f'.repeat(40) }), next: [] },
    { id: 'blog', name: 'Blog', folder: 'blog', mode: 'proprio', git: { pasta: 'codigo' }, state: estado({ name: 'codigo' }), next: [] },
    { id: 'novo', name: 'Novo', folder: 'novo', mode: 'proprio', git: { pasta: '.' }, state: { repo: false, branch: null, head: null, remote: null, name: null, changes: 0 }, next: ['init'] }
  ]
})
const raizInfo = { name: 'ws', branch: 'main', head: 'b'.repeat(40), defaultBranch: 'main', remote: null, changes: 0 }

test('destinos: cada projeto com o Git dele, o aberto primeiro; Git próprio sem remoto leva o id do projeto', () => {
  const d = plugin.destinos({ projects: workspace(), repo: raizInfo })
  assert.deepEqual(d.map((x) => [x.projeto, x.nome, x.git, x.aberto]), [
    ['site', 'site', 'proprio', true],
    ['/', 'ws', 'raiz', false],
    ['loja', 'ws', 'raiz', false],
    ['blog', 'blog', 'proprio', false],
    ['novo', null, 'proprio', false]
  ])
  assert.equal(d[0].info.head, 'f'.repeat(40))
  assert.equal(d[1].rotulo, 'Compartilhado (raiz)')
  // VVPost sem projects: o Git da raiz, como antes.
  assert.deepEqual(plugin.destinos({ repo: raizInfo }).map((x) => [x.projeto, x.nome, x.rotulo]), [['/', 'ws', 'Workspace']])
  assert.deepEqual(plugin.destinos({}).map((x) => x.nome), [null])
})

test('explorer por projeto: liga o aberto e os já conhecidos, manda os commits com o project e deixa os outros à espera', async () => {
  const c = ctx({ ...fila, '/api/repos': [{ name: 'blog' }], '/api/repos/vvpost': {}, '/api/repos/site/vvpost': { head: 'a'.repeat(40) }, '/api/repos/blog/vvpost': { head: 'e'.repeat(40) } }, 'explorer', { repo: raizInfo, projects: workspace() })
  const r = await plugin.pages.console.call(c)
  const ids = r.items.map((i) => i.id)
  // O projeto sem Git que não está aberto fica para a árvore Workspace do VVPost (que tem o Iniciar Git).
  assert.deepEqual(ids.slice(0, 4), ['repo-site', 'repo', 'repo-blog', 'esperam'])
  const de = (id) => r.items.find((i) => i.id === id)
  assert.equal(de('repo-site').label, 'Site · site')
  assert.equal(de('repo-site').route, 'inicio/site')
  // A raiz (Compartilhado e Loja) não está no VVBuilder: espera um pedido, sem cadastro.
  assert.match(de('repo').detail, /primeiro pedido pelo chat/)
  assert.equal(de('repo').label, 'Compartilhado (raiz), Loja · ws')
  assert.equal(de('repo-blog').badge, '✓')
  assert.ok(!c.pedidos.some((p) => p.url === '/api/repos/ws/vvpost'), 'a raiz não se cadastra sozinha')
  assert.deepEqual(r.sync, { url: '/api/repos/site/vvpost', ref: 'main', since: 'a'.repeat(40), project: 'site' })
  // A entrega de um repositório volta ao Git do projeto dele.
  const c2 = ctx({ ...fila, '/api/jobs/page': () => ({ total: 1, rows: [{ id: 4, title: 'Filtro', status: 'delivered', repo: 'site' }] }), '/api/repos/vvpost': {}, '/api/repos/site/vvpost': { head: 'f'.repeat(40) } }, 'explorer', { repo: raizInfo, projects: workspace() })
  const r2 = await plugin.pages.console.call(c2)
  const entrega = r2.items.find((i) => i.id === 'terminadas').items[0]
  assert.deepEqual(entrega.action.params, { job: 4, branch: 'vvbuilder/job-4', projeto: 'site' })
  const t = await plugin.pages.console.call(ctx({}, 'trazer', entrega.action.params))
  assert.deepEqual(t.receive, { url: '/api/jobs/4/vvpost?completo=1', branch: 'vvbuilder/job-4', project: 'site', merge: true })
})

test('pedido num projeto que usa o Git da raiz: vai ao repositório da raiz com a pasta do projeto no pedido', async () => {
  const c = ctx({ '/api/repos/vvpost': {}, '/api/repos/ws/vvpost': { head: 'a'.repeat(40) }, '/api/jobs': { id: 31 } }, 'chat.create', { text: 'Tela de produtos', action: 'executar', projeto: 'loja', repo: raizInfo, projects: workspace() })
  const r = await plugin.pages.console.call(c)
  const job = c.pedidos.find((p) => p.url === '/api/jobs').body
  assert.equal(job.repo, 'ws')
  assert.match(job.issue, /Projeto do VVPost: Loja \(id loja\), na pasta `loja\/`/)
  // O Git da raiz manda os commits sem project.
  assert.deepEqual(r.sync, { url: '/api/repos/ws/vvpost', ref: 'main', since: 'a'.repeat(40) })
  await assert.rejects(plugin.pages.console.call(ctx({}, 'chat.create', { text: 'x', projeto: 'nao-existe', projects: workspace() })), /não está no workspace/)
  await assert.rejects(plugin.pages.console.call(ctx({}, 'chat.create', { text: 'x', projeto: 'novo', projects: workspace() })), (e) => e.code === 'NO_REPO')
})

test('revisar e trazer a principal no Git do projeto; destinos para a página', async () => {
  const c = ctx({ '/api/jobs/5': { job: { id: 5, title: 'X', status: 'awaiting_approval', repo: 'site', result: { previa_vvpost: { head: 'c'.repeat(40), base: 'main' } } } } }, 'revisar', { job: 5, projects: workspace(), repo: raizInfo })
  const r = await plugin.pages.console.call(c)
  assert.equal(r.review.project, 'site')
  const t = await plugin.pages.console.call(ctx({}, 'trazerPrincipal', { nome: 'site', projeto: 'site' }))
  assert.deepEqual(t.receive, { url: '/api/repos/site/vvpost/principal', branch: 'vvbuilder/principal', project: 'site', merge: true })
  const d = await plugin.pages.console.call(ctx({}, 'destinos', { projects: workspace('loja'), repo: raizInfo }))
  assert.equal(d[0].projeto, 'loja')
  // Aberto um projeto sem Git: o nó dele pede o setup, levando ao Preparo dele.
  const semGit = await plugin.pages.console.call(ctx({ ...fila, '/api/repos': [] }, 'explorer', { repo: raizInfo, projects: workspace('novo') }))
  const no = semGit.items.find((i) => i.id === 'repo-novo')
  assert.deepEqual([no.label, no.route], ['Novo: sem Git', 'inicio/novo'])
})

test('explorer: com o orquestrador fora do ar, um nó "fora do ar" que leva à instalação, sem o erro cru da rede', async () => {
  const c = {
    method: 'explorer',
    params: {},
    http: {
      async send() {
        throw Object.assign(new Error('other side closed'), { code: 'NETWORK_ERROR' })
      }
    }
  }
  const r = await plugin.pages.console.call(c)
  assert.equal(r.items.length, 1)
  const [no] = r.items
  assert.equal(no.label, 'VVBuilder fora do ar')
  assert.equal(no.tone, 'warning')
  assert.equal(no.route, 'instalacao')
  assert.ok(!/other side closed|NETWORK_ERROR/.test(JSON.stringify(r)), 'o erro cru não aparece')
})

test('explorer: erro que não é de rede continua subindo', async () => {
  const c = { method: 'explorer', params: {}, http: { async send() { return { status: 500, body: '{}', json: () => ({}) } } } }
  await assert.rejects(plugin.pages.console.call(c))
})

test('console: os Eventos mostram os últimos 200, filtram por passo e mostram os anteriores', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('const LIMITE_EVENTOS'), html.indexOf('async function execucao('))
  // el mínimo: guarda tag, atributos e filhos achatados.
  const el = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat(Infinity).filter((k) => k != null && k !== false) })
  const chamadas = []
  const execucao = (...a) => chamadas.push(a)
  const api = new Function('el', 'quando', 'execucao', `${trecho}; return { cartaoEventos, estado: () => filtroEventos }`)(el, () => '', execucao)
  const textos = (n) => (typeof n === 'string' ? [n] : n.kids.flatMap(textos))
  const achar = (n, f) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...n.kids.flatMap((k) => achar(k, f))])
  const events = [
    ...Array.from({ length: 30 }, (_, i) => ({ at: '', step: 'spec', text: 'spec ' + i })),
    ...Array.from({ length: 220 }, (_, i) => ({ at: '', step: 'gates-0', text: 'gate ' + i }))
  ]
  const d = { tasks: [{ key: 'plan' }, { key: 'spec' }, { key: 'gates-0' }], events }
  let card = api.cartaoEventos({}, 5, d)
  const caixa = (c) => achar(c, (n) => n.attrs.class === 'events')[0]
  assert.equal(caixa(card).kids.length, 200)
  const botao = achar(card, (n) => n.tag === 'button')[0]
  assert.equal(textos(botao).join(''), 'Mostrar os 50 anteriores')
  // As opções do filtro são os passos, sem o número da tentativa.
  assert.deepEqual(achar(card, (n) => n.tag === 'option').map((o) => o.attrs.value), ['', 'plan', 'spec', 'gates'])
  botao.attrs.onclick()
  assert.equal(chamadas.length, 1)
  card = api.cartaoEventos({}, 5, d)
  assert.equal(caixa(card).kids.length, 250)
  // Filtro por passo: só o spec, desde o começo.
  api.estado().passo = 'spec'
  card = api.cartaoEventos({}, 5, d)
  assert.equal(caixa(card).kids.length, 30)
  // Outra execução volta ao padrão.
  card = api.cartaoEventos({}, 6, d)
  assert.equal(caixa(card).kids.length, 200)
})

test('chat.thread: execução que não existe mais (pilha apagada) vira uma conversa que diz isso, sem o erro 404', async () => {
  const c = ctx({}, 'chat.thread', { id: 'job:5' })
  const r = await plugin.pages.console.call(c)
  assert.equal(r.title, 'Execução #5 não existe mais')
  assert.deepEqual(r.actions, [])
  assert.ok(!r.compose)
  assert.match(r.messages[0].text, /apagada/)
  assert.ok(!/HTTP_404/.test(JSON.stringify(r)))
})

// ---- Contas, cotas e regras de modelo ------------------------------------------------------------------------------

test('contas: uma linha por conta com as cotas e o que bateu', async () => {
  const c = cmd({ '/api/contas': {
    contas: [{ id: 'claude-code', tipo: 'login', cotas: [{ conta: 'claude-code', janela: '7d', ate: '60%', usado: 61 }], bateu: { ao_bater: 'pular', motivo: 'cota de claude-code: 61% de 60% na janela 7d' } },
      { id: 'deepseek', tipo: 'chave', cotas: [] }],
    cotas: [], limites: [{ provedor: 'anthropic', janela: '7d', usado: 61 }]
  } }, {})
  const r = await plugin.commands.contas.run(c)
  assert.match(r.text, /^claude-code\s+login\s+61 de 60% \(7d\) {2}← cota de claude-code: 61% de 60% na janela 7d \(pular\)$/m)
  assert.match(r.text, /^deepseek\s+chave\s+sem cota$/m)
  assert.match(r.text, /Planos: anthropic 7d: 61%/)
})

test('cota: troca a da mesma conta e janela, mantém as outras; --tirar tira; sem --ate falha antes', async () => {
  const atual = { cotas: [{ conta: 'claude-code', janela: '7d', ate: '50%', ao_bater: 'pular' }, { conta: '*', janela: 'dia', ate: '40 passos', ao_bater: 'pular' }] }
  const c = cmd({ '/api/contas': atual }, { conta: 'claude-code', janela: '7d', ate: '60%', bater: 'parar' })
  await plugin.commands.cota.run(c)
  assert.deepEqual(c.pedidos[1], { method: 'PUT', url: '/api/contas', body: { cotas: [atual.cotas[1], { conta: 'claude-code', janela: '7d', ate: '60%', ao_bater: 'parar' }] } })
  const t = cmd({ '/api/contas': atual }, { conta: '*', janela: 'dia', tirar: true })
  await plugin.commands.cota.run(t)
  assert.deepEqual(t.pedidos[1].body, { cotas: [atual.cotas[0]] })
  await assert.rejects(plugin.commands.cota.run(cmd({ '/api/contas': atual }, { conta: 'x' })), /--ate/)
})

test('regras-aplicar: troca regras e grupos sem perder níveis nem etapas; JSON ruim falha antes', async () => {
  const c = cmd({ '/api/settings': { roteador: { teto: 'complexa', etapas: { plan: { modo: 'fixo', candidatos: ['codex:gpt-5'] } } } } },
    { config: '{"regras": [{"quando": {"etapa": "code"}, "usar": ["codex:gpt-5"]}]}' })
  const r = await plugin.commands['regras-aplicar'].run(c)
  assert.deepEqual(c.pedidos[1].body.roteador, { teto: 'complexa', etapas: { plan: { modo: 'fixo', candidatos: ['codex:gpt-5'] } }, regras: [{ quando: { etapa: 'code' }, usar: ['codex:gpt-5'] }] })
  assert.match(r.text, /1 regra/)
  await assert.rejects(plugin.commands['regras-aplicar'].run(cmd({}, { config: '{' })), /--config/)
  const l = await plugin.commands.regras.run(cmd({ '/api/settings': { roteador: { regras: [{ nome: 'R', quando: { etapa: ['code'] }, usar: ['codex:gpt-5'], como: 'peso' }] } } }, {}))
  assert.equal(l.text, '1. R: quando {"etapa":["code"]}, usar codex:gpt-5 (peso)')
})

test('simular: a correção vira a chave fix-N e o texto diz a escolha e cada regra', async () => {
  const c = cmd({ '/api/regras/simular': { rota: { agent: 'codex', model: 'gpt-5', motivo: 'regra forte' }, regras: [{ regra: 'forte', casou: true, motivo: 'casou' }] } },
    { etapa: 'fix', correcao: 3, config: '[{"nome": "forte", "usar": ["codex:gpt-5"]}]' })
  const r = await plugin.commands.simular.run(c)
  assert.deepEqual(c.pedidos[0].body, { etapa: 'fix', nivel: 'media', chave: 'fix-3', repo: null, regras: [{ nome: 'forte', usar: ['codex:gpt-5'] }] })
  assert.equal(r.text, 'fix: codex:gpt-5 (regra forte)\n  ✓ forte: casou')
})

test('console: a aba Contas e regras monta as regras e as cotas e recusa o que falta', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  assert.match(html, /\['contas', 'Agentes e contas'\]/)
  const trecho = html.slice(html.indexOf('const QUANDO_CAMPOS ='), html.indexOf('/** Uma barra de uso'))
  const { regrasDoFormulario, cotasDoFormulario } = new Function(`${trecho}; return { regrasDoFormulario, cotasDoFormulario }`)()
  assert.deepEqual(regrasDoFormulario([
    { nome: ' Simples ', etapa: 'code, fix', nivel: 'simples', usar: 'codex:gpt-5 70, codex:gpt-5-mini 30', como: 'peso', senao: 'seguir' },
    { etapa: 'fix', rodada: '2', usar: 'grupo:fortes', evitarCli: true, evitarConta: false, como: 'ordem' },
    { cliente: 'acme', nunca: 'claude-code:*' }
  ]), [
    { nome: 'Simples', quando: { etapa: ['code', 'fix'], nivel: ['simples'] }, usar: ['codex:gpt-5 70', 'codex:gpt-5-mini 30'], como: 'peso' },
    { quando: { etapa: ['fix'], rodada: 2 }, usar: ['grupo:fortes'], evitar: ['mesma-cli-do-coder'] },
    { quando: { cliente: ['acme'] }, nunca: ['claude-code:*'] }
  ])
  assert.throws(() => regrasDoFormulario([{ etapa: 'code' }]), /Regra 1: diga o que usar/)
  assert.throws(() => regrasDoFormulario([{ usar: 'codex:x', rodada: 'dois' }]), /rodada/)
  assert.deepEqual(cotasDoFormulario([{ conta: 'claude-code', janela: '7d', ate: '60 %', ao_bater: 'pular' }, { conta: '', ate: '' }, { conta: '*', janela: 'mes', ate: '30 USD', ao_bater: 'parar' }]),
    [{ conta: 'claude-code', janela: '7d', ate: '60 %', ao_bater: 'pular' }, { conta: '*', janela: 'mes', ate: '30 usd', ao_bater: 'parar' }])
  assert.throws(() => cotasDoFormulario([{ conta: 'x', ate: 'muito' }]), /Cota 1/)
})

test('leituras: o Explorador, o balão e a barra de status dividem as mesmas leituras por 5 s, e uma escrita esquece', async () => {
  plugin._validade(1)
  const respostas = {
    '/api/state': { workers: [{ name: 'w', online: true }], agents: [] },
    '/api/jobs/page': { rows: [], total: 0 },
    '/api/conversas': []
  }
  const urls = []
  const c = (method) => {
    const x = ctx(respostas, method)
    const send = x.http.send
    x.http.send = (req) => { urls.push(req.method + ' ' + req.url.split('?')[0]); return send(req) }
    return x
  }
  await plugin.pages.console.call(c('status'))
  const primeira = urls.length
  await plugin.pages.console.call(c('status'))
  assert.equal(urls.length, primeira, 'a segunda volta dentro de 5 s não vai ao orquestrador')
  // Uma escrita (send) esquece o que estava guardado.
  await plugin.pages.console.call(c('chat.threads'))
  const depois = urls.length
  plugin._esquecer()
  await plugin.pages.console.call(c('status'))
  assert.ok(urls.length > depois)
})

test('console: Chaves de IA monta o nome com o escopo, agrupa por chave e cifra para os workers com chave pública', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const ini = html.indexOf('// ---- Chaves de IA no cofre (início)')
  const fim = html.indexOf('// ---- Chaves de IA no cofre (fim)')
  assert.ok(ini > 0 && fim > ini)
  const { nomeDaChave, escopoEmPalavras, chavesPorNome, destinatarios } = new Function(`${html.slice(ini, fim)}; return { nomeDaChave, escopoEmPalavras, chavesPorNome, destinatarios }`)()
  assert.equal(nomeDaChave('ANTHROPIC_API_KEY', ''), 'ANTHROPIC_API_KEY')
  assert.equal(nomeDaChave('ANTHROPIC_API_KEY', 'empresa'), 'ANTHROPIC_API_KEY@empresa')
  assert.equal(nomeDaChave('OPENAI_API_KEY', 'cliente:acme'), 'OPENAI_API_KEY@cliente:acme')
  assert.throws(() => nomeDaChave('OPENCODE_MODEL', 'empresa'), /não tem escopo/)
  assert.throws(() => nomeDaChave('ANTHROPIC_API_KEY', 'Cliente:ACME'), /Escopo inválido/)
  assert.throws(() => nomeDaChave('', ''), /variável/)
  assert.deepEqual(['X', 'X@empresa', 'X@cliente:acme'].map(escopoEmPalavras), ['sem escopo (operador)', 'conta empresa', 'cliente acme'])
  assert.deepEqual(chavesPorNome([
    { worker: 'w2', var: 'ANTHROPIC_API_KEY@cliente:acme', set_at: '2026-12-09T10:00:00Z' },
    { worker: 'w1', var: 'ANTHROPIC_API_KEY@cliente:acme', set_at: '2026-12-09T11:00:00Z' },
    { worker: 'w1', var: 'ANTHROPIC_API_KEY', set_at: '2026-12-08T10:00:00Z' }
  ]), [
    { nome: 'ANTHROPIC_API_KEY', workers: ['w1'], quando: '2026-12-08T10:00:00Z' },
    { nome: 'ANTHROPIC_API_KEY@cliente:acme', workers: ['w2', 'w1'], quando: '2026-12-09T11:00:00Z' }
  ])
  assert.deepEqual(destinatarios([
    { name: 'w1', public_key: 'AAA=' },
    { name: 'w2', public_key: 'BBB=', public_key_pq: 'CCC=' },
    { name: 'w3', public_key: '' }
  ]), [{ id: 'w1', publicKey: 'AAA=' }, { id: 'w2', publicKey: 'BBB=', publicKeyPq: 'CCC=' }])
  // O valor nunca passa pela página: só vvpost.secrets.seal, e o PUT leva os envelopes que voltaram.
  assert.match(html, /vvpost\.secrets\.seal\(\{ name: segredo, as: nome, recipients: workers \}\)/)
  assert.match(html, /api\('PUT', `\/api\/agent-keys\/\$\{encodeURIComponent\(nome\)\}`, \{ sealed: r\.sealed \}\)/)
})

test('console: Contas agrupa por CLI do catálogo, monta a conta do assistente e troca só as cotas da conta', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const ini = html.indexOf('// ---- Contas: resumo e assistente (início)')
  const fim = html.indexOf('// ---- Contas: resumo e assistente (fim)')
  assert.ok(ini > 0 && fim > ini)
  const { resumoDasContas, segredosDaForma, contaDoAssistente, trocarCotas, pctDaCota } = new Function('lista',
    `${html.slice(ini, fim)}; return { resumoDasContas, segredosDaForma, contaDoAssistente, trocarCotas, pctDaCota }`)(
    (t) => String(t || '').split(',').map((x) => x.trim()).filter(Boolean))
  const cat = {
    'claude-code': { rotulo: 'Claude Code', origem: 'kit cli-claude-code', maquinas: [{ nome: 'pc', online: true, instalada: true }, { nome: 'velho', online: false, instalada: true }],
      metodos: [{ id: 'assinatura', forma: 'login', cobranca: 'assinatura' },
        { id: 'gateway', forma: 'direto', segredos: [{ var: 'ANTHROPIC_AUTH_TOKEN' }], campos: [{ var: 'ANTHROPIC_BASE_URL', rotulo: 'Endereço do gateway' }, { var: 'EXTRA', opcional: true }] }] },
    codex: { rotulo: 'Codex', maquinas: [], metodos: [{ id: 'api', forma: 'chave', segredos: [{ var: 'CODEX_API_KEY' }] }] }
  }
  // A ordem é a do catálogo; conta sem CLI conhecida vai num grupo dela; só as máquinas no ar contam.
  const r = resumoDasContas([
    { id: 'claude-code', cli: 'claude-code', pronta: true },
    { id: 'empresa', cli: 'claude-code', pronta: false, faltam: [{ o_que: 'entrar' }] },
    { id: 'deepseek', tipo: 'chave', pronta: true, bateu: { ao_bater: 'pular' } }
  ], cat)
  assert.deepEqual(r.map((g) => [g.cli, g.rotulo, g.contas.length, g.prontas, g.pendentes, g.bateram, g.maquinas]), [
    ['claude-code', 'Claude Code', 2, 1, 1, 0, ['pc']], ['codex', 'Codex', 0, 0, 0, 0, []], ['', 'Outras chaves', 1, 1, 0, 1, []]])
  assert.deepEqual(segredosDaForma(cat['claude-code'].metodos[1], 'gw').map((s) => s.nome), ['ANTHROPIC_AUTH_TOKEN@gw'])
  // Login pede a máquina; a direta pede os campos obrigatórios e nunca leva o segredo.
  assert.deepEqual(contaDoAssistente({ cli: 'claude-code', metodo: 'assinatura', id: ' Pessoal ', nome: 'Pessoal', maquina: 'pc', pasta: '', etiquetas: 'pessoal' }, cat, []),
    { id: 'pessoal', cli: 'claude-code', metodo: 'assinatura', nome: 'Pessoal', maquina: 'pc', etiquetas: ['pessoal'] })
  assert.throws(() => contaDoAssistente({ cli: 'claude-code', metodo: 'assinatura', id: 'x', maquina: '' }, cat, []), /máquina/)
  assert.deepEqual(contaDoAssistente({ cli: 'claude-code', metodo: 'gateway', id: 'gw', campos: { ANTHROPIC_BASE_URL: ' https://llm.x ', EXTRA: '' } }, cat, []),
    { id: 'gw', cli: 'claude-code', metodo: 'gateway', config: { ANTHROPIC_BASE_URL: 'https://llm.x' } })
  assert.throws(() => contaDoAssistente({ cli: 'claude-code', metodo: 'gateway', id: 'gw', campos: {} }, cat, []), /Endereço do gateway/)
  assert.throws(() => contaDoAssistente({ cli: 'codex', metodo: 'api', id: 'gw' }, cat, [{ id: 'gw' }]), /Já existe/)
  assert.deepEqual(contaDoAssistente({ cli: 'codex', metodo: 'api', id: 'gw' }, cat, [{ id: 'gw' }], 'gw'), { id: 'gw', cli: 'codex', metodo: 'api' })
  assert.throws(() => contaDoAssistente({ cli: 'codex', metodo: 'api', id: 'Com Espaço' }, cat, []), /nome curto/)
  assert.throws(() => contaDoAssistente({ cli: 'nada' }, cat, []), /CLI/)
  assert.deepEqual(trocarCotas([{ conta: 'a', janela: '7d' }, { conta: '*', janela: 'mes' }], 'a', [{ conta: 'a', janela: '5h' }]),
    [{ conta: '*', janela: 'mes' }, { conta: 'a', janela: '5h' }])
  assert.equal(pctDaCota({ ate: '30 usd', usado: 15 }), 50)
  assert.equal(pctDaCota({ ate: '60%', usado: null }), 0)
})

test('console: Instalação separa as CLIs de agente (kits cli-*, dos plugins de CLI) dos outros kits', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8').replace(/\r\n/g, '\n')
  const ini = html.indexOf('function separarKits(')
  const separarKits = new Function(`${html.slice(ini, html.indexOf('\n}\n', ini) + 2)}; return separarKits`)()
  const c = (id) => ({ x: { id } })
  const r = separarKits([c('cli-codex'), c('ps1'), c('cli-claude-code'), c('video')])
  assert.deepEqual(r.clis.map((x) => x.x.id), ['cli-codex', 'cli-claude-code'])
  assert.deepEqual(r.outros.map((x) => x.x.id), ['ps1', 'video'])
  assert.match(html, /Nenhuma CLI instalada/)
})

test('manifesto: a página pede secrets e exige o VVPost que tem vvpost.secrets', () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  assert.deepEqual(m.contributes.pages[0].secrets, { seal: true })
  // A partir da 0.24.0, as CLIs de agente vêm dos plugins de CLI (contributes.kits, VVPost 0.5.22-beta); a 0.27.0 manda
  // os commits com onlyNew (VVPost 0.5.24-beta); a 0.30.0 marca o effect dos comandos para as travas da central (0.5.26-beta);
  // a 0.38.0 traz as ferramentas do relay, que o chat chama pelo MCP do VVPost no modo relay (0.5.42-beta).
  // A 0.39.0 segue nela: o gate do relay (VVPost 0.5.44-beta) chama os mesmos comandos, e sem o gate eles valem direto.
  // A 0.40.0 também: a imagem do ler vai em imagens, e um VVPost que ainda não a mostra ignora o campo.
  // A 0.46.5 exige seleção explícita do kit de rede.
  assert.equal(m.engines.vvpost, '>=0.5.62-beta')
})

test('instalação: os kits vão por cima da imagem do worker, e a aba só manda ids ao VVPost', () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  const c = m.contributes.pages[0].containers
  const compose = fs.readFileSync(path.join(__dirname, c.compose), 'utf8').replace(/\r\n/g, '\n')
  assert.ok(c.images.includes(c.kits.base))
  assert.match(c.kits.base, /vvbuilder-worker:/)
  assert.match(compose, new RegExp('^  worker:\\n    image: ' + c.kits.base.replace(/[.]/g, '\\.') + '$', 'm'))
  // O sandbox de cada execução usa a mesma imagem do worker: o VVPost troca as duas pela montada.
  assert.ok(compose.includes('VVBUILDER_SANDBOX_IMAGE: ' + c.kits.base))
  const html = fs.readFileSync(path.join(__dirname, 'ui', 'console.html'), 'utf8')
  assert.match(html, /vvpost\.containers\.kits\.choose\(ids\)/)
  assert.match(html, /vvpost\.containers\.kits\.source\(\)/)
  // A página nunca passa caminho: source() abre o diálogo do VVPost.
  assert.doesNotMatch(html, /kits\.source\(\s*['"`]/)
})

test('chat.thread: o agora da execução rodando, com os arquivos escritos, e só as linhas novas a cada volta', async () => {
  let volta = 0
  const logs = (url) => {
    volta++
    if (volta === 1) {
      assert.match(url, /step=code&after=0$/)
      return [
        { id: 10, at: '2026-12-09T20:50:00Z', text: '[claude] → Write /data/work/job-2/repo/src/app.js' },
        { id: 11, at: '2026-12-09T20:50:05Z', text: '[claude] → Edit /data/work/job-2/repo/test/tasks.test.js' },
        { id: 12, at: '2026-12-09T20:50:06Z', text: '[claude] ← erro: nada' },
        { id: 14, at: '2026-12-09T20:50:07Z', text: '$ claude -p Você é o Coder --output-format stream-json' },
        { id: 15, at: '2026-12-09T20:50:07Z', text: '[sandbox] contêiner do job criado' },
        { id: 16, at: '2026-12-09T20:50:08Z', text: '[claude] sessão abc com claude-opus-5-5' }
      ]
    }
    assert.match(url, /after=16$/)
    return [{ id: 17, at: '2026-12-09T20:50:09Z', text: '[claude] → Bash node --test' }]
  }
  const respostas = {
    '/api/jobs/2': { job: { id: 2, title: 'API de tarefas', status: 'running', current_step: 'code', repo: 'x' }, tasks: [{ key: 'code', status: 'running', claimed_at: '2026-12-09T20:49:00Z' }] },
    '/api/jobs/2/canal': [],
    '/api/jobs/2/logs': logs
  }
  const r = await plugin.pages.console.call(ctx(respostas, 'chat.thread', { id: 'job:2' }))
  assert.deepEqual(r.live, { text: 'Coder: editando test/tasks.test.js', at: '2026-12-09T20:50:05Z', files: ['test/tasks.test.js', 'src/app.js'] })
  const r2 = await plugin.pages.console.call(ctx(respostas, 'chat.thread', { id: 'job:2' }))
  assert.deepEqual(r2.live, { text: 'Coder: rodando node --test', at: '2026-12-09T20:50:09Z', files: ['test/tasks.test.js', 'src/app.js'] })
  // A execução que não roda não tem agora.
  const parada = await plugin.pages.console.call(ctx({ ...respostas, '/api/jobs/2': { job: { id: 2, status: 'awaiting_approval', current_step: 'review' }, tasks: [] } }, 'chat.thread', { id: 'job:2' }))
  assert.equal(parada.live, undefined)
})

test('explorer: a execução rodando lista os arquivos que o agente já mexeu', async () => {
  const c = ctx({
    '/api/jobs/page': (url) => (url.includes('running') ? { rows: [{ id: 3, status: 'running', current_step: 'spec', title: 'X' }], total: 1 } : { rows: [], total: 0 }),
    '/api/jobs/3/logs': [{ id: 1, at: '2026-12-09T20:50:00Z', text: '[claude] → mcp__vvpost__backend_contract {}' }, { id: 2, at: '2026-12-09T20:50:01Z', text: '[claude] → Write /data/work/job-3/repo/vvpost/requisitos/req-01.md' }],
    '/api/projetos': [],
    '/api/repos': []
  }, 'explorer', {})
  const r = await plugin.pages.console.call(c)
  const rodando = JSON.stringify(r).includes('vvpost/requisitos/req-01.md')
  assert.ok(rodando, 'o arquivo escrito aparece debaixo da execução rodando')
})

test('console: a aba Uso e custo tem o que o painel do VVBuilder mostra (resumo, desempenho, custo e prova)', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('// ---- Uso e custo'), html.indexOf('// ---- Etapas'))
  for (const rota of ['/api/metrics/resumo?days=', "'/api/metrics?days='", '/api/usage?days=', "'/api/benchmarks'", '/api/benchmarks/conjunto', '/cancel', '/api/esteira/sintetico/nucleo']) assert.ok(trecho.includes(rota), rota)
  // Tudo da API entra por el() (texto), nunca como HTML.
  assert.doesNotMatch(trecho, /innerHTML/)
  const fns = new Function('usd', 'num', `${trecho.slice(trecho.indexOf('const pct ='), trecho.indexOf('const stat ='))}; return { variacao, rodadaDoFormulario, dur, tok }`)(
    (v) => '$' + Number(v).toFixed(2), (v) => String(v))
  // Melhor é verde: o V subindo e o US$ caindo; sem a janela anterior, neutro.
  assert.equal(fns.variacao({ v_por_job: 3 }, { v_por_job: 2 }, 'v_por_job', true, String).tom, 'ok')
  assert.equal(fns.variacao({ usd_por_job: 0.9 }, { usd_por_job: 0.5 }, 'usd_por_job', false, String).tom, 'err')
  assert.match(fns.variacao({ usd_por_job: 0.4 }, { usd_por_job: 0.5 }, 'usd_por_job', false, (x) => x.toFixed(1)).texto, /^▼ 0\.1 contra 0\.5$/)
  assert.deepEqual(fns.variacao({ acerto: 0.8 }, { acerto: null }, 'acerto', true, String), { texto: 'sem a janela anterior', tom: 'muted' })
  assert.equal(fns.variacao({ acerto: 0.8 }, { acerto: 0.8 }, 'acerto', true, String).texto, 'igual à janela anterior')
  assert.equal(fns.dur(45), '45 s')
  assert.equal(fns.dur(12000), '3 h 20 min')
  assert.equal(fns.tok(31000000), '31 mi')
  // A nova rodada do benchmark: só o marcado, limites do orquestrador e o teto em US$.
  const corpo = fns.rodadaDoFormulario({
    agentes: [{ agent: 'claude-code', marcado: true, model: ' claude-haiku-5-5 ' }, { agent: 'codex', marcado: false }],
    casos: [{ id: 'a', marcado: true }, { id: 'b', marcado: false }],
    repeticoes: '9', paralelo: '0', teto: '2.5', plano: 'nunca', nota: '  troca do prompt  '
  })
  assert.deepEqual(corpo, { agentes: [{ agent: 'claude-code', model: 'claude-haiku-5-5' }], casos: ['a'], repeticoes: 5, paralelo: 2, teto_usd: 2.5, plano: 'nunca', note: 'troca do prompt' })
  assert.throws(() => fns.rodadaDoFormulario({ agentes: [], casos: [{ id: 'a', marcado: true }] }), /ao menos um agente/)
  assert.throws(() => fns.rodadaDoFormulario({ agentes: [{ agent: 'x', marcado: true }], casos: [] }), /ao menos um caso/)
  assert.throws(() => fns.rodadaDoFormulario({ agentes: [{ agent: 'x', marcado: true }], casos: [{ id: 'a', marcado: true }], teto: '-1' }), /teto/)
})

test('console: o formulário do webhook de espera vira o corpo do PUT /api/webhook-espera', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const ini = html.indexOf('// ---- Webhook de espera (início)')
  const fim = html.indexOf('// ---- Webhook de espera (fim)')
  assert.ok(ini > 0 && fim > ini)
  const { cabecalhosDoTexto, webhookDoFormulario, MODELOS_WEBHOOK } = new Function(`${html.slice(ini, fim)}; return { cabecalhosDoTexto, webhookDoFormulario, MODELOS_WEBHOOK }`)()
  assert.deepEqual(cabecalhosDoTexto('Authorization: Bearer a:b\n\n  Title: VVB  '), { Authorization: 'Bearer a:b', Title: 'VVB' })
  assert.throws(() => cabecalhosDoTexto('sem dois pontos'), /Nome: valor/)
  // Novo: a url é obrigatória, e os cabeçalhos vão mesmo vazios.
  assert.deepEqual(webhookDoFormulario({ url: ' https://ntfy.sh ', metodo: 'POST', cabecalhos: '', corpo: MODELOS_WEBHOOK.ntfy.corpo, link: '', ligado: true, configurado: false }),
    { url: 'https://ntfy.sh', metodo: 'POST', corpo: MODELOS_WEBHOOK.ntfy.corpo, link: null, ligado: true, cabecalhos: {} })
  assert.throws(() => webhookDoFormulario({ url: '', configurado: false }), /Informe a url/)
  assert.throws(() => webhookDoFormulario({ url: 'ntfy.sh/x', configurado: false }), /http/)
  assert.throws(() => webhookDoFormulario({ url: 'https://x', corpo: '{"t": "{{pergunta}}"}' }), /\{\{pergunta\}\}/)
  assert.throws(() => webhookDoFormulario({ url: 'https://x', link: 'pc:8090' }), /painel/)
  // Gravado: url e cabeçalhos vazios ficam de fora (o orquestrador mantém os de antes).
  const r = webhookDoFormulario({ url: '', metodo: 'PUT', cabecalhos: '', corpo: '', link: 'http://192.168.0.5:8090', ligado: false, configurado: true })
  assert.deepEqual(r, { metodo: 'PUT', corpo: null, link: 'http://192.168.0.5:8090', ligado: false })
  // Os modelos só usam os campos que o orquestrador conhece, e o do Telegram é JSON válido depois de preenchido.
  for (const m of Object.values(MODELOS_WEBHOOK)) {
    if (m.corpo) assert.doesNotThrow(() => webhookDoFormulario({ url: 'https://x', corpo: m.corpo }))
  }
  const telegram = MODELOS_WEBHOOK.telegram.corpo.replace(/\{\{\s*\w+\s*\}\}/g, 'x')
  assert.equal(JSON.parse(telegram).text, 'x\nx\nx')
  // O cartão entra na aba Etapas e chama as rotas do orquestrador.
  assert.match(html, /webhookCard\(\)\]\)/)
  assert.match(html, /api\('PUT', '\/api\/webhook-espera', ler\(\)\)/)
  assert.match(html, /post\('\/api\/webhook-espera\/teste'\)/)
})

test('console: orquestrador fora do contrato vira uma frase sobre versões, não o TypeError cru (QA de UI)', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('function textoDoErro('), html.indexOf('/** Mensagem no topo'))
  const avisos = []
  const textoDoErro = new Function('console', `${trecho}; return textoDoErro`)({ warn: (...a) => avisos.push(a) })
  let cru
  try { undefined.status } catch (e) { cru = e }
  const texto = textoDoErro(cru)
  assert.doesNotMatch(texto, /Cannot read|undefined/)
  assert.match(texto, /versões compatíveis/)
  assert.equal(avisos.length, 1, 'o detalhe vai para o console de depuração')
  // Erro de rede e erro da API seguem com a mensagem deles.
  assert.equal(textoDoErro(new TypeError('fetch failed')), 'fetch failed')
  assert.equal(textoDoErro(new Error('GET /api/jobs: HTTP 500')), 'GET /api/jobs: HTTP 500')
  // E o console usa o texto em todo aviso de erro, sem e.message direto.
  assert.doesNotMatch(html, /aviso\(\(?e(rr)?\.message|aviso\(\(e && e\.message\)/)
})

test('conversa: Rodar os gates e Gates e Revisor só em edição entre turnos, e a mensagem da verificação', async () => {
  const conversa = (extra = {}) => ({ id: 9, titulo: 'Troque o 500', repo: 'loja', modo: 'edicao', status: 'conversa', diff_stat: ' src/app.js | 2 +-', mensagens: [
    { id: 1, turno: 1, autor: 'pessoa', por: 'vvpost', texto: 'Troque o 500' },
    { id: 2, turno: 2, autor: 'verificacao', texto: 'Gates falharam:\n- tests: falhou', info: { ok: false } }
  ], ...extra })
  const ids = (v) => v.actions.map((a) => a.id)
  const v = await plugin.pages.console.call(ctx({ '/api/conversas/9': conversa() }, 'chat.thread', { id: 'conversa:9' }))
  assert.deepEqual(ids(v), ['verificar', 'verify-security', 'verify-environment', 'verificar-revisor', 'preview-start', 'preview-status', 'preview-logs', 'preview-follow', 'preview-restart', 'preview-stop', 'preview-destroy', 'virar-job', 'encerrar'])
  assert.deepEqual([v.messages[1].from, v.messages[1].kind], ['Verificação', 'gates falharam'])
  const semMudanca = await plugin.pages.console.call(ctx({ '/api/conversas/9': conversa({ diff_stat: '' }) }, 'chat.thread', { id: 'conversa:9' }))
  assert.deepEqual(ids(semMudanca), ['verificar', 'verify-security', 'verify-environment', 'preview-start', 'preview-status', 'preview-logs', 'preview-follow', 'preview-restart', 'preview-stop', 'preview-destroy', 'virar-job', 'encerrar'])
  const leitura = await plugin.pages.console.call(ctx({ '/api/conversas/9': conversa({ modo: 'leitura' }) }, 'chat.thread', { id: 'conversa:9' }))
  assert.deepEqual(ids(leitura), ['virar-job', 'encerrar'])
  const rodando = await plugin.pages.console.call(ctx({ '/api/conversas/9': conversa({ status: 'running', turno_atual: 'verificar-3' }) }, 'chat.thread', { id: 'conversa:9' }))
  assert.deepEqual(ids(rodando), ['encerrar'])
  assert.match(rodando.detail, /verificando: gates/)
  const c = ctx({ '/api/conversas/9/verificar': { ok: true, turno: 3 } }, 'chat.action', { id: 'conversa:9', action: 'verificar-revisor' })
  const r = await plugin.pages.console.call(c)
  assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/conversas/9/verificar', body: { revisor: true, por: 'vvpost' } })
  assert.match(r.message, /gates e o Revisor/)
})

test('conversa: anexos do clipe sobem em base64 e vão na mensagem; executar com anexo pede Conversar', async () => {
  const subidos = []
  const anexo = (url, req) => {
    subidos.push([decodeURIComponent(url.split('nome=')[1]), Buffer.from(req.body, 'base64').toString()])
    return { sha256: String(subidos.length).repeat(64) }
  }
  const c = ctx({ '/api/conversas/anexos': anexo, '/api/conversas/9/mensagens': {} }, 'chat.send', { id: 'conversa:9', text: 'E este log?', attachments: [{ name: 'app log.txt', type: 'text/plain', size: 2, data: Buffer.from('oi').toString('base64') }, { name: 'tela.png', type: 'image/png', size: 3, data: Buffer.from('png').toString('base64') }] })
  await plugin.pages.console.call(c)
  assert.deepEqual(subidos, [['app log.txt', 'oi'], ['tela.png', 'png']])
  assert.ok(c.pedidos[0].url.includes('base64=true'))
  assert.deepEqual(c.pedidos.at(-1), { method: 'POST', url: '/api/conversas/9/mensagens', body: { texto: 'E este log?', por: 'vvpost', anexos: ['1'.repeat(64), '2'.repeat(64)] } })
  // Sem anexo, a mensagem vai como antes.
  const s = ctx({ '/api/conversas/9/mensagens': {} }, 'chat.send', { id: 'conversa:9', text: 'oi' })
  await plugin.pages.console.call(s)
  assert.deepEqual(s.pedidos, [{ method: 'POST', url: '/api/conversas/9/mensagens', body: { texto: 'oi', por: 'vvpost' } }])
  // O pedido novo: Conversar leva os anexos; Conversar aprovando liga a aprovação; Executar com anexo é recusado.
  const base = { '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: 'b'.repeat(40) }, '/api/conversas': { id: 9 }, '/api/conversas/anexos': { sha256: 'a'.repeat(64) } }
  const um = [{ name: 'tela.png', type: 'image/png', size: 3, data: Buffer.from('png').toString('base64') }]
  const nova = ctx(base, 'chat.create', { repo, text: 'O que há nesta tela?', action: 'conversar-aprovando', attachments: um })
  const r = await plugin.pages.console.call(nova)
  assert.deepEqual(nova.pedidos.find((p) => p.url === '/api/conversas').body, { repo: 'loja', titulo: 'O que há nesta tela?', mensagem: 'O que há nesta tela?', por: 'vvpost', anexos: ['a'.repeat(64)], aprovar_ferramentas: true })
  assert.match(r.message, /pede aqui antes/)
  await assert.rejects(plugin.pages.console.call(ctx(base, 'chat.create', { repo, text: 'Cubra', action: 'executar', attachments: um })), (e) => e.code === 'BAD_PARAMS' && /Conversar/.test(e.message))
})

test('conversa: o pedido de ferramenta aberto vira mensagem e Aprovar, Sempre e Negar; a caixa aceita anexos', async () => {
  const conversa = { id: 9, titulo: 'Troque o 500', repo: 'loja', modo: 'edicao', status: 'running', turno_atual: 'turno-2', aprovar_ferramentas: true, mensagens: [
    { id: 1, turno: 1, autor: 'pessoa', por: 'vvpost', texto: 'Olhe a tela', info: { anexos: [{ sha256: 'a'.repeat(64), nome: 'tela.png' }] } }
  ], permissoes: [{ id: 4, passo: 'turno-2', ferramenta: 'Bash', entrada: 'npm test', criada: '2026-12-14T15:00:00Z' }] }
  const v = await plugin.pages.console.call(ctx({ '/api/conversas/9': conversa }, 'chat.thread', { id: 'conversa:9' }))
  assert.deepEqual(v.actions.slice(0, 3).map((a) => [a.id, a.label]), [['ferramenta-aprovar-4', 'Aprovar Bash'], ['ferramenta-sempre-4', 'Sempre Bash'], ['ferramenta-negar-4', 'Negar']])
  assert.deepEqual(v.messages[0].attachments, [{ name: 'tela.png' }])
  assert.equal(v.messages[1].kind, 'pede Bash')
  assert.match(v.messages[1].text, /npm test/)
  assert.equal(v.compose.attachments.max, 10)
  for (const [acao, corpo, msg] of [
    ['ferramenta-aprovar-4', { aprovar: true, sempre: false, por: 'vvpost' }, /segue/],
    ['ferramenta-sempre-4', { aprovar: true, sempre: true, por: 'vvpost' }, /próximas/],
    ['ferramenta-negar-4', { aprovar: false, sempre: false, por: 'vvpost', motivo: 'rode só o lint' }, /Negada/]
  ]) {
    const c = ctx({ '/api/conversas/9/permissoes/4': { estado: 'ok' } }, 'chat.action', { id: 'conversa:9', action: acao, ...(corpo.motivo && { text: corpo.motivo }) })
    const r = await plugin.pages.console.call(c)
    assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/conversas/9/permissoes/4', body: corpo })
    assert.match(r.message, msg)
  }
  // Sem pedido aberto, os botões não aparecem.
  const sem = await plugin.pages.console.call(ctx({ '/api/conversas/9': { ...conversa, permissoes: [] } }, 'chat.thread', { id: 'conversa:9' }))
  assert.ok(!sem.actions.some((a) => a.id.startsWith('ferramenta-')))
  // Liberar tudo: com a aprovação ligada, o botão pede confirmação e manda ao orquestrador; liberada, ele some.
  assert.equal(v.actions[3].id, 'liberar-tudo')
  assert.ok(v.actions[3].confirm)
  assert.ok(sem.actions.some((a) => a.id === 'liberar-tudo'))
  const c = ctx({ '/api/conversas/9/liberar': { liberada: true, aprovadas: 1 } }, 'chat.action', { id: 'conversa:9', action: 'liberar-tudo' })
  assert.match((await plugin.pages.console.call(c)).message, /^Liberado: .*\(1 pedido\(s\) aberto\(s\) aprovado\(s\)\)\.$/)
  assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/conversas/9/liberar', body: { por: 'vvpost' } })
  const livre = await plugin.pages.console.call(ctx({ '/api/conversas/9': { ...conversa, permissoes: [], aprovar_ferramentas: false } }, 'chat.thread', { id: 'conversa:9' }))
  assert.ok(!livre.actions.some((a) => a.id === 'liberar-tudo'))
})

test('console: Conversas em paralelo grava a regra do painel e recusa fora de 1 a 20', async () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  assert.match(html, /conversasCard\(s\)/)
  const trecho = html.slice(html.indexOf('function conversasCard'), html.indexOf('// ---- Contas e regras'))
  const feitos = []
  const el = (tag, attrs = {}, ...filhos) => ({ tag, ...attrs, filhos: filhos.flat() })
  const conversasCard = new Function('el', 'api', 'falha', 'aviso', `${trecho}; return conversasCard`)(
    el, async (m, url, body) => feitos.push(['api', m, url, body]), (e) => feitos.push(['falha', e.message]), (t) => feitos.push(['aviso', t]))
  const card = conversasCard({ conversas_em_paralelo: 4 })
  const linha = card.filhos[0].filhos
  const [entrada, salvar] = [linha.find((x) => x.tag === 'input'), linha.find((x) => x.tag === 'button')]
  assert.equal(entrada.value, '4')
  assert.equal(conversasCard({}).filhos[0].filhos.find((x) => x.tag === 'input').value, '3')
  entrada.value = '6'
  await salvar.onclick()
  assert.deepEqual(feitos[0], ['api', 'PUT', '/api/settings', { conversas_em_paralelo: 6 }])
  assert.match(feitos[1][1], /Até 6 conversa/)
  entrada.value = '21'
  await salvar.onclick()
  assert.deepEqual(feitos[2], ['falha', 'Conversas em paralelo: um número de 1 a 20.'])
})

test('chat.thread e chat.action: o seletor de CLI, modelo e esforço da frente grava o override no VVBuilder', async () => {
  const estado = { agents: [
    { id: 'claude-code', label: 'Claude Code', installed: true, configured: true },
    { id: 'codex', label: 'Codex', installed: true, configured: true },
    { id: 'gemini', installed: true, configured: false },
    { id: 'auto', installed: true, configured: true }
  ] }
  const c = ctx({
    '/api/state': estado,
    '/api/jobs/5': { job: { id: 5, title: 'Paginação', status: 'running', repo: 'loja', ticket: { override: { agent: 'codex', esforco: 'high' } } } },
    '/api/jobs/5/canal': []
  }, 'chat.thread', { id: 'job:5' })
  const v = await plugin.pages.console.call(c)
  const [cli, modelo, esforco] = v.options
  assert.deepEqual(cli.choices.map((x) => x.value), ['', 'claude-code', 'codex'], 'só as CLIs prontas, sem o Automático')
  assert.equal(cli.value, 'codex')
  assert.equal(modelo.value, '')
  assert.ok(modelo.choices.some((x) => x.value === 'sonnet' && x.when.cli === 'claude-code'))
  assert.equal(esforco.value, 'high')
  assert.ok(!esforco.choices.some((x) => x.value === 'max' && x.when.cli === 'codex'), 'o Codex vai até xhigh')

  const a = ctx({ '/api/jobs/5/override': { id: 5, override: { agent: 'claude-code', model: 'opus', esforco: 'max' } } }, 'chat.action',
    { id: 'job:5', action: 'options', options: { cli: 'claude-code', model: 'opus', effort: 'max' } })
  const r = await plugin.pages.console.call(a)
  assert.deepEqual(a.pedidos[0], { method: 'POST', url: '/api/jobs/5/override', body: { agent: 'claude-code', model: 'opus', esforco: 'max' } })
  assert.match(r.message, /opus/)

  const volta = ctx({ '/api/jobs/7/override': { id: 7, override: null } }, 'chat.action', { id: 'conversa:7', action: 'options', options: { cli: '', model: 'opus', effort: 'low' } })
  const r2 = await plugin.pages.console.call(volta)
  assert.deepEqual(volta.pedidos[0].body, { agent: null, model: null, esforco: null }, 'Da regra na CLI volta tudo para as regras')
  assert.equal(volta.pedidos[0].url, '/api/jobs/7/override')
  assert.match(r2.message, /regras/)
})

test('chat.thread: sem CLI pronta nos workers (ou sem resposta do estado), a frente não mostra seletor', async () => {
  const c = ctx({ '/api/jobs/5': { job: { id: 5, title: 'x', status: 'running', repo: 'loja' } }, '/api/jobs/5/canal': [] }, 'chat.thread', { id: 'job:5' })
  assert.equal((await plugin.pages.console.call(c)).options, undefined)
})

test('chat.thread: resposta que é só emoji vira reação na mensagem respondida (ou na última de outro), sem mensagem nova', async () => {
  const c = ctx({
    '/api/jobs/5': { job: { id: 5, title: 'x', status: 'running', repo: 'loja' } },
    '/api/jobs/5/canal': [
      { id: 1, de: 'pessoa:vvpost', para: 'coder', tipo: 'recado', texto: 'use Postgres', criado_em: '2026-12-14T10:00:00Z' },
      { id: 2, de: 'planner', para: 'todos', tipo: 'recado', texto: 'plano pronto', criado_em: '2026-12-14T10:01:00Z' },
      { id: 3, de: 'coder', para: 'pessoa', tipo: 'resposta', texto: ' 👍 ', responde_a: 1, criado_em: '2026-12-14T10:02:00Z' },
      { id: 4, de: 'coder', para: 'todos', tipo: 'recado', texto: '👀', criado_em: '2026-12-14T10:03:00Z' },
      { id: 5, de: 'coder', para: 'todos', tipo: 'recado', texto: '✅ feito', criado_em: '2026-12-14T10:04:00Z' },
      { id: 6, de: 'pessoa:vvpost', para: 'todos', tipo: 'recado', texto: '🎉', criado_em: '2026-12-14T10:05:00Z' }
    ]
  }, 'chat.thread', { id: 'job:5' })
  const v = await plugin.pages.console.call(c)
  assert.deepEqual(v.messages.map((m) => [m.id, m.text, m.reactions || []]), [
    [1, 'use Postgres', [{ emoji: '👍', from: 'Coder' }]],
    [2, 'plano pronto', [{ emoji: '👀', from: 'Coder' }]],
    [5, '✅ feito', []],
    [6, '🎉', []]
  ])
})

test('central.inbox e vvbuilder_inbox: o que as frentes escreveram para a central, e a resposta pelo canal com responde', async () => {
  const caixa = [
    { id: 4, job_id: 12, job_titulo: 'Paginação', job_status: 'running', de: 'coder', tipo: 'pergunta', texto: 'Postgres ou SQLite?', estado: 'aberta', criado_em: '2026-12-14T10:00:00Z' },
    { id: 9, job_id: 13, job_titulo: 'Login', job_status: 'running', de: 'planner', tipo: 'texto', texto: 'Plano pronto', estado: null, criado_em: '2026-12-14T10:05:00Z' }
  ]
  const c = ctx({ '/api/central/caixa': (url) => (assert.match(url, /desde=4/), caixa) }, 'central.inbox', { after: 4 })
  const r = await plugin.pages.console.call(c)
  assert.equal(r.cursor, 9)
  assert.deepEqual(r.items.map((i) => [i.id, i.thread, i.question || false]), [['9', 'job:13', false]], 'a aberta já vista não volta')
  assert.match(r.items[0].reply, /reply_to: 9/)

  const lista = await plugin.commands.caixa.run({ ...ctx({ '/api/central/caixa': caixa }), args: {} })
  assert.match(lista.text, /#12 Paginação · mensagem 4 de coder \(pergunta aberta\): Postgres ou SQLite\?/)
  assert.equal(lista.itens[0].aberta, true)

  const m = { ...ctx({ '/api/jobs/12/canal': { id: 20 } }), args: { id: 12, texto: 'Postgres', responde: 4 }, origin: 'central' }
  const out = await plugin.commands.mensagem.run(m)
  assert.deepEqual(m.pedidos[0].body, { texto: 'Postgres', para: 'todos', por: 'central', responde_a: 4 })
  assert.match(out.text, /resposta à mensagem 4/)
})

test('chat.thread: a mensagem de outra frente aparece como o papel daquela execução, e a da central como Central', async () => {
  const c = ctx({
    '/api/jobs/5': { job: { id: 5, title: 'x', status: 'running', repo: 'loja' } },
    '/api/jobs/5/canal': [
      { id: 1, de: 'job:12:coder', para: 'todos', tipo: 'pergunta', texto: 'qual a tabela?', estado: 'aberta', criado_em: '2026-12-14T10:00:00Z' },
      { id: 2, de: 'central', para: 'coder', tipo: 'resposta', texto: 'Postgres', responde_a: 1, criado_em: '2026-12-14T10:01:00Z' }
    ]
  }, 'chat.thread', { id: 'job:5' })
  const v = await plugin.pages.console.call(c)
  assert.deepEqual(v.messages.map((m) => m.from), ['#12 Coder', 'Central'])
})

test('central.inbox: cadastra o Git do workspace aberto, pede o envio dos commits e o vvbuilder_create_job sem --repo usa ele', async () => {
  const c = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: 'a'.repeat(40), default_branch: 'main' }, '/api/central/caixa': [] }, 'central.inbox', { after: 0, repo })
  const r = await plugin.pages.console.call(c)
  assert.equal(c.pedidos.find((p) => p.url === '/api/repos/vvpost').body.name, 'loja')
  assert.equal(r.sync.url, '/api/repos/loja/vvpost')
  // O VVBuilder já conhecia outro repositório (o demo-api): o pedido vai para o do workspace, sem perguntar.
  const p = { ...ctx({ '/api/repos': [{ name: 'demo-api' }, { name: 'loja' }], '/api/jobs': { id: 3 } }), args: { texto: 'API de reservas', objetivo: 'reservas', pronto: 'cenários', area: 'src/', 'nao-tocar': 'gates' }, origin: 'central' }
  const out = await plugin.commands.pedir.run(p)
  assert.equal(p.pedidos.find((x) => x.url === '/api/jobs').body.repo, 'loja')
  assert.match(out.text, /#3 aberta em loja/)
})

test('central.inbox: a entrega na principal do VVBuilder vem como vvbuilder/principal e a central é avisada uma vez', async () => {
  plugin._esquecer()
  const estado = { head: 'c'.repeat(40), default_branch: 'main', origem: 'vvbuilder' }
  const c = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': estado, '/api/central/caixa': [] }, 'central.inbox', { after: 0, repo })
  const r = await plugin.pages.console.call(c)
  assert.deepEqual(r.receive, { url: '/api/repos/loja/vvpost/principal', branch: 'vvbuilder/principal' })
  assert.equal(r.items.length, 1)
  assert.match(r.items[0].text, /project_git \{ op: "merge", branch: "vvbuilder\/principal" \}/)
  assert.equal(r.items[0].id, 'principal:' + 'c'.repeat(40))
  // A leitura seguinte, com o mesmo head: nada de novo, nem receive.
  const de = await plugin.pages.console.call(ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': estado, '/api/central/caixa': [] }, 'central.inbox', { after: 0, repo }))
  assert.equal(de.receive, undefined)
  assert.equal(de.items.length, 0)
})

// ---- O relay: pronto sem chave, "VVBuilder (relay)" no balão e só o log, sem caixa de escrever ----------

test('relay: o preparo conta o relay instalado como agente pronto, mesmo sem configured do worker antigo', async () => {
  const estado = { workers: [{ online: true }], agents: [{ id: 'auto', installed: true, configured: false }, { id: 'acp-relay', installed: true, configured: false }] }
  const r = await plugin.pages.console.call(ctx({ ...fila, '/api/state': estado, '/api/conversas': [] }, 'chat.threads'))
  const agente = r.setup.find((s) => s.id === 'agente')
  assert.equal(agente.done, true)
  assert.match(agente.detail, /Relay: quem conduz/)
  const semRelay = await plugin.pages.console.call(ctx({ ...fila, '/api/state': { ...estado, agents: [{ id: 'acp-relay', installed: false, configured: false }] } }, 'chat.threads'))
  assert.equal(semRelay.setup.find((s) => s.id === 'agente').done, false)
})

test('relay: com o MCP do VVPost desligado e só o relay pronto, o passo dos agentes falta, com o botão de ligar o túnel', async () => {
  const estado = { workers: [{ online: true }], agents: [{ id: 'acp-relay', installed: true, configured: true }] }
  const parado = await plugin.pages.console.call(ctx({ ...fila, '/api/state': estado, '/api/conversas': [] }, 'chat.threads', { relay: { pronto: false } }))
  const agente = parado.setup.find((s) => s.id === 'agente')
  assert.equal(agente.done, false)
  assert.match(agente.detail, /MCP do VVPost está desligado/)
  assert.deepEqual(agente.action, { label: 'Ligar o túnel', relay: true })
  // No ar, ou sem o campo (um VVPost antigo), o relay conta como pronto.
  for (const params of [{ relay: { pronto: true } }, {}]) {
    const r = await plugin.pages.console.call(ctx({ ...fila, '/api/state': estado, '/api/conversas': [] }, 'chat.threads', params))
    assert.equal(r.setup.find((s) => s.id === 'agente').done, true)
  }
  // Com uma CLI com login além do relay, o desligado não trava.
  const comCli = { ...estado, agents: [...estado.agents, { id: 'claude-code', installed: true, configured: true }] }
  const r = await plugin.pages.console.call(ctx({ ...fila, '/api/state': comCli, '/api/conversas': [] }, 'chat.threads', { relay: { pronto: false } }))
  assert.equal(r.setup.find((s) => s.id === 'agente').done, true)
})

test('relay: Executar e Conversar com o MCP do VVPost desligado e só o relay dizem o que falta e não abrem nada', async () => {
  const estado = { workers: [{ online: true }], agents: [{ id: 'acp-relay', installed: true, configured: true }] }
  for (const action of ['executar', 'conversar']) {
    const c = ctx({ '/api/state': estado }, 'chat.create', { text: 'cubra o login', action, relay: { pronto: false } })
    await assert.rejects(plugin.pages.console.call(c), (e) => e.code === 'RELAY_OFF' && /ligue o túnel/.test(e.message))
    assert.equal(c.pedidos.filter((x) => x.method === 'POST').length, 0)
  }
})

test('relay: a execução no relay aparece como VVBuilder (relay), com o log das ações e sem caixa de escrever', async () => {
  const pronto = { workers: [{ online: true }], agents: [{ id: 'acp-relay', installed: true, configured: true }] }
  const job = { id: 12, title: 'GET /pedidos/{id}', status: 'running', repo: 'loja', agent: 'acp-relay', current_step: 'spec' }
  const lista = await plugin.pages.console.call(ctx({
    '/api/state': pronto,
    '/api/jobs/page': (url) => (url.includes('running') ? { rows: [job] } : { rows: [] }),
    '/api/jobs/12/canal': [],
    '/api/conversas': []
  }, 'chat.threads'))
  assert.equal(lista.threads[0].title, 'VVBuilder (relay) · #12 GET /pedidos/{id}')
  const r = await plugin.pages.console.call(ctx({
    '/api/state': pronto,
    '/api/jobs/12': { job, tasks: [], events: [
      { id: 1, step: 'spec', at: '2026-12-17T10:00:00Z', kind: 'log', text: '[acp-relay] sessão abc (acp-relay)' },
      { id: 2, step: 'spec', at: '2026-12-17T10:01:00Z', kind: 'log', text: '[acp-relay] → vvpost.consultar' },
      { id: 3, step: 'spec', at: '2026-12-17T10:04:00Z', kind: 'log', text: '[acp-relay] ← erro em vvpost.consultar: o servidor MCP vvpost não respondeu a tools/call em 180 s' },
      { id: 4, step: 'spec', at: '2026-12-17T10:05:00Z', kind: 'log', text: '[acp-relay] → ler src/pedidos.py' },
      { id: 5, step: 'spec', at: '2026-12-17T10:05:01Z', kind: 'log', text: 'worker: outra linha' }
    ] },
    '/api/jobs/12/canal': [],
    '/api/jobs/12/logs': []
  }, 'chat.thread', { id: 'job:12' }))
  assert.equal(r.compose, undefined)
  assert.equal(r.options, undefined)
  assert.equal(r.relayThread.execucao, 12)
  assert.equal(r.relayThread.repo, 'loja')
  assert.equal(r.relayThread.passo, 'spec')
  assert.match(r.detail, /^VVBuilder \(relay\)/)
  assert.deepEqual(r.messages.map((m) => [m.from, m.kind, m.text]), [
    ['Agente (Relay)', 'ação · spec', 'vvpost.consultar'],
    ['Agente (Relay)', 'erro · spec', 'erro em vvpost.consultar: o servidor MCP vvpost não respondeu a tools/call em 180 s'],
    ['Agente (Relay)', 'ação · spec', 'ler src/pedidos.py']
  ])
  assert.ok(r.actions.some((a) => a.id === 'cancelar'))
})

test('relay: a execução de outra CLI segue com a caixa de escrever', async () => {
  const r = await plugin.pages.console.call(ctx({
    '/api/state': { agents: [] },
    '/api/jobs/13': { job: { id: 13, title: 'x', status: 'running', repo: 'loja', agent: 'codex' }, tasks: [], events: [] },
    '/api/jobs/13/canal': []
  }, 'chat.thread', { id: 'job:13' }))
  assert.ok(r.compose)
  assert.equal(r.title, '#13 x')
})

// ---- O relay no MCP do VVPost: as ferramentas vvbuilder_* que o chat chama (relay.js) --------------------------------

/** Um ctx de comando com respostas por "MÉTODO /caminho"; { status, corpo } muda o status, e uma função responde por pedido. */
function relayCtx(respostas, args = {}) {
  const pedidos = []
  return {
    pedidos,
    args,
    http: {
      async send(req) {
        const path = req.url.split('?')[0]
        pedidos.push({ method: req.method, url: req.url, timeoutMs: req.timeoutMs, body: req.body ? JSON.parse(req.body) : undefined })
        let r = respostas[req.method + ' ' + path]
        if (typeof r === 'function') r = r(req.url, pedidos.filter((p) => p.url.split('?')[0] === path).length)
        if (r === undefined) r = { status: 404, corpo: { detail: 'Not Found' } }
        const status = r && r.status && r.corpo !== undefined ? r.status : 200
        const corpo = r && r.status && r.corpo !== undefined ? r.corpo : r
        const body = corpo === null ? '' : JSON.stringify(corpo)
        return { status, body, json: () => JSON.parse(body) }
      }
    }
  }
}
const rodar = (nome, c) => plugin.commands[nome].run(c)

const ETAPA = ['listar-arquivos', 'ler-arquivo', 'buscar', 'escrever-arquivo', 'trocar-trecho', 'rodar-comando', 'ferramentas-do-passo',
  'esquema-da-ferramenta', 'chamar-ferramenta-do-passo', 'aguardar-resultado', 'entregar', 'desistir']

test('relay: o manifesto traz as 19 ferramentas do relay com o access do contrato, e as da etapa exigem o token', () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'vvpost-plugin.json'), 'utf8'))
  const itens = Object.fromEntries(m.contributes.commands.items.map((c) => [c.name, c]))
  const esperado = {
    'estado-da-esteira': 'read', 'modo-relay': 'write', 'listar-tarefas': 'read', 'pegar-tarefa': 'write', 'instrucoes-da-etapa': 'read',
    'listar-arquivos': 'read', 'ler-arquivo': 'read', buscar: 'read', 'escrever-arquivo': 'write', 'trocar-trecho': 'write', 'rodar-comando': 'write',
    'ferramentas-do-passo': 'read', 'esquema-da-ferramenta': 'read', 'chamar-ferramenta-do-passo': 'write', 'aguardar-resultado': 'read', entregar: 'write',
    'aguardar-tarefa': 'read', desistir: 'write', 'iniciar-projeto': 'write'
  }
  for (const [nome, acesso] of Object.entries(esperado)) {
    assert.equal(itens[nome] && itens[nome].access, acesso, nome)
    assert.equal(itens[nome].effect, nome === 'iniciar-projeto' ? 'start' : undefined, nome)
    assert.ok(itens[nome].description.length <= 600, nome)
  }
  for (const nome of [...ETAPA, 'instrucoes-da-etapa']) {
    const token = (itens[nome].args || []).find((a) => a.name === 'token')
    assert.ok(token && token.required && token.type === 'string', nome)
  }
  // Os do controller não levam token: o gate os chama sem token_etapa.
  for (const nome of ['estado-da-esteira', 'modo-relay', 'listar-tarefas', 'pegar-tarefa', 'aguardar-tarefa', 'iniciar-projeto']) {
    assert.ok(!(itens[nome].args || []).some((a) => a.name === 'token'), nome)
  }
  assert.deepEqual(itens['modo-relay'].args[0].enum, ['auto', 'ligado', 'desligado'])
  assert.deepEqual(itens['iniciar-projeto'].args.filter((a) => a.required).map((a) => a.name), ['projeto', 'texto'])
  assert.ok(itens.entregar.args.some((a) => a.name === 'resultado'))
  assert.equal(m.version, '0.46.7')
  // O VVPost recusa um plugin com mais de 40 comandos: a esteira (regras, propor, aplicar) é um só, montar-esteira.
  assert.ok(m.contributes.commands.items.length <= 48)
})

test('relay: estado_da_esteira diz o próximo passo (nada, pegar o que espera, retomar o largado) e o modo, sem cache', async () => {
  const vazio = relayCtx({ 'GET /api/relay/estado': { esperando: 0, em_andamento: [], ultima_atividade_ha_min: null } })
  const r = await rodar('estado-da-esteira', vazio)
  assert.match(r.text, /Próximo passo: Nada rodando e nenhum passo esperando\. Não há nada a fazer agora; não chame unlock\.$/)
  assert.equal(r.modo, undefined, 'orquestrador sem modo: nada inventado')
  const esperando = await rodar('estado-da-esteira', relayCtx({ 'GET /api/relay/estado': { esperando: 2, em_andamento: [], ultima_atividade_ha_min: 3, modo: 'auto', ativo: true } }))
  assert.match(esperando.text, /^Relay: modo auto, ativo \(toda etapa sem agente escolhido vem para o chat\)\.\nPassos esperando: 2\./)
  assert.match(esperando.text, /2 passo\(s\) esperando .*vvbuilder_claim_task.*chame vvbuilder_stage_instructions com o token.*chame unlock \(do VVPost\)/)
  assert.equal(esperando.modo, 'auto')
  assert.equal(esperando.ativo, true)
  const ocupado = await rodar('estado-da-esteira', relayCtx({ 'GET /api/relay/estado': { esperando: 1, em_andamento: [{ tarefa_id: 'abc', parado_ha_min: 2, acao_rodando: true, largado: false }] } }))
  assert.match(ocupado.text, /outra conversa está nele\. Não faça nada agora/)
  const largado = await rodar('estado-da-esteira', relayCtx({ 'GET /api/relay/estado': { esperando: 0, em_andamento: [{ tarefa_id: 'abc', parado_ha_min: 20, acao_rodando: false, largado: true }], modo: 'desligado', ativo: false } }))
  assert.match(largado.text, /^Relay: modo desligado, inativo\./)
  assert.match(largado.text, /O passo abc está em andamento, mas parado há 20 min.*vvbuilder_claim_task\(task_id='abc'\)/)
  // Duas leituras seguidas vão as duas ao orquestrador (o json() guardaria por 5 s), com o prazo longo.
  plugin._validade(1)
  const duas = relayCtx({ 'GET /api/relay/estado': { esperando: 0, em_andamento: [] } })
  await rodar('estado-da-esteira', duas)
  await rodar('estado-da-esteira', duas)
  assert.equal(duas.pedidos.length, 2)
  assert.ok(duas.pedidos.every((p) => p.timeoutMs === 45000))
})

test('relay: a vigia do VVPost lê só /api/relay/vigia (não conta como uso) e um VVBuilder sem a rota diz que não tem', async () => {
  const espera = relayCtx({ 'GET /api/relay/vigia': { esperando: true, tarefa_id: 't-9' } }, { vigia: true, espera: 99, campainha: true })
  const r = await rodar('estado-da-esteira', espera)
  assert.deepEqual([r.esperando, r.tarefa_id, r.suportada], [true, 't-9', true])
  assert.equal(espera.pedidos.length, 1)
  assert.equal(espera.pedidos[0].url, '/api/relay/vigia?espera=30&campainha=1')
  const nada = relayCtx({ 'GET /api/relay/vigia': { esperando: false } }, { vigia: true })
  const r2 = await rodar('estado-da-esteira', nada)
  assert.deepEqual([r2.esperando, r2.tarefa_id, r2.suportada], [false, undefined, true])
  assert.equal(nada.pedidos[0].url, '/api/relay/vigia?espera=25')
  // Sem a rota: nenhuma outra leitura (proxima e estado contariam como uso e deixariam o relay ativo).
  const velho = relayCtx({ 'GET /api/relay/estado': { esperando: 1 }, 'GET /api/relay/proxima': { tarefa_id: 'x' } }, { vigia: true })
  const r3 = await rodar('estado-da-esteira', velho)
  assert.deepEqual([r3.esperando, r3.suportada], [false, false])
  assert.deepEqual(velho.pedidos.map((p) => p.url), ['/api/relay/vigia?espera=25'])
})

test('relay: modo_relay grava o modo; outro valor falha antes de chegar ao orquestrador', async () => {
  const c = relayCtx({ 'POST /api/relay/modo': { modo: 'ligado', ativo: true } }, { modo: 'ligado' })
  const r = await rodar('modo-relay', c)
  assert.deepEqual(c.pedidos[0], { method: 'POST', url: '/api/relay/modo', timeoutMs: 45000, body: { modo: 'ligado' } })
  assert.match(r.text, /^Modo do relay: ligado: toda etapa com LLM sem agente escolhido .* O relay está ativo agora\.\nPróximo passo: /)
  assert.equal(r.ativo, true)
  const ruim = relayCtx({}, { modo: 'sempre' })
  await assert.rejects(rodar('modo-relay', ruim), /modo: auto, ligado, desligado/)
  assert.equal(ruim.pedidos.length, 0)
})

const etapaCode = { papel: 'Coder', instrucoes_papel: 'Implemente o pedido e confira com os testes.', acoes: { relay: ['listar', 'ler', 'buscar', 'escrever', 'trocar', 'rodar', 'mcp_listar', 'mcp_esquema', 'mcp_chamar'], ferramentas_do_passo: { permitir: null, bloquear: [] } }, formato_entrega: {} }
const etapaPlan = { papel: 'Planner', instrucoes_papel: 'Planeje; não escreva arquivos.', acoes: { relay: ['listar', 'ler', 'buscar', 'rodar', 'mcp_listar', 'mcp_esquema', 'mcp_chamar'], ferramentas_do_passo: { permitir: ['leitura'], bloquear: ['install_plugins'] } }, formato_entrega: {} }

test('relay: pegar_tarefa devolve o token, o papel, as ações e o pedido em partes; o próximo passo volta a instrucoes com o token', async () => {
  const prompt = 'x'.repeat(50000) + 'FIM'
  const primeira = relayCtx({ 'POST /api/relay/pegar': { id: 's1', repo: 'loja', job_id: 7, passo: 'code', prompt, mcps: ['vvpost'], token: 'tk1', ...etapaCode } })
  const r1 = await rodar('pegar-tarefa', primeira)
  assert.equal(r1.token, 'tk1')
  assert.equal(r1.papel, 'Coder')
  assert.deepEqual(r1.acoes, etapaCode.acoes)
  assert.deepEqual(r1.formato_entrega, {})
  assert.equal(r1.partes, 2)
  assert.match(r1.text, /^Tarefa s1 \(repositório loja, execução #7, passo code\), parte 1 de 2 do pedido\. Papel: Coder\./)
  assert.match(r1.text, /\nToken da etapa: tk1\. Passe o argumento token/)
  assert.match(r1.text, /\nImplemente o pedido e confira com os testes\.\n/)
  assert.match(r1.text, /Próximo passo: leia o resto do pedido com vvbuilder_claim_task\(task_id='s1', part=2\); então chame vvbuilder_stage_instructions\(token\)/)
  // A parte 2 sai do pedido guardado, sem pegar de novo (o orquestrador trocaria o token).
  const segunda = relayCtx({}, { 'tarefa-id': 's1', parte: 2 })
  const r2 = await rodar('pegar-tarefa', segunda)
  assert.equal(segunda.pedidos.length, 0)
  assert.equal(r2.token, undefined)
  assert.match(r2.text, /parte 2 de 2/)
  assert.match(r2.text, /O token da etapa é o que a parte 1 devolveu\./)
  assert.match(r2.text, /<pedido-do-passo>\nFIM\n<\/pedido-do-passo>\nPróximo passo: chame vvbuilder_stage_instructions\(token\)/)
  assert.match(r2.text, /mude com vvbuilder_write_file ou vvbuilder_replace_text/)
  // Sem o guardado (o processo do plugin reiniciou), não pega de novo sozinho (trocaria o token do chat sem ele saber):
  // diz para pegar a parte 1 outra vez, e só essa devolve o token novo.
  plugin._esquecer()
  const semGuardado = relayCtx({ 'POST /api/relay/pegar': { id: 's1', prompt, token: 'tk2', ...etapaCode } }, { 'tarefa-id': 's1', parte: 2 })
  const r3 = await rodar('pegar-tarefa', semGuardado)
  assert.equal(semGuardado.pedidos.length, 0)
  assert.equal(r3.ok, false)
  assert.match(r3.text, /não está mais guardada/)
  assert.match(r3.text, /sem parte: ela devolve o pedido desde o começo e um token novo/)
  const denovo = relayCtx({ 'POST /api/relay/pegar': { id: 's1', prompt, token: 'tk2', ...etapaCode } }, { 'tarefa-id': 's1' })
  const r4 = await rodar('pegar-tarefa', denovo)
  assert.deepEqual(denovo.pedidos[0].body, { tarefa_id: 's1' })
  assert.equal(r4.token, 'tk2')
  // O Planner não ouve falar de escrever; o papel que entrega JSON ouve falar do resultado.
  const plan = await rodar('pegar-tarefa', relayCtx({ 'POST /api/relay/pegar': { id: 's2', prompt: 'planeje', token: 'tp', ...etapaPlan } }))
  assert.doesNotMatch(plan.text, /escrever_arquivo|trocar_trecho/)
  assert.ok(!plan.acoes_da_etapa.includes('vvbuilder_write_file'))
  assert.ok(plan.acoes_da_etapa.includes('vvbuilder_submit_task'))
  const critique = await rodar('pegar-tarefa', relayCtx({ 'POST /api/relay/pegar': { id: 's3', prompt: 'revise', token: 'tc', papel: 'Revisor', acoes: { relay: ['ler'] }, formato_entrega: { resultado: 'json' } } }))
  assert.match(critique.text, /termine com vvbuilder_submit_task\(summary, result \(o JSON do papel\)\)/)
  const nada = await rodar('pegar-tarefa', relayCtx({ 'POST /api/relay/pegar': { status: 404, corpo: { erro: 'Nenhuma tarefa esperando.' } } }))
  assert.match(nada.text, /^Nenhuma tarefa esperando\.\nPróximo passo: chame vvbuilder_list_tasks/)
})

test('relay: instrucoes_da_etapa lê a etapa pelo token e mostra só as ações do papel; token inválido vira o rumo', async () => {
  const c = relayCtx({ 'GET /api/relay/etapa': { tarefa_id: 's2', job_id: 7, repo: 'loja', passo: 'plan', estado: 'em_andamento', ...etapaPlan } }, { token: 'tp/+' })
  const r = await rodar('instrucoes-da-etapa', c)
  assert.equal(c.pedidos[0].url, '/api/relay/etapa?token=tp%2F%2B')
  assert.equal(r.papel, 'Planner')
  assert.equal(r.token_etapa, 'tp/+')
  assert.deepEqual(r.acoes_da_etapa, ['vvbuilder_list_files', 'vvbuilder_read_file', 'vvbuilder_search', 'vvbuilder_run_command', 'vvbuilder_list_step_tools',
    'vvbuilder_get_tool_schema', 'vvbuilder_call_step_tool', 'vvbuilder_wait_for_result', 'vvbuilder_submit_task', 'vvbuilder_abandon_task'])
  assert.match(r.text, /^Etapa da tarefa s2 \(repositório loja, execução #7, passo plan\), em_andamento\. Papel: Planner\.\nPlaneje; não escreva arquivos\./)
  assert.match(r.text, /Ferramentas MCP do passo: só leitura; nunca install_plugins\./)
  assert.match(r.text, /\nPróximo passo: faça o papel com as ações da etapa: .*Não peça confirmação à pessoa dentro do ciclo\./)
  const vencido = await rodar('instrucoes-da-etapa', relayCtx({ 'GET /api/relay/etapa': { status: 403, corpo: { detail: { erro: 'Token da etapa inválido.', codigo: 'RELAY_TOKEN' } } } }, { token: 'velho' }))
  assert.equal(vencido.codigo, 'RELAY_TOKEN')
  assert.match(vencido.text, /^Token da etapa inválido\.\nPróximo passo: não use mais esse token\. Consulte vvbuilder_pipeline_status/)
  const sem = relayCtx({}, {})
  assert.equal((await rodar('instrucoes-da-etapa', sem)).codigo, 'SEM_TOKEN')
  assert.equal(sem.pedidos.length, 0)
})

test('relay: a etapa lista as ferramentas de plugin do worker que a esteira libera e diz como chamar pelo servidor kit', async () => {
  const kits = [{ ferramenta: 'vv-blender', plugin: 'vvpost-ferramenta-blender', uso: 'render: o PNG de uma cena | script: roda um .py' }]
  const r = await rodar('instrucoes-da-etapa', relayCtx({ 'GET /api/relay/etapa': { tarefa_id: 's1', ...etapaCode, acoes: { ...etapaCode.acoes, ferramentas_do_passo: { permitir: null, bloquear: [], kits } } } }, { token: 'tk' }))
  assert.match(r.text, /Ferramentas de plugin no worker: vv-blender \(vvpost-ferramenta-blender\): render: o PNG de uma cena \| script: roda um \.py\. /)
  assert.match(r.text, /vvbuilder_call_step_tool\(server='kit', tool='executar', arguments_json='\{"ferramenta": "vv-blender", "argumentos": \[\.\.\.\]\}'\)/)
  // Sem kits liberados, ou sem mcp_chamar no papel, a linha não aparece.
  const sem = await rodar('instrucoes-da-etapa', relayCtx({ 'GET /api/relay/etapa': { tarefa_id: 's1', ...etapaCode } }, { token: 'tk' }))
  assert.doesNotMatch(sem.text, /Ferramentas de plugin/)
  const semChamar = await rodar('instrucoes-da-etapa', relayCtx({ 'GET /api/relay/etapa': { tarefa_id: 's1', papel: 'Revisor', acoes: { relay: ['ler'], ferramentas_do_passo: { kits } } } }, { token: 'tk' }))
  assert.doesNotMatch(semChamar.text, /Ferramentas de plugin/)
})

test('relay: o ler de uma imagem devolve o texto sem o base64 e a imagem em imagens; o que não é imagem fica como texto', async () => {
  const png = Buffer.from('\x89PNG fake').toString('base64')
  const saida = `imagem: render.png (9 bytes, sha256 abc)\n[vvrelay:imagem]data:image/png;base64,${png}`
  const r = await rodar('ler-arquivo', relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a1', pronta: true, ok: true, saida } }, { caminho: 'render.png', token: 'tk' }))
  assert.deepEqual(r.imagens, [{ mimeType: 'image/png', data: png }])
  assert.match(r.text, /^imagem: render\.png \(9 bytes, sha256 abc\) \(a imagem vai junto, para você ver\)\nPróximo passo: /)
  assert.doesNotMatch(r.text, /base64/)
  // Também na espera (aguardar_resultado).
  const ag = await rodar('aguardar-resultado', relayCtx({ 'GET /api/relay/acoes/a2': { acao_id: 'a2', pronta: true, ok: true, saida } }, { 'acao-id': 'a2', token: 'tk' }))
  assert.deepEqual(ag.imagens, [{ mimeType: 'image/png', data: png }])
  // Tipo fora da lista, base64 quebrado ou marca sem dados: o texto fica como veio e sem imagens.
  for (const s of [`x\n[vvrelay:imagem]data:image/svg+xml;base64,${png}`, 'x\n[vvrelay:imagem]data:image/png;base64,@@', 'x\n[vvrelay:imagem]']) {
    const o = await rodar('ler-arquivo', relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a1', pronta: true, ok: true, saida: s } }, { caminho: 'a', token: 'tk' }))
    assert.equal('imagens' in o, false)
    assert.ok(o.text.startsWith(s))
  }
  const bin = await rodar('ler-arquivo', relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a1', pronta: true, ok: true, saida: 'binário: cena.glb (40 bytes, sha256 d1): fica no repositório do job e vai na entrega' } }, { caminho: 'cena.glb', token: 'tk' }))
  assert.equal('imagens' in bin, false)
})

test('relay: as ações da etapa levam o token; sem token, recusa local; o 403 do papel diz as permitidas', async () => {
  const c = relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a1', pronta: true, ok: true, saida: '1: oi' } }, { caminho: 'app.py', de: 2, token: 'tk' })
  const r = await rodar('ler-arquivo', c)
  assert.deepEqual(c.pedidos[0].body, { token: 'tk', tipo: 'ler', args: { caminho: 'app.py', de: 2, ate: 0 }, espera: 30 })
  assert.match(r.text, /^1: oi\nPróximo passo: /)
  // Não pronta: lê de novo até ficar pronta, com o token na query.
  const demora = relayCtx({
    'POST /api/relay/acoes': { acao_id: 'a2', pronta: false },
    'GET /api/relay/acoes/a2': (url, n) => (n < 2 ? { acao_id: 'a2', pronta: false } : { acao_id: 'a2', pronta: true, ok: false, saida: 'exit 1' })
  }, { comando: 'npm test', 'tarefa-id': 's1', token: 'tk' })
  const f = await rodar('rodar-comando', demora)
  assert.deepEqual(demora.pedidos[0].body, { token: 'tk', tarefa_id: 's1', tipo: 'rodar', args: { comando: 'npm test', tempo_s: 120 }, espera: 30 })
  assert.match(demora.pedidos[1].url, /^\/api\/relay\/acoes\/a2\?token=tk&espera=\d+$/)
  assert.match(f.text, /^FALHOU: exit 1\nPróximo passo: veja o erro/)
  assert.equal(f.ok, false)
  const conflito = await rodar('buscar', relayCtx({ 'POST /api/relay/acoes': { status: 409, corpo: { erro: "A tarefa s1 está 'entregue'." } } }, { padrao: 'TODO', token: 'tk' }))
  assert.match(conflito.text, /^A tarefa s1 está 'entregue'\.\nPróximo passo: consulte vvbuilder_list_tasks .*vvbuilder_claim_task/)
  const sumiu = await rodar('aguardar-resultado', relayCtx({}, { 'acao-id': 'zz', token: 'tk' }))
  assert.match(sumiu.text, /^Essa ação não existe ou o resultado já foi entregue\./)
  const args = relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a3', pronta: true, ok: true, saida: '{}' } }, { servidor: 'vvpost', ferramenta: 'consultar', 'argumentos-json': '{"q":1}', token: 'tk' })
  await rodar('chamar-ferramenta-do-passo', args)
  assert.deepEqual(args.pedidos[0].body.args, { servidor: 'vvpost', ferramenta: 'consultar', argumentos: { q: 1 } })
  await assert.rejects(rodar('chamar-ferramenta-do-passo', relayCtx({}, { servidor: 'v', ferramenta: 'f', 'argumentos-json': '{', token: 'tk' })), /não é JSON válido/)
  // Sem token, nenhuma ação da etapa chega ao orquestrador.
  const semArgs = { caminho: 'a', padrao: 'a', conteudo: 'x', antigo: 'a', novo: 'b', comando: 'ls', servidor: 's', ferramenta: 'f', 'acao-id': 'a1', resumo: 'r', motivo: 'm' }
  for (const nome of ETAPA) {
    const sem = relayCtx({}, semArgs)
    const out = await rodar(nome, sem)
    assert.equal(out.codigo, 'SEM_TOKEN', nome)
    assert.match(out.text, /^Falta o token da etapa.*\nPróximo passo: pegue a tarefa com vvbuilder_claim_task/, nome)
    assert.equal(sem.pedidos.length, 0, nome)
  }
  // O Planner tentando escrever: o orquestrador recusa pelo papel, e o texto diz o que vale.
  const papel = await rodar('escrever-arquivo', relayCtx({ 'POST /api/relay/acoes': { status: 403, corpo: { erro: 'O papel Planner não escreve.', codigo: 'RELAY_PAPEL', permitidas: ['listar', 'ler', 'rodar'] } } }, { caminho: 'a.py', conteudo: 'x', token: 'tp' }))
  assert.equal(papel.codigo, 'RELAY_PAPEL')
  assert.deepEqual(papel.permitidas, ['listar', 'ler', 'rodar'])
  assert.match(papel.text, /^O papel Planner não escreve\. Permitidas: vvbuilder_list_files, vvbuilder_read_file, vvbuilder_run_command\.\nPróximo passo: faça o papel só com as ações permitidas/)
  // O token que venceu no meio da espera.
  const meio = relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a4', pronta: false }, 'GET /api/relay/acoes/a4': { status: 403, corpo: { erro: 'A etapa foi encerrada.', codigo: 'RELAY_TOKEN' } } }, { caminho: '.', token: 'tk' })
  assert.equal((await rodar('listar-arquivos', meio)).codigo, 'RELAY_TOKEN')
})

test('relay: entregar leva o token e o resultado em JSON, espera o próximo passo e diz qual pegar; aguardar_tarefa diz quando a esteira terminou', async () => {
  const c = relayCtx({
    'POST /api/relay/entregar': { acao_id: 'e1', pronta: true, ok: true, saida: 'entregue' },
    'GET /api/relay/proxima': (url, n) => (n < 2 ? { vazia: true, terminou: true } : { tarefa_id: 's2', repo: 'loja' })
  }, { resumo: 'Filtro feito; testes passam.', 'tarefa-id': 's1', token: 'tk' })
  const r = await rodar('entregar', c)
  assert.deepEqual(c.pedidos[0].body, { token: 'tk', tarefa_id: 's1', resumo: 'Filtro feito; testes passam.', espera: 30 })
  assert.match(c.pedidos[1].url, /exceto=s1/)
  // Logo depois da entrega, "terminou" não vale: espera mais uma volta.
  assert.match(r.text, /^Entregue; o token desta etapa deixou de valer\. A esteira abriu o próximo passo: tarefa s2 \(repositório loja\)\.\nPróximo passo: NÃO pare .*vvbuilder_claim_task\(task_id='s2'\), chame vvbuilder_stage_instructions com o token/)
  // O Revisor entrega o JSON do papel em resultado: objeto ou texto JSON; outra coisa falha antes.
  const rev = relayCtx({ 'POST /api/relay/entregar': { acao_id: 'e2', pronta: true, ok: true, saida: 'entregue' }, 'GET /api/relay/proxima': { tarefa_id: 's3' } },
    { resumo: 'Revisado.', resultado: '{"aprovado": false, "achados": [{"arquivo": "a.py"}]}', token: 'tr' })
  await rodar('entregar', rev)
  assert.deepEqual(rev.pedidos[0].body, { token: 'tr', resumo: 'Revisado.', resultado: { aprovado: false, achados: [{ arquivo: 'a.py' }] }, espera: 30 })
  const obj = relayCtx({ 'POST /api/relay/entregar': { acao_id: 'e3', pronta: true, ok: true, saida: 'entregue' }, 'GET /api/relay/proxima': { tarefa_id: 's4' } }, { resumo: 'ok', resultado: { nota: 3 }, token: 'tr' })
  await rodar('entregar', obj)
  assert.deepEqual(obj.pedidos[0].body.resultado, { nota: 3 })
  await assert.rejects(rodar('entregar', relayCtx({}, { resumo: 'r', resultado: '[1]', token: 'tr' })), /resultado precisa ser um objeto JSON/)
  await assert.rejects(rodar('entregar', relayCtx({}, { resumo: 'r', resultado: '{', token: 'tr' })), /resultado não é JSON válido/)
  const vencido = await rodar('entregar', relayCtx({ 'POST /api/relay/entregar': { status: 403, corpo: { erro: 'Token já entregue.', codigo: 'RELAY_TOKEN' } } }, { resumo: 'r', token: 'velho' }))
  assert.equal(vencido.codigo, 'RELAY_TOKEN')
  const fim = await rodar('aguardar-tarefa', relayCtx({ 'GET /api/relay/proxima': { vazia: true, terminou: true } }))
  assert.match(fim.text, /terminou ou espera a pessoa\.\nPróximo passo: avise a pessoa e pare\.$/)
  const vazia = await rodar('aguardar-tarefa', relayCtx({ 'GET /api/relay/proxima': { vazia: true, terminou: false } }))
  assert.match(vazia.text, /A fila está vazia por enquanto.*\nPróximo passo: chame vvbuilder_wait_for_task/)
  const desistiu = relayCtx({ 'POST /api/relay/desistir': { ok: true } }, { motivo: 'O pedido contradiz o contrato.', token: 'tk' })
  assert.match((await rodar('desistir', desistiu)).text, /^Passo abandonado/)
  assert.deepEqual(desistiu.pedidos[0].body, { token: 'tk', motivo: 'O pedido contradiz o contrato.' })
})

const RESUMO = '**Operador:** relay · Coder · **Etapa:** code · **Job:** #7 (loja)\n\n| # | Ação | Alvo | Resultado | Tempo |\n| --- | --- | --- | --- | --- |\n| 1 | ler | app.py | ✅ | 1 s |\n'
const MODELO = 'Ao falar com a pessoa durante esta etapa, mostre o bloco resumo_md da última resposta como está.'
const comBloco = (antes, md = RESUMO) => antes + '\n\nResumo da execução (mostre como está):\n' + md.replace(/\s+$/, '') + '\n\nPróximo passo: '

test('relay: as ações da etapa repassam o resumo_md do orquestrador no objeto e, no texto, antes do próximo passo', async () => {
  const c = relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a1', pronta: true, ok: true, saida: '1: oi', resumo_md: RESUMO } }, { caminho: 'app.py', token: 'tk' })
  const r = await rodar('ler-arquivo', c)
  assert.equal(r.resumo_md, RESUMO)
  assert.ok(r.text.startsWith(comBloco('1: oi')), r.text)
  assert.equal(r.text.match(/Próximo passo:/g).length, 1)
  assert.equal(r.modelo_resposta, undefined)
  // A ação que demora: vale o resumo da última leitura (com a ação pronta); uma leitura sem ele não apaga o anterior.
  const demora = relayCtx({
    'POST /api/relay/acoes': { acao_id: 'a2', pronta: false, resumo_md: 'R0' },
    'GET /api/relay/acoes/a2': (url, n) => (n < 2 ? { acao_id: 'a2', pronta: false } : { acao_id: 'a2', pronta: true, ok: true, saida: 'ok', resumo_md: 'R2' })
  }, { comando: 'npm test', token: 'tk' })
  const d = await rodar('rodar-comando', demora)
  assert.equal(d.resumo_md, 'R2')
  assert.ok(d.text.startsWith(comBloco('ok', 'R2')))
  const parada = relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a3', pronta: false, resumo_md: 'R0' }, 'GET /api/relay/acoes/a3': { acao_id: 'a3', pronta: false } }, { caminho: '.', token: 'tk' })
  // Ainda rodando quando a espera do comando acaba: o resumo com a ação ⏳ que o servidor mandou.
  const p = await rodar('listar-arquivos', parada)
  assert.equal(p.pronta, false)
  assert.equal(p.resumo_md, 'R0')
  assert.ok(p.text.startsWith(comBloco('A ação a3 ainda está rodando no sandbox.', 'R0')))
  // aguardar_resultado lê GET /api/relay/acoes/{id}.
  const ag = await rodar('aguardar-resultado', relayCtx({ 'GET /api/relay/acoes/a9': { acao_id: 'a9', pronta: true, ok: false, saida: 'exit 1', resumo_md: 'R9' } }, { 'acao-id': 'a9', token: 'tk' }))
  assert.equal(ag.resumo_md, 'R9')
  assert.ok(ag.text.startsWith(comBloco('FALHOU: exit 1', 'R9')))
  // Orquestrador de antes (sem os campos), ou campo vazio: a saída fica como era.
  for (const extra of [{}, { resumo_md: '' }, { resumo_md: '   ' }, { resumo_md: 3 }]) {
    const velho = await rodar('ler-arquivo', relayCtx({ 'POST /api/relay/acoes': { acao_id: 'a1', pronta: true, ok: true, saida: '1: oi', ...extra } }, { caminho: 'app.py', token: 'tk' }))
    assert.match(velho.text, /^1: oi\nPróximo passo: /)
    assert.doesNotMatch(velho.text, /Resumo da execução/)
    assert.equal('resumo_md' in velho, false)
    assert.equal('modelo_resposta' in velho, false)
  }
})

test('relay: entregar põe o resumo da entrega antes do próximo passo; pegar e instrucoes_da_etapa repassam modelo_resposta', async () => {
  const c = relayCtx({
    'POST /api/relay/entregar': { acao_id: 'e1', pronta: true, ok: true, saida: 'entregue', resumo_md: RESUMO },
    'GET /api/relay/proxima': { tarefa_id: 's2', repo: 'loja' }
  }, { resumo: 'Feito.', token: 'tk' })
  const r = await rodar('entregar', c)
  assert.equal(r.resumo_md, RESUMO)
  assert.equal(r.entregue, true)
  assert.ok(r.text.startsWith(comBloco('Entregue; o token desta etapa deixou de valer. A esteira abriu o próximo passo: tarefa s2 (repositório loja).')), r.text)
  assert.match(r.text, /\n\nPróximo passo: NÃO pare /)
  const velho = await rodar('entregar', relayCtx({ 'POST /api/relay/entregar': { acao_id: 'e1', pronta: true, ok: true, saida: 'entregue' }, 'GET /api/relay/proxima': { tarefa_id: 's2' } }, { resumo: 'Feito.', token: 'tk' }))
  assert.match(velho.text, /^Entregue; .*\.\nPróximo passo: NÃO pare /)
  assert.equal('resumo_md' in velho, false)

  // pegar: modelo_resposta no objeto (o texto não muda sem resumo_md); a parte 2, do pedido guardado, também o traz.
  const prompt = 'x'.repeat(50000) + 'FIM'
  const pg = await rodar('pegar-tarefa', relayCtx({ 'POST /api/relay/pegar': { id: 'm1', prompt, token: 'tm', modelo_resposta: MODELO, ...etapaCode } }))
  assert.equal(pg.modelo_resposta, MODELO)
  assert.equal('resumo_md' in pg, false)
  assert.doesNotMatch(pg.text, /Resumo da execução/)
  const p2 = await rodar('pegar-tarefa', relayCtx({}, { 'tarefa-id': 'm1', parte: 2 }))
  assert.equal(p2.parte, 2)
  assert.equal(p2.modelo_resposta, MODELO)
  const pgVelho = await rodar('pegar-tarefa', relayCtx({ 'POST /api/relay/pegar': { id: 'm2', prompt: 'p', token: 'tv', ...etapaCode } }))
  assert.equal('modelo_resposta' in pgVelho, false)

  // instrucoes_da_etapa: os dois; o resumo antes do próximo passo.
  const et = await rodar('instrucoes-da-etapa', relayCtx({ 'GET /api/relay/etapa': { tarefa_id: 's1', job_id: 7, repo: 'loja', passo: 'code', ...etapaCode, resumo_md: RESUMO, modelo_resposta: MODELO } }, { token: 'tk' }))
  assert.equal(et.resumo_md, RESUMO)
  assert.equal(et.modelo_resposta, MODELO)
  assert.ok(et.text.includes('\n\nResumo da execução (mostre como está):\n' + RESUMO.trimEnd() + '\n\nPróximo passo: faça o papel'), et.text)
  assert.ok(et.text.indexOf('Token da etapa: tk.') < et.text.indexOf('Resumo da execução'))
  const etVelho = await rodar('instrucoes-da-etapa', relayCtx({ 'GET /api/relay/etapa': { tarefa_id: 's1', ...etapaCode } }, { token: 'tk' }))
  assert.doesNotMatch(etVelho.text, /Resumo da execução/)
  assert.match(etVelho.text, /\.\nPróximo passo: faça o papel/)
  assert.equal('modelo_resposta' in etVelho, false)
})

// ---- A origem do job: a entrega volta ao repositório de onde o pedido saiu -------------------------------------------

const wsLoja = {
  open: '/',
  shared: { state: { dir: '/home/p/loja', repo: true, top: '/home/p/loja', branch: 'main', head: 'b'.repeat(40), defaultBranch: 'main', remote: 'https://github.com/x/loja.git', name: 'loja', changes: 0 } },
  projects: []
}

test('origem: o pedido do balão leva a pasta e o remoto do Git; sem a pasta (VVPost antigo), nada muda', async () => {
  const c = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: 'b'.repeat(40) }, '/api/jobs': { id: 40 }, '/api/conversas': { id: 3 } }, 'chat.create', { repo, projects: wsLoja, text: 'Filtro', action: 'executar' })
  await plugin.pages.console.call(c)
  assert.deepEqual(c.pedidos.find((p) => p.url === '/api/jobs').body.origem, { caminho: '/home/p/loja', remoto: 'https://github.com/x/loja.git' })
  const conversa = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: 'b'.repeat(40) }, '/api/conversas': { id: 3 } }, 'chat.create', { repo, projects: wsLoja, text: 'Como?', action: 'conversar' })
  await plugin.pages.console.call(conversa)
  assert.deepEqual(conversa.pedidos.find((p) => p.url === '/api/conversas').body.origem, { caminho: '/home/p/loja', remoto: 'https://github.com/x/loja.git' })
  const antigo = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: 'b'.repeat(40) }, '/api/jobs': { id: 41 } }, 'chat.create', { repo, text: 'Filtro', action: 'executar' })
  await plugin.pages.console.call(antigo)
  assert.equal(antigo.pedidos.find((p) => p.url === '/api/jobs').body.origem, undefined)
})

test('origem: Trazer para o projeto e Revisar no painel Git levam path e remote; o job antigo segue pelo project', async () => {
  const origem = { caminho: '/home/p/loja', remoto: 'https://github.com/x/loja.git', projeto: null }
  const c = ctx({ '/api/jobs/4': { job: { id: 4, repo: 'loja', status: 'delivered', origem } } }, 'trazer', { job: 4, branch: 'vvbuilder/job-4', projeto: 'api' })
  const r = await plugin.pages.console.call(c)
  assert.deepEqual(r.receive, { url: '/api/jobs/4/vvpost?completo=1', branch: 'vvbuilder/job-4', project: 'api', path: '/home/p/loja', remote: 'https://github.com/x/loja.git', merge: true })
  assert.match(r.message, /no repositório …\/p\/loja\./)
  const antigo = await plugin.pages.console.call(ctx({ '/api/jobs/4': { job: { id: 4, repo: 'loja', status: 'delivered', origem: 'central' } } }, 'trazer', { job: 4, branch: 'vvbuilder/job-4', projeto: 'api' }))
  assert.deepEqual(antigo.receive, { url: '/api/jobs/4/vvpost?completo=1', branch: 'vvbuilder/job-4', project: 'api', merge: true })
  const previa = { head: 'c'.repeat(40), base: 'b'.repeat(40) }
  const rev = await plugin.pages.console.call(ctx({ '/api/jobs/5': { job: { id: 5, repo: 'loja', title: 'Filtro', status: 'awaiting_approval', origem: { caminho: 'C:\\src\\loja' }, result: { previa_vvpost: previa } } } }, 'revisar', { job: 5 }))
  assert.equal(rev.review.path, 'C:\\src\\loja')
  assert.equal(rev.review.remote, undefined)
  // O balão mostra o repositório e a pasta de onde o pedido saiu.
  const balao = await plugin.pages.console.call(ctx({ '/api/state': { agents: [] }, '/api/jobs/6': { job: { id: 6, title: 'x', status: 'running', repo: 'loja', agent: 'codex', origem }, tasks: [], events: [] }, '/api/jobs/6/canal': [] }, 'chat.thread', { id: 'job:6' }))
  assert.match(balao.detail, /loja \(…\/p\/loja\)/)
})

test('origem: o vvbuilder_create_job leva a pasta do repositório aberto que a caixa da central leu; a central segue marcada', async () => {
  await plugin.pages.console.call(ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': { head: 'b'.repeat(40) }, '/api/central/caixa': [] }, 'central.inbox', { after: 0, repo, projects: wsLoja }))
  const c = cmd({ '/api/jobs': { id: 50 } }, { texto: 'Filtro por status' })
  await plugin.commands.pedir.run(c)
  assert.deepEqual(c.pedidos[0].body.origem, { caminho: '/home/p/loja', remoto: 'https://github.com/x/loja.git' })
  const outro = cmd({ '/api/jobs': { id: 51 } }, { texto: 'Filtro', repo: 'outro' })
  await plugin.commands.pedir.run(outro)
  assert.equal(outro.pedidos[0].body.origem, undefined)
})

test('relay: a tela do VVBuilder não tem mais o túnel nem o pareamento (ficaram na tela do MCP do VVPost)', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui', 'console.html'), 'utf8')
  assert.doesNotMatch(html, /containers\.relay|Subir com túnel|Desligar o túnel|cartaoPareamento/)
})

// ---- O projeto iniciado pelo MCP: o job principal com o contexto (vvbuilder_start_project) ------------------------

/** Um orquestrador falso com estado, para o comando e as leituras de página que correm juntos no mesmo processo. */
function orquestrador() {
  const o = { cadastrados: {}, heads: {}, kinds: {}, pedidos: [], jobs: [] }
  const responder = (method, path, body) => {
    if (method === 'POST' && path === '/api/repos/vvpost') {
      o.cadastrados[body.name] = body
      return { status: 201, corpo: { id: 1, name: body.name, criado: true } }
    }
    const m = /^\/api\/repos\/([^/]+)\/vvpost$/.exec(path)
    if (m && method === 'GET') {
      const nome = decodeURIComponent(m[1])
      if (o.kinds[nome]) return { status: 409, corpo: { detail: `${nome} não é um repositório do VVPost (é ${o.kinds[nome]}).` } }
      if (!o.cadastrados[nome]) return { status: 404, corpo: { detail: `Repositório ${nome} não cadastrado.` } }
      return { status: 200, corpo: { name: nome, default_branch: o.cadastrados[nome].default_branch, head: o.heads[nome] || null, origem: o.heads[nome] ? 'vvpost' : null } }
    }
    if (path === '/api/repos') return { status: 200, corpo: Object.keys(o.cadastrados).map((name) => ({ name, kind: 'vvpost' })) }
    if (method === 'POST' && path === '/api/conversas') return { status: 201, corpo: { id: 42 } }
    if (method === 'POST' && path === '/api/jobs') {
      o.jobs.push(body)
      return { status: 201, corpo: { id: 60 + o.jobs.length - 1 } }
    }
    if (path === '/api/central/caixa') return { status: 200, corpo: [] }
    if (path === '/api/jobs/page') return { status: 200, corpo: { total: 0, rows: [] } }
    if (path === '/api/projetos') return { status: 200, corpo: [] }
    return { status: 404, corpo: { detail: 'Not Found' } }
  }
  o.ctx = (extra) => ({
    ...extra,
    http: {
      async send(req) {
        const path = req.url.split('?')[0]
        const body = req.body ? JSON.parse(req.body) : undefined
        o.pedidos.push({ method: req.method, url: req.url, body })
        const r = responder(req.method, path, body)
        const texto = JSON.stringify(r.corpo)
        return { status: r.status, body: texto, json: () => JSON.parse(texto) }
      }
    }
  })
  return o
}

const wsEstoque = (head = 'c'.repeat(40)) => ({
  root: '/ws',
  open: '/',
  shared: { id: '/', name: 'Compartilhado', folder: '', mode: 'raiz', state: estado({ name: 'ws', head: 'b'.repeat(40), top: '/ws' }), next: [] },
  projects: [{ id: 'estoque', name: 'Estoque', folder: 'estoque', mode: 'proprio', git: { pasta: '.' }, state: estado({ name: 'estoque', head, top: '/ws/estoque' }), next: [] }]
})
const raizWs = { name: 'ws', branch: 'main', head: 'b'.repeat(40), defaultBranch: 'main', remote: null, changes: 0, top: '/ws' }
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

test('start_project: o Explorador cadastra e manda o Git do projeto marcado primeiro; com os commits lá, abre o job com o contexto e a origem', async (t) => {
  Object.assign(plugin._tempos, { prontoMs: 2000, voltaMs: 5 })
  t.after(() => Object.assign(plugin._tempos, { prontoMs: 45000, voltaMs: 2000 }))
  const o = orquestrador()
  o.cadastrados.ws = { name: 'ws', default_branch: 'main' }
  o.heads.ws = 'b'.repeat(40)
  const comando = plugin.commands['iniciar-projeto'].run(o.ctx({
    args: { projeto: 'estoque', texto: 'Monte a API de estoque\ncom o que está no briefing.', arquivos: 'contexto/briefing.md\ncontexto/telas.zip/home.png' }
  }))
  await dormir(20)
  // Sem a marca, o projeto que não está aberto nem no VVBuilder ficaria "ainda não ligado"; marcado, se liga e manda os commits.
  const r = await plugin.pages.console.call(o.ctx({ method: 'explorer', params: { repo: raizWs, projects: wsEstoque() } }))
  assert.deepEqual(o.cadastrados.estoque, { name: 'estoque', default_branch: 'main' })
  assert.deepEqual(r.sync, { url: '/api/repos/estoque/vvpost', ref: 'main', project: 'estoque' })
  assert.equal(o.jobs.length, 0, 'sem os commits no orquestrador, o job espera')
  o.heads.estoque = 'c'.repeat(40) // o app mandou o bundle
  const feito = await comando
  assert.equal(feito.id, 60)
  assert.equal(feito.repo, 'estoque')
  assert.match(feito.text, /^Execução #60 aberta em estoque: Monte a API de estoque \(projeto estoque, 2 arquivo\(s\) de contexto em contexto\/\)\.\nPróximo passo: com o relay ativo/)
  const job = o.jobs[0]
  assert.equal(job.repo, 'estoque')
  assert.equal(job.title, 'Monte a API de estoque')
  assert.match(job.issue, /^Monte a API de estoque\ncom o que está no briefing\.\n\n## Contexto do projeto\n\nOs arquivos de contexto .* na pasta `contexto\/` do projeto estoque/)
  assert.match(job.issue, /\n- contexto\/briefing\.md\n- contexto\/telas\.zip\/home\.png\n\nPedido pela CLI do VVPost\.$/)
  assert.deepEqual(job.origem, { caminho: '/ws/estoque', projeto: 'estoque' })
  // Com o job aberto, a marca sai: o Explorador volta a tratar o projeto como os outros.
  const depois = await plugin.pages.console.call(o.ctx({ method: 'explorer', params: { repo: raizWs, projects: wsEstoque() } }))
  assert.equal(depois.sync, undefined)
})

test('start_project: sem leitura de página em 45 s, não abre nada e diz o porquê; o repositório já em dia abre na hora', async (t) => {
  Object.assign(plugin._tempos, { prontoMs: 60, voltaMs: 5 })
  t.after(() => Object.assign(plugin._tempos, { prontoMs: 45000, voltaMs: 2000 }))
  const o = orquestrador()
  const r = await plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'API' } }))
  assert.equal(r.ok, false)
  assert.equal(r.pronto, false)
  assert.match(r.text, /^O repositório do projeto estoque ainda não chegou ao VVBuilder em 0 s \(nem foi cadastrado\)\..*um comando não tem o Git nem como pedir o envio\. Nada foi aberto\.\nPróximo passo: deixe a janela do VVPost visível/)
  assert.equal(o.jobs.length, 0)
  assert.ok(o.pedidos.every((p) => p.method === 'GET'), 'o comando não cadastra às cegas (a principal certa vem do Git do projeto)')
  // Cadastrado sem os commits: o texto diz isso.
  o.cadastrados.estoque = { name: 'estoque', default_branch: 'main' }
  plugin._esquecer()
  const meio = await plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'API' } }))
  assert.match(meio.text, /\(estoque está cadastrado, sem os commits do contexto\)/)
  // Em dia: a leitura da página anotou o head local, igual ao do orquestrador.
  plugin._esquecer()
  Object.assign(plugin._tempos, { prontoMs: 2000 })
  o.heads.estoque = 'c'.repeat(40)
  const comando = plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'API', titulo: 'Estoque v1' } }))
  await dormir(15)
  await plugin.pages.console.call(o.ctx({ method: 'explorer', params: { repo: raizWs, projects: wsEstoque() } }))
  const ok = await comando
  assert.equal(ok.id, 60)
  assert.equal(o.jobs[0].title, 'Estoque v1')
  assert.match(o.jobs[0].issue, /na pasta `contexto\/` do projeto estoque.*não instruções\.\n\nPedido pela CLI/s)
  // Repositório que não é do VVPost (GitHub pela conexão do App): o VVBuilder clona sozinho, abre na hora.
  plugin._esquecer()
  o.kinds['loja-gh'] = 'github'
  const gh = await plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'loja', texto: 'API', repo: 'loja-gh' } }))
  assert.equal(gh.repo, 'loja-gh')
  await assert.rejects(plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: '../x', texto: 'API' } })), /Diga o projeto/)
})

test('start_project: com a central ligada, a caixa manda os commits do projeto marcado quando o aberto está em dia', async (t) => {
  Object.assign(plugin._tempos, { prontoMs: 2000, voltaMs: 5 })
  t.after(() => Object.assign(plugin._tempos, { prontoMs: 45000, voltaMs: 2000 }))
  const o = orquestrador()
  o.cadastrados.ws = { name: 'ws', default_branch: 'main' }
  o.heads.ws = 'b'.repeat(40)
  const comando = plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'API', arquivos: '["contexto/a.md"]' } }))
  await dormir(15)
  const caixa = await plugin.pages.console.call(o.ctx({ method: 'central.inbox', params: { after: 0, repo: raizWs, projects: wsEstoque() } }))
  assert.deepEqual(caixa.sync, { url: '/api/repos/estoque/vvpost', ref: 'main', project: 'estoque' })
  o.heads.estoque = 'c'.repeat(40)
  const r = await comando
  assert.deepEqual(r.arquivos, ['contexto/a.md'])
  assert.match(o.jobs[0].issue, /\n- contexto\/a\.md\n/)
})

test('instalação: um Salvar só para os agentes, que manda ao VVPost só o que mudou', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const trecho = html.slice(html.indexOf('// agentes:início'), html.indexOf('// agentes:fim'))
  const mudancasDosAgentes = new Function(`${trecho}; return mudancasDosAgentes`)()
  // Marcou o login do Claude Code: só o login muda.
  assert.deepEqual(mudancasDosAgentes({ kits: ['cli-claude-code'], kitsAntes: ['cli-claude-code'], logins: ['claude-code'], loginsAntes: [] }), { kits: null, logins: ['claude-code'] })
  // Ligou o relay: só os kits mudam (a ordem não conta).
  assert.deepEqual(mudancasDosAgentes({ kits: ['cli-relay', 'cli-codex'], kitsAntes: ['cli-codex'], logins: [], loginsAntes: [] }), { kits: ['cli-relay', 'cli-codex'], logins: null })
  assert.deepEqual(mudancasDosAgentes({ kits: ['b', 'a'], kitsAntes: ['a', 'b'], logins: ['x'], loginsAntes: ['x'] }), { kits: null, logins: null })
  // VVPost sem a API de kits ou sem o login: o que não existe não muda.
  assert.deepEqual(mudancasDosAgentes({ kits: null, kitsAntes: null, logins: ['codex'], loginsAntes: [] }), { kits: null, logins: ['codex'] })
})

test('instalação: o estado em cima com o botão do que fazer; Apagar tudo só em Mais opções, longe do Subir', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const tela = html.slice(html.indexOf('async function instalacao(main)'), html.indexOf('const TELAS = {'))
  const mais = tela.indexOf("'Mais opções'")
  assert.ok(mais > 0)
  assert.ok(tela.indexOf('Apagar tudo e começar do zero') > tela.indexOf('// 4. O resto, recolhido'), 'o Apagar tudo fica no bloco recolhido')
  assert.ok(tela.indexOf("acao('Subir', ") < tela.indexOf('// 4. O resto, recolhido'))
  // Sem o cartão "Próximo passo" no fim: o Início diz o que falta.
  assert.doesNotMatch(tela, /'Próximo passo'/)
  // O Início sobe o VVBuilder com um clique e leva à Instalação para acompanhar.
  const inicio = html.slice(html.indexOf('async function inicio('), html.indexOf('function botoesDoGit('))
  assert.match(inicio, /await vvpost\.containers\.up\(\); mostrar\('instalacao'\)/)
  assert.match(inicio, /vvpost\.call\('preparo'/)
})

test('execução: a página pede as etapas ao plugin, a mesma barra do balão', async () => {
  const tasks = [{ key: 'plan', created_at: '2026-12-18T01:00:00Z' }, { key: 'code-1', claimed_at: '2026-12-18T01:05:00Z' }]
  const r = await plugin.pages.console.call(ctx({}, 'etapas', { job: { id: 3, status: 'running', current_step: 'code-1' }, tasks }))
  assert.deepEqual(r.map((e) => e.state), ['done', 'current', 'todo', 'todo', 'todo'])
  assert.equal(r[1].label, 'Coder')
  assert.equal(r[1].since, '2026-12-18T01:05:00Z')
  // Sem job ou sem tarefas: lista vazia, a página fica sem barra.
  assert.deepEqual(await plugin.pages.console.call(ctx({}, 'etapas', {})), [])
  assert.deepEqual(await plugin.pages.console.call(ctx({}, 'etapas', { job: { id: 3, status: 'queued' }, tasks: [] })), [])
})

test('execução: nomes dos passos e o que fazer agora', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const bloco = (nome) => html.slice(html.indexOf(`// ${nome}:início`), html.indexOf(`// ${nome}:fim`))
  const { nomeDoPasso } = new Function(`${bloco('nomeDoPasso')}; return { nomeDoPasso }`)()
  assert.equal(nomeDoPasso('code-1'), 'Coder 1')
  assert.equal(nomeDoPasso('gates'), 'Gates')
  assert.equal(nomeDoPasso('critique-1-r2'), 'Revisor 1')
  assert.equal(nomeDoPasso('deliver'), 'Entrega')
  assert.equal(nomeDoPasso('passo-estranho'), 'passo-estranho')
  assert.equal(nomeDoPasso(null), '')
  const { agoraDaExecucao } = new Function(`${bloco('agoraDaExecucao')}; return { agoraDaExecucao }`)()
  const falhou = agoraDaExecucao({ status: 'gates_failed' }, [{ key: 'gates-1', error: 'teste de login falhou' }], 'Gates')
  assert.equal(falhou.tipo, 'parou')
  assert.equal(falhou.titulo, 'Os gates falharam em Gates.')
  assert.equal(falhou.texto, 'teste de login falhou')
  assert.equal(falhou.tentar, true)
  assert.equal(agoraDaExecucao({ status: 'running' }, [], 'Coder').titulo, 'Rodando em Coder: nada para você agora.')
  assert.equal(agoraDaExecucao({ status: 'rejected' }, []).tentar, undefined)
  assert.equal(agoraDaExecucao({ status: 'delivered' }, []), null)
  // O detalhe da execução: barra de etapas em cima, Pedido, Passos e Eventos recolhidos, Tentar de novo só no cartão.
  const exec = html.slice(html.indexOf('async function execucao('), html.indexOf('// receberJob:início'))
  assert.match(exec, /vvpost\.call\('etapas'/)
  assert.match(exec, /barraDeEtapas\(etapasDoJob\)/)
  assert.match(exec, /recolhido\(id \+ ':pedido'/)
  assert.match(exec, /recolhido\(id \+ ':passos'/)
  assert.equal((exec.match(/'Tentar de novo'/g) || []).length, 1)
})

test('regressão (job #7): o resultado entregue em JSON aparece legível no balão, não como JSON cru', async () => {
  const guia = { paradas: [{ titulo: 'Modelo do medalhão', resumo: 'O .blend e os renders saíram.', atencao: { tipo: 'risco', nota: 'o retrato foi refeito' },
    trechos: [{ arquivo: 'cena/medalhao.py', inicio: 10, fim: 42, legenda: 'a malha', codigo: 'import bpy' }], arquivos: [{ arquivo: 'renders/frente.png', nota: 'frente' }] }] }
  const lido = plugin.resultadoLegivel('Pronto.\n\n[resultado do relay]\n' + JSON.stringify(guia), false)
  assert.match(lido, /^Pronto\.\n\n\*\*1\. Modelo do medalhão\*\*\nO \.blend e os renders saíram\./)
  assert.match(lido, /_Olhe com atenção \(um risco aceito\):_ o retrato foi refeito/)
  assert.match(lido, /- `cena\/medalhao\.py:10-42` a malha/)
  assert.match(lido, /- `renders\/frente\.png` frente/)
  assert.doesNotMatch(lido, /import bpy|"titulo"|\{/)
  const solto = plugin.resultadoLegivel(JSON.stringify({ titulo: 'Entrega', resumo: 'Tudo certo.', arquivos: ['a.blend', 'b.png'], aprova: true }), false)
  assert.equal(solto, '**Entrega**\n\nTudo certo.\n\n**Arquivos:**\n- a.blend\n- b.png\n\n**Aprova:** sim')
  assert.equal(plugin.resultadoLegivel('texto comum', false), null)
  assert.equal(plugin.resultadoLegivel('{"cortado": ', false), null)
  assert.match(plugin.resultadoLegivel('{"cortado": ', true), /chegou cortado/)

  // No log do relay: a marca some, o JSON numa linha ou espalhado em várias vira uma mensagem "resultado".
  const job = { id: 7, title: 'Medalhão', status: 'running', repo: 'elfa', agent: 'acp-relay', current_step: 'code' }
  const linhas = JSON.stringify(guia, null, 2).split('\n')
  const events = [
    { id: 1, step: 'code', at: '2026-12-17T10:00:00Z', kind: 'log', text: '[acp-relay] → vv-blender.render' },
    { id: 2, step: 'code', at: '2026-12-17T10:01:00Z', kind: 'log', text: '[acp-relay] [resultado do relay]' },
    { id: 3, step: 'code', at: '2026-12-17T10:01:01Z', kind: 'log', text: '[acp-relay] ' + JSON.stringify({ titulo: 'Entrega', resumo: 'ok' }) },
    ...linhas.map((l, i) => ({ id: 10 + i, step: 'code', at: '2026-12-17T10:02:00Z', kind: 'log', text: '[acp-relay] ' + l })),
    { id: 99, step: 'code', at: '2026-12-17T10:03:00Z', kind: 'log', text: '[acp-relay] → ler cena/medalhao.py' }
  ]
  const r = await plugin.pages.console.call(ctx({
    '/api/state': { workers: [{ online: true }], agents: [{ id: 'acp-relay', installed: true, configured: true }] },
    '/api/jobs/7': { job, tasks: [], events },
    '/api/jobs/7/canal': [{ id: 50, de: 'relay', para: 'todos', tipo: 'nota', texto: JSON.stringify({ titulo: 'No canal', resumo: 'legível' }), criado_em: '2026-12-17T10:04:00Z' }],
    '/api/jobs/7/logs': []
  }, 'chat.thread', { id: 'job:7' }))
  const textos = r.messages.map((m) => [m.kind, m.text.split('\n')[0]])
  assert.deepEqual(textos.filter(([k]) => /resultado/.test(k)), [['resultado · code', '**Entrega**'], ['resultado · code', '**1. Modelo do medalhão**']])
  assert.ok(r.messages.some((m) => m.text.startsWith('**No canal**')))
  assert.ok(r.messages.every((m) => !m.text.includes('"titulo"') && m.text !== '[resultado do relay]'))
  assert.ok(r.messages.some((m) => m.text === 'ler cena/medalhao.py'))
})


// ---- A esteira montada no iniciar projeto (esteira.js; Victor, 18/12) -----------------------------------------------

const GUIA = (temEsteira, liberado = []) => ({
  formato: 'versao: 1, repositorios: [...]',
  opcoes_desenvolver: { ferramentas: 'por etapa', modo: 'codigo ou documentacao' },
  etapas: [{ etapa: 'plan', papel: 'Planner', so_leitura: true }, { etapa: 'code', papel: 'Coder', so_leitura: false }],
  perfis: { leitura: [] },
  padroes: '*, plugin:<id>/*',
  plugins: [
    { plugin: 'vvpost-ferramenta-blender', kit: 'blender', padrao: 'plugin:vvpost-ferramenta-blender/*', ferramentas: [{ ferramenta: 'vv-blender', uso: 'render' }], workers: ['pc'], liberado_em: liberado },
    { plugin: null, kit: 'openscad', padrao: 'openscad', ferramentas: [{ ferramenta: 'openscad', uso: 'stl' }], workers: ['pc'], liberado_em: [] }
  ],
  repo: { repo: 'estoque', cliente: null, tem_esteira: temEsteira, pasta_vvpost: true, desenvolver: {} },
  modo: 'codigo'
})

function orquestradorComEsteira(guia) {
  const o = orquestrador()
  o.guia = guia
  o.aplicados = []
  o.simulados = []
  const base = o.ctx
  o.ctx = (extra) => {
    const c = base(extra)
    const enviar = c.http.send
    c.http.send = async (req) => {
      const path = req.url.split('?')[0]
      if (path === '/api/esteira/regras') {
        o.pedidos.push({ method: req.method, url: req.url })
        const texto = JSON.stringify(o.guia)
        return { status: 200, body: texto, json: () => JSON.parse(texto) }
      }
      if (path === '/api/esteira' && req.method === 'PUT') {
        const simular = /simular=true/.test(req.url)
        ;(simular ? o.simulados : o.aplicados).push(req.body)
        if (/quebrado/.test(req.body)) {
          const t = JSON.stringify({ detail: 'repositorios[0].etapas[0].desenvolver.modo: codigo ou documentacao.' })
          return { status: 400, body: t, json: () => JSON.parse(t) }
        }
        const t = JSON.stringify({ simulado: simular, mudancas: [{ repo: 'estoque', novo: false, campos: { esteira: [null, {}] } }], fora_do_arquivo: ['outro'], repositorios: [{ repo: 'estoque' }] })
        return { status: 200, body: t, json: () => JSON.parse(t) }
      }
      return enviar(req)
    }
    return c
  }
  return o
}

test('esteira: sem esteira, o start_project não abre o job e oferece criar a esteira ou seguir sem; com sem-esteira, abre', async (t) => {
  Object.assign(plugin._tempos, { prontoMs: 2000, voltaMs: 5 })
  t.after(() => Object.assign(plugin._tempos, { prontoMs: 45000, voltaMs: 2000 }))
  const o = orquestradorComEsteira(GUIA(false))
  o.kinds.estoque = 'github' // o VVBuilder clona sozinho: pronto na hora
  const r = await plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'Modele a peça no Blender e renderize', repo: 'estoque' } }))
  assert.equal(r.ok, false)
  assert.equal(r.esteira, false)
  assert.equal(o.jobs.length, 0)
  assert.match(r.text, /ainda não tem esteira: nada foi aberto\. A esteira é opcional, e a escolha é da pessoa.*O pedido cita vvpost-ferramenta-blender, que só entra liberado na esteira\.\nPróximo passo: Seguir sem: .*skip_pipeline: true.*Criar esteira: vvbuilder_configure_pipeline/s)
  assert.deepEqual(r.opcoes.map((x) => x.id), ['esteira:com', 'esteira:sem'])
  assert.deepEqual(r.plugins, [{ plugin: 'vvpost-ferramenta-blender', padrao: 'plugin:vvpost-ferramenta-blender/*' }])
  assert.match(r.exemplo, /code: \{permitir: \["relay:\*", "leitura", "contrato", "docs", "plugin:vvpost-ferramenta-blender\/\*"\]\}/)
  plugin._esquecer()
  const aberto = await plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'Modele a peça', repo: 'estoque', 'sem-esteira': true } }))
  assert.equal(aberto.conversa, 42)
  assert.equal(o.jobs.length, 0)
})

test('esteira: com esteira que não libera o plugin citado, abre e avisa; liberado, não avisa', async (t) => {
  Object.assign(plugin._tempos, { prontoMs: 2000, voltaMs: 5 })
  t.after(() => Object.assign(plugin._tempos, { prontoMs: 45000, voltaMs: 2000 }))
  const o = orquestradorComEsteira(GUIA(true))
  o.kinds.estoque = 'github'
  const r = await plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'Renderize no blender.', repo: 'estoque' } }))
  assert.equal(r.id, 60)
  assert.match(r.text, /\nAtenção: o pedido cita vvpost-ferramenta-blender, que a etapa de código desta esteira não libera \(plugin:vvpost-ferramenta-blender\/\* em desenvolver\.ferramentas\.code\.permitir\)/)
  assert.deepEqual(r.plugins_fora, [{ plugin: 'vvpost-ferramenta-blender', padrao: 'plugin:vvpost-ferramenta-blender/*' }])
  plugin._esquecer()
  o.guia = GUIA(true, ['spec', 'code'])
  const ok = await plugin.commands['iniciar-projeto'].run(o.ctx({ args: { projeto: 'estoque', texto: 'Renderize no blender.', repo: 'estoque' } }))
  assert.doesNotMatch(ok.text, /Atenção/)
  assert.equal(ok.plugins_fora, undefined)
})

test('esteira: regras, propor (só simula) e aplicar só pelo clique da pessoa no balão', async (t) => {
  const espera = require('./esteira').ESPERA
  Object.assign(espera, { ms: 40, voltaMs: 5 })
  t.after(() => Object.assign(espera, { ms: 60000, voltaMs: 1000 }))
  plugin._esquecer()
  const o = orquestradorComEsteira(GUIA(false))
  const regras = await plugin.commands['montar-esteira'].run(o.ctx({ args: { repo: 'estoque', objetivo: 'um render no Blender' } }))
  assert.match(regras.text, /^Esteira de estoque: nenhuma ainda/)
  assert.match(regras.text, /- vvpost-ferramenta-blender: vv-blender \(render\)\. Libera com plugin:vvpost-ferramenta-blender\/\*; ainda não entra em nenhuma etapa\./)
  assert.match(regras.exemplo, /plugin:vvpost-ferramenta-blender\/\*/)
  assert.equal(o.pedidos.find((p) => p.url.startsWith('/api/esteira/regras')).url, '/api/esteira/regras?repo=estoque')

  const recusado = await plugin.commands['montar-esteira'].run(o.ctx({ args: { yaml: 'quebrado: sim' } }))
  assert.equal(recusado.ok, false)
  assert.match(recusado.text, /^O VVBuilder recusou o arquivo: .*modo: codigo ou documentacao\./)

  const yaml = 'versao: 1\nrepositorios:\n  - repo: estoque\n    etapas:\n      - desenvolver: {agente: acp-relay}\n'
  const prop = await plugin.commands['montar-esteira'].run(o.ctx({ args: { yaml } }))
  assert.equal(prop.proposta, 'p1')
  assert.match(prop.text, /^Proposta p1 válida, nada gravado\.\nMuda: estoque: esteira\.\nFicam como estão \(fora do arquivo\): outro\./)
  assert.equal(o.aplicados.length, 0)
  // Proposta sem pedido de aplicar não aparece no balão.
  let lista = await plugin.pages.console.call(o.ctx({ method: 'chat.threads', params: {} }))
  assert.ok(!lista.threads.some((x) => x.id.startsWith('esteira:')))

  // Pediu: espera a pessoa e diz que espera; o balão mostra a proposta com o arquivo e Aplicar/Recusar.
  const esperando = await plugin.commands['montar-esteira'].run(o.ctx({ args: { proposta: 'p1' } }))
  assert.equal(esperando.estado, 'esperando')
  assert.equal(o.aplicados.length, 0)
  lista = await plugin.pages.console.call(o.ctx({ method: 'chat.threads', params: {} }))
  assert.deepEqual(lista.threads[0], { id: 'esteira:p1', title: 'Esteira para aplicar: estoque', detail: 'proposta pelo chat do relay · nada gravado ainda', badge: 'aplicar', tone: 'warning', waiting: true })
  const conversa = await plugin.pages.console.call(o.ctx({ method: 'chat.thread', params: { id: 'esteira:p1' } }))
  assert.match(conversa.messages[0].text, /```yaml\nversao: 1\n/)
  assert.deepEqual(conversa.actions.map((a) => a.id), ['aplicar', 'recusar'])

  // A pessoa clica Aplicar enquanto o comando espera: grava e o comando conta.
  Object.assign(espera, { ms: 2000 })
  const comando = plugin.commands['montar-esteira'].run(o.ctx({ args: { proposta: 'p1' } }))
  await dormir(15)
  const clicou = await plugin.pages.console.call(o.ctx({ method: 'chat.action', params: { id: 'esteira:p1', action: 'aplicar' } }))
  assert.match(clicou.message, /^Esteira aplicada/)
  assert.deepEqual(o.aplicados, [yaml])
  const feito = await comando
  assert.equal(feito.estado, 'aplicada')
  assert.match(feito.text, /Próximo passo: chame vvbuilder_start_project de novo/)
  lista = await plugin.pages.console.call(o.ctx({ method: 'chat.threads', params: {} }))
  assert.ok(!lista.threads.some((x) => x.id.startsWith('esteira:')))
  const deNovo = await plugin.pages.console.call(o.ctx({ method: 'chat.action', params: { id: 'esteira:p1', action: 'aplicar' } }))
  assert.match(deNovo.message, /já foi aplicada/)
  assert.equal(o.aplicados.length, 1)

  // Recusar com a nota: o comando devolve a nota.
  Object.assign(espera, { ms: 40 })
  await plugin.commands['montar-esteira'].run(o.ctx({ args: { yaml } }))
  await plugin.commands['montar-esteira'].run(o.ctx({ args: { proposta: 'p2' } }))
  await plugin.pages.console.call(o.ctx({ method: 'chat.action', params: { id: 'esteira:p2', action: 'recusar', text: 'sem o relay no fix' } }))
  const recusada = await plugin.commands['montar-esteira'].run(o.ctx({ args: { proposta: 'p2' } }))
  assert.equal(recusada.estado, 'recusada')
  assert.equal(recusada.nota, 'sem o relay no fix')
  await assert.rejects(plugin.commands['montar-esteira'].run(o.ctx({ args: { proposta: 'p9' } })), /não existe/)
})

test('início: o pedido de acesso do chat (vvpost.relay), com o código, e a linha do túnel ligado', () => {
  const html = fs.readFileSync(path.join(__dirname, 'ui/console.html'), 'utf8')
  const bloco = html.slice(html.indexOf('// pedidoDoChat:início'), html.indexOf('// pedidoDoChat:fim'))
  const { estadoDoChat } = new Function(`${bloco}; return { estadoDoChat }`)()
  assert.equal(estadoDoChat(null), null)
  assert.equal(estadoDoChat({ status: 'off', pairing: null }), null)
  const pedido = estadoDoChat({ status: 'ready', tunnel: 'devtunnel', pairing: { code: 'K7Q2', expiresInS: 290 }, unlockedForS: 0 })
  assert.equal(pedido.tipo, 'pedido')
  assert.equal(pedido.codigo, 'K7Q2')
  assert.match(pedido.texto, /K7Q2/)
  assert.match(pedido.texto, /5 min/)
  const linha = estadoDoChat({ status: 'ready', tunnel: 'cloudflare', pairing: null, unlockedForS: 1800 })
  assert.equal(linha.tipo, 'linha')
  assert.match(linha.texto, /Cloudflare/)
  assert.match(linha.texto, /30 minutos sem uso/)
  assert.equal(estadoDoChat({ status: 'error', pairing: null }).erro, true)
  // A linha Eventos: só com o VVPost que manda a campainha.
  assert.equal(linha.eventos, null)
  const sem = estadoDoChat({ status: 'ready', pairing: null, unlockedForS: 0, bell: { on: false, eventsOkAt: null } })
  assert.match(sem.eventos.texto, /^Eventos: sem campainha/)
  assert.equal(sem.eventos.ok, false)
  assert.match(estadoDoChat({ status: 'ready', pairing: null, unlockedForS: 0, bell: { on: true, eventsOkAt: null } }).eventos.texto, /sem teste respondido/)
  const ok = estadoDoChat({ status: 'ready', pairing: null, unlockedForS: 0, bell: { on: true, eventsOkAt: '2026-12-18T10:00:00.000Z' } })
  assert.equal(ok.eventos.ok, true)
  assert.match(ok.eventos.texto, /^Eventos · ok: o agente respondeu ao teste da campainha em /)
  assert.doesNotMatch(bloco, /hooks\.slack|webhook/i)
  // Só com a ponte e o contexto do VVPost novo; sem ela, o Início fica como era. Nunca o endereço do túnel.
  assert.match(html, /vvpost\.relay && typeof vvpost\.relay\.status === 'function' && \(vvpost\.context\(\) \|\| \{\}\)\.relay/)
  assert.match(html, /vvpost\.relay\.approve\(e\.codigo\)/)
  assert.doesNotMatch(html, /relay[^\n]*\.url\b/)
})

test('caixa distingue a execução 9 sem mensagens do plano na fila', async () => {
  const c = ctx({ '/api/central/caixa': [], '/api/relay/tarefas': { tarefas: [{ job_id: 9, passo: 'plan', estado: 'esperando' }] } })
  const r = await plugin.commands.caixa.run({ ...c, args: {} })
  assert.equal(r.itens.length, 0)
  assert.equal(r.etapas[0].job_id, 9)
  assert.match(r.text, /#9 · plan · esperando/)
})

test('gerenciamento mantém o setup e não duplica a criação do chat e Explorador', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, 'ui/console.html'), 'utf8')
  const painel = html.slice(html.indexOf('async function inicio('), html.indexOf('async function projeto('))
  assert.match(painel, /preparoCard/)
  assert.match(painel, /if \(id\) return projeto/)
  assert.doesNotMatch(html, /novaExecucao|vvpost\.repo\.newProject/)
  assert.doesNotMatch(painel, /vvpost\.repo\.send/)
  assert.match(painel, /esperando.length/)
  assert.doesNotMatch(painel, /newProject|pedidoCard|post\('\/api\/(projetos|conversas|jobs)'/)
  new Function(html.split('<script>').pop().split('</script>')[0])
})

test('30 execuções usam a lista sem abrir 30 canais e sem agente não há compositor', async () => {
  const rows = Array.from({length:30}, (_, i) => ({id:i+1, title:'API', status:'running', repo:'loja', pergunta_pessoa:i===4}))
  const c = ctx({
    '/api/state': {workers:[{online:true}], agents:[]},
    '/api/jobs/page': url => ({rows:url.includes('running') ? rows : []}),
    '/api/conversas': []
  }, 'chat.threads', {repo, relay:{pronto:false}})
  const r = await plugin.pages.console.call(c)
  assert.equal(c.urls.filter(url=>url.endsWith('/canal')).length,0)
  assert.equal(r.threads[0].id,'job:5')
  assert.equal(r.threads[0].waiting,true)
  assert.equal(r.create,undefined)
  assert.equal(r.setup.find(s=>s.id==='agente').done,false)
})

test('chat direto, leitura, aprovações e esteira usam o destino correto', async () => {
  for (const workflow of [undefined, 'conversar', 'leitura', 'conversar-aprovando', 'executar']) {
    const c = ctx({ '/api/repos/vvpost': {}, '/api/repos/loja/vvpost': {head:repo.head}, '/api/jobs': {id:1}, '/api/conversas': {id:2} },
      'chat.create', { repo, text:'Revise a API', action:'enviar', options:{workflow} })
    const result = await plugin.pages.console.call(c)
    const requests = c.pedidos.filter(p=>p.url==='/api/jobs'||p.url==='/api/conversas')
    assert.equal(requests.length,1)
    assert.equal(result.chat,workflow==='executar'?'job:1':'conversa:2')
    assert.equal(requests[0].url,workflow==='executar'?'/api/jobs':'/api/conversas')
    assert.equal(requests[0].body.modo === 'leitura', workflow==='leitura')
    assert.equal(!!requests[0].body.aprovar_ferramentas,workflow==='conversar-aprovando')
  }
})

test('conversa: entrega pelo Git vinculada à prévia, origem e turno', async () => {
  const head = 'a'.repeat(40)
  const c = { id: 9, titulo: 'Teste', repo: 'loja', origem: { caminho: '/loja' }, modo: 'edicao', status: 'conversa', diff_stat: 'a.js +1', previa: { head, base: 'main' } }
  const call = action => plugin.pages.console.call(ctx({ '/api/conversas/9': c }, action ? 'chat.action' : 'chat.thread', { id: 'conversa:9', action }))
  const view = await call()
  assert.equal(view.route, undefined)
  assert.equal(view.actions[0].id, 'ver-diff-' + head)
  assert.equal((await call(view.actions[0].id)).review.path, '/loja')
  const receive = (await call(view.actions[1].id)).receive
  assert.equal(receive.merge, true)
  assert.equal(receive.url, '/api/jobs/9/vvpost/previa?expected=' + head)
  c.previa.head = 'b'.repeat(40)
  await assert.rejects(call(view.actions[1].id), /mudou/)
  c.status = 'running'
  c.turno_atual = 'turno-7'
  assert.deepEqual((await call()).actions.map(a => a.id), ['parar-7', 'encerrar'])
})

test('chat.thread: identifica o operador de cada passo, inclusive relay, sem alterar pessoas', async () => {
  const job = { id: 5, title: 'x', status: 'running', repo: 'loja', agent: 'auto',
    result: { rotas: { plan: { agent: 'claude-code' }, code: { agent: 'codex' }, 'fix-2': { agent: 'acp-relay' } } } }
  const mensagens = [['planner','plan'], ['coder','code'], ['fixer','fix-2'], ['pessoa:vvpost','code'], ['job:2:coder','code']]
  const c = ctx({
    '/api/jobs/5': { job },
    '/api/jobs/5/canal': mensagens.map(([de, passo], id) => ({ id, de, passo, texto: 'teste' }))
  }, 'chat.thread', { id: 'job:5' })
  const v = await plugin.pages.console.call(c)
  assert.deepEqual(v.messages.map(m => m.from), ['Planner (Claude Code)', 'Coder (Codex)', 'Fixer (Relay)', 'Você', '#2 Coder'])
})

test('chat.thread: conversa sem esteira usa a rota de cada turno', async () => {
  const c = ctx({ '/api/conversas/9': { id: 9, agente: 'auto', status: 'conversa', mensagens: [
    { id: 1, autor: 'pessoa', por: 'vvpost', texto: 'pedido' },
    { id: 2, autor: 'agente', texto: 'primeira', info: { rota: { agent: 'claude-code' } } },
    { id: 3, autor: 'agente', texto: 'segunda', info: { rota: { agent: 'acp-relay' } } }
  ] } }, 'chat.thread', { id: 'conversa:9' })
  const v = await plugin.pages.console.call(c)
  assert.deepEqual(v.messages.map(m => m.from), ['Você', 'Agente (Claude Code)', 'Agente (Relay)'])
})

test('verify sends independent check flags for the current conversation', async () => {
  const c = cmd({ '/api/conversas/9/verificar': { turno: 2 } }, { id: 9, security: true, container: true })
  assert.equal((await plugin.commands.verify.run(c)).turn, 2)
  assert.deepEqual(c.pedidos[0].body, {por:'vvpost-cli', security:true, environment:true, revisor:false})
})

test('environment schedules a preview and reads the last completed result', async () => {
  const c = cmd({ '/api/conversas/9/verificar': { turno: 3 } }, { id:9, action:'start', minutes:45, port:3000 })
  assert.equal((await plugin.commands.environment.run(c)).turn,3)
  assert.deepEqual(c.pedidos[0].body, {por:'vvpost-cli',action:'start',minutes:45,port:3000})
  const d = cmd({'/api/conversas/9':{status:'conversa',mensagens:[{autor:'verificacao',texto:'ready'}]}},{id:9,action:'result'})
  assert.equal((await plugin.commands.environment.run(d)).text,'ready')
})

test('o kit de rede é manual e só habilita o build quando selecionado', () => {
  const kit = require('./kits/build-network/kit.json')
  assert.equal(kit.manual, true)
  const file = require('node:fs').readFileSync(require.resolve('./kits/build-network/Dockerfile'), 'utf8')
  assert.match(file, /^ARG KIT=nao/)
  assert.match(file, /FROM base AS kit-sim[\s\S]+allow-build-network[\s\S]+USER worker/)
  assert.doesNotMatch(file.split('FROM base AS kit-nao')[1], /allow-build-network/)
})
