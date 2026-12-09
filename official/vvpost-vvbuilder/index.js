// O lado do processo da página "VVBuilder" (contributes.pages): o que junta várias chamadas numa resposta só, para a
// tela gastar menos do limite de requisições da página. A rede é a do conector vvbuilder, pelo VVPost (ctx.http).

/** Status que pedem alguém: aprovação, resposta ao Planner e liberação para produção. */
const PEDEM_ALGUEM = ['awaiting_approval', 'awaiting_answer', 'awaiting_production']

async function json(ctx, url) {
  const r = await ctx.http.send({ method: 'GET', url })
  if (r.status >= 400) {
    const err = new Error(`GET ${url}: HTTP ${r.status}`)
    err.code = 'HTTP_' + r.status
    throw err
  }
  return r.json()
}

/** O quadro do ao vivo: workers e agentes, o que está rodando e o que espera alguém. */
async function aoVivo(ctx) {
  const [estado, rodando, esperando] = await Promise.all([
    json(ctx, '/api/state'),
    json(ctx, '/api/jobs/page?page=0&size=50&status=running,queued'),
    json(ctx, '/api/jobs/page?page=0&size=50&status=' + PEDEM_ALGUEM.join(','))
  ])
  return {
    workers: estado.workers || [],
    agentes: (estado.agents || []).map((a) => ({ id: a.id, label: a.label, pronto: !!(a.installed && a.configured), nota: a.note || null })),
    repos: estado.repos || [],
    rodando: rodando.rows || [],
    esperando: esperando.rows || [],
    contagem: rodando.counts || {}
  }
}

const ROTULO = {
  queued: 'na fila', running: 'rodando', awaiting_approval: 'aguarda aprovação', awaiting_answer: 'aguarda resposta',
  awaiting_production: 'aguarda produção', done: 'concluída', delivered: 'entregue', failed: 'falhou', gates_failed: 'gates falharam',
  cancelled: 'cancelada', error: 'erro', rejected: 'recusada', paused: 'pausado', ativo: 'ativo', concluido: 'concluído'
}
const TOM = { failed: 'danger', gates_failed: 'danger', error: 'danger', rejected: 'danger', delivered: 'success', done: 'success', concluido: 'success', cancelled: 'muted' }
const job = (j) => ({
  id: 'job-' + j.id,
  label: `#${j.id} ${j.title || ''}`.trim(),
  detail: [ROTULO[j.status] || j.status, j.repo, j.current_step].filter(Boolean).join(' · '),
  tone: PEDEM_ALGUEM.includes(j.status) ? 'warning' : TOM[j.status] || 'muted',
  route: 'execucoes/' + j.id
})

// ---- O repositório do VVPost ------------------------------------------------------------------------------------
// O VVBuilder não tem lista própria: o repositório é o workspace aberto no VVPost (ctx.params.repo, o mesmo de
// vvpost.repo.info). O plugin o cadastra no orquestrador e pede ao app (sync) que mande os commits novos da branch
// principal; o app faz o bundle e o envio pelo conector, sem a página aberta.

const NOME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const nomeDoRepo = (info) => {
  const n = String((info && info.name) || '').replace(/\.git$/, '').replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '')
  return NOME.test(n) ? n : null
}

async function send(ctx, method, url, body) {
  const r = await ctx.http.send({ method, url, ...(body !== undefined && { headers: [{ name: 'content-type', value: 'application/json' }], body: JSON.stringify(body) }) })
  if (r.status >= 400) {
    let detalhe = ''
    try {
      const d = r.json().detail
      detalhe = typeof d === 'string' ? d : JSON.stringify(d)
    } catch {
      detalhe = ''
    }
    const err = new Error(`${method} ${url.split('?')[0]}: HTTP ${r.status}${detalhe ? ' – ' + detalhe.slice(0, 200) : ''}`)
    err.code = 'HTTP_' + r.status
    throw err
  }
  if (!r.body) return null
  try {
    return r.json()
  } catch {
    return r.body
  }
}

/** Cadastra o repositório do workspace (o mesmo nome devolve o que existe) e diz o que falta mandar. */
async function repositorio(ctx) {
  const info = ctx.params && ctx.params.repo
  const nome = nomeDoRepo(info)
  if (!info || !info.head || !nome) return null
  const principal = info.defaultBranch || info.branch || 'main'
  await send(ctx, 'POST', '/api/repos/vvpost', { name: nome, default_branch: principal, ...(info.remote && { remote: info.remote }) })
  const estado = await json(ctx, `/api/repos/${encodeURIComponent(nome)}/vvpost`)
  const url = `/api/repos/${encodeURIComponent(nome)}/vvpost`
  // O repositório já cadastrado recebe só a branch principal dele, mesmo com outra branch aberta no workspace.
  const ref = estado.default_branch || principal
  return { nome, principal: ref, info, estado, sync: { url, ref, ...(estado.head && { since: estado.head }) } }
}

// ---- Explorador ----------------------------------------------------------------------------------------------------

/**
 * A seção do VVBuilder no Explorador do VVPost (contributes.pages[].explorer): o repositório do workspace (em dia ou
 * mandando), a esteira (o que espera alguém, o que roda e as últimas entregas, com "Trazer a branch" nas que voltam ao
 * VVPost), os projetos e o uso. As conversas e a esteira também estão no chat do balão.
 */
