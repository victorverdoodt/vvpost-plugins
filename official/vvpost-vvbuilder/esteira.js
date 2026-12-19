// A esteira montada no iniciar projeto (Victor, 18/12: "receber as regras da esteira, plugins e já montar a esteira certa
// pro objetivo"). Um comando do MCP do VVPost, montar-esteira, em três passos (um só, pelo teto de 40 comandos do VVPost):
//   { repo, objetivo }  só lê: o formato, as etapas e os papéis, os plugins instalados com o plugin:<id>/* e a esteira
//                       que vale para o repositório (GET /api/esteira/regras do orquestrador).
//   { yaml }            valida e simula o arquivo (PUT /api/esteira?simular=true), sem gravar; guarda a proposta.
//   { proposta }        pede à pessoa: a proposta aparece no balão do VVBuilder com Aplicar e Recusar, como uma
//                       execução que espera aprovação. Só o clique da pessoa grava (PUT /api/esteira); o comando espera
//                       a resposta um pouco e diz como ficou.
// O iniciar-projeto lê as regras antes de abrir o job: sem esteira, devolve o caminho em vez de abrir; com esteira,
// avisa quando o pedido cita um plugin instalado que a etapa de código não libera.

const PROPOSTA_MS = 60 * 60000
const PROPOSTAS_MAX = 20
const YAML_MAX = 200000
/** A espera do montar-esteira { proposta } pela resposta da pessoa no balão (os testes encurtam). */
const ESPERA = { ms: 60000, voltaMs: 1000 }
// As palavras que não dizem qual é o plugin (vvpost-ferramenta-blender diz blender).
const GENERICAS = new Set(['vvpost', 'ferramenta', 'ferramentas', 'plugin', 'kit', 'tool', 'tools', 'cli', 'mcp'])

const erro = (message, code = 'BAD_PARAMS') => Object.assign(new Error(message), { code })
const proximo = (texto) => '\nPróximo passo: ' + texto
const NOME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/

const propostas = new Map()
let seq = 0

function limpar() {
  const agora = Date.now()
  for (const [id, p] of propostas) if (p.ate < agora) propostas.delete(id)
  while (propostas.size > PROPOSTAS_MAX) propostas.delete(propostas.keys().next().value)
}

/** As palavras de um plugin que um pedido usaria para falar dele: blender, openscad, openfoam. */
function palavras(p) {
  const fontes = [p.plugin, p.kit, ...(p.ferramentas || []).map((f) => f.ferramenta)]
  const out = new Set()
  for (const f of fontes) {
    for (const w of String(f || '').toLowerCase().split(/[^a-z0-9]+/)) {
      if (w.length >= 4 && !GENERICAS.has(w)) out.add(w)
    }
  }
  return [...out]
}

