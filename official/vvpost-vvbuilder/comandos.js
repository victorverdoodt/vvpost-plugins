// Os comandos do VVBuilder na CLI (vvpost vvbuilder <comando>) e no MCP do VVPost (vvbuilder_<comando>), pelo
// conector vvbuilder do workspace (contributes.commands). Cada um devolve { text } para o terminal e os dados para o
// agente. Os nomes e o access de cada comando estão no vvpost-plugin.json.

/** Os grupos de `jobs --status`: o que o balão e o Explorador mostram. */
const GRUPOS = {
  esperam: ['awaiting_approval', 'awaiting_answer', 'awaiting_production'],
  rodando: ['running', 'queued', 'paused'],
  terminadas: ['delivered', 'done', 'failed', 'gates_failed', 'error', 'cancelled', 'rejected']
}

const erro = (message, code = 'BAD_PARAMS') => Object.assign(new Error(message), { code })

const idDe = (args) => {
  const id = Number(args.id)
  if (!Number.isInteger(id) || id <= 0) throw erro('Informe o número da execução (vvpost vvbuilder jobs lista as execuções).')
  return id
}

module.exports = function comandos({ json, send, status, ROTULO }) {
  const rotulo = (s) => ROTULO[s] || s
  const linhaDe = (j) => `#${j.id}  ${rotulo(j.status).padEnd(17)} ${j.title || ''}${j.repo ? `  (${j.repo})` : ''}`
  const resumo = (j) => ({ id: j.id, titulo: j.title || '', estado: j.status, rotulo: rotulo(j.status), repo: j.repo || null, passo: j.current_step || null, atualizado: j.updated_at || null })

  /** A decisão sobre uma execução que aguarda aprovação: aprovar, pedir mudança ou recusar. */
  async function decidir(args, corpo, feito) {
    const id = idDe(args)
    const nota = String(args.nota || args.comentario || '').trim()
    await send(this, 'POST', `/api/jobs/${id}/decision`, { by: 'vvpost-cli', note: nota, ...corpo })
    return { text: `#${id}: ${feito}`, id, ok: true }
  }

  return {
    status: {
      async run(ctx) {
        const [barra, estado] = await Promise.all([status(ctx), json(ctx, '/api/state')])
        const workers = (estado.workers || []).map((w) => ({ nome: w.name || w.id, online: !!w.online }))
        const agentes = (estado.agents || []).map((a) => ({ id: a.id, nome: a.label || a.id, pronto: !!(a.installed && a.configured), nota: a.note || null }))
        const linhas = [
          String(barra.title || barra.text).replace(/\. Clique para abrir o chat\.$/, '.'),
          `Workers: ${workers.map((w) => `${w.nome} (${w.online ? 'online' : 'fora'})`).join(', ') || 'nenhum'}`,
          `Agentes: ${agentes.map((a) => `${a.nome}${a.pronto ? '' : ' (sem login)'}`).join(', ') || 'nenhum'}`
        ]
        return { text: linhas.join('\n'), resumo: barra.text, workers, agentes, repos: estado.repos || [] }
      }
    },

    jobs: {
      async run(ctx) {
        const grupo = ctx.args.status || 'todas'
        const estados = grupo === 'todas' ? [...GRUPOS.esperam, ...GRUPOS.rodando, ...GRUPOS.terminadas] : GRUPOS[grupo]
        const limite = Math.min(Math.max(ctx.args.limite || 20, 1), 100)
        const busca = ctx.args.busca ? '&q=' + encodeURIComponent(ctx.args.busca) : ''
        const d = await json(ctx, `/api/jobs/page?page=0&size=${limite}&status=${estados.join(',')}${busca}`)
        const rows = d.rows || []
        return {
          text: rows.length ? rows.map(linhaDe).join('\n') : `Nenhuma execução (${grupo}).`,
          execucoes: rows.map(resumo),
          total: d.total ?? rows.length
        }
      }
    },

    job: {
      async run(ctx) {
        const id = idDe(ctx.args)
        const d = await json(ctx, '/api/jobs/' + id)
        const j = d.job
        const r = j.result || {}
        const entrega = r.delivery || {}
        const pergunta = j.status === 'awaiting_answer' ? r.pergunta || r.question || 'O Planner fez uma pergunta.' : null
        const out = {
          ...resumo(j),
          ...(entrega.branch && { branch: entrega.branch }),
          ...(entrega.pr_url && { pr: entrega.pr_url }),
          ...(entrega.vvpost && entrega.vvpost.branch && { branchNoVVPost: entrega.vvpost.branch }),
          ...(pergunta && { pergunta: String(pergunta) }),
          ...(r.erro || r.error ? { erro: String(r.erro || r.error).slice(0, 2000) } : {})
        }
        if (ctx.args.eventos) {
          const canal = await json(ctx, `/api/jobs/${id}/canal`).catch(() => [])
          out.mensagens = canal.slice(-30).map((m) => ({ de: m.de, para: m.para || 'todos', tipo: m.tipo, texto: m.texto || '', em: m.criado_em }))
        }
        const linhas = [
          `#${j.id} ${j.title || ''}`,
          `Estado: ${rotulo(j.status)}${j.current_step ? ` · passo ${j.current_step}` : ''}${j.repo ? ` · ${j.repo}` : ''}`,
          ...(out.branch ? [`Branch: ${out.branch}`] : []),
          ...(out.pr ? [`PR: ${out.pr}`] : []),
          ...(pergunta ? [`Pergunta do Planner: ${pergunta}`, `Responda com: vvpost vvbuilder responder ${j.id} --texto "..."`] : []),
          ...(j.status === 'awaiting_approval' ? [`Aprovar: vvpost vvbuilder aprovar ${j.id} · pedir mudança: vvpost vvbuilder pedir-mudanca ${j.id} --comentario "..."`] : []),
          ...(out.erro ? [`Erro: ${out.erro.split('\n')[0]}`] : []),
          ...(out.mensagens || []).map((m) => `  [${m.de} → ${m.para}] ${m.texto.split('\n')[0]}`)
        ]
        return { text: linhas.join('\n'), ...out }
      }
    },

    pedir: {
      async run(ctx) {
        const texto = String(ctx.args.texto || '').trim()
        if (!texto) throw erro('Escreva o pedido.')
        let repo = ctx.args.repo
        if (!repo) {
          const lista = await json(ctx, '/api/repos').catch(() => [])
          const nomes = (Array.isArray(lista) ? lista : lista.rows || []).map((r) => (typeof r === 'string' ? r : r.name)).filter(Boolean)
          if (nomes.length !== 1) throw erro(nomes.length ? `Escolha o repositório com --repo: ${nomes.join(', ')}.` : 'O VVBuilder não tem repositório: abra o workspace no VVPost com o plugin para cadastrar o repositório.')
          repo = nomes[0]
        }
        const linha = texto.split('\n').map((l) => l.trim()).find(Boolean) || texto
        const titulo = String(ctx.args.titulo || (linha.length > 80 ? linha.slice(0, 77).trimEnd() + '...' : linha)).padEnd(3, '.').slice(0, 200)
        if (ctx.args.conversar) {
          const r = await send(ctx, 'POST', '/api/conversas', { repo, titulo, mensagem: texto, por: 'vvpost-cli' })
          return { text: `Conversa #${r && r.id} aberta em ${repo}: ${titulo}.`, conversa: r && r.id, repo }
        }
        const r = await send(ctx, 'POST', '/api/jobs', { title: titulo, issue: `${texto}\n\nPedido pela CLI do VVPost.`.slice(0, 20000), repo })
        return {
          text: `Execução #${r && r.id} aberta em ${repo}: ${titulo}.\nO VVBuilder trabalha sobre os commits que já recebeu; commits novos vão pelo VVPost aberto no workspace.`,
          id: r && r.id,
          repo
        }
      }
    },

    responder: {
      async run(ctx) {
        const id = idDe(ctx.args)
        const texto = String(ctx.args.texto || '').trim()
        if (!texto) throw erro('Escreva a resposta com --texto.')
        await send(ctx, 'POST', `/api/jobs/${id}/answer`, { answer: texto, by: 'vvpost-cli' })
        return { text: `#${id}: resposta enviada ao Planner.`, id, ok: true }
      }
    },

    mensagem: {
      async run(ctx) {
        const id = idDe(ctx.args)
        const texto = String(ctx.args.texto || '').trim()
        if (!texto) throw erro('Escreva a mensagem com --texto.')
        const para = ctx.args.para || 'todos'
        await send(ctx, 'POST', `/api/jobs/${id}/canal`, { texto, para, por: 'vvpost-cli' })
        return { text: `#${id}: mensagem para ${para} no canal da execução.`, id, ok: true }
      }
    },

    aprovar: {
      async run(ctx) {
        return decidir.call(ctx, ctx.args, { approved: true }, 'aprovada.')
      }
    },

    'pedir-mudanca': {
      async run(ctx) {
        if (!String(ctx.args.comentario || '').trim()) throw erro('Pedir mudança precisa do --comentario.')
        return decidir.call(ctx, ctx.args, { approved: false, changes: true }, 'mudança pedida: o Fixer corrige e volta para a revisão.')
      }
    },

    recusar: {
      async run(ctx) {
        return decidir.call(ctx, ctx.args, { approved: false }, 'recusada.')
      }
    },

    cancelar: {
      async run(ctx) {
        const id = idDe(ctx.args)
        await send(ctx, 'POST', `/api/jobs/${id}/cancel`, { by: 'vvpost-cli' })
        return { text: `#${id}: cancelada.`, id, ok: true }
      }
    },

    'tentar-de-novo': {
      async run(ctx) {
        const id = idDe(ctx.args)
        await send(ctx, 'POST', `/api/jobs/${id}/retry`, {})
        return { text: `#${id}: de volta na fila.`, id, ok: true }
      }
    }
  }
}

module.exports.GRUPOS = GRUPOS