async function explorer(ctx) {
  const [repo, esperando, rodando, terminadas, projetos] = await Promise.all([
    repositorio(ctx).catch((e) => ({ erro: e.message })),
    json(ctx, '/api/jobs/page?page=0&size=20&status=' + PEDEM_ALGUEM.join(',')),
    json(ctx, '/api/jobs/page?page=0&size=20&status=running,queued'),
    json(ctx, '/api/jobs/page?page=0&size=8&status=delivered,done,failed,gates_failed,cancelled,rejected'),
    json(ctx, '/api/projetos?limit=10').catch(() => [])
  ])
  // As entregas que voltam ao VVPost (repositório do workspace) ganham o botão de trazer a branch.
  const entregas = await Promise.all(
    (terminadas.rows || []).map(async (j) => {
      const item = job(j)
      // O job que parou nos gates ou falhou vai para o terminal da pessoa (assumir), e volta à esteira de lá.
      if (ASSUMIVEL.includes(j.status)) return { ...item, action: { label: 'Assumir no terminal', method: 'assumir', params: { job: j.id } } }
      if (j.status !== 'delivered' && j.status !== 'done') return item
      const d = await json(ctx, '/api/jobs/' + j.id).catch(() => null)
      const volta = d && d.job && d.job.result && d.job.result.delivery && d.job.result.delivery.vvpost
      return volta ? { ...item, badge: 'branch', action: { label: 'Trazer a branch ' + volta.branch, method: 'trazer', params: { job: j.id, branch: volta.branch } } } : item
    })
  )
  const grupo = (id, label, d, extra) => ({ id, label, badge: String(d.total ?? (d.rows || []).length), route: 'execucoes', items: (d.rows || []).map(job), ...extra })
  const items = []
  if (repo && repo.erro) items.push({ id: 'repo', label: 'Repositório', detail: repo.erro, tone: 'danger' })
  else if (repo) {
    const emDia = repo.estado.head === repo.info.head
    items.push({
      id: 'repo',
      label: repo.nome,
      detail: emDia ? `em dia · ${repo.principal} ${repo.info.head.slice(0, 10)}` : `mandando os commits novos de ${repo.principal}`,
      badge: emDia ? '✓' : '↑',
      tone: emDia ? 'success' : 'warning',
      ...(repo.info.changes > 0 && { detail: `${emDia ? 'em dia' : 'mandando'} · ${repo.info.changes} alteração(ões) sem commit ficam aqui` })
    })
  }
  items.push(
    {
      ...grupo('esperam', 'Esperam você', esperando, (esperando.total || 0) > 0 ? { tone: 'warning' } : {}),
      // O que aguarda aprovação ganha "Revisar no painel Git" (botão direito): o diff da prévia antes de decidir.
      items: (esperando.rows || []).map((j) => (j.status === 'awaiting_approval' ? { ...job(j), action: { label: 'Revisar no painel Git', method: 'revisar', params: { job: j.id } } } : job(j)))
    },
    grupo('rodando', 'Rodando', rodando, (rodando.total || 0) > 0 ? { tone: 'success' } : {}),
    { id: 'terminadas', label: 'Últimas entregas', route: 'execucoes', items: entregas },
    {
      id: 'projetos', label: 'Projetos', badge: String(projetos.length), route: 'projetos',
      items: projetos.map((p) => ({ id: 'projeto-' + p.id, label: `#${p.id} ${String(p.objetivo || '').slice(0, 80)}`, detail: `${ROTULO[p.status] || p.status} · ${p.feitos}/${p.total} itens`, tone: TOM[p.status] || 'muted', route: 'projetos/' + p.id }))
    },
    { id: 'uso', label: 'Uso e custo', route: 'uso' }
  )
  const out = { items }
  // Com outra branch aberta, o head local não diz nada da principal: o app confere (since igual ao head não manda nada).
  if (repo && !repo.erro && (repo.estado.head !== repo.info.head || repo.info.branch !== repo.principal)) out.sync = repo.sync
  return out
}

// ---- Assumir no terminal ------------------------------------------------------------------------------------------
// O job parado (nos gates, que falhou ou que espera aprovação) vai para a máquina da pessoa: o orquestrador marca o job
// e devolve a linha que ela cola no terminal, na pasta do repositório. O script do orquestrador cria a pasta de trabalho
// com o checkpoint do job, abre a CLI dela (com o login dela) com o contexto e, no "devolver", manda o que mudou: o job
// volta nos gates. Enquanto isso, o painel não aprova nem retoma o job.

const ASSUMIVEL = ['gates_failed', 'failed', 'awaiting_approval']

async function assumir(ctx) {
  const id = Number((ctx.params || {}).job)
  if (!Number.isInteger(id)) throw Object.assign(new Error('assumir: job é obrigatório'), { code: 'BAD_PARAMS' })
  const p = await send(ctx, 'POST', `/api/jobs/${id}/assumir`, { por: 'VVPost' })
  return { message: `O job #${id} está com você. No terminal, na pasta do repositório: ${p.comando}` }
}

async function soltar(ctx) {
  const id = Number((ctx.params || {}).job)
  await send(ctx, 'DELETE', `/api/jobs/${id}/assumir`, { por: 'VVPost' })
  return { message: `O job #${id} foi solto e ficou como estava.` }
}

