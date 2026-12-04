<!-- Este README é gerado de plugins/ pelo scripts/readme.mjs. Não edite à mão. -->
<p align="right"><a href="README.md">English</a> · <b>Português</b></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/victorverdoodt/vvpost-community/main/site/icon.svg" width="88" alt="VVPost" />
</p>

<h1 align="center">Awesome VVPost Plugins</h1>

<p align="center">
  Uma lista curada dos plugins da comunidade para o <a href="https://github.com/victorverdoodt/vvpost-community">VVPost</a>, montados da fonte e conferidos a cada versão.<br />
  Abra <b>Extensões e Plugins</b> no VVPost, busque e instale.
</p>

<p align="center">
  <img alt="plugins" src="https://img.shields.io/badge/plugins-5-7565f0?style=flat-square" />
  <img alt="autores" src="https://img.shields.io/badge/autores-1-7565f0?style=flat-square" />
  <a href="https://github.com/victorverdoodt/vvpost-plugins/actions/workflows/publicar.yml"><img alt="index" src="https://github.com/victorverdoodt/vvpost-plugins/actions/workflows/publicar.yml/badge.svg" /></a>
  <a href="CONTRIBUTING.pt-BR.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-bem--vindos-2ea44f?style=flat-square" /></a>
</p>

## Conteúdo

- [⭐ Oficiais](#-oficiais) (5)
- [Como funciona](#como-funciona)
- [Enviar um plugin](#enviar-um-plugin)

> **Legenda:** 🔒 sem rede própria · 🌐 conecta aos hosts que declara · 🌍 rede livre · 🔑 recebe as credenciais do conector · ✍️ assinado pelo autor

## ⭐ Oficiais

_Mantidos pela equipe do VVPost em [`official/`](official), montados e assinados com a chave da curadoria a cada merge_

- **[Extrator .NET](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código .NET (C#) para a documentação do backend: clientes HTTP tipados e nomeados, SDKs (S3, SMTP, push, pagamento, IA) e o agendamento (PeriodicTimer, TimerTrigger, Hangfire, Quartz).  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator IaC](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê a infraestrutura como código para a documentação do backend: agendas do EventBridge (Scheduler e regras), SAM, Cloud Scheduler e CronJob do Kubernetes, com a expressão, o fuso e o alvo.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Java](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Java e Kotlin para a documentação do backend: @FeignClient com a base, SDKs (S3, e-mail, push, pagamento, IA) e o agendamento (Quartz).  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Node.js](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Node.js (TypeScript e JavaScript) para a documentação do backend: axios.create com a base, SDKs (S3, e-mail, push, pagamento, IA) e o agendamento (node-cron).  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Python](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Python para a documentação do backend: httpx.Client com a base, SDKs (S3, e-mail, push, pagamento, IA) e o agendamento (Celery beat, timer_trigger do Azure Functions).  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0

## Como funciona

Cada autor mantém o plugin no próprio repositório; este repositório só lista os plugins, um JSON por plugin,
com cada versão presa a um commit. O VVPost busca esse commit, monta o plugin ele mesmo com uma receita que conhece
(nunca um comando do autor) e só instala se o resultado tiver o SHA-256 que o índice anuncia.
Depois, cada plugin roda num processo isolado, só com a rede que declara.

1. O autor roda `vvpost plugin build . --key <chave>` e abre um pull request com a entrada.
2. O **Validar** busca o commit de cada versão nova, monta e confere hash, manifesto, permissões e assinatura.
3. Um mantenedor revisa a primeira submissão e toda versão que pede mais. Versão nova de um dono, com a mesma chave e sem permissão nova, entra sozinha.
4. O **Publicar** atualiza o `index.json` (assinado) e este README.

Os plugins oficiais moram em [`official/`](official), neste repositório: depois do merge, o **Oficiais** monta a versão nova a partir do commit, assina com a chave da curadoria e põe no índice.

## Enviar um plugin

Leia o [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md). Em resumo: `vvpost plugin keygen`, `vvpost plugin build . --key <chave>` e um pull request com `plugins/<id>.json`, `owners/<id>.json` e a assinatura.

<sub>A revisão reduz o risco, não o elimina. Leia o <a href="https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.pt-BR.md#modelo-de-confiança">modelo de confiança</a> e avise de um plugin malicioso numa issue com o rótulo <code>security</code>.</sub>

<sub>Este README é gerado de <code>plugins/</code> pelo <code>scripts/readme.mjs</code>. Não edite à mão.</sub>
