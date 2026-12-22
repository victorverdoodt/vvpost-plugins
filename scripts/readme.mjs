#!/usr/bin/env node
// Gera o README.md (inglês) e o README.pt-BR.md a partir das entradas de plugins/. O Publicar roda este
// script a cada merge e faz o commit quando algo muda; com --check, só diz se os arquivos estão em dia.
// Só dados das entradas entram no texto (nada de data de geração): sem plugin novo, nada muda.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { isOfficial, latest } from './regras.mjs'

const { values } = parseArgs({ options: { check: { type: 'boolean', default: false }, dir: { type: 'string', default: '.' } } })
const root = values.dir
const REPO = 'https://github.com/victorverdoodt/vvpost-plugins'
const VVPOST = 'https://github.com/victorverdoodt/vvpost-community'
const ICON = 'https://raw.githubusercontent.com/victorverdoodt/vvpost-community/main/site/icon.svg'

const CATEGORIES = [
  { id: 'protocolo', emoji: '🔌', en: 'Protocols', pt: 'Protocolos', enHint: 'Adapters for the Quick Request, test scenarios and flows', ptHint: 'Adapters para o Quick Request, os cenários de teste e os fluxos' },
  { id: 'no', emoji: '🧩', en: 'Flow nodes', pt: 'Nós de fluxo', enHint: 'New steps for the Flow Studio', ptHint: 'Passos novos para o Flow Studio' },
  { id: 'banco-de-dados', emoji: '🗄️', en: 'Databases', pt: 'Bancos de dados', enHint: 'Drivers and database tooling', ptHint: 'Drivers e ferramentas de banco' },
  { id: 'documentacao', emoji: '📚', en: 'Documentation', pt: 'Documentação', enHint: 'Exporters and publishers for the living docs', ptHint: 'Exportadores e publicadores da documentação viva' },
  { id: 'diagramas', emoji: '🎨', en: 'Diagrams', pt: 'Diagramas', enHint: 'Icon packs and blocks for the diagram editor', ptHint: 'Pacotes de ícones e blocos do editor de diagramas' },
  { id: 'ferramenta', emoji: '🛠️', en: 'Tools', pt: 'Ferramentas', enHint: 'Programs an agent runs in the VVBuilder worker, like Ghidra, Blender or OpenSCAD', ptHint: 'Programas que o agente opera no worker do VVBuilder, como Ghidra, Blender ou OpenSCAD' },
  { id: 'kit', emoji: '🧰', en: 'Kits', pt: 'Kits', enHint: 'Domain kits that put tools together for a workflow', ptHint: 'Kits de domínio que juntam ferramentas para um fluxo de trabalho' },
  { id: 'midia', emoji: '🎬', en: 'Media', pt: 'Mídia', enHint: 'Audio, video and images', ptHint: 'Áudio, vídeo e imagem' },
  { id: 'agente', emoji: '🤖', en: 'Agent CLIs', pt: 'CLIs de agente', enHint: 'Agent CLIs for VVBuilder', ptHint: 'CLIs de agente para o VVBuilder' },
  { id: 'outro', emoji: '✨', en: 'Other', pt: 'Outros', enHint: 'Everything else', ptHint: 'Todo o resto' }
]