/** "Trazer a branch" de uma entrega: o app traz a branch do job para o repositório (receive), sem trocar a atual. */
async function trazer(ctx) {
  const p = ctx.params || {}
  const id = Number(p.job)
  if (!Number.isInteger(id) || !p.branch) throw Object.assign(new Error('trazer: job e branch são obrigatórios'), { code: 'BAD_PARAMS' })
  return { receive: { url: `/api/jobs/${id}/vvpost`, branch: String(p.branch) }, message: `A branch ${p.branch} está no repositório. Troque para ela ou faça o push pelo painel Git.` }
}

// ---- Revisão no painel Git -----------------------------------------------------------------------------------------
// Antes de aprovar, a pessoa lê o diff no painel Git do VVPost (review): a prévia do job (a cada gates, o worker manda o
// que o job fez até ali) vai para uma ref escondida do workspace, e as decisões voltam aqui por review.action.

const DECISOES = [
  { id: 'aprovar', label: 'Aprovar', primary: true, text: 'optional' },
  { id: 'pedir-mudanca', label: 'Pedir mudança', text: 'required' },
  { id: 'recusar', label: 'Recusar', text: 'optional' }
]

/** A revisão que o app abre no painel Git para um job com prévia; null sem prévia. */
function revisao(j) {
  const p = j.result && j.result.previa_vvpost
  if (!p) return null
  return {
    url: `/api/jobs/${j.id}/vvpost/previa`,
    title: `#${j.id} ${j.title || ''}`.trim(),
    detail: [ROTULO[j.status] || j.status, j.score != null && `score ${j.score}`, j.repo].filter(Boolean).join(' · '),
    ...(p.base && { base: p.base }),
    key: String(j.id),
    actions: j.status === 'awaiting_approval' ? DECISOES : []
  }
}

/** "Revisar no painel Git": pede ao app que abra a prévia do job no painel Git, com aprovar, pedir mudança e recusar. */
async function revisar(ctx) {
  const id = Number(ctx.params && ctx.params.job)
  if (!Number.isInteger(id)) throw Object.assign(new Error('revisar: job é obrigatório'), { code: 'BAD_PARAMS' })
  const j = (await json(ctx, '/api/jobs/' + id)).job
  const review = revisao(j)
  if (!review) throw Object.assign(new Error(`A execução #${id} ainda não tem prévia: ela chega depois dos gates.`), { code: 'NO_PREVIEW' })
  return { review, message: `A prévia de #${id} abriu no painel Git.` }
}

/** A decisão tomada no painel Git: só vale para a prévia que a pessoa leu (o head) e com o job ainda esperando. */
async function revisaoAcao(ctx) {
  const p = ctx.params || {}
  const id = Number(p.key)
  if (!Number.isInteger(id)) throw Object.assign(new Error('review.action: key não é um job'), { code: 'BAD_PARAMS' })
  const j = (await json(ctx, '/api/jobs/' + id)).job
  const previa = j.result && j.result.previa_vvpost
  if (j.status !== 'awaiting_approval') throw Object.assign(new Error(`A execução #${id} não aguarda mais aprovação (${ROTULO[j.status] || j.status}).`), { code: 'STALE' })
  if (!previa || previa.head !== p.head) throw Object.assign(new Error(`A prévia de #${id} mudou depois que a revisão abriu: abra de novo.`), { code: 'STALE' })
  const texto = String(p.text || '').trim()
  const decisao = (corpo) => send(ctx, 'POST', `/api/jobs/${id}/decision`, { by: 'vvpost', note: texto, ...corpo })
  if (p.action === 'aprovar') {
    await decisao({ approved: true })
    return { message: `#${id} aprovada depois do diff. Quando a entrega terminar, Trazer a branch aparece no chat e no Explorador.` }
  }
  if (p.action === 'pedir-mudanca') {
    if (!texto) throw Object.assign(new Error('Pedir mudança precisa do comentário.'), { code: 'BAD_PARAMS' })
    await decisao({ approved: false, changes: true })
    return { message: `Mudança pedida em #${id}: o Fixer corrige e a prévia nova volta para a revisão.` }
  }
  if (p.action === 'recusar') {
    await decisao({ approved: false })
    return { message: `#${id} recusada.` }
  }
  throw Object.assign(new Error('ação desconhecida: ' + p.action), { code: 'BAD_PARAMS' })
}

// ---- Chat do balão -------------------------------------------------------------------------------------------------
// As conversas com o agente (/api/conversas) e as execuções que rodam ou esperam alguém, cada uma com o canal do job:
// os passos conversando entre si, e a pessoa entrando no meio.

const PAPEL = { planner: 'Planner', coder: 'Coder', revisor: 'Revisor', reviewer: 'Revisor', critique: 'Revisor', fixer: 'Fixer', fix: 'Fixer', orquestrador: 'Orquestrador', sistema: 'Orquestrador' }
const TIPO = { pergunta: 'pergunta', resposta: 'resposta', achado: 'achado', passagem: 'passagem', evidencia: 'evidência' }
const quem = (de) => {
  const s = String(de || '')
  if (s === 'pessoa' || s === 'pessoa:vvpost') return 'Você'
  if (s.startsWith('pessoa:')) return 'Pessoa (' + s.slice(7) + ')'
  return PAPEL[s.split(/[:-]/)[0]] || s || 'Agente'
}
const ehVoce = (de) => de === 'pessoa' || de === 'pessoa:vvpost'
const PARA = [{ value: 'todos', label: 'Todos' }, { value: 'planner', label: 'Planner' }, { value: 'coder', label: 'Coder' }, { value: 'revisor', label: 'Revisor' }, { value: 'fixer', label: 'Fixer' }]
const ATIVO = ['queued', 'running', 'paused', ...PEDEM_ALGUEM]

