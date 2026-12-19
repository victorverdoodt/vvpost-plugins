// O lado do processo da página "VVBuilder" (contributes.pages): o que junta várias chamadas numa resposta só, para a
// tela gastar menos do limite de requisições da página. A rede é a do conector vvbuilder, pelo VVPost (ctx.http).

/** Status que pedem alguém: aprovação, resposta ao Planner e liberação para produção. */
const PEDEM_ALGUEM = ['awaiting_approval', 'awaiting_answer', 'awaiting_production']

/** Um instante do orquestrador (ISO ou epoch em ms) em ms; undefined se não for um. */
const quando = (v) => {
  const n = typeof v === 'number' ? v : Date.parse(String(v || ''))
  return Number.isFinite(n) && n > 0 ? n : undefined
}

// ---- Erros do orquestrador em texto claro ------------------------------------------------------------------------
// O que a pessoa lê no chat, no Explorador e nos avisos. O orquestrador já escreve frases no detail (409, 404 com
// texto); sem frase, o status vira uma explicação. O método, o caminho e o status ficam em err.tecnico, não na tela.

const SEM_DETALHE = {
  400: 'O orquestrador do VVBuilder recusou o pedido.',
  401: 'O conector vvbuilder não autenticou: confira a credencial do ambiente escolhido.',
  403: 'O conector vvbuilder não tem permissão para isso no orquestrador.',
  404: 'O orquestrador não achou isso: a execução pode ter sido apagada ou o orquestrador é de outra versão.',
  409: 'A execução mudou de estado enquanto isso: recarregue e tente de novo.',
  413: 'O pedido ficou grande demais para o orquestrador.',
  422: 'O orquestrador não aceitou os dados do pedido.',
  429: 'O orquestrador pediu um tempo: tente daqui a pouco.'
}

const FRASE_PADRAO = /^(Bad Request|Unauthorized|Forbidden|Not Found|Method Not Allowed|Conflict|Payload Too Large|Unprocessable (Entity|Content)|Too Many Requests|Internal Server Error|Bad Gateway|Service Unavailable|Gateway Timeout)?$/i

/** O erro de uma resposta HTTP do orquestrador, com a frase para a pessoa e o código HTTP_<status>. */
function erroHttp(method, url, r) {
  let d
  try {
    d = r.json().detail
  } catch {
    d = undefined
  }
  const base = SEM_DETALHE[r.status] || (r.status >= 500 ? `O orquestrador do VVBuilder falhou (HTTP ${r.status}): veja o log dele e tente de novo.` : `O orquestrador do VVBuilder respondeu HTTP ${r.status}.`)
  // A frase do orquestrador basta; a lista de validação (422) entra depois da explicação, só a primeira.
  // "Not Found", "Conflict"...: o texto padrão do HTTP, em inglês, não explica nada; vale a explicação pelo status.
  const frase = typeof d === 'string' && !FRASE_PADRAO.test(d.trim()) ? d.trim().slice(0, 300) : ''
  const validacao = Array.isArray(d) && d[0] && typeof d[0].msg === 'string' ? d[0].msg.slice(0, 200) : ''
  const err = new Error(frase || (validacao ? `${base} ${validacao}` : base))
  err.code = 'HTTP_' + r.status
  err.status = r.status
  err.tecnico = `${method} ${url.split('?')[0]}: HTTP ${r.status}`
  return err
}

// Leituras compartilhadas: o Explorador, o balão, a barra de status, o histórico e a página leem as mesmas filas do
// orquestrador a cada poucos segundos, e o VVPost limita a 120 requisições por minuto tudo o que o plugin faz. A mesma
// leitura dentro de LEITURA_MS (ou a que ainda está em voo) é reaproveitada; qualquer escrita (send) esquece tudo.
const LEITURA_MS = 10000
const leituras = new Map()
// Os testes trocam as respostas entre uma chamada e outra: neles a validade é zero (_validade(0)), menos no que testa isto.
let escala = 1
function esquecerLeituras() {
  leituras.clear()
}

async function json(ctx, url, validadeMs = LEITURA_MS) {
  const agora = Date.now()
  const guardada = leituras.get(url)
  if (guardada && guardada.ate > agora) return guardada.valor
  validadeMs *= escala
  const valor = (async () => {
    const r = await ctx.http.send({ method: 'GET', url })
    if (r.status >= 400) throw erroHttp('GET', url, r)
    return r.json()
  })()
  const entrada = { ate: Infinity, valor }
  leituras.set(url, entrada)
  // Compartilha a leitura em voo. Durante uma queda, evita repetir o erro a cada renderização.
  valor.then(
    () => { entrada.ate = Date.now() + validadeMs },
    () => { entrada.ate = Date.now() + Math.min(validadeMs, 5000) }
  )
  return valor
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
    agentes: (estado.agents || []).map((a) => ({ id: a.id, label: a.label, pronto: pronta(a), nota: a.note || null })),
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
/** O estado em poucas letras, para o badge do Explorador (até 12 caracteres): o estado não fica só na cor da bolinha. */
const CURTO = {
  queued: 'na fila', running: 'rodando', paused: 'pausada', awaiting_approval: 'aprovar', awaiting_answer: 'responder',
  awaiting_production: 'liberar', done: 'concluída', delivered: 'entregue', failed: 'falhou', gates_failed: 'gate falhou',
  cancelled: 'cancelada', error: 'erro', rejected: 'recusada', ativo: 'ativo', concluido: 'concluído'
}
const curto = (status) => CURTO[status] || String(status || '').slice(0, 12)
const TOM = { failed: 'danger', gates_failed: 'danger', error: 'danger', rejected: 'danger', delivered: 'success', done: 'success', concluido: 'success', cancelled: 'muted' }
const job = (j) => ({
  id: 'job-' + j.id,
  label: `#${j.id} ${j.title || ''}`.trim(),
  detail: [ROTULO[j.status] || j.status, j.repo, j.current_step].filter(Boolean).join(' · '),
  badge: curto(j.status),
  tone: tom(j.status),
  route: 'execucoes/' + j.id
})
/** Esperar alguém é âmbar, rodar tem o tom próprio (running), o resultado tem a cor dele. */
const tom = (status) => (PEDEM_ALGUEM.includes(status) ? 'warning' : TOM[status] || (status === 'running' ? 'running' : 'muted'))

// ---- O resultado de cada execução ----------------------------------------------------------------------------------
// Entrega e falha não podem chegar em silêncio: a execução que terminou há pouco continua no chat, e a que terminou
// desde que o VVPost abriu e a pessoa ainda não viu conta como esperando por ela (notificação do sistema, contagem no
// balão) e aparece na barra de status, até ela abrir a conversa. "Vista" fica na memória do processo do plugin: a
// primeira leitura marca como vistas as que já tinham terminado, como o app faz com as notificações.

const TERMINOU = ['delivered', 'done', 'failed', 'gates_failed', 'error', 'cancelled', 'rejected']
/** Terminou por decisão da própria pessoa (cancelou, recusou): fica na lista, mas não é novidade. */
const POR_VOCE = ['cancelled', 'rejected']
const FALHOU = ['failed', 'gates_failed', 'error']
/** Por quanto tempo a execução terminada continua no chat. */
const RECENTE_MS = 6 * 3600_000
let vistas = null

/** Para os testes: esquece o que foi visto, como um processo novo. */
function esquecerVistas() {
  vistas = null
}

/** As execuções que terminaram nas últimas horas, cada uma com `nova` (a pessoa ainda não viu o resultado). */
async function terminadasRecentes(ctx) {
  let d
  try {
    d = await json(ctx, '/api/jobs/page?page=0&size=20&status=' + TERMINOU.join(','))
  } catch {
    return []
  }
  const agora = Date.now()
  const rows = (d.rows || []).filter((j) => agora - (quando(j.updated_at) || 0) < RECENTE_MS)
  if (vistas === null) vistas = new Set(rows.map((j) => j.id))
  return rows.map((j) => ({ job: j, nova: !vistas.has(j.id) && !POR_VOCE.includes(j.status) }))
}

const marcarVista = (id) => {
  if (vistas !== null) vistas.add(id)
}

// ---- O repositório do VVPost ------------------------------------------------------------------------------------
// O VVBuilder não tem lista própria: os repositórios são os Gits dos projetos do workspace aberto no VVPost
// (ctx.params.projects e ctx.params.repo, os mesmos de vvpost.repo.projects() e vvpost.repo.info()). O plugin os
// cadastra no orquestrador e pede ao app (sync) que mande os commits novos da branch principal de cada um; o app faz o
// bundle e o envio pelo conector, sem a página aberta.

const NOME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
/** O texto da pergunta do Planner: o orquestrador grava result.question como {text, asked, pacote}; antes era texto. */
const perguntaDoPlanner = (j) => {
  const q = j && j.result && (j.result.pergunta || j.result.question)
  if (!q) return ''
  return typeof q === 'string' ? q : String(q.text || q.texto || '')
}

/** As opções fechadas da pergunta: as do pacote (o orquestrador as acha quando vêm uma por linha) ou, no texto corrido,
 * as marcadas "(a) …; (b) …; ou (c) …". Até 4, cada uma com a letra e o texto. */
function opcoesDaPergunta(j) {
  const q = j && j.result && (j.result.pergunta || j.result.question)
  const pacote = q && typeof q === 'object' ? q.pacote : null
  const prontas = pacote && Array.isArray(pacote.opcoes) ? pacote.opcoes.map(String).filter(Boolean) : []
  if (prontas.length >= 2) return prontas.slice(0, 4).map((texto, i) => ({ letra: 'abcd'[i], texto }))
  const corrido = perguntaDoPlanner(j)
  // Só vale a marca da próxima letra, em ordem: "(b) a regra (a) e também..." cita a (a) dentro da (b) e não a parte.
  const marcas = []
  for (const m of corrido.matchAll(/\(([a-d])\)/g)) {
    if (m[1] === 'abcd'[marcas.length]) marcas.push({ letra: m[1], de: m.index, ate: m.index + m[0].length })
  }
  const achadas = marcas
    .map((m, i) => {
      const fim = i + 1 < marcas.length ? marcas[i + 1].de : corrido.length
      return { letra: m.letra, texto: corrido.slice(m.ate, fim).replace(/\s*;?\s*(?:ou\s*)?$/, '').replace(/[;.\s]+$/, '').trim() }
    })
    .filter((o) => o.texto)
  return achadas.length >= 2 ? achadas.slice(0, 4) : []
}
/** As perguntas do Planner já respondidas e as respostas, pelos eventos do job (o orquestrador grava "plan: aguardando
 * resposta à pergunta do Planner: …" e "Resposta de <quem>: …"). Com uma pergunta aberta, a última sem resposta fica de
 * fora: ela entra como a pergunta aberta. */
function perguntasRespondidas(events, aguardando) {
  const PERGUNTA = 'plan: aguardando resposta à pergunta do Planner: '
  const out = []
  let pendente = null
  for (const e of Array.isArray(events) ? events : []) {
    const texto = String((e && e.text) || '')
    if (texto.startsWith(PERGUNTA)) pendente = { id: 'planner-' + e.id, from: 'Planner', kind: 'pergunta', text: texto.slice(PERGUNTA.length), at: e.at }
    else if (pendente && e.step === 'plan' && /^Resposta de [^:]{1,120}: /.test(texto)) {
      const [, por, resposta] = /^Resposta de ([^:]{1,120}): ([\s\S]*)$/.exec(texto)
      out.push(pendente, { id: 'resposta-' + e.id, from: por === 'vvpost' ? 'Você' : por, me: por === 'vvpost', text: resposta, at: e.at, replyTo: pendente.id })
      pendente = null
    }
  }
  if (pendente && !aguardando) out.push(pendente)
  return out
}
const rotuloOpcao = (o) => {
  const t = `(${o.letra}) ${o.texto}`
  return t.length > 60 ? t.slice(0, 59).trimEnd() + '…' : t
}
const nomeDoRepo = (info) => {
  const n = String((info && info.name) || '').replace(/\.git$/, '').replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '')
  return NOME.test(n) ? n : null
}

async function send(ctx, method, url, body) {
  esquecerLeituras()
  const r = await ctx.http.send({ method, url, ...(body !== undefined && { headers: [{ name: 'content-type', value: 'application/json' }], body: JSON.stringify(body) }) })
  if (r.status >= 400) throw erroHttp(method, url, r)
  if (!r.body) return null
  try {
    return r.json()
  } catch {
    return r.body
  }
}

// Anexos da conversa pelo clipe do balão (VVPost com compose.attachments): o que o canal do VVBuilder aceita
// (orquestrador canal.py), até 10 por mensagem. O app manda cada um em base64 e o orquestrador decodifica com base64=true.
const ANEXOS = {
  accept: 'image/png,image/jpeg,image/gif,video/mp4,video/webm,.txt,.log,.md,.json,.csv,.yaml,.yml,.xml,.sql,.har',
  max: 10,
  maxBytes: 25 * 1024 * 1024
}

/** Sobe os anexos da mensagem e devolve os sha256, na ordem. */
async function subirAnexos(ctx, anexos) {
  const shas = []
  for (const a of Array.isArray(anexos) ? anexos : []) {
    if (!a || !a.name || typeof a.data !== 'string') continue
    esquecerLeituras()
    const url = '/api/conversas/anexos?base64=true&nome=' + encodeURIComponent(a.name)
    const r = await ctx.http.send({ method: 'POST', url, headers: [{ name: 'content-type', value: 'text/plain' }], body: a.data })
    if (r.status >= 400) throw erroHttp('POST', url, r)
    shas.push(r.json().sha256)
  }
  return shas
}

