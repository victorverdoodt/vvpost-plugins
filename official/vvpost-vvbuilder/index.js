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

/**
 * A seção do VVBuilder no Explorador do VVPost (contributes.pages[].explorer): a esteira (o que espera alguém, o que
 * roda e as últimas que terminaram), os projetos e as conversas. Cada item abre a página na tela dele (route).
 */
async function explorer(ctx) {
  const [esperando, rodando, terminadas, projetos, conversas] = await Promise.all([
    json(ctx, '/api/jobs/page?page=0&size=20&status=' + PEDEM_ALGUEM.join(',')),
    json(ctx, '/api/jobs/page?page=0&size=20&status=running,queued'),
    json(ctx, '/api/jobs/page?page=0&size=8&status=delivered,done,failed,gates_failed,cancelled,rejected'),
    json(ctx, '/api/projetos?limit=10').catch(() => []),
    json(ctx, '/api/conversas?limit=8').catch(() => [])
  ])
  const grupo = (id, label, d, extra) => ({ id, label, badge: String(d.total ?? (d.rows || []).length), route: 'execucoes', items: (d.rows || []).map(job), ...extra })
  return {
    items: [
      grupo('esperam', 'Esperam você', esperando, (esperando.total || 0) > 0 ? { tone: 'warning' } : {}),
      grupo('rodando', 'Rodando', rodando, (rodando.total || 0) > 0 ? { tone: 'success' } : {}),
      { id: 'terminadas', label: 'Últimas entregas', route: 'execucoes', items: (terminadas.rows || []).map(job) },
      {
        id: 'projetos', label: 'Projetos', badge: String(projetos.length), route: 'projetos',
        items: projetos.map((p) => ({ id: 'projeto-' + p.id, label: `#${p.id} ${String(p.objetivo || '').slice(0, 80)}`, detail: `${ROTULO[p.status] || p.status} · ${p.feitos}/${p.total} itens`, tone: TOM[p.status] || 'muted', route: 'projetos/' + p.id }))
      },
      {
        id: 'conversas', label: 'Conversas', badge: String(conversas.length), route: 'conversa',
        items: conversas.map((c) => ({ id: 'conversa-' + c.id, label: `#${c.id} ${String(c.titulo || c.primeira || c.repo || '').slice(0, 80)}`, detail: c.repo, route: 'conversa/' + c.id }))
      },
      { id: 'uso', label: 'Uso e custo', route: 'uso' },
      { id: 'achados', label: 'Achados do workspace', route: 'achados' }
    ]
  }
}

module.exports = {
  PEDEM_ALGUEM,
  aoVivo,
  explorer,
  pages: {
    console: {
      async call(ctx) {
        if (ctx.method === 'aoVivo') return aoVivo(ctx)
        if (ctx.method === 'explorer') return explorer(ctx)
        const err = new Error('método desconhecido: ' + ctx.method)
        err.code = 'UNKNOWN_METHOD'
        throw err
      }
    }
  }
}