async function chatThreads(ctx) {
  const [esperando, rodando, conversas] = await Promise.all([
    json(ctx, '/api/jobs/page?page=0&size=30&status=' + PEDEM_ALGUEM.join(',')),
    json(ctx, '/api/jobs/page?page=0&size=30&status=running,queued,paused'),
    json(ctx, '/api/conversas?limit=20').catch(() => [])
  ])
  const threads = []
  for (const j of esperando.rows || []) threads.push({ id: 'job:' + j.id, title: `#${j.id} ${j.title || ''}`.trim(), detail: [ROTULO[j.status] || j.status, j.repo].filter(Boolean).join(' · '), badge: ROTULO[j.status] || j.status, tone: 'warning', waiting: true })
  // Rodando, mas com uma pergunta aberta para a pessoa no canal (um segredo que falta, por exemplo): também espera você.
  const rodam = rodando.rows || []
  const perguntas = await Promise.all(rodam.map((j) => (j.status === 'running' ? json(ctx, '/api/jobs/' + j.id + '/canal').catch(() => []) : [])))
  const pede = rodam.map((_, i) => (Array.isArray(perguntas[i]) ? perguntas[i] : []).some((m) => m.tipo === 'pergunta' && m.estado === 'aberta' && m.para === 'pessoa'))
  rodam.forEach((j, i) => {
    if (pede[i]) threads.push({ id: 'job:' + j.id, title: `#${j.id} ${j.title || ''}`.trim(), detail: ['pergunta para você', j.repo, j.current_step].filter(Boolean).join(' · '), badge: 'pergunta para você', tone: 'warning', waiting: true })
  })
  rodam.forEach((j, i) => {
    if (!pede[i]) threads.push({ id: 'job:' + j.id, title: `#${j.id} ${j.title || ''}`.trim(), detail: [ROTULO[j.status] || j.status, j.repo, j.current_step].filter(Boolean).join(' · '), tone: 'success' })
  })
  for (const c of conversas) {
    if (!['conversa', 'running'].includes(c.status)) continue
    threads.push({ id: 'conversa:' + c.id, title: String(c.titulo || 'Conversa #' + c.id), detail: ['conversa', c.repo].filter(Boolean).join(' · '), tone: c.status === 'running' ? 'success' : 'muted' })
  }
  return { threads }
}

const alvo = (id) => {
  const m = /^(job|conversa):(\d+)$/.exec(String(id || ''))
  if (!m) throw Object.assign(new Error('conversa desconhecida: ' + id), { code: 'BAD_PARAMS' })
  return { tipo: m[1], id: Number(m[2]) }
}

async function chatThread(ctx) {
  const a = alvo(ctx.params && ctx.params.id)
  if (a.tipo === 'conversa') {
    const c = await json(ctx, '/api/conversas/' + a.id)
    const aberta = ['conversa', 'running'].includes(c.status)
    return {
      title: c.titulo || 'Conversa #' + c.id,
      detail: [c.repo, c.modo, c.status === 'running' ? 'o agente está respondendo' : null].filter(Boolean).join(' · '),
      route: 'conversa/' + c.id,
      messages: (c.mensagens || []).map((m) => ({ id: m.id, from: m.autor === 'pessoa' ? (m.por === 'vvpost' ? 'Você' : 'Pessoa') : 'Agente', me: m.autor === 'pessoa', text: m.texto || '', at: m.at, ...(m.autor !== 'pessoa' && m.autor !== 'agente' && { kind: m.autor }) })),
      actions: aberta ? [{ id: 'virar-job', label: 'Virar execução' }, { id: 'encerrar', label: 'Encerrar' }] : [],
      ...(aberta && { compose: { placeholder: 'Escreva para o agente' } })
    }
  }
  const [d, canal] = await Promise.all([json(ctx, '/api/jobs/' + a.id), json(ctx, `/api/jobs/${a.id}/canal`).catch(() => [])])
  const j = d.job
  const respondidas = new Set(canal.filter((m) => m.responde_a).map((m) => m.responde_a))
  const porId = new Map(canal.map((m) => [m.id, m]))
  const messages = canal.map((m) => {
    const aberta = m.tipo === 'pergunta' && !respondidas.has(m.id) && m.estado !== 'respondida'
    const citada = m.responde_a ? porId.get(m.responde_a) : null
    return {
      id: m.id,
      from: quem(m.de),
      me: ehVoce(m.de),
      ...(m.para && m.para !== 'todos' && { to: quem(m.para) }),
      ...(TIPO[m.tipo] && { kind: (TIPO[m.tipo] + (m.passo ? ' · ' + m.passo : '')).slice(0, 24) }),
      text: m.texto || '',
      at: m.criado_em,
      ...((m.anexos || []).length && { attachments: m.anexos.map((x) => ({ name: x.nome || String(x.sha256 || '').slice(0, 12), ...(x.bytes && { size: x.bytes }) })) }),
      ...(aberta && ATIVO.includes(j.status) && { open: true }),
      ...(m.responde_a && { replyTo: m.responde_a }),
      ...(citada && { quote: quem(citada.de) + ': ' + String(citada.texto || '').slice(0, 160) })
    }
  })
  // A pergunta do Planner (aguarda resposta) não passa pelo canal: entra no fim, como pergunta aberta.
  if (j.status === 'awaiting_answer') {
    const pergunta = (j.result && (j.result.pergunta || j.result.question)) || 'O Planner fez uma pergunta.'
    messages.push({ id: 'pergunta-planner', from: 'Planner', kind: 'pergunta', text: String(pergunta), open: true })
  }
  const volta = j.result && j.result.delivery && j.result.delivery.vvpost
  const comVoce = j.result && j.result.assumido
  if (comVoce) {
    messages.push({ id: 'assumido', from: 'VVBuilder', kind: 'terminal', text: `Com ${comVoce.por || 'alguém'} no terminal desde ${comVoce.desde || '?'}. Quando terminar, rode \`python3 assumir.py devolver\` na pasta de trabalho: o job volta nos gates com o que mudou.` })
    return {
      title: `#${j.id} ${j.title || ''}`.trim(),
      detail: ['no terminal', j.repo].filter(Boolean).join(' · '),
      route: 'execucoes/' + j.id,
      messages,
      actions: [{ id: 'soltar', label: 'Soltar sem mudar' }]
    }
  }
  const actions = []
  if (j.status === 'awaiting_approval') {
    if (revisao(j)) actions.push({ id: 'revisar', label: 'Revisar no painel Git', primary: true })
    actions.push({ ...DECISOES[0], primary: !revisao(j) }, DECISOES[1], DECISOES[2])
  }
  if (ASSUMIVEL.includes(j.status)) actions.push({ id: 'assumir', label: 'Assumir no terminal' })
  if (j.status === 'awaiting_answer') actions.push({ id: 'responder-planner', label: 'Responder ao Planner', primary: true, text: 'required' })
  if (['queued', 'running', 'paused'].includes(j.status)) actions.push({ id: 'cancelar', label: 'Cancelar' })
  if (['failed', 'error', 'gates_failed', 'cancelled'].includes(j.status)) actions.push({ id: 'tentar', label: 'Tentar de novo' })
  if (volta) actions.push({ id: 'trazer', label: 'Trazer a branch', primary: true })
  return {
    title: `#${j.id} ${j.title || ''}`.trim(),
    detail: [ROTULO[j.status] || j.status, j.repo, j.current_step && 'passo ' + j.current_step].filter(Boolean).join(' · '),
    route: 'execucoes/' + j.id,
    messages,
    actions,
    ...(ATIVO.includes(j.status) && { compose: { placeholder: 'Escreva para os agentes desta execução. Chega aos próximos passos.', to: PARA } })
  }
}