/** "dono/repo" do remoto do workspace no GitHub (https ou git@), ou null. */
function doGitHub(remote) {
  const m = /^(?:https:\/\/(?:www\.)?github\.com\/|(?:ssh:\/\/)?(?:git@)?github\.com[:/])([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(String(remote || ''))
  return m ? `${m[1]}/${m[2]}` : null
}

// ---- Os destinos: o Git de cada projeto do workspace -----------------------------------------------------------
// O VVPost diz onde está o Git de cada projeto (o campo git do vvpost.project.json; ctx.params.projects, o mesmo de
// vvpost.repo.projects()). Cada projeto é um destino possível de uma execução: o do Compartilhado e os que usam o Git
// da raiz trabalham no repositório da raiz (o pedido diz a pasta do projeto), e um projeto com Git próprio trabalha no
// dele. A entrega volta ao Git do destino. Sem ctx.params.projects (VVPost antigo), o destino é o Git da raiz.

/** O formato de vvpost.repo.info() a partir do estado de um Git em ctx.params.projects. */
const infoDoEstado = (s, nome) => ({ name: nome, branch: s.branch || null, head: s.head || null, defaultBranch: s.defaultBranch || s.branch || null, remote: s.remote || null, changes: s.changes || 0 })

/** A pasta do Git na máquina (a raiz do repositório), pelo estado de ctx.params.projects ou pelo info do Git; null sem ela. */
const caminhoDo = (s) => {
  const c = s && (s.top || s.path || s.dir)
  return typeof c === 'string' && c.trim() ? c.trim() : null
}

/**
 * Os destinos do workspace, o aberto no VVPost primeiro. Cada um: projeto ("/" para o Compartilhado), rotulo, pasta (a do
 * projeto na raiz), git ("raiz", "proprio" ou "conector"), aberto, nome (o repositório no VVBuilder; null sem Git), info
 * (o Git, como o vvpost.repo.info()) e caminho (a pasta do Git na máquina, quando o VVPost diz).
 */
function destinos(params) {
  const p = params || {}
  const ws = p.projects
  if (!ws || !ws.shared || !Array.isArray(ws.projects)) {
    const nome = nomeDoRepo(p.repo)
    return [nome ? { projeto: '/', rotulo: 'Workspace', pasta: '', git: 'raiz', aberto: true, nome, info: p.repo, caminho: caminhoDo(p.repo) } : { projeto: '/', rotulo: 'Workspace', pasta: '', git: 'raiz', aberto: true, nome: null, info: null, caminho: null }]
  }
  const aberto = ws.open || '/'
  const raiz = ws.shared.state || {}
  const caminhoRaiz = raiz.repo ? caminhoDo(raiz) || caminhoDo(p.repo) : null
  // O info da raiz vem de ctx.params.repo quando há (o mesmo Git): é o que o VVBuilder já conhece por esse nome.
  const infoRaiz = raiz.repo ? (p.repo && nomeDoRepo(p.repo) ? p.repo : infoDoEstado(raiz, raiz.name)) : null
  const nomeRaiz = infoRaiz ? nomeDoRepo(infoRaiz) : null
  const out = []
  const usamRaiz = ws.projects.filter((x) => x.mode === 'raiz')
  // O Compartilhado entra quando tem Git, quando algum projeto usa o Git dele ou quando não há projeto nenhum.
  if (raiz.repo || usamRaiz.length || !ws.projects.length) {
    out.push({ projeto: '/', rotulo: ws.projects.length ? 'Compartilhado (raiz)' : 'Workspace', pasta: '', git: 'raiz', aberto: aberto === '/', nome: nomeRaiz, info: infoRaiz, caminho: caminhoRaiz })
  }
  const nomes = new Set(nomeRaiz ? [nomeRaiz] : [])
  for (const x of ws.projects) {
    const base = { projeto: String(x.id), rotulo: String(x.name || x.id), pasta: String(x.folder || x.id), git: x.mode || 'raiz', aberto: aberto === x.id }
    if (base.git === 'raiz') {
      out.push({ ...base, nome: nomeRaiz, info: infoRaiz, caminho: caminhoRaiz })
      continue
    }
    const s = x.state || {}
    if (!s.repo) {
      out.push({ ...base, nome: null, info: null, caminho: null })
      continue
    }
    // Sem remoto, o nome da pasta do Git ("codigo", no formato central) se repetiria entre projetos: vale o id do projeto.
    let nome = nomeDoRepo({ name: s.remote ? s.name : x.id }) || nomeDoRepo({ name: x.id })
    if (nome && nomes.has(nome)) nome = nomeDoRepo({ name: `${nome}-${x.id}` })
    if (nome) nomes.add(nome)
    out.push({ ...base, nome, info: nome ? infoDoEstado(s, nome) : null, caminho: nome ? caminhoDo(s) : null })
  }
  return out.sort((a, b) => Number(b.aberto) - Number(a.aberto))
}

/** O destino de um projeto (o pedido), ou o aberto no VVPost. */
function destinoDe(params, projeto) {
  const lista = destinos(params)
  if (projeto !== undefined && projeto !== null && projeto !== '') {
    const d = lista.find((x) => x.projeto === String(projeto))
    if (!d) throw Object.assign(new Error(`O projeto ${projeto} não está no workspace aberto.`), { code: 'BAD_PARAMS' })
    return d
  }
  return lista.find((x) => x.aberto) || lista[0] || null
}

/** O destino que recebe as entregas de um repositório do VVBuilder: o aberto, se é dele, ou o primeiro com esse nome. */
const destinoDoRepo = (params, nome) => {
  const lista = destinos(params).filter((d) => d.nome && d.nome === nome)
  return lista.find((d) => d.aberto) || lista[0] || null
}

/** O project das diretivas do app: só para um projeto com Git próprio (o da raiz é o padrão). */
const doProjeto = (d) => (d && d.projeto !== '/' && d.git !== 'raiz' ? { project: d.projeto } : {})

/** O texto que o pedido leva sobre o projeto do VVPost: a pasta dele, quando o Git é o da raiz. */
function notaDoProjeto(d) {
  if (!d || d.projeto === '/') return ''
  return d.git === 'raiz'
    ? `\n\nProjeto do VVPost: ${d.rotulo} (id ${d.projeto}), na pasta \`${d.pasta}/\` deste repositório. Trabalhe nessa pasta; o que fica fora dela é compartilhado com os outros projetos.`
    : `\n\nProjeto do VVPost: ${d.rotulo} (id ${d.projeto}).`
}

// ---- A origem do job: o repositório da máquina de onde ele saiu ------------------------------------------------------
// O job grava a pasta e o remoto do Git aberto no VVPost na hora do pedido (origem: {caminho, remoto, projeto}). "Trazer
// a branch" e "Revisar no painel Git" devolvem essa pasta (path) e esse remoto (remote) ao app, que abre o Git dela e
// nunca o workspace aberto agora: a entrega volta ao repositório de onde o pedido saiu.

/** A origem que vai no pedido, pelo destino (o Git do projeto); null quando o VVPost não diz a pasta (VVPost antigo). */
function origemDo(destino) {
  if (!destino || !destino.caminho) return null
  return {
    caminho: destino.caminho,
    ...(destino.info && destino.info.remote && { remoto: String(destino.info.remote) }),
    ...(destino.projeto && destino.projeto !== '/' && { projeto: String(destino.projeto) })
  }
}

/** A origem gravada no job (só a forma de objeto; o "central" antigo marca quem pediu, não a pasta); null sem ela. */
function origemDoJob(j) {
  const o = j && j.origem
  return o && typeof o === 'object' && !Array.isArray(o) ? o : null
}

/** path e remote para o receive e a revisão: só com a pasta gravada (o job antigo segue pelo project). */
function ondeDoJob(j) {
  const o = origemDoJob(j)
  const caminho = o && typeof o.caminho === 'string' && o.caminho.trim() ? o.caminho.trim() : null
  if (!caminho) return {}
  return { path: caminho, ...(typeof o.remoto === 'string' && o.remoto.trim() && { remote: o.remoto.trim() }) }
}

/** A pasta curta, para a tela e as mensagens: as duas últimas partes do caminho. */
function pastaCurta(caminho) {
  const partes = String(caminho || '').split(/[\\/]+/).filter(Boolean)
  if (!partes.length) return ''
  return (partes.length > 2 ? '…/' : '') + partes.slice(-2).join('/')
}

/** O repositório do job no balão: o nome no VVBuilder e, com a origem gravada, a pasta de onde o pedido saiu. */
function repoDoJob(j) {
  const onde = ondeDoJob(j)
  if (!j || !j.repo) return onde.path ? pastaCurta(onde.path) : ''
  return onde.path ? `${j.repo} (${pastaCurta(onde.path)})` : j.repo
}

/**
 * Cadastra o repositório do destino no VVBuilder (o mesmo nome devolve o que existe) e diz o que falta mandar; null sem
 * Git. Num Git sem nenhum commit, o VVBuilder começa o repositório (vazio) e o workspace traz a principal dele.
 */
const cadastrados = new Map()

async function repositorio(ctx, destino = destinoDe(ctx.params)) {
  if (!destino || !destino.nome || !destino.info) return null
  const info = destino.info
  const nome = destino.nome
  const proj = doProjeto(destino)
  // O remoto no GitHub que o VVBuilder já tem pela conexão do GitHub App (VVBuilder em servidor): usa esse cadastro, sem
  // mandar commits; o VVBuilder clona do GitHub e entrega por PR. No modo local, sem App, o workspace segue mandando os
  // commits e o push e o PR saem do VVPost com o login da pessoa.
  const gh = doGitHub(info.remote)
  if (gh) {
    const repos = await json(ctx, '/api/repos').catch(() => [])
    const conectado = (Array.isArray(repos) ? repos : []).find((r) => r.kind === 'github' && String(r.full_name || '').toLowerCase() === gh.toLowerCase())
    if (conectado) {
      const principal = conectado.default_branch || info.defaultBranch || 'main'
      return { nome: conectado.name, principal, info, destino, github: gh, estado: { head: info.head, default_branch: principal }, trazer: false, sync: null }
    }
  }
  const principal = info.defaultBranch || info.branch || 'main'
  // O cadastro é idempotente: com o mesmo corpo, uma vez a cada 10 min basta (o Explorador passa aqui a cada volta).
  const cadastro = { name: nome, default_branch: principal, ...(info.remote && { remote: info.remote }), ...(!info.head && { vazio: true }) }
  const chave = JSON.stringify(cadastro)
  if (!(cadastrados.get(chave) > Date.now())) {
    await send(ctx, 'POST', '/api/repos/vvpost', cadastro)
    cadastrados.set(chave, Date.now() + 600000 * escala)
  }
  const estado = await json(ctx, `/api/repos/${encodeURIComponent(nome)}/vvpost`)
  const url = `/api/repos/${encodeURIComponent(nome)}/vvpost`
  // O repositório já cadastrado recebe só a branch principal dele, mesmo com outra branch aberta no workspace.
  const ref = estado.default_branch || principal
  // A principal que o VVBuilder fez (item de projeto juntado, repositório começado vazio) e que o workspace não tem.
  const trazer = estado.origem === 'vvbuilder' && estado.head && estado.head !== info.head
  // Com a principal do VVBuilder diferente do head local, o workspace pode estar atrás (falta trazer) ou à frente (trouxe e
  // commitou por cima): o app confere na história local e só manda quando ela tem a principal (onlyNew, VVPost 0.5.24).
  return { nome, principal: ref, info, destino, estado, trazer, ...(gh && { remotoGitHub: gh }), sync: { url, ref, ...(estado.head && { since: estado.head }), ...(trazer && { onlyNew: true }), ...proj } }
}

/** O nó de um Git do workspace no Explorador: se está em dia com o VVBuilder, a principal para trazer e os projetos. */
function noDoDestino(repo, projetos, opts) {
  const { id, rotulo, varios } = opts
  const titulo = (nome) => (varios ? `${rotulo} · ${nome}` : nome)
  if (repo && repo.semGit) {
    const d = repo.destino
    const ehProjeto = d && d.projeto !== '/'
    return {
      id, label: ehProjeto ? `${d.rotulo}: sem Git` : 'Workspace sem Git', tone: 'warning', badge: 'setup', route: 'inicio' + (ehProjeto ? '/' + d.projeto : ''),
      detail: ehProjeto
        ? 'O VVBuilder trabalha num repositório Git: na Visão geral do VVBuilder, inicie o Git deste projeto (ou pela árvore Workspace do Explorador, que também liga ao GitHub).'
        : 'O VVBuilder trabalha num repositório Git: inicie o Git aqui (painel Git, Inicializar repositório, e um commit), escolha um projeto com Git na Visão geral do VVBuilder ou comece um repositório vazio no VVBuilder.'
    }
  }
  if (repo && repo.naoLigado) {
    const d = repo.destino
    return { id, label: titulo(d.nome), detail: 'O primeiro pedido pelo chat conecta este projeto.', tone: 'muted', route: 'inicio/' + d.projeto }
  }
  if (repo && repo.erro) return { id, label: varios ? rotulo : 'Repositório', detail: repo.erro, tone: 'danger', route: 'inicio' }
  if (!repo) return null
  const rota = 'inicio' + (repo.destino && repo.destino.projeto !== '/' ? '/' + repo.destino.projeto : '')
  const head = repo.info.head
  const emDia = !!head && repo.estado.head === head
  const itens = []
  // Num Git sem commit o app não faz o receive do Explorador: a página do VVBuilder traz (vvpost.repo.receive).
  const trazerAcao = repo.trazer && head
    ? { label: 'Trazer para o projeto', method: 'trazerPrincipal', params: { nome: repo.nome, ...(repo.destino && repo.destino.projeto !== '/' && { projeto: repo.destino.projeto }) } }
    : null
  if (repo.trazer) {
    itens.push({ id: 'principal', label: 'Entrega nova na principal do VVBuilder', detail: `${repo.principal} ${String(repo.estado.head).slice(0, 10)}: o que o VVBuilder juntou; Trazer para o projeto junta na branch atual`,
      tone: 'warning', badge: 'trazer', ...(trazerAcao ? { action: trazerAcao } : { route: rota }) })
  }
  const doRepo = projetos.filter((p) => p.repo === repo.nome)
  for (const p of doRepo) {
    itens.push({ id: 'projeto-' + p.id, label: `Projeto #${p.id} ${String(p.objetivo || '').slice(0, 70)}`, detail: `${ROTULO[p.status] || p.status} · ${p.feitos}/${p.total} itens`,
      badge: p.status === 'paused' ? 'pausado' : curto(p.status), tone: TOM[p.status] || 'muted', route: 'projetos/' + p.id })
  }
  itens.push({ id: 'pedir', label: doRepo.length ? 'Pedir ou começar outro projeto' : 'Pedir algo ou começar um projeto', route: rota, detail: 'Uma execução, ou um projeto com backlog, neste repositório' })
  if (repo.github) {
    return {
      id, label: titulo(repo.nome), badge: 'GitHub', tone: 'success', route: rota, items: itens,
      detail: `no GitHub pelo VVBuilder: ele clona de lá e entrega por PR; traga com pull no painel Git`
    }
  }
  const detalhe = !head ? `sem commit ainda · o VVBuilder começou ${repo.principal}`
    : repo.trazer ? `o VVBuilder tem commits novos em ${repo.principal}`
    : emDia ? `em dia · ${repo.principal} ${head.slice(0, 10)}` : `mandando os commits novos de ${repo.principal}`
  const comRemoto = repo.remotoGitHub ? ` · remoto ${repo.remotoGitHub}: push e PR pelo painel Git` : ''
  return {
    id,
    label: titulo(repo.nome),
    detail: (repo.info.changes > 0 ? `${detalhe} · ${repo.info.changes} alteração(ões) sem commit ficam aqui` : detalhe) + comRemoto,
    badge: repo.trazer ? 'trazer' : emDia ? '✓' : '↑',
    tone: repo.trazer ? 'warning' : emDia ? 'success' : 'warning',
    // Com o selo "trazer", o clique no nó traz a principal (o aviso abre no balão com Juntar); só abrir o Início, que
    // costuma já estar aberto, parecia não fazer nada (teste do zero até a entrega, 14/12). "Abrir em" segue no menu.
    ...(trazerAcao ? { action: trazerAcao } : { route: rota }),
    items: itens
  }
}

// ---- O projeto iniciado pelo MCP (vvbuilder_start_project) -------------------------------------------------------
// O chat cria o projeto e o Git com o contexto pelo VVPost (start_project) e pede o job principal por
// vvbuilder_start_project. Um comando não tem o Git do workspace (o ctx dele só traz args e http) nem a diretiva sync:
// quem lê o Git e pede ao app o envio do bundle é a leitura de uma página. Desde o VVPost 0.5.45, o app faz essa leitura
// (a do Explorador) enquanto o comando espera, sem janela visível; antes, só o Explorador a cada 30 s com a janela
// visível ou a caixa da central. O comando marca o projeto aqui (o processo do plugin é
// o mesmo para páginas e comandos); a leitura seguinte o trata como ligado, cadastra pelo repositorio() (a principal e
// o remoto certos do Git do projeto, que o comando não sabe), manda os commits primeiro e anota o nome, o head local e a
// origem, e o comando espera o head chegar ao orquestrador.

const PENDENTE_MS = 30 * 60000
const pendentes = new Map()

const projetos = {
  marcar(projeto) {
    const atual = pendentes.get(projeto)
    // O head e o visto de uma marca antiga não valem para este pedido (o contexto pode ter ganhado um commit desde
    // então): a leitura seguinte da página os anota de novo. O nome, a origem e o github ficam.
    const { head, visto, ...resto } = atual && atual.ate > Date.now() ? atual : {}
    pendentes.set(projeto, { ...resto, ate: Date.now() + PENDENTE_MS })
  },
  estado: (projeto) => {
    const p = pendentes.get(projeto)
    return p && p.ate > Date.now() ? p : null
  },
  soltar: (projeto) => pendentes.delete(projeto)
}

const ehPendente = (d) => !!(d && d.projeto && projetos.estado(d.projeto))

/** O que a leitura da página sabe do Git de cada projeto marcado, para o comando que espera. */
function anotarPendentes(params, repo) {
  if (!repo || !repo.nome) return
  for (const d of destinos(params)) {
    const p = d.nome === repo.nome && projetos.estado(d.projeto)
    if (!p) continue
    Object.assign(p, { nome: repo.nome, head: (d.info && d.info.head) || null, origem: origemDo(d), github: !!repo.github, visto: Date.now() })
  }
}

/** O sync de um projeto marcado que a leitura da caixa da central ainda não pediu (o Explorador já os inclui). */
async function syncDePendente(ctx) {
  for (const d of destinos(ctx.params).filter(ehPendente)) {
    if (!d.nome || !d.info) continue
    const r = await repositorio(ctx, d).catch(() => null)
    anotarPendentes(ctx.params, r)
    if (precisaSync(r)) return r
  }
  return null
}

/**
 * Precisa mandar os commits novos: com outra branch aberta, o head local não diz nada da principal (o app confere). Com a
 * principal do VVBuilder fora do head (trazer), o envio vai com onlyNew: o app não manda nada se o workspace não a tem.
 */
const precisaSync = (r) => !!(r && r.sync && r.info && r.info.head && (r.estado.head !== r.info.head || r.info.branch !== r.principal))

/**
 * Os Gits do workspace no Explorador, um nó por repositório (os projetos que usam o Git da raiz ficam no nó dela). O
 * aberto no VVPost e os que o VVBuilder já conhece se cadastram e mandam os commits; os outros ficam à espera de um
 * pedido, para o VVBuilder não receber o histórico de um projeto em que ninguém pediu nada.
 */
async function reposDoWorkspace(ctx) {
  const lista = destinos(ctx.params)
  const varios = lista.length > 1
  const porNome = new Map()
  const semGit = []
  for (const d of lista) {
    if (!d.nome) {
      if (d.aberto || d.projeto === '/' || !lista.some((x) => x.nome)) semGit.push(d)
      continue
    }
    if (!porNome.has(d.nome)) porNome.set(d.nome, [])
    porNome.get(d.nome).push(d)
  }
  const conhecidos = porNome.size > 1 || (porNome.size === 1 && ![...porNome.values()][0].some((d) => d.aberto))
    ? new Set(((await json(ctx, '/api/repos').catch(() => [])) || []).map((r) => r && r.name).filter(Boolean)) : new Set()
  const grupos = await Promise.all([...porNome.entries()].map(async ([nome, ds]) => {
    // O representante: o aberto, senão o primeiro projeto com Git próprio, senão o Compartilhado.
    const d = ds.find((x) => x.aberto) || ds.find((x) => x.git !== 'raiz') || ds[0]
    const rotulo = ds.map((x) => x.rotulo).join(', ')
    const id = d.projeto === '/' || d.git === 'raiz' ? 'repo' : 'repo-' + d.projeto
    // O projeto que o vvbuilder_start_project marcou se liga como o aberto: o comando espera os commits dele.
    const pendente = ds.some(ehPendente)
    if (!ds.some((x) => x.aberto) && !conhecidos.has(nome) && !pendente) return { id, rotulo, repo: { naoLigado: true, destino: d } }
    const repo = await repositorio(ctx, d).catch((e) => ({ erro: e.message, destino: d }))
    if (pendente && repo && !repo.erro) anotarPendentes(ctx.params, repo)
    return { id, rotulo, repo, ...(pendente && { pendente: true }) }
  }))
  for (const d of semGit) grupos.push({ id: d.projeto === '/' ? 'repo' : 'repo-' + d.projeto, rotulo: d.rotulo, repo: { semGit: true, destino: d } })
  return { grupos, varios }
}

// ---- Explorador ----------------------------------------------------------------------------------------------------

/**
 * A seção do VVBuilder no Explorador do VVPost (contributes.pages[].explorer), na ordem do trabalho: os Gits do
 * workspace (cada um com o estado no VVBuilder, a principal para trazer e os projetos dele, ou o setup que falta), o que
 * espera você, o que roda, as últimas entregas (com "Trazer para o projeto" nas que voltam ao VVPost), todos os projetos e a
 * configuração (esteira e gates, etapas e CLIs, uso). As conversas e a esteira também estão no chat do balão.
 */
async function explorer(ctx) {
  try {
    return await explorerDoVVBuilder(ctx)
  } catch (e) {
    // Com a pilha parada ou reiniciando, a rede falha ("other side closed", conexão recusada): em vez do erro cru em
    // vermelho, um nó que diz o que houve e leva à aba Instalação. Erro HTTP do orquestrador continua subindo.
    if (e && FORA_DO_AR.includes(e.code)) return { items: [foraDoAr()] }
    throw e
  }
}

const FORA_DO_AR = ['NETWORK_ERROR', 'CONNECTION_REFUSED', 'CONNECTOR_MISSING', 'DNS_ERROR', 'TIMEOUT']

function foraDoAr() {
  return {
    id: 'fora-do-ar',
    label: 'VVBuilder fora do ar',
    detail: 'O orquestrador não respondeu: a pilha está parada ou reiniciando. Suba de novo em Configurar › Instalação; o Explorador volta sozinho.',
    badge: 'fora',
    tone: 'warning',
    route: 'instalacao'
  }
}

async function explorerDoVVBuilder(ctx) {
  const [ws, esperando, rodando, terminadas, projetos] = await Promise.all([
    reposDoWorkspace(ctx),
    json(ctx, '/api/jobs/page?page=0&size=20&status=' + PEDEM_ALGUEM.join(',')),
    json(ctx, '/api/jobs/page?page=0&size=20&status=running,queued'),
    json(ctx, '/api/jobs/page?page=0&size=8&status=delivered,done,failed,gates_failed,cancelled,rejected'),
    json(ctx, '/api/projetos?limit=10').catch(() => [])
  ])
  // As entregas que voltam ao VVPost (um Git do workspace) ganham o botão de trazer a branch, para o Git do projeto.
  const entregas = await Promise.all(
    (terminadas.rows || []).map(async (j) => {
      const item = job(j)
      // O job que parou nos gates ou falhou vai para o terminal da pessoa (assumir), e volta à esteira de lá.
      if (ASSUMIVEL.includes(j.status)) return { ...item, action: { label: 'Assumir no terminal', method: 'assumir', params: { job: j.id } } }
      if (j.status !== 'delivered' && j.status !== 'done') return item
      // A entrega terminada não muda: o detalhe dela vale 5 min (a lista de terminadas já relê a cada volta).
      const d = await json(ctx, '/api/jobs/' + j.id, 300000).catch(() => null)
      const volta = d && d.job && d.job.result && d.job.result.delivery && d.job.result.delivery.vvpost
      if (!volta) return item
      const destino = destinoDoRepo(ctx.params, j.repo || (d.job && d.job.repo))
      const projeto = destino && destino.projeto !== '/' && destino.git !== 'raiz' ? { projeto: destino.projeto } : {}
      return { ...item, action: { label: 'Trazer para o projeto', method: 'trazer', params: { job: j.id, branch: volta.branch, ...projeto } } }
    })
  )
  // O que cada execução rodando já mexeu: só as linhas novas do log do passo (o resto fica guardado), no máximo 5.
  await Promise.all((rodando.rows || []).filter((j) => j.status === 'running').slice(0, 5).map((j) => agoraDoJob(ctx, j).catch(() => undefined)))
  const grupo = (id, label, d, extra) => ({ id, label, badge: String(d.total ?? (d.rows || []).length), route: 'execucoes', items: (d.rows || []).map(job), ...extra })
  const items = []
  for (const g of ws.grupos) {
    const no = noDoDestino(g.repo, projetos, { id: g.id, rotulo: g.rotulo, varios: ws.varios })
    if (no) items.push(no)
  }
  items.push(
    {
      ...grupo('esperam', 'Esperam você', esperando, (esperando.total || 0) > 0 ? { tone: 'warning' } : {}),
      // O que aguarda aprovação ganha "Revisar no painel Git" (botão direito): o diff da prévia antes de decidir.
      items: (esperando.rows || []).map((j) => (j.status === 'awaiting_approval' ? { ...job(j), action: { label: 'Revisar no painel Git', method: 'revisar', params: { job: j.id } } } : job(j)))
    },
    {
      ...grupo('rodando', 'Rodando', rodando, (rodando.total || 0) > 0 ? { tone: 'running' } : {}),
      // A execução rodando mostra os arquivos que o agente já mexeu (o que o balão leu do log), enquanto ele trabalha.
      items: (rodando.rows || []).map((j) => {
        const arquivos = arquivosDoJob(j.id)
        return arquivos.length ? { ...job(j), items: arquivos.map((f) => ({ id: 'arquivo:' + f, label: f, detail: 'mexido pelo agente nesta execução', tone: 'running' })) } : job(j)
      })
    },
    { id: 'terminadas', label: 'Terminadas', route: 'execucoes', items: entregas },
    {
      id: 'projetos', label: 'Projetos', badge: String(projetos.length), route: 'projetos',
      items: projetos.map((p) => ({ id: 'projeto-' + p.id, label: `#${p.id} ${String(p.objetivo || '').slice(0, 80)}`, detail: `${ROTULO[p.status] || p.status} · ${p.feitos}/${p.total} itens${p.repo ? ' · ' + p.repo : ''}`, badge: p.status === 'paused' ? 'pausado' : curto(p.status), tone: TOM[p.status] || 'muted', route: 'projetos/' + p.id }))
    },
    {
      id: 'configurar', label: 'Configurar', route: 'esteira',
      items: [
        { id: 'esteira', label: 'Esteira e gates', detail: 'O que dispara, as etapas, quem aprova e o ambiente dos cenários', route: 'esteira' },
        { id: 'etapas', label: 'Etapas e CLIs', detail: 'A CLI e o modelo de cada etapa e o teto por execução', route: 'etapas' },
        { id: 'uso', label: 'Uso e custo', route: 'uso' }
      ]
    }
  )
  const out = { items }
  // O app manda um sync por vez: o primeiro Git que precisa (o aberto vem primeiro); os outros vão nas próximas leituras.
  // Com a principal do VVBuilder ainda fora do workspace, o envio iria recusado: o onlyNew faz o app não mandar nada.
  // O projeto marcado pelo vvbuilder_start_project vai antes: um comando espera por ele.
  const proximo = [...ws.grupos.filter((g) => g.pendente), ...ws.grupos.filter((g) => !g.pendente)].map((g) => g.repo).find(precisaSync)
  if (proximo) out.sync = proximo.sync
  return out
}

/** Os destinos para a página (Início): ela passa o vvpost.repo.projects() e o vvpost.repo.info() que leu. */
function destinosDaPagina(ctx) {
  const p = ctx.params || {}
  return destinos({ projects: p.projects, repo: p.repo })
}

/**
 * "Trazer para o projeto" da principal: o que o VVBuilder juntou chega ao Git do projeto como vvbuilder/principal e,
 * no mesmo clique (merge), entra na branch atual com merge de verdade. Um VVPost antes do 0.5.47-beta só traz a branch.
 */
async function trazerPrincipal(ctx) {
  const p = ctx.params || {}
  // O VVPost põe em params.repo o Git do workspace (objeto) por cima do que a ação manda: o nome vem em params.nome.
  const nome = nomeDoRepo({ name: p.nome || (typeof p.repo === 'string' ? p.repo : '') })
  if (!nome) throw Object.assign(new Error('trazerPrincipal: nome é obrigatório'), { code: 'BAD_PARAMS' })
  return {
    receive: { url: `/api/repos/${encodeURIComponent(nome)}/vvpost/principal`, branch: PRINCIPAL, ...(p.projeto && { project: String(p.projeto) }), merge: true },
    message: `A principal do VVBuilder está em ${PRINCIPAL}. Clique em Juntar na branch atual e o Explorador mostra a entrega.`
  }
}
const PRINCIPAL = 'vvbuilder/principal'

// ---- Assumir no terminal ------------------------------------------------------------------------------------------
// O job parado (nos gates, que falhou ou que espera aprovação) vai para a máquina da pessoa: o orquestrador marca o job
// e devolve a linha que ela cola no terminal, na pasta do repositório. O script do orquestrador cria a pasta de trabalho
// com o checkpoint do job, abre a CLI dela (com o login dela) com o contexto e, no "devolver", manda o que mudou: o job
// volta nos gates. Enquanto isso, o painel não aprova nem retoma o job.

const ASSUMIVEL = ['gates_failed', 'failed', 'awaiting_approval']

/**
 * A linha do terminal de cada execução assumida, guardada para a mensagem fixa da conversa: o aviso da ação some, a
 * conversa não. Sem ela na memória (o processo do plugin reiniciou), a conversa pede de novo ao orquestrador.
 */
const comandos = new Map()

const SEM_COMANDO = 'O orquestrador não devolveu a linha do terminal: abra a execução no console do VVBuilder.'

async function assumir(ctx) {
  const id = Number((ctx.params || {}).job)
  if (!Number.isInteger(id)) throw Object.assign(new Error('assumir: job é obrigatório'), { code: 'BAD_PARAMS' })
  const p = await send(ctx, 'POST', `/api/jobs/${id}/assumir`, { por: 'VVPost' })
  if (p && p.comando) comandos.set(id, p.comando)
  // A linha vai em copy (um bloco com Copiar, que não some) e a conversa da execução abre no balão: a linha também fica
  // na mensagem fixa dela.
  if (p && p.comando) return { message: `A execução #${id} está com você.`, copy: { label: 'Cole no terminal, na pasta do repositório', text: p.comando }, chat: 'job:' + id }
  return { message: `A execução #${id} está com você. ${SEM_COMANDO}`, tone: 'warning', chat: 'job:' + id }
}

async function soltar(ctx) {
  const id = Number((ctx.params || {}).job)
  await send(ctx, 'DELETE', `/api/jobs/${id}/assumir`, { por: 'VVPost' })
  comandos.delete(id)
  return { message: `A execução #${id} foi solta e ficou como estava.` }
}

/** A linha do terminal da execução assumida: a guardada ou a que o orquestrador devolve agora. */
async function comandoDe(ctx, id) {
  if (comandos.has(id)) return comandos.get(id)
  const p = await json(ctx, `/api/jobs/${id}/assumir`).catch(() => null)
  if (p && p.comando) comandos.set(id, p.comando)
  return (p && p.comando) || null
}

/**
 * "Trazer para o projeto" de uma entrega: o app traz a branch do job para o repositório (receive) e, no mesmo clique
 * (merge), a junta na branch atual com merge de verdade, também sem ancestral comum: a doc feita na pasta e o código
 * feito no VVBuilder se encontram, e as mudanças sem commit voltam depois. Um VVPost antes do 0.5.47-beta só traz. Com a
 * origem gravada no job, vai a pasta (path) e o remoto (remote) de onde o pedido saiu: o app traz para lá, mesmo com
 * outro workspace aberto. O job antigo, sem origem, segue pelo projeto do workspace aberto.
 */
async function trazer(ctx) {
  const p = ctx.params || {}
  const id = Number(p.job)
  if (!Number.isInteger(id) || !p.branch) throw Object.assign(new Error('trazer: job e branch são obrigatórios'), { code: 'BAD_PARAMS' })
  // projeto: a entrega volta ao Git próprio desse projeto do workspace, não ao da raiz.
  const projeto = p.projeto ? { project: String(p.projeto) } : {}
  const d = await json(ctx, '/api/jobs/' + id).catch(() => null)
  const onde = ondeDoJob(d && d.job)
  const em = onde.path ? ` ${pastaCurta(onde.path)}` : p.projeto ? ' do projeto ' + p.projeto : ''
  // completo=1: a branch com todo o histórico, porque o app não tenta de novo e a pasta pode não ter a principal do
  // VVBuilder (o commit inicial ou um item juntado que ela nunca trouxe), que o bundle só do job pede.
  return { receive: { url: `/api/jobs/${id}/vvpost?completo=1`, branch: String(p.branch), ...projeto, ...onde, merge: true }, message: `A branch ${p.branch} está no repositório${em}. Clique em Juntar na branch atual, ou troque para ela pelo painel Git.` }
}

// ---- Revisão no painel Git -----------------------------------------------------------------------------------------
// Antes de aprovar, a pessoa lê o diff no painel Git do VVPost (review): a prévia do job (a cada gates, o worker manda o
// que o job fez até ali) vai para uma ref escondida do workspace, e as decisões voltam aqui por review.action.

const DECISOES = [
  { id: 'aprovar', label: 'Aprovar', primary: true, text: 'optional' },
  { id: 'pedir-mudanca', label: 'Pedir mudança', text: 'required' },
  { id: 'recusar', label: 'Recusar', text: 'optional', confirm: 'Clique de novo para recusar' }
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
    actions: j.status === 'awaiting_approval' ? DECISOES : [],
    // Notas presas à linha do diff: vão com a decisão e, no pedir mudança, ao Fixer (VVBuilder community 0.12.0+).
    ...(j.status === 'awaiting_approval' && { notes: true })
  }
}

/** As notas do painel Git no formato da decisão do VVBuilder (notas_diff.py): arquivo, linha, lado, texto e trecho. */
function notasDoDiff(notes) {
  return (Array.isArray(notes) ? notes : [])
    .filter((n) => n && typeof n.path === 'string' && Number.isInteger(n.line) && n.line >= 1 && String(n.text || '').trim())
    .slice(0, 50)
    .map((n) => ({
      arquivo: n.path.slice(0, 500),
      linha: n.line,
      lado: n.side === 'base' ? 'base' : 'proposta',
      texto: String(n.text).trim().slice(0, 2000),
      trecho: String(n.excerpt || '').trim().slice(0, 400)
    }))
}

/** As notas como texto, para a decisão que não as leva ao Fixer (aprovar, recusar): ficam no registro do job. */
const notasComoTexto = (notas) => notas.map((n) => `- ${n.arquivo}:${n.linha}${n.lado === 'base' ? ' (antes)' : ''}: ${n.texto}`).join('\n')

/** "Revisar no painel Git": pede ao app que abra a prévia do job no painel Git, com aprovar, pedir mudança e recusar. */
async function revisar(ctx) {
  const id = Number(ctx.params && ctx.params.job)
  if (!Number.isInteger(id)) throw Object.assign(new Error('revisar: job é obrigatório'), { code: 'BAD_PARAMS' })
  const j = (await json(ctx, '/api/jobs/' + id)).job
  const review = revisao(j)
  if (!review) throw Object.assign(new Error(`A execução #${id} ainda não tem prévia: ela chega depois dos gates.`), { code: 'NO_PREVIEW' })
  // A prévia abre no Git de onde o pedido saiu (origem do job); sem origem, no do projeto que recebe as entregas desse
  // repositório no workspace aberto.
  const destino = destinoDoRepo(ctx.params, j.repo)
  return { review: { ...review, ...doProjeto(destino), ...ondeDoJob(j) }, message: `A prévia de #${id} abriu no painel Git.` }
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
  const notas = notasDoDiff(p.notes)
  const comNotas = notas.length ? [texto, 'Notas no diff:\n' + notasComoTexto(notas)].filter(Boolean).join('\n\n').slice(0, 2000) : texto
  const decisao = (corpo) => send(ctx, 'POST', `/api/jobs/${id}/decision`, { by: 'vvpost', note: comNotas, ...corpo })
  if (p.action === 'aprovar') {
    await decisao({ approved: true })
    return { message: `#${id} aprovada depois do diff. Quando a entrega terminar, Trazer para o projeto aparece no chat e no Explorador.` }
  }
  if (p.action === 'pedir-mudanca') {
    if (!texto && !notas.length) throw Object.assign(new Error('Pedir mudança precisa do comentário ou de uma nota no diff.'), { code: 'BAD_PARAMS' })
    // As notas vão presas à linha (o VVBuilder as põe no pedido do Fixer e no canal); o comentário vai como veio.
    await decisao({ approved: false, changes: true, note: texto, ...(notas.length && { notas }) })
    const n = notas.length ? ` com ${notas.length} nota(s) no diff` : ''
    return { message: `Mudança pedida em #${id}${n}: o Fixer corrige e a prévia nova volta para a revisão.` }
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
const TIPO = { pergunta: 'pergunta', resposta: 'resposta', achado: 'achado', passagem: 'passagem', evidencia: 'evidência', tarefa: 'tarefa' }
const quem = (de) => {
  const s = String(de || '')
  if (s === 'pessoa' || s === 'pessoa:vvpost') return 'Você'
  if (s.startsWith('pessoa:')) return 'Pessoa (' + s.slice(7) + ')'
  // A cópia de outra frente (orquestrador canal.entre_frentes): "job:12:coder" é o Coder da execução #12.
  const frente = /^job:(\d+):([a-z]+)$/.exec(s)
  if (frente) return '#' + frente[1] + ' ' + (PAPEL[frente[2]] || frente[2])
  if (s === 'central') return 'Central'
  return PAPEL[s.split(/[:-]/)[0]] || s || 'Agente'
}
const ehVoce = (de) => de === 'pessoa' || de === 'pessoa:vvpost'
const PARA = [{ value: 'todos', label: 'Todos' }, { value: 'planner', label: 'Planner' }, { value: 'coder', label: 'Coder' }, { value: 'revisor', label: 'Revisor' }, { value: 'fixer', label: 'Fixer' }]
const ATIVO = ['queued', 'running', 'paused', ...PEDEM_ALGUEM]

// ---- O relay (kit cli-relay, CLI acp-relay) ---------------------------------------------------------------------------
// Uma CLI ACP que não pensa: quem conduz é a conversa no chat (ChatGPT, Claude...) ligado ao MCP do VVPost pelo túnel,
// com as ferramentas vvbuilder_* do relay (relay.js). Não tem chave nem login, então conta como pronta só por estar
// instalada (o worker novo já diz configured; o da imagem fixada, não). A execução que roda nele aparece no balão como
// "VVBuilder (relay)", sem caixa de escrever: o que o chat faz chega pelo log do passo.
const RELAY = 'acp-relay'
function comOperador(nome, id) {
  if (!id || id === 'auto' || typeof id !== 'string') return nome
  const cli = id === RELAY || id === 'relay' ? 'Relay' : id === 'claude-code' || id === 'claude' ? 'Claude Code' : id === 'codex' ? 'Codex' : id
  return nome + ' (' + cli + ')'
}
function autorDaEtapa(j, m) {
  const nome = quem(m.de)
  if (/^(pessoa|job|central|sistema|orquestrador)(?:$|:)/.test(m.de)) return nome
  const rotas = j.result?.rotas || {}
  const rota = m.passo && rotas[m.passo]
  return comOperador(nome, m.rota?.agent || rota?.agent || m.agent || j.agent)
}
const RELAY_NOME = 'VVBuilder (relay)'
const pronta = (a) => !!(a && a.installed && (a.configured || a.id === RELAY))
const doRelay = (j) => !!j && (j.agent === RELAY || ((j.ticket || {}).override || {}).agent === RELAY)
const LINHA_DO_RELAY = /^\[acp-relay\]\s+(.*)$/
const tituloChat = (j) => (doRelay(j) ? RELAY_NOME + ' · ' : '') + `#${j.id} ${j.title || ''}`.trim()

/** O log do relay no passo: cada ação que o chat pediu (ler, rodar, vvpost.consultar...) e cada erro, como no log do
 * MCP do VVPost. Vem dos eventos do job (o worker grava a linha "[acp-relay] → ler src/app.py"). */
function logDoRelay(events) {
  const out = []
  // Um JSON que o chat entregou (o resultado do passo, o guia de revisão) pode vir numa linha ou numa linha por evento:
  // as linhas seguidas se juntam até o JSON fechar, e a mensagem mostra o resultado legível no lugar do JSON cru. Uma
  // ação no meio (→ ou ←) encerra a junção: o que não fechou fica como aviso curto, ou como log quando é uma linha só.
  let junto = null
  let depoisDaMarca = false
  const linhaDeLog = (e, linha) => {
    const acao = /^→\s+(.*)$/.exec(linha)
    const erro = /^←\s+(.*)$/.exec(linha)
    out.push({
      id: 'relay-' + e.id,
      from: 'Agente (Relay)',
      kind: ((acao ? 'ação' : erro ? 'erro' : 'log') + (e.step ? ' · ' + e.step : '')).slice(0, 24),
      text: acao ? acao[1] : erro ? erro[1] : linha,
      ...(e.at && { at: String(e.at) })
    })
  }
  const fechar = () => {
    if (!junto) return
    const { e, linhas } = junto
    junto = null
    const lido = resultadoLegivel(linhas.join('\n'), linhas.length > 1 || linhas[0].length > 200)
    if (!lido) return linhaDeLog(e, linhas[0])
    out.push({ id: 'relay-' + e.id, from: 'Agente (Relay)', kind: ('resultado' + (e.step ? ' · ' + e.step : '')).slice(0, 24), text: lido, ...(e.at && { at: String(e.at) }) })
  }
  for (const e of events || []) {
    const m = LINHA_DO_RELAY.exec(String(e.text || ''))
    if (!m) continue
    const linha = m[1].trim()
    if (!linha || /^(sessão |fim \()/.test(linha)) continue
    if (linha === MARCA_RESULTADO) {
      fechar()
      depoisDaMarca = true
      continue
    }
    if (junto && /^[→←]\s/.test(linha)) fechar()
    if (junto) {
      junto.linhas.push(linha)
      if (resultadoLegivel(junto.linhas.join('\n'), false) || junto.linhas.length >= 200) fechar()
      continue
    }
    const comeca = linha.startsWith('{') || (depoisDaMarca && linha.startsWith('['))
    depoisDaMarca = false
    if (comeca) {
      junto = { e, linhas: [linha] }
      if (resultadoLegivel(linha, false)) fechar()
      continue
    }
    linhaDeLog(e, linha)
  }
  fechar()
  return out.slice(-200)
}

// ---- O resultado entregue em JSON, legível no balão ------------------------------------------------------------------
// O chat do relay entrega o resultado do passo como um objeto JSON (relay_fila.py: o resumo, a marca e o JSON numa linha).
// O guia de revisão (guia_revisao.py) tem paradas com título, resumo, atenção, trechos e arquivos; o resto vira uma lista
// de campos. O balão mostra isso em markdown, sem o código dos trechos (está no diff e na aba Guia da execução).

/** A marca antes do JSON do passo no resumo do entregar (relay_fila.MARCA_RESULTADO, passo_codigo.py). */
const MARCA_RESULTADO = '[resultado do relay]'
const RESULTADO_MAX = 6000
const ATENCAO = { troca: 'uma troca', contrato: 'um contrato', produto: 'produto', risco: 'um risco aceito', acessibilidade: 'acessibilidade' }
const NOMES = { resumo: 'Resumo', arquivos: 'Arquivos', trechos: 'Trechos', atencao: 'Atenção', bloqueantes: 'Bloqueantes', sugestoes: 'Sugestões', aprova: 'Aprova', decisao: 'Decisão', motivo: 'Motivo', riscos: 'Riscos', proximos: 'Próximos passos' }
const rotuloDoCampo = (k) => NOMES[k] || String(k).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const escalar = (v) => v === true ? 'sim' : v === false ? 'não' : String(v)

/** Um item de lista numa linha: um trecho como arquivo:início-fim, um arquivo com a nota, um título com o resumo. */
function umaLinha(x) {
  if (x == null) return ''
  if (typeof x !== 'object') return escalar(x)
  if (Array.isArray(x)) return x.map(umaLinha).filter(Boolean).join('; ')
  if (x.arquivo) {
    const onde = x.inicio != null ? `${x.arquivo}:${x.inicio}${x.fim != null && x.fim !== x.inicio ? '-' + x.fim : ''}` : String(x.arquivo)
    const nota = x.legenda || x.nota || x.resumo || ''
    return '`' + onde.replace(/`/g, '') + '`' + (nota ? ' ' + escalar(nota) : '')
  }
  const titulo = x.titulo || x.title || x.nome
  const resto = x.resumo || x.nota || x.descricao || x.motivo
  if (titulo) return `**${escalar(titulo)}**${resto ? ': ' + escalar(resto) : ''}`
  return Object.entries(x).filter(([k, v]) => k !== 'codigo' && v != null && typeof v !== 'object').map(([k, v]) => `${rotuloDoCampo(k)}: ${escalar(v)}`).join('; ')
}

/** O guia de revisão em markdown: uma parada por bloco, na ordem de leitura. */
function guiaLegivel(g) {
  return g.paradas.map((p, n) => {
    const linhas = [`**${n + 1}. ${escalar(p.titulo || 'Parada')}**`]
    if (p.resumo) linhas.push(escalar(p.resumo))
    if (p.atencao) linhas.push(`_Olhe com atenção (${ATENCAO[p.atencao.tipo] || p.atencao.tipo || 'atenção'}):_ ${escalar(p.atencao.nota || '')}`)
    for (const t of p.trechos || []) linhas.push('- ' + umaLinha(t))
    for (const a of p.arquivos || []) linhas.push('- ' + umaLinha(a))
    return linhas.join('\n')
  }).join('\n\n')
}

/** Um objeto qualquer em markdown: o título em negrito, o resumo como parágrafo, e cada campo com o seu rótulo. */
function objetoLegivel(v) {
  if (Array.isArray(v)) return v.map((x) => '- ' + umaLinha(x)).join('\n')
  const linhas = []
  const titulo = v.titulo || v.title
  if (titulo) linhas.push(`**${escalar(titulo)}**`)
  if (typeof v.resumo === 'string') linhas.push(v.resumo)
  for (const [k, val] of Object.entries(v)) {
    if (['titulo', 'title', 'codigo'].includes(k) || (k === 'resumo' && typeof val === 'string') || val == null) continue
    if (Array.isArray(val)) {
      if (!val.length) continue
      linhas.push(`**${rotuloDoCampo(k)}:**\n` + val.map((x) => '- ' + umaLinha(x)).join('\n'))
    } else if (typeof val === 'object') {
      const um = umaLinha(val)
      if (um) linhas.push(`**${rotuloDoCampo(k)}:** ${um}`)
    } else linhas.push(`**${rotuloDoCampo(k)}:** ${escalar(val)}`)
  }
  return linhas.join('\n\n')
}

/**
 * O texto com um resultado em JSON (depois da marca do relay, ou o texto todo) em markdown legível; null quando não é
 * um JSON que fecha. Com `cortado`, um JSON que não fecha vira um aviso curto no lugar do JSON cru.
 */
function resultadoLegivel(texto, cortado) {
  const s = String(texto || '')
  const i = s.lastIndexOf(MARCA_RESULTADO)
  const antes = i >= 0 ? s.slice(0, i).trim() : ''
  const json = (i >= 0 ? s.slice(i + MARCA_RESULTADO.length) : s).trim()
  if (!/^[{[]/.test(json)) return null
  let v
  try {
    v = JSON.parse(json)
  } catch {
    return cortado ? [antes, '_O resultado do passo veio em JSON e chegou cortado aqui: abra a execução para ver inteiro._'].filter(Boolean).join('\n\n') : null
  }
  if (!v || typeof v !== 'object') return null
  const corpo = Array.isArray(v.paradas) ? guiaLegivel(v) : objetoLegivel(v)
  const tudo = [antes, corpo].filter(Boolean).join('\n\n')
  return tudo.length > RESULTADO_MAX ? tudo.slice(0, RESULTADO_MAX) + '\n\n_(continua na execução)_' : tudo
}

// ---- Preparo: o que falta para a integração funcionar -------------------------------------------------------------
// Uma lista só, a mesma no balão e no Início da página: o VVBuilder no ar (o orquestrador respondendo e um worker
// ligado), os agentes prontos (uma CLI com login ou o relay) e o projeto num Git. O conector o VVPost confere antes de
// chamar o plugin. Enquanto falta um passo, o balão mostra a lista no lugar das conversas.

const ABRIR_INSTALACAO = { label: 'Abrir a Instalação', route: 'instalacao' }

/** Os agentes prontos do /api/state: uma CLI com login ou o relay instalado (sem o auto e o simulado). */
const prontosDe = (estado) => ((estado && estado.agents) || []).filter((a) => a.id !== 'auto' && a.id !== 'simulado' && pronta(a))
/**
 * O relay só anda com o MCP do VVPost no ar (o servidor, o túnel ou um vvpost-mcp em uso), porque é o chat ligado nele
 * que pega a tarefa. O VVPost diz em params.relay.pronto; sem o campo (um VVPost antigo), conta como no ar.
 */
const relayParado = (relay) => !!(relay && relay.pronto === false)
/** Sem outro agente pronto além do relay e com o MCP do VVPost desligado: ninguém pega o trabalho. */
const soRelayParado = (estado, relay) => {
  const prontos = prontosDe(estado)
  return relayParado(relay) && prontos.length > 0 && prontos.every((a) => a.id === RELAY)
}
const RELAY_PARADO = 'O relay é o único agente pronto e o MCP do VVPost está desligado: ligue o túnel para o seu chat pegar o trabalho, ou escolha uma CLI com login na Instalação.'

/** Os passos do VVBuilder e dos agentes, a partir do /api/state (ou do erro de chegar nele). */
function preparo(estado, erro, relay) {
  if (!estado) {
    return [
      { id: 'vvbuilder', label: 'VVBuilder no ar', done: false, detail: `O VVBuilder não respondeu${erro ? ' (' + String(erro).slice(0, 160) + ')' : ''}. Suba ele na Instalação: é um clique.`, action: ABRIR_INSTALACAO },
      { id: 'agente', label: 'Agentes prontos', done: false, detail: 'Depois de subir, escolha quem faz o trabalho: o relay (pelo chat) ou uma CLI com o login desta máquina.', action: { label: 'Escolher os agentes', route: 'instalacao' } }
    ]
  }
  const online = (estado.workers || []).filter((w) => w.online).length
  const prontos = prontosDe(estado)
  const parado = soRelayParado(estado, relay)
  return [
    {
      id: 'vvbuilder',
      label: 'VVBuilder no ar',
      done: online > 0,
      ...(online ? {} : { detail: 'O VVBuilder respondeu, mas nenhum worker está ligado. Suba de novo na Instalação.', action: ABRIR_INSTALACAO })
    },
    {
      id: 'agente',
      label: 'Agentes prontos',
      done: prontos.length > 0 && !parado,
      ...(parado
        ? { detail: RELAY_PARADO, action: { label: 'Ligar o túnel', relay: true } }
        : prontos.length && prontos.every((a) => a.id === RELAY) && { detail: 'Relay: quem conduz é a conversa no chat com MCP.' }),
      ...(prontos.length ? {} : { detail: 'Escolha como os agentes trabalham: pelo chat (relay) ou com uma CLI e o login desta máquina.', action: { label: 'Escolher os agentes', route: 'instalacao' } })
    }
  ]
}

/** O passo do Git do projeto de destino: o VVBuilder trabalha no histórico commitado e devolve a branch para ele. */
function passoDoGit(destino) {
  const doProjeto = destino && destino.projeto !== '/'
  return {
    id: 'repositorio',
    label: doProjeto ? `Projeto ${destino.rotulo} num repositório Git` : 'Projeto num repositório Git',
    done: !!(destino && destino.nome),
    ...(destino && destino.nome ? {} : {
      detail: 'Pelo chat (relay) não precisa: peça lá e o VVPost cria o projeto com o Git dele. Para pedir pelo VVPost, o projeto precisa de um repositório Git, onde o VVBuilder devolve a entrega.',
      action: { label: 'Iniciar o Git', route: 'inicio' }
    })
  }
}

/**
 * O preparo da página (Início): os mesmos passos do balão, sempre com o do Git do projeto escolhido. A página passa o
 * vvpost.repo.projects(), o vvpost.repo.info() e o projeto escolhido; devolve também o /api/state que leu.
 */
async function preparoDaPagina(ctx) {
  const p = ctx.params || {}
  let estado = null
  let erro = null
  try {
    estado = await json(ctx, '/api/state')
  } catch (e) {
    if (/^HTTP_/.test(String(e && e.code)) && ![502, 503, 504].includes(e.status)) throw e
    erro = e && e.message
  }
  let destino = null
  try { destino = destinoDe({ projects: p.projects, repo: p.repo }, p.projeto) } catch { destino = destinoDe({ projects: p.projects, repo: p.repo }) }
  return { passos: [...preparo(estado, erro), passoDoGit(destino)], estado }
}

async function chatThreads(ctx) {
  // Sem resposta (ou o 502/503/504 de quem está na frente dele), o orquestrador está fora: só o preparo. Com outro erro
  // HTTP ele respondeu, e o preparo fica de fora.
  let setup
  try {
    setup = preparo(await json(ctx, '/api/state'), undefined, (ctx.params || {}).relay)
  } catch (e) {
    if (!/^HTTP_/.test(String(e && e.code)) || [502, 503, 504].includes(e.status)) return { threads: [], setup: preparo(null, e && e.message) }
  }
  const [esperando, rodando, conversas, terminadas] = await Promise.all([
    json(ctx, '/api/jobs/page?page=0&size=30&status=' + PEDEM_ALGUEM.join(',')),
    json(ctx, '/api/jobs/page?page=0&size=30&status=running,queued,paused'),
    json(ctx, '/api/conversas?limit=20').catch(() => []),
    terminadasRecentes(ctx)
  ])
  // A esteira que o chat do relay propôs e pediu para aplicar (esteira.js): espera a pessoa, antes de tudo.
  const threads = [...ESTEIRA.threads()]
  const resultado = ({ job: j, nova }) => ({
    id: 'job:' + j.id,
    title: tituloChat(j),
    detail: [ROTULO[j.status] || j.status, j.repo].filter(Boolean).join(' · '),
    badge: curto(j.status),
    tone: TOM[j.status] || 'muted',
    ...(nova && { waiting: true })
  })
  // O resultado que a pessoa ainda não viu vem primeiro, como o que espera por ela.
  for (const t of terminadas) if (t.nova) threads.push(resultado(t))
  for (const j of esperando.rows || []) threads.push({ id: 'job:' + j.id, title: tituloChat(j), detail: [ROTULO[j.status] || j.status, j.repo].filter(Boolean).join(' · '), badge: curto(j.status), tone: 'warning', waiting: true })
  // Rodando, mas com uma pergunta aberta para a pessoa no canal (um segredo que falta, por exemplo): também espera você.
  const rodam = rodando.rows || []
  const perguntas = await Promise.all(rodam.map((j) => (j.status === 'running' && typeof j.pergunta_pessoa !== 'boolean' ? json(ctx, '/api/jobs/' + j.id + '/canal', 30000).catch(() => []) : [])))
  const pede = rodam.map((j, i) => j.pergunta_pessoa ?? (Array.isArray(perguntas[i]) ? perguntas[i] : []).some((m) => m.tipo === 'pergunta' && m.estado === 'aberta' && m.para === 'pessoa'))
  rodam.forEach((j, i) => {
    if (pede[i]) threads.push({ id: 'job:' + j.id, title: tituloChat(j), detail: ['pergunta para você', j.repo, j.current_step].filter(Boolean).join(' · '), badge: 'responder', tone: 'warning', waiting: true })
  })
  rodam.forEach((j, i) => {
    if (!pede[i]) threads.push({ id: 'job:' + j.id, title: tituloChat(j), detail: [ROTULO[j.status] || j.status, j.repo, j.current_step].filter(Boolean).join(' · '), tone: 'running' })
  })
  for (const t of terminadas) if (!t.nova) threads.push(resultado(t))
  for (const c of conversas) {
    if (!['conversa', 'running'].includes(c.status)) continue
    threads.push({ id: 'conversa:' + c.id, title: String(c.titulo || 'Conversa #' + c.id), detail: ['conversa', c.repo].filter(Boolean).join(' · '), tone: c.status === 'running' ? 'running' : 'muted' })
  }
  // O pedido novo do balão (chat.create): no Git do projeto aberto no VVPost, que é onde o VVBuilder trabalha.
  const destino = destinoDe(ctx.params)
  const nome = destino && destino.nome
  const create = nome && !setup?.some((passo) => !passo.done) && {
    placeholder: 'Pergunte ou peça uma alteração no projeto…',
    detail: (destino.projeto !== '/' ? destino.rotulo + ' · ' + nome : nome) +
      (destino.info?.changes ? ' · O agente isolado recebe apenas commits. Para incluir edições locais, escolha Workspace.' : ''),
    options: [{ id: 'workflow', label: 'Fluxo de trabalho', value: 'conversar', choices: [
      { value: 'conversar', label: 'Agente direto' },
      { value: 'conversar-aprovando', label: 'Aprovar ferramentas' },
      { value: 'leitura', label: 'Só leitura' },
      { value: 'executar', label: 'Com esteira' }
    ] }],
    actions: [{ id: 'enviar', label: 'Enviar', primary: true }],
    attachments: ANEXOS
  }
  // Sem repositório e sem nada na lista, o balão ficaria vazio e mudo: um passo de preparo diz o que falta. Com conversas,
  // o passo não entra (um passo pendente esconde a lista); a página da execução conta onde a entrega ficou.
  if (!nome && !threads.length && setup) {
    // Pelo chat (relay) nada falta: o start_project do MCP do VVPost cria o projeto com o Git dele. O passo é só para
    // pedir pelo balão, e o botão leva ao Início, onde iniciar o Git é um clique.
    setup.push(passoDoGit(destino))
  }
  return { threads, ...(setup && { setup }), ...(create && { create }) }
}

// ---- Etapas: em que ponto da esteira a execução está ---------------------------------------------------------------
// As tarefas do job (key "plan", "code", "gates-2", "fix-1", "critique-1-r2"...) viram cinco etapas na ordem da esteira.

const ETAPAS = [
  { label: 'Planner', chaves: ['plan', 'discover', 'replan', 'fluxo'] },
  { label: 'Coder', chaves: ['code', 'fix', 'external'] },
  { label: 'Gates', chaves: ['gates', 'smoke', 'evidence', 'auditoria'] },
  { label: 'Revisor', chaves: ['critique', 'score', 'review'] },
  { label: 'Entrega', chaves: ['deliver', 'release', 'production', 'docs'] }
]
const etapaDe = (key) => {
  const base = String(key || '').split('-', 1)[0]
  return ETAPAS.findIndex((e) => e.chaves.includes(base))
}

/** As etapas da execução, pela tarefa mais adiantada e pelo estado do job; sem tarefas, nada (o topo fica como era). */
function etapas(j, tasks) {
  const lista = (tasks || []).filter((t) => etapaDe(t.key) >= 0)
  if (!lista.length) return undefined
  const ultima = lista[lista.length - 1]
  let atual = etapaDe(j.current_step || ultima.key)
  if (atual < 0) atual = etapaDe(ultima.key)
  if (j.status === 'awaiting_approval') atual = 3
  if (j.status === 'awaiting_production') atual = 4
  const desde = (i) => {
    const t = [...lista].reverse().find((x) => etapaDe(x.key) === i)
    return t && (t.claimed_at || t.created_at)
  }
  const entregue = ['delivered', 'done'].includes(j.status)
  const falhou = FALHOU.includes(j.status)
  const parou = ['cancelled', 'rejected'].includes(j.status)
  return ETAPAS.map((e, i) => {
    if (entregue || i < atual) return { label: e.label, state: 'done' }
    if (i > atual || parou) return { label: e.label, state: 'todo' }
    if (falhou) return { label: e.label, state: 'failed' }
    const since = j.status === 'awaiting_approval' ? j.updated_at : desde(i)
    return { label: e.label, state: 'current', ...(since && { since: String(since) }) }
  })
}

/** As etapas para a página (pages.console.call "etapas"): a mesma barra do balão no detalhe da execução. */
function etapasDaPagina(ctx) {
  const p = (ctx && ctx.params) || {}
  const job = p.job && typeof p.job === 'object' ? p.job : null
  if (!job) return []
  return etapas(job, Array.isArray(p.tasks) ? p.tasks : []) || []
}

// ---- O agora da execução (chat.thread em live) -----------------------------------------------------------------------
// O balão mostra o que o agente faz neste momento e os arquivos que ele já mexeu, lidos do log do passo atual
// (/api/jobs/{id}/logs?step=, só as linhas novas a cada volta: o que já foi lido fica guardado por job e passo).

const PAPEL_DO_PASSO = [[/^plan/, 'Planner'], [/^spec/, 'Spec'], [/^code/, 'Coder'], [/^fix/, 'Fixer'], [/^gates/, 'Gates'], [/^evidence/, 'Provas'], [/^critique/, 'Revisor'], [/^review/, 'Revisão'], [/^deliver/, 'Entrega']]
const ESCREVE = /^(write|edit|multiedit|notebookedit|write_file|edit_file|create_file|str_replace\w*|apply_patch)$/i
const VERBO = [[ESCREVE, 'editando'], [/^(read|read_file|view|notebookread)$/i, 'lendo'], [/^(bash|shell|run_shell_command|exec\w*)$/i, 'rodando'],
  [/^(grep|glob|search\w*|find\w*|ls|list\w*)$/i, 'procurando'], [/^(webfetch|websearch|fetch)$/i, 'consultando'], [/^(task|agent)$/i, 'delegando'], [/^todowrite$/i, 'planejando']]
const agoras = new Map()
// Só a fala e as ferramentas do agente entram no agora: a linha de comando ("$ claude -p ..."), o worker, o sandbox e o
// começo e o fim da sessão não dizem o que ele está fazendo.
const AGENTE = /^\[(claude|codex|gemini|opencode|acp-[\w-]+|copilot[\w-]*|deepseek[\w-]*)\]\s+(.*)$/
function doAgente(texto) {
  const m = AGENTE.exec(String(texto || ''))
  if (!m) return false
  const resto = m[2].trim()
  return !!resto && !/^(←|sessão |fim \()/.test(resto)
}

/** O caminho do arquivo dentro do repositório: tira o /data/work/job-N/repo/ do sandbox do worker. */
function noRepo(caminho) {
  const s = String(caminho || '').trim()
  const m = /\/job-\d+\/repo\/(.+)$/.exec(s)
  return (m ? m[1] : s.replace(/^\.\//, '')).slice(0, 200)
}

/** Uma linha do log de ferramenta ("[claude] → Edit /data/work/job-2/repo/src/app.js"): a ferramenta e o argumento. */
function ferramenta(texto) {
  const m = /^\[[^\]]+\]\s+(?:\s*)→\s+(\S+)\s*(.*)$/.exec(String(texto || ''))
  if (!m) return null
  const nome = m[1].replace(/^mcp__/, '')
  return { nome, arg: m[2] }
}

/** A frase do agora: "Coder: editando src/app.js", "Spec: VVPost backend_contract" ou a linha do log, curta. */
function fraseDoAgora(papel, texto) {
  const f = ferramenta(texto)
  if (f) {
    if (/^vvpost__/.test(f.nome)) return `${papel}: VVPost ${f.nome.slice(8)}`
    const v = VERBO.find(([re]) => re.test(f.nome))
    const arg = /^(editando|lendo)$/.test(v && v[1]) ? noRepo(f.arg) : f.arg
    return `${papel}: ${v ? v[1] : f.nome}${arg ? ' ' + arg.slice(0, 120) : ''}`
  }
  const linha = String(texto || '').replace(/^\[[^\]]+\]\s*/, '').replace(/\s+/g, ' ').trim()
  return `${papel}: ${linha.slice(0, 160)}`
}

/** O agora de um job rodando: lê só as linhas novas do passo atual e guarda a última e os arquivos escritos. */
async function agoraDoJob(ctx, j) {
  const passo = j.current_step
  if (j.status !== 'running' || !passo) return undefined
  const chave = j.id + ':' + passo
  let a = agoras.get(chave)
  if (!a) {
    for (const k of agoras.keys()) if (k.startsWith(j.id + ':')) agoras.delete(k)
    a = { depois: 0, ultima: null, arquivos: [] }
    agoras.set(chave, a)
  }
  const linhas = await json(ctx, `/api/jobs/${j.id}/logs?step=${encodeURIComponent(passo)}&after=${a.depois}`).catch(() => [])
  for (const e of linhas) {
    a.depois = Math.max(a.depois, Number(e.id) || 0)
    if (!doAgente(e.text)) continue
    a.ultima = { text: e.text, at: e.at }
    const f = ferramenta(e.text)
    if (f && ESCREVE.test(f.nome) && f.arg) {
      const arq = noRepo(f.arg.split(/\s+/)[0])
      a.arquivos = [arq, ...a.arquivos.filter((x) => x !== arq)].slice(0, 30)
    }
  }
  if (!a.ultima) return undefined
  const papel = (PAPEL_DO_PASSO.find(([re]) => re.test(passo)) || [null, passo])[1]
  return { text: fraseDoAgora(papel, a.ultima.text), ...(a.ultima.at && { at: String(a.ultima.at) }), ...(a.arquivos.length && { files: a.arquivos }) }
}

/** Os arquivos que a execução rodando já mexeu, para o nó dela no Explorador (sem ler o log: o que o balão já leu). */
function arquivosDoJob(id) {
  for (const [k, a] of agoras) if (k.startsWith(id + ':') && a.arquivos.length) return a.arquivos
  return []
}

const alvo = (id) => {
  const m = /^(job|conversa):(\d+)$/.exec(String(id || ''))
  if (!m) throw Object.assign(new Error('conversa desconhecida: ' + id), { code: 'BAD_PARAMS' })
  return { tipo: m[1], id: Number(m[2]) }
}

// ---- CLI, modelo e esforço de uma frente (chat.thread em options; orquestrador override.py) -------------------------
// O seletor do balão, como o do Claude Code: vale por cima das regras de modelo só nesta execução ou conversa, do próximo
// passo em diante (o Revisor segue as regras). "Da regra" em tudo volta para as regras.
const MODELOS = { 'claude-code': ['opus', 'sonnet', 'haiku'] }
const ESFORCOS = { 'claude-code': ['low', 'medium', 'high', 'xhigh', 'max'], codex: ['low', 'medium', 'high', 'xhigh'] }

async function seletores(ctx, override) {
  const estado = await json(ctx, '/api/state').catch(() => null)
  const prontas = ((estado && estado.agents) || []).filter((a) => pronta(a) && a.id !== 'auto' && a.id !== 'simulado')
  if (!prontas.length) return undefined
  const ov = override || {}
  const regra = { value: '', label: 'Da regra' }
  const modelos = prontas.flatMap((a) => [...new Set([...(MODELOS[a.id] || []), ...(a.models || []).slice(0, 40), ...(ov.agent === a.id && ov.model ? [ov.model] : [])])]
    .map((m) => ({ value: m, label: m, when: { cli: a.id } })))
  const esforcos = prontas.flatMap((a) => (ESFORCOS[a.id] || []).map((e) => ({ value: e, label: e, when: { cli: a.id } })))
  return [
    { id: 'cli', label: 'CLI', value: ov.agent || '', choices: [regra, ...prontas.map((a) => ({ value: a.id, label: a.label || a.id }))] },
    { id: 'model', label: 'Modelo', value: ov.model || '', choices: [regra, ...modelos] },
    { id: 'effort', label: 'Esforço', value: ov.esforco || '', choices: [regra, ...esforcos] }
  ]
}

async function trocarModelo(ctx, id, escolha) {
  const o = escolha || {}
  const cli = o.cli || null
  const ov = await send(ctx, 'POST', `/api/jobs/${id}/override`, { agent: cli, model: (cli && o.model) || null, esforco: (cli && o.effort) || null })
  const r = ov && ov.override
  return { message: r ? `Esta frente passa a usar ${[r.agent, r.model, r.esforco && 'esforço ' + r.esforco].filter(Boolean).join(', ')} do próximo passo em diante.` : 'Esta frente volta a seguir as regras de modelo.' }
}

// Resposta que é só emoji (👍, ✅, 👀) vira reação na mensagem que ela responde, ou na última de outra pessoa antes dela,
// como a central do VVPost (chatReaction em @vvpost/core): o agente dá ciência sem escrever uma resposta.
const SO_EMOJI = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*){1,3}$/u
function reacoes(messages) {
  const saida = []
  for (const m of messages) {
    const emoji = String(m.text || '').trim()
    const alvo = !m.me && emoji.length <= 24 && SO_EMOJI.test(emoji) && !(m.attachments || []).length
      ? (m.replyTo && saida.find((x) => String(x.id) === String(m.replyTo))) || [...saida].reverse().find((x) => x.from !== m.from)
      : null
    if (!alvo) {
      saida.push(m)
      continue
    }
    const lista = (alvo.reactions = alvo.reactions || [])
    if (!lista.some((r) => r.emoji === emoji && r.from === m.from)) lista.push({ emoji, from: m.from })
  }
  return saida
}

async function chatThread(ctx) {
  const proposta = /^esteira:(p\d+)$/.exec(String((ctx.params && ctx.params.id) || ''))
  if (proposta) return ESTEIRA.thread(proposta[1])
  try {
    return await conversaOuExecucao(ctx)
  } catch (e) {
    // A conversa aberta no balão sumiu (a pilha foi apagada, ou outra máquina apagou): em vez do erro 404, uma conversa
    // que diz isso, sem ações; a lista do balão já não a mostra.
    if (e && e.status === 404) {
      const a = alvo(ctx.params && ctx.params.id)
      const nome = (a.tipo === 'conversa' ? 'Conversa' : 'Execução') + ' #' + a.id
      return {
        title: nome + ' não existe mais',
        detail: 'apagada no VVBuilder',
        messages: [{ id: 'sumiu', from: 'VVBuilder', text: `${nome} foi apagada neste VVBuilder (por exemplo, com "Apagar tudo e começar do zero"). Volte à lista para ver o que existe agora.` }],
        actions: []
      }
    }
    throw e
  }
}

async function conversaOuExecucao(ctx) {
  const a = alvo(ctx.params && ctx.params.id)
  let opcoes
  if (a.tipo === 'conversa') {
    const c = await json(ctx, '/api/conversas/' + a.id)
    const aberta = ['conversa', 'running'].includes(c.status)
    const turno = c.status === 'running' && /^turno-(\d+)/.exec(c.turno_atual || '')
    const head = c.status === 'conversa' && c.modo === 'edicao' && c.diff_stat && c.previa?.head
    const entrega = head && /^[a-f0-9]{40}$/.test(head) ? [
      { id: 'ver-diff-' + head, label: 'Ver alterações', primary: true },
      { id: 'aplicar-' + head, label: 'Aplicar no projeto', confirm: 'Clique de novo para juntar as alterações ao Git do projeto' }
    ] : []
    const verificando = c.status === 'running' && /^verificar-/.test(c.turno_atual || '')
    // Verificar (orquestrador conversa_verificar.py): os gates, e o Revisor se pedido, na pasta da conversa, sem virar
    // execução. Só a conversa em modo edição muda a pasta, e só entre um turno e outro.
    const preview = verificando && (c.mensagens || []).at(-1)?.info?.verificar?.preview
    const tail = preview && await json(ctx, '/api/jobs/' + a.id + '/logs?step=' + encodeURIComponent(c.turno_atual) + '&after=0').catch(() => [])
    const recent = tail && tail.filter(row => /^\[[a-f0-9]{8}\] /.test(row.text)).slice(-12)
    const verificar = c.status === 'conversa' && c.modo === 'edicao'
      ? [{ id: 'verificar', label: 'Executar testes' }, { id: 'verify-security', label: 'Testar segurança' }, { id: 'verify-environment', label: 'Testar Dockerfile' }, ...(c.diff_stat ? [{ id: 'verificar-revisor', label: 'Testar e revisar' }] : [])]
      : []
    // Aprovar cada ferramenta (orquestrador conversa_permissoes.py): o pedido aberto do agente vira mensagem e botões.
    const pedido = aberta && (c.permissoes || [])[0]
    const permissoes = (c.permissoes || []).map((x) => ({ id: 'ferramenta-' + x.id, from: 'Agente', kind: 'pede ' + x.ferramenta, text: `Quer usar ${x.ferramenta}:\n\n\`\`\`\n${x.entrada || ''}\n\`\`\``, at: x.criada, open: true }))
    const decidir = pedido
      ? [{ id: 'ferramenta-aprovar-' + pedido.id, label: 'Aprovar ' + pedido.ferramenta, primary: true }, { id: 'ferramenta-sempre-' + pedido.id, label: 'Sempre ' + pedido.ferramenta }, { id: 'ferramenta-negar-' + pedido.id, label: 'Negar' }]
      : []
    // Liberar tudo (orquestrador POST /api/conversas/{id}/liberar): a conversa para de pedir aprovação até o fim.
    const liberar = aberta && c.aprovar_ferramentas ? [{ id: 'liberar-tudo', label: 'Liberar tudo', confirm: 'Clique de novo: o agente roda tudo sem perguntar até o fim da conversa' }] : []
    return {
      title: c.titulo || 'Conversa #' + c.id,
      detail: [c.repo, c.modo === 'leitura' ? 'Só leitura' : 'Edição', c.status === 'running' ? (preview ? 'ambiente · ' + preview.action : verificando ? 'verificando: gates' : 'o agente está respondendo') : null].filter(Boolean).join(' · '),

      messages: reacoes([...(c.mensagens || []).map((m) => ({ id: m.id, from: m.autor === 'pessoa' ? (m.por === 'vvpost' ? 'Você' : 'Pessoa') : m.autor === 'verificacao' ? 'Verificação' : comOperador('Agente', m.info?.rota?.agent || c.agente), me: m.autor === 'pessoa', text: m.texto || '', at: m.at, ...(m.autor !== 'pessoa' && m.autor !== 'agente' && { kind: m.autor === 'verificacao' ? (m.info?.preview ? 'Ambiente' : m.info && m.info.ok ? 'gates ok' : 'gates falharam') : m.autor }), ...(m.info && (m.info.anexos || []).length && { attachments: m.info.anexos.map((x) => ({ name: x.nome || String(x.sha256 || '').slice(0, 12) })) }) })), ...(recent?.length ? [{
        id:'preview-live', from:'Docker', kind:'Ambiente', text:recent.map(row => row.text).join('\n'), at:recent.at(-1).at
      }] : []), ...(c.diff_stat && c.status === 'conversa' ? [{
        id: 'resumo-diff', from: 'VVBuilder', kind: 'Alterações', text: String(c.diff_stat).slice(0, 3000) + (entrega.length ? '' : '\nPrévia Git indisponível. Use Continuar com esteira para entregar.'), at: c.atualizada
      }] : []), ...permissoes]),
      actions: aberta ? [
        ...decidir, ...liberar,
        ...(turno ? [{ id: 'parar-' + turno[1], label: 'Parar resposta' }] : []),
        ...entrega, ...verificar,
        ...(verificar.length ? [
          { id:'preview-start', label:'Abrir prévia' },
          { id:'preview-status', label:'Estado da prévia' },
          { id:'preview-logs', label:'Logs' },
          { id:'preview-follow', label:'Acompanhar 20 s' },
          { id:'preview-restart', label:'Reiniciar prévia' },
          { id:'preview-stop', label:'Parar prévia' },
          { id:'preview-destroy', label:'Remover prévia', confirm:'Apagar o ambiente temporário e seus dados?' }
        ] : []),
        ...(c.status === 'conversa' && !c.virou_job ? [{ id: 'virar-job', label: 'Continuar com esteira' }] : []),
        { id: 'encerrar', label: entrega.length ? 'Descartar e encerrar' : 'Encerrar', confirm: 'Encerrar sem aplicar novas mudanças? O histórico será mantido.' }
      ] : [],
      ...(aberta && { compose: { placeholder: 'Escreva para o agente', ...(c.status === 'running' && { defer: true }), attachments: ANEXOS } }),
      ...(aberta && (opcoes = await seletores(ctx, c.override)) && { options: opcoes })
    }
  }
  const [d, canal] = await Promise.all([json(ctx, '/api/jobs/' + a.id), json(ctx, `/api/jobs/${a.id}/canal`).catch(() => [])])
  const j = d.job
  // Abrir a conversa é ver o resultado: deixa de contar como esperando você e sai da barra de status.
  if (TERMINOU.includes(j.status)) marcarVista(j.id)
  const respondidas = new Set(canal.filter((m) => m.responde_a).map((m) => m.responde_a))
  const porId = new Map(canal.map((m) => [m.id, m]))
  const messages = reacoes(canal.map((m) => {
    const aberta = m.tipo === 'pergunta' && !respondidas.has(m.id) && m.estado !== 'respondida'
    const citada = m.responde_a ? porId.get(m.responde_a) : null
    return {
      id: m.id,
      from: autorDaEtapa(j, m),
      me: ehVoce(m.de),
      ...(m.para && m.para !== 'todos' && { to: quem(m.para) }),
      ...(TIPO[m.tipo] && { kind: (TIPO[m.tipo] + (m.passo ? ' · ' + m.passo : '')).slice(0, 24) }),
      text: resultadoLegivel(m.texto, false) || m.texto || '',
      at: m.criado_em,
      ...((m.anexos || []).length && { attachments: m.anexos.map((x) => ({ name: x.nome || String(x.sha256 || '').slice(0, 12), ...(x.bytes && { size: x.bytes }) })) }),
      ...(aberta && ATIVO.includes(j.status) && { open: true }),
      ...(m.responde_a && { replyTo: m.responde_a }),
      ...(citada && { quote: autorDaEtapa(j, citada) + ': ' + String(citada.texto || '').slice(0, 160) })
    }
  }))
  // As perguntas do Planner e as respostas não passam pelo canal: ficam como histórico pelos eventos do job (sem isso a
  // conversa ficava vazia depois de responder), e a que espera resposta entra no fim, aberta.
  const planner = autorDaEtapa(j, { de: 'planner', passo: 'plan' })
  messages.push(...perguntasRespondidas(d.events, j.status === 'awaiting_answer').map((m) => m.from === 'Planner' ? { ...m, from: planner } : m))
  if (j.status === 'awaiting_answer') {
    messages.push({ id: 'pergunta-planner', from: planner, kind: 'pergunta', text: perguntaDoPlanner(j) || 'O Planner fez uma pergunta.', open: true })
  }
  const volta = j.result && j.result.delivery && j.result.delivery.vvpost
  const comVoce = j.result && j.result.assumido
  if (comVoce) {
    const linha = await comandoDe(ctx, j.id)
    const entrar = linha ? `Para continuar, cole no terminal, na pasta do repositório:\n${linha}` : SEM_COMANDO
    messages.push({ id: 'assumido', from: 'VVBuilder', kind: 'terminal', text: `Com ${comVoce.por || 'alguém'} no terminal desde ${comVoce.desde || '?'}.\n\n${entrar}\n\nQuando terminar, rode \`python3 assumir.py devolver\` na pasta de trabalho: a execução volta nos gates com o que mudou.` })
    return {
      title: tituloChat(j),
      detail: ['no terminal', repoDoJob(j)].filter(Boolean).join(' · '),
      route: 'execucoes/' + j.id,
      messages,
      actions: [{ id: 'soltar', label: 'Soltar sem mudar' }]
    }
  }
  const actions = []
  if (j.status === 'awaiting_approval') {
    // Com prévia, aprovar sem ter lido o diff pede o segundo clique; recusar sempre pede.
    if (revisao(j)) actions.push({ id: 'revisar', label: 'Revisar no painel Git', primary: true }, { ...DECISOES[0], primary: false, confirm: 'Aprovar sem ver o diff?' })
    else actions.push(DECISOES[0])
    actions.push(DECISOES[1], DECISOES[2])
  }
  if (ASSUMIVEL.includes(j.status)) actions.push({ id: 'assumir', label: 'Assumir no terminal' })
  if (j.status === 'awaiting_answer') {
    // Pergunta com opções: um botão por opção responde na hora (o comentário da caixa vai junto); a resposta livre segue.
    opcoesDaPergunta(j).forEach((o) => actions.push({ id: 'opcao-' + o.letra, label: rotuloOpcao(o), text: 'optional' }))
    actions.push({ id: 'responder-planner', label: 'Responder ao Planner', primary: true, text: 'required' })
  }
  if (['queued', 'running', 'paused'].includes(j.status)) actions.push({ id: 'cancelar', label: 'Cancelar', confirm: 'Clique de novo para cancelar' })
  if (['failed', 'error', 'gates_failed', 'cancelled'].includes(j.status)) actions.push({ id: 'tentar', label: 'Tentar de novo' })
  if (volta) actions.push({ id: 'trazer', label: 'Trazer para o projeto', primary: true })
  const steps = etapas(j, d.tasks)
  const live = await agoraDoJob(ctx, j).catch(() => undefined)
  // O host oferece a entrega por fila somente com o túnel ativo.
  const relay = logDoRelay(d.events)
  if (doRelay(j) || relay.length) {
    messages.push(...relay)
    messages.sort((x, y) => String(x.at || '').localeCompare(String(y.at || '')))
    return {
      relayThread: { execucao: j.id, repo: j.repo, passo: j.current_step || '', criada: j.created_at || '', titulo: j.title || '' },
      title: (doRelay(j) ? '' : RELAY_NOME + ' · ') + tituloChat(j),
      detail: [RELAY_NOME, ROTULO[j.status] || j.status, repoDoJob(j), j.current_step && 'passo ' + j.current_step].filter(Boolean).join(' · '),
      route: 'execucoes/' + j.id,
      messages: messages.length ? messages : [{ id: 'relay-vazio', from: RELAY_NOME, text: 'O passo espera o chat ligado ao MCP do VVPost pegar a tarefa (vvbuilder_claim_task). O que ele fizer aparece aqui.' }],
      actions,
      ...(steps && { steps }),
      ...(live && { live })
    }
  }
  if (ATIVO.includes(j.status) || ['failed', 'error', 'gates_failed', 'cancelled'].includes(j.status)) opcoes = await seletores(ctx, (j.ticket || {}).override)
  return {
    title: tituloChat(j),
    detail: [ROTULO[j.status] || j.status, repoDoJob(j), j.current_step && 'passo ' + j.current_step].filter(Boolean).join(' · '),
    route: 'execucoes/' + j.id,
    messages,
    actions,
    ...(steps && { steps }),
    ...(live && { live }),
    ...(opcoes && { options: opcoes }),
    ...(ATIVO.includes(j.status) && { compose: { placeholder: 'Escreva para os agentes desta execução. Chega aos próximos passos.', to: PARA } })
  }
}

async function chatSend(ctx) {
  const p = ctx.params || {}
  const a = alvo(p.id)
  const texto = String(p.text || '').trim()
  if (!texto) throw Object.assign(new Error('mensagem vazia'), { code: 'BAD_PARAMS' })
  if (a.tipo === 'conversa') {
    const anexos = await subirAnexos(ctx, p.attachments)
    await send(ctx, 'POST', `/api/conversas/${a.id}/mensagens`, { texto, por: 'vvpost', ...(anexos.length && { anexos }) })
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
  const proposta = /^esteira:(p\d+)$/.exec(String(p.id || ''))
  if (proposta) return ESTEIRA.acao(ctx, proposta[1], String(p.action || ''), p.text)
  const a = alvo(p.id)
  const texto = String(p.text || '').trim()
  const acao = String(p.action || '')
  // O seletor de CLI, modelo e esforço (options) manda a ação na hora em que a pessoa troca.
  if (acao === 'options') return trocarModelo(ctx, a.id, p.options)
  if (a.tipo === 'conversa') {
    const parar = /^parar-(\d+)$/.exec(acao)
    if (parar) {
      await send(ctx, 'POST', '/api/conversas/' + a.id + '/interromper/' + parar[1], {})
      return { message: 'Interrupção solicitada. A conversa continua aberta.' }
    }
    const entrega = /^(ver-diff|aplicar)-([a-f0-9]{40})$/.exec(acao)
    if (entrega) {
      const c = await json(ctx, '/api/conversas/' + a.id)
      if (c.status !== 'conversa' || c.modo !== 'edicao' || c.previa?.head !== entrega[2] || !c.diff_stat)
        throw new Error('A conversa mudou. Confira as alterações atuais antes de continuar.')
      const alvoGit = destinoDoRepo(p, c.repo)
      const origem = ondeDoJob(c)
      if (!origem.path && !alvoGit) throw new Error('Abra o projeto de origem para receber as alterações.')
      const onde = { ...doProjeto(alvoGit), ...origem }
      const url = '/api/jobs/' + a.id + '/vvpost/previa?expected=' + entrega[2]
      if (entrega[1] === 'ver-diff') return {
        review: { ...onde, url, title: c.titulo, detail: c.repo, base: c.previa.base, key: String(a.id), actions: [] },
        message: 'Confira as mudanças no painel Git. Para aplicar, volte à conversa.'
      }
      return { receive: { ...onde, url, branch: 'vvbuilder/conversa-' + a.id + '-' + entrega[2].slice(0, 10), merge: true } }
    }
    const ferramenta = /^ferramenta-(aprovar|sempre|negar)-(\d+)$/.exec(acao)
    if (ferramenta) {
      const aprovar = ferramenta[1] !== 'negar'
      await send(ctx, 'POST', `/api/conversas/${a.id}/permissoes/${ferramenta[2]}`, { aprovar, sempre: ferramenta[1] === 'sempre', por: 'vvpost', ...(texto && { motivo: texto }) })
      return { message: ferramenta[1] === 'sempre' ? 'Aprovada, e as próximas desta ferramenta também.' : aprovar ? 'Aprovada: o agente segue.' : 'Negada: o agente não tenta de outro jeito e pergunta o que você prefere.' }
    }
    if (acao === 'liberar-tudo') {
      const r = await send(ctx, 'POST', `/api/conversas/${a.id}/liberar`, { por: 'vvpost' })
      const n = (r && r.aprovadas) || 0
      return { message: `Liberado: o agente roda tudo sem perguntar até o fim da conversa${n ? ` (${n} pedido(s) aberto(s) aprovado(s))` : ''}.` }
    }
    if (/^preview-(start|status|logs|follow|restart|stop|destroy)$/.test(acao)) {
      await send(ctx, 'POST', '/api/conversas/' + a.id + '/verificar', { action:acao.slice(8), por:'vvpost' })
      return { message:'A operação do ambiente foi agendada. O resultado aparecerá na conversa.' }
    }
    if (['verificar','verificar-revisor','verify-security','verify-environment'].includes(acao)) {
      const revisor = acao === 'verificar-revisor'
      await send(ctx, 'POST', `/api/conversas/${a.id}/verificar`, { revisor, por: 'vvpost', ...(acao === 'verify-security' && {security:true}), ...(acao === 'verify-environment' && {environment:true}) })
      return { message: revisor ? 'Os gates e o Revisor estão rodando na pasta da conversa.' : 'Os gates estão rodando na pasta da conversa.' }
    }
    if (acao === 'virar-job') {
      const r = await send(ctx, 'POST', `/api/conversas/${a.id}/virar-job`, {})
      return { ...(r?.id && { chat: 'job:' + r.id }), message: r && r.id ? `A conversa virou a execução #${r.id}.` : 'A conversa virou uma execução.' }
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
    const opcao = /^opcao-([a-d])$/.exec(acao || '')
    if (opcao) {
      const d = await json(ctx, '/api/jobs/' + a.id)
      const o = opcoesDaPergunta(d.job).find((x) => x.letra === opcao[1])
      if (!o) throw Object.assign(new Error('A pergunta mudou: recarregue a conversa.'), { code: 'BAD_PARAMS' })
      const resposta = `(${o.letra}) ${o.texto}` + (texto ? `\n\n${texto}` : '')
      await send(ctx, 'POST', `/api/jobs/${a.id}/answer`, { answer: resposta, by: 'vvpost' })
      return { message: `Resposta enviada ao Planner: (${o.letra}).` }
    }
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
      const destino = destinoDoRepo(ctx.params, d.job.repo)
      return trazer({ ...ctx, params: { job: a.id, branch: volta.branch, ...(doProjeto(destino).project && { projeto: destino.projeto }) } })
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
  const aberto = destinoDe(ctx.params)
  const atual = aberto && aberto.nome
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

/**
 * "Pedir ao VVBuilder" no clique direito. Com params.draft (o app mostra o pedido para a pessoa editar), devolve só o
 * pedido sugerido: a execução abre pelo chat.create, com o texto dela. Sem draft (app antigo), abre a execução na hora.
 */
async function menu(ctx) {
  const t = (ctx.params && ctx.params.target) || {}
  const montar = ALVO[t.kind]
  if (!montar) throw Object.assign(new Error('item desconhecido: ' + t.kind), { code: 'BAD_PARAMS' })
  if (ctx.params.draft) return { draft: montar(t)[1] }
  const repo = await repositorio(ctx)
  if (!repo) throw Object.assign(new Error(SEM_GIT), { code: 'NO_REPO' })
  const [titulo, pedido] = montar(t)
  const issue = `${pedido}${notaDoProjeto(repo.destino)}\n\nPedido pelo VVPost (clique direito em ${titulo}).`
  const origem = origemDo(repo.destino)
  const r = await send(ctx, 'POST', '/api/jobs', { title: titulo.slice(0, 200), issue, repo: repo.nome, ...(origem && { origem }) })
  const out = { message: `Execução #${r && r.id} aberta no VVBuilder: ${titulo}.`, ...(r && r.id && { chat: 'job:' + r.id }) }
  if (precisaSync(repo)) out.sync = repo.sync
  return out
}

const SEM_GIT = 'O projeto aberto no VVPost não está num repositório Git: o VVBuilder trabalha sobre o histórico commitado. Inicie o Git dele na Visão geral do VVBuilder.'

/** O título da execução pedida no balão: o do item do menu ou a primeira linha do pedido. */
function tituloDoPedido(texto, t) {
  const montar = t && ALVO[t.kind]
  if (montar) return montar(t)[0]
  const linha = texto.split('\n').map((l) => l.trim()).find(Boolean) || texto
  return linha.length > 80 ? linha.slice(0, 77).trimEnd() + '...' : linha
}

/**
 * O pedido novo do balão (chat.create): "executar" abre uma execução na esteira e "conversar" uma conversa com o agente,
 * os dois no repositório do workspace; a resposta abre a conversa no balão (chat).
 */
async function chatCreate(ctx) {
  const p = ctx.params || {}
  const texto = String(p.text || '').trim()
  if (!texto) throw Object.assign(new Error('Escreva o pedido na caixa.'), { code: 'BAD_PARAMS' })
  // Só o relay e o MCP do VVPost desligado: a execução ficaria na fila sem ninguém pegar. Diz o que falta antes.
  if (p.relay) {
    const estado = await json(ctx, '/api/state')
    if (soRelayParado(estado, p.relay)) throw Object.assign(new Error(RELAY_PARADO), { code: 'RELAY_OFF' })
    const falta = preparo(estado, undefined, p.relay).find((passo) => !passo.done)
    if (falta) throw Object.assign(new Error(falta.detail || falta.label), { code: 'NOT_READY' })
  }
  // projeto: o Início pede num projeto do workspace; sem ele, o aberto no VVPost.
  const repo = await repositorio(ctx, destinoDe(ctx.params, p.projeto))
  if (!repo) throw Object.assign(new Error(SEM_GIT), { code: 'NO_REPO' })
  const titulo = tituloDoPedido(texto, p.target).padEnd(3, '.').slice(0, 200)
  // A pasta e o remoto do Git do pedido vão gravados no job: a entrega volta para lá.
  const daOrigem = (o) => (o ? { origem: o } : {})
  const origem = origemDo(repo.destino)
  let out
  const fluxo = p.action && p.action !== 'enviar' ? p.action : p.options?.workflow || 'conversar'
  if (!['conversar', 'conversar-aprovando', 'leitura', 'executar'].includes(fluxo)) throw Object.assign(new Error('Fluxo desconhecido.'), { code: 'BAD_PARAMS' })
  const conversar = fluxo !== 'executar'
  if (!conversar && (p.attachments || []).length) throw Object.assign(new Error('Anexos vão numa conversa: use Conversar.'), { code: 'BAD_PARAMS' })
  if (conversar) {
    const anexos = await subirAnexos(ctx, p.attachments)
    const aprovando = fluxo === 'conversar-aprovando'
    const r = await send(ctx, 'POST', '/api/conversas', { repo: repo.nome, titulo, mensagem: (texto + notaDoProjeto(repo.destino)).slice(0, 20000), por: 'vvpost', ...(fluxo === 'leitura' && { modo: 'leitura' }), ...daOrigem(origem), ...(anexos.length && { anexos }), ...(aprovando && { aprovar_ferramentas: true }) })
    out = { message: `Conversa aberta: ${titulo}. ${aprovando ? 'O agente pede aqui antes de mudar um arquivo ou rodar um comando.' : 'O agente responde aqui.'}`, ...(r && r.id && { chat: 'conversa:' + r.id }) }
  } else {
    const deOnde = p.target && ALVO[p.target.kind] ? `\n\nPedido pelo VVPost (clique direito em ${titulo}).` : '\n\nPedido pelo VVPost.'
    const r = await send(ctx, 'POST', '/api/jobs', { title: titulo, issue: (texto + notaDoProjeto(repo.destino) + deOnde).slice(0, 20000), repo: repo.nome, ...daOrigem(origem) })
    out = { message: `Execução #${r && r.id} aberta: o Planner começa por aqui.`, ...(r && r.id && { chat: 'job:' + r.id }) }
  }
  // O VVBuilder só vê o que está commitado: manda os commits novos antes de o Planner ler.
  if (precisaSync(repo)) out.sync = repo.sync
  return out
}

/** O item da barra de status: o que espera você, o que roda e os workers online. */
async function status(ctx) {
  const [estado, esperando, rodando, terminadas] = await Promise.all([
    json(ctx, '/api/state'),
    json(ctx, '/api/jobs/page?page=0&size=1&status=' + PEDEM_ALGUEM.join(',')),
    json(ctx, '/api/jobs/page?page=0&size=1&status=running,queued'),
    terminadasRecentes(ctx)
  ])
  const online = (estado.workers || []).filter((w) => w.online).length
  const nEsperam = esperando.total ?? (esperando.rows || []).length
  const nRodando = rodando.total ?? (rodando.rows || []).length
  // O resultado que a pessoa não viu fica na barra até ela abrir a conversa da execução.
  const novas = terminadas.filter((t) => t.nova)
  const nFalhou = novas.filter((t) => FALHOU.includes(t.job.status)).length
  const nEntregue = novas.length - nFalhou
  const resultados = [nFalhou && `${nFalhou} ${nFalhou > 1 ? 'falharam' : 'falhou'}`, nEntregue && `${nEntregue} ${nEntregue > 1 ? 'entregues' : 'entregue'}`].filter(Boolean)
  const title = `${online} worker(s) online · ${nRodando} rodando ou na fila · ${nEsperam} esperam você${resultados.length ? ' · ' + resultados.join(' e ') + ' sem você ver' : ''}. Clique para abrir o chat.`
  if (nEsperam || resultados.length) {
    const partes = [nEsperam && `${nEsperam} esperam você`, ...resultados].filter(Boolean)
    let text = 'VVBuilder: ' + partes.join(' · ')
    if (text.length > 48) text = 'VVBuilder: ' + [nEsperam && `${nEsperam} esperam`, ...resultados].filter(Boolean).join(' · ')
    return { text, tone: nFalhou ? 'danger' : nEsperam ? 'warning' : 'success', title }
  }
  if (!online) return { text: 'VVBuilder: sem worker', tone: 'danger', title }
  if (nRodando) return { text: `VVBuilder: ${nRodando} rodando`, tone: 'running', title }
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
      const rotulo = `execução #${j.id}` + (r.iteration > 0 ? ` (rodada ${r.iteration + 1})` : '')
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
      tone: tom(j.status),
      ...(j.updated_at && { at: String(j.updated_at) }),
      chat: 'job:' + j.id,
      route: 'execucoes/' + j.id
    }))
  return { items }
}

/** A pergunta do Planner para a Console: o texto e as opções, lidos como no balão. */
async function pergunta(ctx) {
  const id = Number((ctx.params || {}).job)
  if (!Number.isInteger(id)) throw Object.assign(new Error('pergunta: job é obrigatório'), { code: 'BAD_PARAMS' })
  const d = await json(ctx, '/api/jobs/' + id)
  return { texto: perguntaDoPlanner(d.job), opcoes: opcoesDaPergunta(d.job) }
}

/**
 * O que as frentes escreveram para a central do VVPost (method "central.inbox", orquestrador central_caixa.py): o VVPost
 * pergunta de tempos em tempos com params.after (o maior id já visto) e acorda a central com cada item novo.
 */
/** O repositório do workspace aberto no VVPost, cadastrado pela caixa da central: o vvbuilder_create_job sem --repo usa ele. */
let repoAberto = null
/** A pasta e o remoto desse repositório (origem do job que o vvbuilder_create_job abre nele). */
let origemAberta = null

async function centralInbox(ctx) {
  const after = Math.max(0, Number((ctx.params || {}).after) || 0)
  // O Git do workspace aberto se cadastra e manda os commits novos a cada leitura da caixa (a cada 30 s com a central
  // ligada), sem depender do Explorador na tela: no teste de aceite, a frente só andou depois que a pessoa abriu o
  // Explorador. O app faz o envio (sync), como na seção do Explorador.
  const repo = await repositorio(ctx).catch(() => null)
  if (repo && repo.nome) {
    repoAberto = repo.nome
    origemAberta = origemDo(repo.destino)
  }
  anotarPendentes(ctx.params, repo)
  // Com o aberto em dia, o projeto que o vvbuilder_start_project marcou manda os commits por aqui também: com a
  // central ligada, ele fica pronto mesmo sem o Explorador na tela.
  const pendente = precisaSync(repo) ? null : await syncDePendente(ctx)
  const itens = await json(ctx, `/api/central/caixa?desde=${after}`)
  const novos = itens.filter((m) => m.id > after)
  // A entrega aprovada entrou na principal do VVBuilder e o workspace ainda não a tem: o app traz como vvbuilder/principal
  // (receive) e a central é avisada uma vez por head para juntar na branch atual. No segundo aceite, a central disse
  // "pronta" com o código fora da pasta.
  const entrega = entregaParaJuntar(repo)
  return {
    ...(precisaSync(repo) ? { sync: repo.sync } : pendente && { sync: pendente.sync }),
    ...(entrega && { receive: entrega.receive }),
    cursor: itens.reduce((n, m) => Math.max(n, m.id), after),
    items: [...(entrega ? [entrega.item] : []), ...novos.map((m) => ({
      id: String(m.id),
      from: `#${m.job_id} ${quem(m.de)}`.slice(0, 60),
      text: String(m.texto || ''),
      thread: 'job:' + m.job_id,
      ...(m.tipo === 'pergunta' && { question: true }),
      reply: `vvbuilder_send_message { id: ${m.job_id}, reply_to: ${m.id}, text }`
    }))]
  }
}

/** Os heads da principal do VVBuilder já trazidos pela caixa da central: cada entrega é trazida e avisada uma vez. */
const trazidos = new Set()

function entregaParaJuntar(repo) {
  if (!repo || !repo.trazer || !repo.estado || !repo.estado.head || !repo.info || !repo.info.head) return null
  const head = String(repo.estado.head)
  const chave = repo.nome + '@' + head
  if (trazidos.has(chave)) return null
  trazidos.add(chave)
  const projeto = repo.destino && repo.destino.projeto && repo.destino.projeto !== '/' ? String(repo.destino.projeto) : null
  return {
    receive: { url: `/api/repos/${encodeURIComponent(repo.nome)}/vvpost/principal`, branch: PRINCIPAL, ...(projeto && { project: projeto }) },
    item: {
      id: 'principal:' + head.slice(0, 40),
      from: 'VVBuilder',
      text: `A principal do VVBuilder (${head.slice(0, 7)}) tem entrega que a pasta ainda não tem. Ela chegou como a branch ${PRINCIPAL}; junte na branch atual com project_git { op: "merge", branch: "${PRINCIPAL}" }.`,
      reply: `project_git { op: "merge", branch: "${PRINCIPAL}" }`
    }
  }
}

const ESTEIRA = require('./esteira')({ erroHttp })

const METODOS = {
  aoVivo,
  'central.inbox': centralInbox,
  pergunta,
  explorer,
  destinos: destinosDaPagina,
  preparo: preparoDaPagina,
  etapas: etapasDaPagina,
  trazer,
  trazerPrincipal,
  revisar,
  'review.action': revisaoAcao,
  'chat.threads': chatThreads,
  'chat.thread': chatThread,
  'chat.send': chatSend,
  'chat.action': chatAction,
  'chat.create': chatCreate,
  assumir,
  soltar,
  docs,
  menu,
  status,
  'history.runs': historyRuns,
  'history.endpoint': historyEndpoint
}

// vvpost vvbuilder <comando> e as ferramentas vvbuilder_* do MCP (contributes.commands), pelo conector vvbuilder.
/** A espera do vvbuilder_start_project (os testes encurtam): até 45 s, relendo o repositório a cada 2 s. */
const TEMPOS = { prontoMs: 45000, voltaMs: 2000 }
const COMANDOS = require('./comandos')({ json, send, status, ROTULO, erroHttp, repoAberto: () => repoAberto, origemAberta: () => origemAberta, projetos, nomeDoRepo, TEMPOS })

module.exports = {
  /** Para os testes: cada um começa sem leituras guardadas. */
  _esquecer: () => { esquecerLeituras(); cadastrados.clear(); agoras.clear(); trazidos.clear(); pendentes.clear(); require('./relay')._esquecer(); require('./esteira')._esquecer(); repoAberto = null; origemAberta = null },
  _tempos: TEMPOS,
  _validade: (fator) => { escala = fator },
  commands: COMANDOS,
  PEDEM_ALGUEM,
  doGitHub,
  esquecerVistas,
  aoVivo,
  pergunta,
  opcoesDaPergunta,
  perguntasRespondidas,
  perguntaDoPlanner,
  resultadoLegivel,
  explorer,
  destinos,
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