const T = {
  en: {
    other: '<a href="README.pt-BR.md">Português</a>',
    me: '<b>English</b>',
    tagline: 'A curated list of community plugins for <a href="' + VVPOST + '">VVPost</a>, built from source and verified on every release.',
    install: 'Open <b>Extensions and Plugins</b> in VVPost, search, install.',
    plugins: 'plugins',
    authors: 'authors',
    contents: 'Contents',
    official: 'Official',
    officialHint: 'Maintained by the VVPost team in [`official/`](official), built and signed by the curator key on every merge',
    howTo: 'How it works',
    submit: 'Submit a plugin',
    legend: 'Legend',
    legendText: '🔒 no network of its own · 🌐 connects to the hosts it declares · 🌍 unrestricted network · 🔑 receives the connector credentials · ✍️ signed by the author',
    empty: 'No plugins yet. <a href="CONTRIBUTING.md">Be the first</a>.',
    by: 'by',
    latest: 'latest',
    unmaintained: 'unmaintained',
    howText: [
      'Authors keep each plugin in their own repository; this repository only lists them, one JSON file per plugin,',
      'with every version pinned to a commit. VVPost fetches that commit, builds the plugin itself with a recipe it knows',
      '(never a command from the author) and only installs it if the result has the SHA-256 the index announces.',
      'Each plugin then runs in its own sandboxed process, with only the network it declares.',
      '',
      '1. The author runs `vvpost plugin build . --key <key>` and opens a pull request with the entry.',
      '2. **Validate** fetches each new version\'s commit, builds it and checks hash, manifest, permissions and signature.',
      '3. A maintainer reviews the first submission and any version that asks for more. New versions from an owner, with the same key and no new permissions, are merged automatically.',
      '4. **Publish** updates `index.json` (signed) and this README.',
      '',
      'Official plugins live in [`official/`](official) in this repository: after a merge, **Official** builds the new version from the commit, signs it with the curator key and adds it to the index.',
      '',
      'An organization can keep its own **private index** with this layout: `vvpost plugin index init` creates it, with a CI that calls the reusable [`indice-privado.yml`](.github/workflows/indice-privado.yml) workflow, and `vvpost plugin index mirror <id>` copies approved Community versions into it, with the authors\' signatures.'
    ],
    submitText: 'Read [CONTRIBUTING.md](CONTRIBUTING.md). In short: `vvpost plugin keygen`, `vvpost plugin build . --key <key>`, then a pull request with `plugins/<id>.json`, `owners/<id>.json` and the signature.',
    footer: 'This README is generated from <code>plugins/</code> by <code>scripts/readme.mjs</code>. Don\'t edit it by hand.',
    contributing: 'CONTRIBUTING.md',
    trust: 'Review lowers the risk; it doesn\'t remove it. Read the <a href="' + VVPOST + '/blob/main/docs/plugins.md#trust-model">trust model</a> and report a malicious plugin with an issue labeled <code>security</code>.'
  },
  pt: {
    other: '<a href="README.md">English</a>',
    me: '<b>Português</b>',
    tagline: 'Uma lista curada dos plugins da comunidade para o <a href="' + VVPOST + '">VVPost</a>, montados da fonte e conferidos a cada versão.',
    install: 'Abra <b>Extensões e Plugins</b> no VVPost, busque e instale.',
    plugins: 'plugins',
    authors: 'autores',
    contents: 'Conteúdo',
    official: 'Oficiais',
    officialHint: 'Mantidos pela equipe do VVPost em [`official/`](official), montados e assinados com a chave da curadoria a cada merge',
    howTo: 'Como funciona',
    submit: 'Enviar um plugin',
    legend: 'Legenda',
    legendText: '🔒 sem rede própria · 🌐 conecta aos hosts que declara · 🌍 rede livre · 🔑 recebe as credenciais do conector · ✍️ assinado pelo autor',
    empty: 'Ainda não há plugins. <a href="CONTRIBUTING.pt-BR.md">Seja o primeiro</a>.',
    by: 'por',
    latest: 'mais nova',
    unmaintained: 'sem manutenção',
    howText: [
      'Cada autor mantém o plugin no próprio repositório; este repositório só lista os plugins, um JSON por plugin,',
      'com cada versão presa a um commit. O VVPost busca esse commit, monta o plugin ele mesmo com uma receita que conhece',
      '(nunca um comando do autor) e só instala se o resultado tiver o SHA-256 que o índice anuncia.',
      'Depois, cada plugin roda num processo isolado, só com a rede que declara.',
      '',
      '1. O autor roda `vvpost plugin build . --key <chave>` e abre um pull request com a entrada.',
      '2. O **Validar** busca o commit de cada versão nova, monta e confere hash, manifesto, permissões e assinatura.',
      '3. Um mantenedor revisa a primeira submissão e toda versão que pede mais. Versão nova de um dono, com a mesma chave e sem permissão nova, entra sozinha.',
      '4. O **Publicar** atualiza o `index.json` (assinado) e este README.',
      '',
      'Os plugins oficiais moram em [`official/`](official), neste repositório: depois do merge, o **Oficiais** monta a versão nova a partir do commit, assina com a chave da curadoria e põe no índice.',
      '',
      'Uma organização pode ter o próprio **índice privado** neste layout: `vvpost plugin index init` cria, com o CI que chama o workflow reutilizável [`indice-privado.yml`](.github/workflows/indice-privado.yml), e `vvpost plugin index mirror <id>` copia para ele as versões aprovadas da Comunidade, com as assinaturas dos autores.'
    ],
    submitText: 'Leia o [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md). Em resumo: `vvpost plugin keygen`, `vvpost plugin build . --key <chave>` e um pull request com `plugins/<id>.json`, `owners/<id>.json` e a assinatura.',
    footer: 'Este README é gerado de <code>plugins/</code> pelo <code>scripts/readme.mjs</code>. Não edite à mão.',
    contributing: 'CONTRIBUTING.pt-BR.md',
    trust: 'A revisão reduz o risco, não o elimina. Leia o <a href="' + VVPOST + '/blob/main/docs/plugins.pt-BR.md#modelo-de-confiança">modelo de confiança</a> e avise de um plugin malicioso numa issue com o rótulo <code>security</code>.'
  }
}