async function chatSend(ctx) {
  const p = ctx.params || {}
  const a = alvo(p.id)
  const texto = String(p.text || '').trim()
  if (!texto) throw Object.assign(new Error('mensagem vazia'), { code: 'BAD_PARAMS' })
  if (a.tipo === 'conversa') {
    await send(ctx, 'POST', `/api/conversas/${a.id}/mensagens`, { texto, por: 'vvpost' })
    return { ok: true }
  }
  if (p.replyTo === 'pergunta-planner') {
    await send(ctx, 'POST', `/api/jobs/${a.id}/answer`, { answer: texto, by: 'vvpost' })
    return { ok: true, message: 'Resposta enviada ao Planner.' }
  }
  const responde = Number(p.replyTo)
  await send(ctx, 'POST', `/api/jobs/${a.id}/canal`, { texto, para: p.to || 'todos', por: 'vvpost', ...(Number.isInteger(responde) && responde > 0 && { responde_a: responde }) })
  return { ok: true }
}

async function chatAction(ctx) {
  const p = ctx.params || {}
  const a = alvo(p.id)
  const texto = String(p.text || '').trim()
  const acao = String(p.action || '')
  if (a.tipo === 'conversa') {
    if (acao === 'virar-job') {
      const r = await send(ctx, 'POST', `/api/conversas/${a.id}/virar-job`, {})
      return { message: r && r.id ? `A conversa virou a execução #${r.id}.` : 'A conversa virou uma execução.' }
    }
    if (acao === 'encerrar') {
      await send(ctx, 'POST', `/api/conversas/${a.id}/encerrar`, { por: 'vvpost' })
      return { message: 'Conversa encerrada.' }
    }
  } else {
    const decisao = (corpo) => send(ctx, 'POST', `/api/jobs/${a.id}/decision`, { by: 'vvpost', note: texto, ...corpo })
    if (acao === 'aprovar') return decisao({ approved: true }).then(() => ({ message: 'Aprovada.' }))
    if (acao === 'pedir-mudanca') {
      if (!texto) throw Object.assign(new Error('Pedir mudança precisa do comentário.'), { code: 'BAD_PARAMS' })
      return decisao({ approved: false, changes: true }).then(() => ({ message: 'Mudança pedida: o Fixer corrige e volta para a revisão.' }))
    }
    if (acao === 'recusar') return decisao({ approved: false }).then(() => ({ message: 'Recusada.' }))
    if (acao === 'responder-planner') {
      if (!texto) throw Object.assign(new Error('Escreva a resposta na caixa.'), { code: 'BAD_PARAMS' })
      await send(ctx, 'POST', `/api/jobs/${a.id}/answer`, { answer: texto, by: 'vvpost' })
      return { message: 'Resposta enviada ao Planner.' }
    }
    if (acao === 'cancelar') return send(ctx, 'POST', `/api/jobs/${a.id}/cancel`, { by: 'vvpost' }).then(() => ({ message: 'Cancelada.' }))
    if (acao === 'tentar') return send(ctx, 'POST', `/api/jobs/${a.id}/retry`, {}).then(() => ({ message: 'De volta na fila.' }))
    if (acao === 'assumir') return assumir({ ...ctx, params: { job: a.id } })
    if (acao === 'soltar') return soltar({ ...ctx, params: { job: a.id } })
    if (acao === 'revisar') return revisar({ ...ctx, params: { job: a.id } })
    if (acao === 'trazer') {
      const d = await json(ctx, '/api/jobs/' + a.id)
      const volta = d.job.result && d.job.result.delivery && d.job.result.delivery.vvpost
      if (!volta) throw Object.assign(new Error('Esta execução não tem branch para trazer.'), { code: 'BAD_PARAMS' })
      return trazer({ ...ctx, params: { job: a.id, branch: volta.branch } })
    }
  }
  throw Object.assign(new Error('ação desconhecida: ' + acao), { code: 'BAD_PARAMS' })
}

