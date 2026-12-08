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

module.exports = {
  PEDEM_ALGUEM,
  aoVivo,
  pages: {
    console: {
      async call(ctx) {
        if (ctx.method === 'aoVivo') return aoVivo(ctx)
        const err = new Error('método desconhecido: ' + ctx.method)
        err.code = 'UNKNOWN_METHOD'
        throw err
      }
    }
  }
}