const anchor = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-')
const esc = (text) => String(text).replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;')).replace(/\|/g, '\\|')
const badge = (label, message, color) => `https://img.shields.io/badge/${encodeURIComponent(label.replace(/-/g, '--'))}-${encodeURIComponent(String(message).replace(/-/g, '--'))}-${color}?style=flat-square`

function markers(version, entry) {
  const perms = version?.permissions ?? {}
  const net = perms.network ?? []
  const out = [net.includes('*') ? '🌍' : net.length ? '🌐' : '🔒']
  if (perms.connectorCredentials) out.push('🔑')
  if (entry.publicKey) out.push('✍️')
  return out.join(' ')
}

const entries = readdirSync(join(root, 'plugins'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(root, 'plugins', f), 'utf8')))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'))

function render(lang) {
  const t = T[lang]
  const authors = new Set(entries.map((e) => e.author?.github ?? e.author?.name))
  // Os oficiais vêm primeiro, num grupo só; as categorias ficam com os da comunidade.
  const official = { id: 'oficial', emoji: '⭐', en: t.official, pt: t.official, enHint: t.officialHint, ptHint: t.officialHint, items: entries.filter(isOfficial) }
  const community = entries.filter((e) => !isOfficial(e))
  const groups = [official, ...CATEGORIES.map((c) => ({ ...c, items: community.filter((e) => (e.categories?.length ? e.categories[0] : 'outro') === c.id) }))].filter((g) => g.items.length)
  const lines = [
    `<!-- ${t.footer.replace(/<[^>]+>/g, '')} -->`,
    `<p align="right">${lang === 'en' ? `${t.me} · ${t.other}` : `${t.other} · ${t.me}`}</p>`,
    '',
    '<p align="center">',
    `  <img src="${ICON}" width="88" alt="VVPost" />`,
    '</p>',
    '',
    '<h1 align="center">Awesome VVPost Plugins</h1>',
    '',
    '<p align="center">',
    `  ${t.tagline}<br />`,
    `  ${t.install}`,
    '</p>',
    '',
    '<p align="center">',
    `  <img alt="${t.plugins}" src="${badge(t.plugins, entries.length, '7565f0')}" />`,
    `  <img alt="${t.authors}" src="${badge(t.authors, authors.size, '7565f0')}" />`,
    `  <a href="${REPO}/actions/workflows/publicar.yml"><img alt="index" src="${REPO}/actions/workflows/publicar.yml/badge.svg" /></a>`,
    `  <a href="${t.contributing}"><img alt="PRs welcome" src="${badge('PRs', lang === 'en' ? 'welcome' : 'bem-vindos', '2ea44f')}" /></a>`,
    '</p>',
    '',
    `## ${t.contents}`,
    '',
    ...groups.map((g) => `- [${g.emoji} ${lang === 'en' ? g.en : g.pt}](#${anchor(`${g.emoji} ${lang === 'en' ? g.en : g.pt}`)}) (${g.items.length})`),
    `- [${t.howTo}](#${anchor(t.howTo)})`,
    `- [${t.submit}](#${anchor(t.submit)})`,
    '',
    `> **${t.legend}:** ${t.legendText}`,
    ''
  ]
  if (!entries.length) lines.push(`<p align="center"><i>${t.empty}</i></p>`, '')
  for (const g of groups) {
    lines.push(`## ${g.emoji} ${lang === 'en' ? g.en : g.pt}`, '', `_${lang === 'en' ? g.enHint : g.ptHint}_`, '')
    for (const e of g.items) {
      const v = latest(e)
      const who = e.author?.github ? `[@${e.author.github}](https://github.com/${e.author.github})` : esc(e.author?.name ?? '')
      const extra = [v ? `\`v${v.version}\`` : null, markers(v, e), e.license ? esc(e.license) : null, e.unmaintained ? `⚠️ _${t.unmaintained}_` : null].filter(Boolean).join(' · ')
      lines.push(`- **[${esc(e.name)}](${e.homepage ?? e.repository})** ${t.by} ${who}: ${esc(e.summary)}  `, `  ${extra}`)
    }
    lines.push('')
  }
  lines.push(`## ${t.howTo}`, '', ...t.howText, '', `## ${t.submit}`, '', t.submitText, '', `<sub>${t.trust}</sub>`, '', `<sub>${t.footer}</sub>`, '')
  return lines.join('\n')
}

let stale = 0
for (const [file, lang] of [['README.md', 'en'], ['README.pt-BR.md', 'pt']]) {
  const path = join(root, file)
  const next = render(lang)
  const current = (() => {
    try {
      return readFileSync(path, 'utf8')
    } catch {
      return ''
    }
  })()
  if (current === next) continue
  stale++
  if (values.check) console.error(`${file} desatualizado: rode node scripts/readme.mjs`)
  else {
    writeFileSync(path, next)
    console.log(`${file} atualizado`)
  }
}
if (values.check && stale) process.exit(1)