// ---- Documentos ----------------------------------------------------------------------------------------------------

const ESPECIE = { convencao: 'Convenções da equipe', revisor: 'O que o Revisor costuma apontar', gate: 'Gates que costumam falhar', fato: 'Fatos do ambiente' }
const md = (s) => String(s || '').replace(/([\\`*_[\]<>|])/g, '\\$1')

/**
 * Em Documentos do VVPost, só leitura: o que o VVBuilder sabe de cada repositório (as regras da equipe e o que a
 * esteira aprendeu) e o estado do índice do código. O repositório do workspace vem primeiro.
 */
async function docs(ctx) {
  const lista = await json(ctx, '/api/repos').catch(() => [])
  const atual = nomeDoRepo(ctx.params && ctx.params.repo)
  const repos = lista.map((r) => r.name).filter(Boolean).sort((x, y) => (x === atual ? -1 : y === atual ? 1 : x.localeCompare(y))).slice(0, 20)
  const pages = []
  for (const nome of repos) {
    const [mem, codigo] = await Promise.all([json(ctx, `/api/repos/${encodeURIComponent(nome)}/memory`).catch(() => null), json(ctx, `/api/repos/${encodeURIComponent(nome)}/codigo`).catch(() => null)])
    const vigentes = ((mem && mem.entries) || []).filter((e) => !e.valid_to)
    const partes = [`# Regras e aprendizados · ${md(nome)}`, '', 'O que o VVBuilder usa no prompt dos agentes neste repositório. Para mudar, fale no chat do VVBuilder ou edite pelo painel dele.', '']
    if (!vigentes.length) partes.push('_Nada registrado ainda._')
    for (const [k, titulo] of Object.entries(ESPECIE)) {
      const doTipo = vigentes.filter((e) => e.kind === k)
      if (!doTipo.length) continue
      partes.push(`## ${titulo}`, '')
      for (const e of doTipo) partes.push(`- ${md(e.text)}${e.count > 1 ? ` _(visto ${e.count} vezes)_` : ''}${(e.paths || []).length ? ` · \`${e.paths.slice(0, 3).join('`, `')}\`` : ''}`)
      partes.push('')
    }
    const outras = vigentes.filter((e) => !ESPECIE[e.kind])
    if (outras.length) {
      partes.push('## Outras', '')
      for (const e of outras) partes.push(`- **${md(e.kind)}**: ${md(e.text)}`)
      partes.push('')
    }
    pages.push({ id: `regras:${nome}`, title: 'Regras e aprendizados', group: nome, markdown: partes.join('\n') })
    const indices = (codigo && codigo.indices) || []
    if (indices.length) {
      const linhas = ['# Índice do código · ' + md(nome), '', 'Os commits que o VVBuilder indexou para a busca dos agentes.', '', '| Commit | Estado | Arquivos | Trechos | Pronto em |', '| --- | --- | --- | --- | --- |']
      for (const i of indices.slice(0, 20)) linhas.push(`| \`${String(i.commit).slice(0, 10)}\` | ${md(i.status)} | ${i.arquivos ?? ''} | ${i.trechos ?? ''} | ${i.pronto_em ? String(i.pronto_em).slice(0, 16).replace('T', ' ') : ''} |`)
      pages.push({ id: `codigo:${nome}`, title: 'Índice do código', group: nome, markdown: linhas.join('\n') })
    }
  }
  const estado = await json(ctx, '/api/state').catch(() => null)
  if (estado) pages.unshift({ id: 'agentes', title: 'Agentes e login', group: 'VVBuilder', markdown: paginaAgentes(estado.agents || []) })
  return { pages }
}

/** As CLIs dos workers: com chave, com o login da própria CLI (o comando para entrar) ou sem nada. */
function paginaAgentes(agentes) {
  const linhas = ['# Agentes e login', '', 'As CLIs de agente dos workers. No login da própria CLI, o agente usa a sua assinatura (Claude, ChatGPT, Copilot, Google) sem chave de API: a pasta de login vai montada no sandbox e o VVBuilder nunca lê o token. Entre uma vez, no terminal da máquina do worker, com o comando da tabela.', '',
    '| Agente | Estado | Como | Para entrar |', '| --- | --- | --- | --- |']
  for (const a of agentes.filter((x) => x.id !== 'auto' && x.id !== 'simulado')) {
    const estado = !a.installed ? 'não instalada' : a.login_cli && a.pasta === false ? 'falta entrar' : a.configured ? 'pronta' : 'sem credencial'
    const como = a.login_cli ? 'login da CLI (plano pessoal, 2 passos por vez)' : (a.keys || []).length ? 'chave' : a.login ? 'login montado' : '—'
    linhas.push(`| ${md(a.label || a.id)} | ${estado} | ${como} | ${a.entrar ? '`' + String(a.entrar).replace(/`/g, '') + '`' : ''} |`)
  }
  const riscos = agentes.filter((a) => a.risco)
  if (riscos.length) linhas.push('', ...riscos.map((a) => `> **${md(a.label || a.id)}:** ${md(a.risco)}`))
  return linhas.join('\n')
}