/** Os plugins instalados que o pedido cita e que a etapa de código não libera. */
function pluginsFora(texto, guia) {
  const t = ' ' + String(texto || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' '
  return (guia.plugins || []).filter((p) => !(p.liberado_em || []).includes('code') && palavras(p).some((w) => t.includes(' ' + w + ' ')))
}

const rotuloPlugin = (p) => p.plugin || p.kit || p.padrao

/** O arquivo de exemplo para o repositório: o relay opera e os plugins citados entram no código e na correção. */
function exemplo(repo, plugins) {
  const lib = plugins.map((p) => JSON.stringify(p.padrao))
  const permitir = `["relay:*", "leitura", "contrato", "docs"${lib.length ? ', ' + lib.join(', ') : ''}]`
  return [
    'versao: 1',
    'repositorios:',
    `  - repo: ${repo || '<repositório>'}`,
    '    etapas:',
    '      - desenvolver:',
    '          agente: acp-relay',
    '          ferramentas:',
    `            code: {permitir: ${permitir}}`,
    `            fix: {permitir: ${permitir}}`
  ].join('\n')
}

function textoDasRegras(g, repo, citados) {
  const r = g.repo
  const linhas = [
    r ? (r.tem_esteira ? `Esteira de ${r.repo}: a do arquivo (${Object.keys(r.desenvolver || {}).join(', ') || 'sem opções no desenvolver'}).`
      : `Esteira de ${r.repo}: nenhuma ainda (valem as regras do painel; ferramenta de plugin não entra).`)
      : repo ? `O repositório ${repo} não está no VVBuilder.` : 'Sem repositório: só o formato e os plugins.',
    `Formato: ${g.formato}`,
    'Opções do desenvolver: ' + Object.entries(g.opcoes_desenvolver || {}).map(([k, v]) => `${k} (${v})`).join('; '),
    'Etapas: ' + (g.etapas || []).map((e) => `${e.etapa} (${e.papel}${e.so_leitura ? ', só lê' : ''})`).join(', '),
    `Padrões em permitir/bloquear: ${g.padroes}. Perfis: ${Object.keys(g.perfis || {}).join(', ')}.`,
    (g.plugins || []).length
      ? 'Plugins nos workers online:\n' + g.plugins.map((p) => `- ${rotuloPlugin(p)}: ${(p.ferramentas || []).map((f) => `${f.ferramenta} (${f.uso})`).join('; ')}. ` +
        `Libera com ${p.padrao}; ${p.liberado_em && p.liberado_em.length ? `já entra em ${p.liberado_em.join(', ')}` : 'ainda não entra em nenhuma etapa'}.`).join('\n')
      : 'Nenhum plugin com ferramenta nos workers online.',
    `Exemplo para o objetivo${citados.length ? ` (com ${citados.map(rotuloPlugin).join(', ')})` : ''}:\n${exemplo(r ? r.repo : repo, citados)}`
  ]
  return linhas.join('\n')
}

function resumoSimulacao(r) {
  const mud = (r && r.mudancas) || []
  const fora = (r && r.fora_do_arquivo) || []
  return [
    mud.length ? 'Muda: ' + mud.map((m) => `${m.repo}${m.novo ? ' (novo)' : ''}${m.campos ? ': ' + Object.keys(m.campos).join(', ') : ''}`).join('; ') + '.' : 'Nada muda: a esteira já é esta.',
    ...(fora.length ? [`Ficam como estão (fora do arquivo): ${fora.map((f) => (typeof f === 'string' ? f : f.repo || f.name)).join(', ')}.`] : [])
  ].join('\n')
}

module.exports = function esteira({ erroHttp }) {
  async function pedir(ctx, method, url, corpo) {
    const r = await ctx.http.send({
      method, url, timeoutMs: 30000,
      ...(corpo !== undefined && { headers: [{ name: 'content-type', value: 'application/yaml; charset=utf-8' }], body: corpo })
    })
    let dados = null
    try { dados = r.body ? r.json() : null } catch { dados = null }
    return { r, dados }
  }

  /** As regras do orquestrador, ou null no VVBuilder que ainda não tem a rota (o iniciar-projeto segue como antes). */
  async function regras(ctx, repo) {
    const url = '/api/esteira/regras' + (repo ? '?repo=' + encodeURIComponent(repo) : '')
    const { r, dados } = await pedir(ctx, 'GET', url)
    if (r.status === 404 || r.status === 405) return null
    if (r.status >= 400) throw erroHttp('GET', url, r)
    return dados
  }

  /** Grava a proposta (o clique Aplicar no balão): a única escrita da esteira por aqui. */
  async function gravar(ctx, p) {
    const { r, dados } = await pedir(ctx, 'PUT', '/api/esteira', p.yaml)
    if (r.status >= 400) {
      const e = erroHttp('PUT', '/api/esteira', r)
      p.erro = e.message
      throw e
    }
    p.estado = 'aplicada'
    p.resultado = dados
    p.erro = null
    return dados
  }

  async function lerRegras(ctx) {
    const repo = String(ctx.args.repo || '').trim()
    if (repo && !NOME.test(repo)) throw erro(`repo: nome inválido (${repo}).`)
    const g = await regras(ctx, repo || null)
    if (!g) throw erro('Este VVBuilder ainda não tem as regras da esteira (GET /api/esteira/regras): atualize o orquestrador.', 'HTTP_404')
    const citados = pluginsFora(ctx.args.objetivo || '', g)
    return {
      text: textoDasRegras(g, repo, citados) + proximo('monte o arquivo para o objetivo e chame vvbuilder_configure_pipeline { yaml }; ele só simula.'),
      ...g,
      exemplo: exemplo(g.repo ? g.repo.repo : repo, citados)
    }
  }

  async function propor(ctx) {
    const yaml = String(ctx.args.yaml || '')
    if (!yaml.trim()) throw erro('Mande o arquivo da esteira em yaml (vvbuilder_configure_pipeline { repo } traz o formato e um exemplo).')
    if (Buffer.byteLength(yaml) > YAML_MAX) throw erro('O arquivo passa de 200 KB.')
    const { r, dados } = await pedir(ctx, 'PUT', '/api/esteira?simular=true', yaml)
    if (r.status === 400 || r.status === 422) {
      const e = erroHttp('PUT', '/api/esteira', r)
      return { ok: false, text: `O VVBuilder recusou o arquivo: ${e.message}` + proximo('corrija e chame vvbuilder_configure_pipeline { yaml } de novo.') }
    }
    if (r.status >= 400) throw erroHttp('PUT', '/api/esteira', r)
    limpar()
    const id = `p${++seq}`
    const repos = ((dados && dados.repositorios) || []).map((x) => x.repo).filter(Boolean)
    propostas.set(id, { id, yaml, simulacao: dados, repos, estado: 'proposta', pedida: false, criada: new Date().toISOString(), ate: Date.now() + PROPOSTA_MS })
    return {
      ok: true,
      proposta: id,
      text: `Proposta ${id} válida, nada gravado.\n${resumoSimulacao(dados)}` +
        proximo(`vvbuilder_configure_pipeline { proposal: "${id}" }: a pessoa vê o arquivo no balão do VVBuilder e aplica ou recusa.`),
      mudancas: (dados && dados.mudancas) || [],
      fora_do_arquivo: (dados && dados.fora_do_arquivo) || []
    }
  }

  async function aplicar(ctx) {
    limpar()
    const id = String(ctx.args.proposta || '').trim()
    const p = propostas.get(id)
    if (!p) throw erro(`Proposta ${id || '(sem id)'} não existe ou passou de uma hora: chame vvbuilder_configure_pipeline { yaml } de novo.`)
    p.pedida = true
    const inicio = Date.now()
    while (p.estado === 'proposta' && Date.now() - inicio + ESPERA.voltaMs <= ESPERA.ms) {
      await new Promise((resolve) => setTimeout(resolve, ESPERA.voltaMs))
    }
    if (p.estado === 'aplicada') {
      return { ok: true, estado: 'aplicada', proposta: id, text: `A pessoa aplicou a esteira ${id} no balão.\n${resumoSimulacao(p.resultado)}` + proximo('chame vvbuilder_start_project de novo com os mesmos argumentos.') }
    }
    if (p.estado === 'recusada') {
      return { ok: false, estado: 'recusada', proposta: id, ...(p.nota && { nota: p.nota }), text: `A pessoa recusou a esteira ${id}${p.nota ? `: ${p.nota}` : ''}.` + proximo('pergunte à pessoa o que mudar, ou proponha de novo.') }
    }
    return {
      ok: false, estado: 'esperando', proposta: id,
      text: `A esteira ${id} espera a pessoa no balão do VVBuilder (Aplicar ou Recusar)${p.erro ? `; a última tentativa falhou: ${p.erro}` : ''}.` +
        proximo(`avise a pessoa e chame vvbuilder_configure_pipeline { proposal: "${id}" } de novo para saber a resposta.`)
    }
  }

  const comandos = {
    'montar-esteira': {
      async run(ctx) {
        if (String(ctx.args.proposta || '').trim()) return aplicar(ctx)
        if (String(ctx.args.yaml || '').trim()) return propor(ctx)
        return lerRegras(ctx)
      }
    }
  }

  // ---- No balão: a proposta pedida espera a pessoa, como a execução que aguarda aprovação.

  function threads() {
    limpar()
    return [...propostas.values()].filter((p) => p.pedida && p.estado === 'proposta').map((p) => ({
      id: 'esteira:' + p.id,
      title: `Esteira para aplicar${p.repos.length ? ': ' + p.repos.join(', ') : ''}`,
      detail: 'proposta pelo chat do relay · nada gravado ainda',
      badge: 'aplicar',
      tone: 'warning',
      waiting: true
    }))
  }

  function thread(id) {
    const p = propostas.get(id)
    if (!p) {
      return {
        title: 'Esta proposta de esteira não existe mais',
        detail: 'passou de uma hora ou o VVPost reiniciou',
        messages: [{ id: 'sumiu', from: 'VVBuilder', text: 'A proposta passou de uma hora ou o VVPost reiniciou. Peça ao chat do relay para propor de novo.' }],
        actions: []
      }
    }
    const estado = { aplicada: 'Aplicada.', recusada: `Recusada${p.nota ? `: ${p.nota}` : ''}.` }[p.estado]
    return {
      title: `Esteira para aplicar${p.repos.length ? ': ' + p.repos.join(', ') : ''}`,
      detail: estado || 'proposta pelo chat do relay · nada gravado ainda',
      messages: [
        {
          id: 'proposta',
          from: 'Relay',
          text: 'O chat do relay propõe esta esteira. O VVBuilder já validou e simulou; nada foi gravado.\n\n' +
            resumoSimulacao(p.simulacao) + '\n\n```yaml\n' + p.yaml.replace(/```/g, "'''") + '\n```'
        },
        ...(p.erro ? [{ id: 'erro', from: 'VVBuilder', text: `Não aplicou: ${p.erro}` }] : []),
        ...(estado ? [{ id: 'estado', from: 'VVBuilder', text: estado }] : [])
      ],
      actions: p.estado === 'proposta'
        ? [{ id: 'aplicar', label: 'Aplicar', primary: true }, { id: 'recusar', label: 'Recusar', text: 'optional' }]
        : []
    }
  }

  async function acao(ctx, id, nome, texto) {
    const p = propostas.get(id)
    if (!p) throw erro('Esta proposta de esteira não existe mais.')
    if (p.estado !== 'proposta') return { message: p.estado === 'aplicada' ? 'Esta esteira já foi aplicada.' : 'Esta esteira já foi recusada.' }
    if (nome === 'aplicar') {
      await gravar(ctx, p)
      return { message: 'Esteira aplicada: o chat do relay segue com ela.' }
    }
    if (nome === 'recusar') {
      p.estado = 'recusada'
      p.nota = String(texto || '').trim().slice(0, 1000) || null
      return { message: 'Recusada: o chat do relay fica sabendo e pergunta o que mudar.' }
    }
    throw erro('ação desconhecida: ' + nome)
  }

  return { comandos, regras, pluginsFora, exemplo, rotuloPlugin, threads, thread, acao }
}

module.exports.ESPERA = ESPERA
module.exports._esquecer = () => { propostas.clear(); seq = 0 }
module.exports.rotuloPlugin = rotuloPlugin