// ---- Menu de contexto e barra de status ----------------------------------------------------------------------------

const ALVO = {
  connector: (t) => [`Conector ${t.name}`, `Trabalhe no conector \`${t.connectorId}\` do workspace VVPost deste repositório.`],
  endpoint: (t) => [`Endpoint ${t.name}`, `Trabalhe no endpoint \`${t.endpointId}\` do conector \`${t.connectorId}\` (workspace VVPost deste repositório): confira a implementação contra o contrato, cubra com cenários o que faltar e deixe o contrato e os cenários passando.`],
  scenario: (t) => [`Cenário ${t.name}`, `O cenário \`${t.scenarioId}\` do endpoint \`${t.endpointId}\` (conector \`${t.connectorId}\`) precisa passar: investigue a falha, corrija o código ou o cenário (o que estiver errado) e explique a escolha.`],
  flow: (t) => [`Fluxo ${t.name}`, `Trabalhe no fluxo \`${t.flowId}\` do workspace VVPost (${t.file || ''}): faça-o passar e cubra o que faltar.`],
  markdown: (t) => [`Documentação ${t.file}`, `Atualize a página \`${t.file}\` da documentação VVPost para refletir o código de agora: corrija o que o lint da documentação acusar e o que estiver desatualizado.`]
}

/** "Pedir ao VVBuilder" no clique direito: abre uma execução com o contexto do item, no repositório do workspace. */
async function menu(ctx) {
  const t = (ctx.params && ctx.params.target) || {}
  const montar = ALVO[t.kind]
  if (!montar) throw Object.assign(new Error('item desconhecido: ' + t.kind), { code: 'BAD_PARAMS' })
  const repo = await repositorio(ctx)
  if (!repo) throw Object.assign(new Error('O workspace aberto não é um repositório Git com commits: o VVBuilder trabalha sobre o histórico commitado.'), { code: 'NO_REPO' })
  const [titulo, pedido] = montar(t)
  const issue = `${pedido}\n\nPedido pelo VVPost (clique direito em ${titulo}).`
  const r = await send(ctx, 'POST', '/api/jobs', { title: titulo.slice(0, 200), issue, repo: repo.nome })
  const out = { message: `Execução #${r && r.id} aberta no VVBuilder: ${titulo}. Acompanhe pelo chat.` }
  if (repo.estado.head !== repo.info.head) out.sync = repo.sync
  return out
}

/** O item da barra de status: o que espera você, o que roda e os workers online. */
async function status(ctx) {
  const [estado, esperando, rodando] = await Promise.all([
    json(ctx, '/api/state'),
    json(ctx, '/api/jobs/page?page=0&size=1&status=' + PEDEM_ALGUEM.join(',')),
    json(ctx, '/api/jobs/page?page=0&size=1&status=running,queued')
  ])
  const online = (estado.workers || []).filter((w) => w.online).length
  const nEsperam = esperando.total ?? (esperando.rows || []).length
  const nRodando = rodando.total ?? (rodando.rows || []).length
  const title = `${online} worker(s) online · ${nRodando} rodando ou na fila · ${nEsperam} esperam você. Clique para abrir o chat.`
  if (nEsperam) return { text: `VVBuilder: ${nEsperam} esperam você`, tone: 'warning', title }
  if (!online) return { text: 'VVBuilder: sem worker', tone: 'danger', title }
  if (nRodando) return { text: `VVBuilder: ${nRodando} rodando`, tone: 'success', title }
  return { text: 'VVBuilder: livre', tone: 'muted', title }
}

// ---- Histórico e a história de cada endpoint ----------------------------------------------------------------------
// Os cenários que o VVBuilder roda no gate do contrato (vvpost run --json no worker) entram no Histórico do VVPost como
// execuções do VVBuilder, uma por rodada de gates, com o job e o link para o chat dele (contributes.pages[].history).

/** Status de quem já rodou gates (ou pode ter rodado): a fila ainda não tem nada para trazer. */
const COM_GATES = ['running', 'paused', ...PEDEM_ALGUEM, 'delivered', 'done', 'failed', 'gates_failed', 'cancelled', 'rejected', 'error']
const TERMINAL = ['delivered', 'done', 'failed', 'gates_failed', 'cancelled', 'rejected', 'error']
/** Quantos jobs têm as rodadas lidas por chamada (o resto fica para a próxima, no limite de requisições da página). */
const RODADAS_POR_VEZ = 10

const quando = (v) => {
  const n = typeof v === 'number' ? v : Date.parse(String(v || ''))
  return Number.isFinite(n) && n > 0 ? n : undefined
}

/** O relatório do contrato numa rodada de gates: o JSON do vvpost run --json (local) ou o do runner, completado. */
function relatorio(rodada) {
  const g = rodada && rodada.gates
  if (!g || g.status !== 'done' || !g.result || !g.result.gates) return null
  const run = g.result.gates.contract_run
  const rep = run && run.report
  if (!rep || typeof rep !== 'object' || !Array.isArray(rep.scenarios)) return null
  const fim = quando(g.finished) || Date.now()
  return {
    version: 1,
    environments: [],
    flows: [],
    canceled: false,
    durationMs: 0,
    ...rep,
    startedAt: typeof rep.startedAt === 'number' ? rep.startedAt : quando(g.started) || fim
  }
}

/**
 * history.runs: as rodadas de gates com o contrato rodado, dos jobs mais recentes, que o Histórico ainda não tem
 * (params.known, com ids "<job>:<rodada>"). Os jobs ativos e os que terminaram há pouco são relidos (a rodada nova
 * aparece quando o gate termina); um job terminado que o Histórico já conhece não é lido de novo.
 */
async function historyRuns(ctx) {
  const known = new Set(((ctx.params && ctx.params.known) || []).map(String))
  const jobsConhecidos = new Set([...known].map((id) => id.split(':')[0]))
  const page = await json(ctx, '/api/jobs/page?page=0&size=30&status=' + COM_GATES.join(','))
  const agora = Date.now()
  const ler = (page.rows || [])
    .filter((j) => !TERMINAL.includes(j.status) || !jobsConhecidos.has(String(j.id)) || agora - (quando(j.updated_at) || 0) < 2 * 3600_000)
    .slice(0, RODADAS_POR_VEZ)
  const runs = []
  for (const j of ler) {
    const rodadas = await json(ctx, `/api/jobs/${j.id}/rounds`).catch(() => [])
    for (const r of Array.isArray(rodadas) ? rodadas : []) {
      const id = `${j.id}:${r.iteration}`
      if (known.has(id)) continue
      const report = relatorio(r)
      if (!report) continue
      const rotulo = `job #${j.id}` + (r.iteration > 0 ? ` (rodada ${r.iteration + 1})` : '')
      runs.push({
        id,
        at: quando(r.gates.finished) || report.startedAt,
        title: `VVBuilder · #${j.id} ${j.title || ''}`.trim().slice(0, 200),
        ref: { label: rotulo, detail: [j.title, j.repo].filter(Boolean).join(' · ').slice(0, 200), chat: 'job:' + j.id, route: 'execucoes/' + j.id },
        report
      })
    }
  }
  return { runs: runs.slice(0, 20) }
}

/**
 * history.endpoint: as execuções do VVBuilder que mexeram no endpoint, com o estado de agora. São as que rodaram
 * cenários dele (params.refs, do Histórico) e as pedidas nele (o título que o "Pedir ao VVBuilder" dá, ou o id).
 */
async function historyEndpoint(ctx) {
  const p = ctx.params || {}
  const alvo = p.target || {}
  const nome = String(alvo.name || alvo.endpointId || '').trim()
  const buscas = [...new Set([nome, String(alvo.endpointId || '')].filter((q) => q.length >= 2))]
  const achados = new Map()
  for (const q of buscas) {
    const r = await json(ctx, '/api/jobs/page?page=0&size=20&q=' + encodeURIComponent(q)).catch(() => ({ rows: [] }))
    for (const j of r.rows || []) achados.set(j.id, { job: j, por: 'pedida' })
  }
  const refs = [...new Set((Array.isArray(p.refs) ? p.refs : []).map((x) => Number(String(x).split(':')[0])).filter((n) => Number.isInteger(n) && n > 0))]
  for (const id of refs.slice(0, 10)) {
    if (achados.has(id)) {
      achados.get(id).por = 'pedida e rodou'
      continue
    }
    const d = await json(ctx, '/api/jobs/' + id).catch(() => null)
    if (d && d.job) achados.set(id, { job: d.job, por: 'rodou' })
  }
  const items = [...achados.values()]
    .sort((a, b) => b.job.id - a.job.id)
    .slice(0, 50)
    .map(({ job: j, por }) => ({
      id: 'job-' + j.id,
      title: `#${j.id} ${j.title || ''}`.trim(),
      detail: [por === 'rodou' ? 'rodou os cenários do endpoint' : por === 'pedida' ? 'pedida neste endpoint' : 'pedida neste endpoint e rodou os cenários dele', j.repo, j.current_step && 'passo ' + j.current_step]
        .filter(Boolean)
        .join(' · '),
      state: ROTULO[j.status] || j.status,
      tone: PEDEM_ALGUEM.includes(j.status) ? 'warning' : TOM[j.status] || (j.status === 'running' ? 'success' : 'muted'),
      ...(j.updated_at && { at: String(j.updated_at) }),
      chat: 'job:' + j.id,
      route: 'execucoes/' + j.id
    }))
  return { items }
}

const METODOS = {
  aoVivo,
  explorer,
  trazer,
  revisar,
  'review.action': revisaoAcao,
  'chat.threads': chatThreads,
  'chat.thread': chatThread,
  'chat.send': chatSend,
  'chat.action': chatAction,
  assumir,
  soltar,
  docs,
  menu,
  status,
  'history.runs': historyRuns,
  'history.endpoint': historyEndpoint
}

module.exports = {
  PEDEM_ALGUEM,
  aoVivo,
  explorer,
  nomeDoRepo,
  pages: {
    console: {
      async call(ctx) {
        if (Object.prototype.hasOwnProperty.call(METODOS, ctx.method)) return METODOS[ctx.method](ctx)
        const err = new Error('método desconhecido: ' + ctx.method)
        err.code = 'UNKNOWN_METHOD'
        throw err
      }
    }
  }
}
