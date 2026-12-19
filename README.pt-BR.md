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
  <img alt="plugins" src="https://img.shields.io/badge/plugins-30-7565f0?style=flat-square" />
  <img alt="autores" src="https://img.shields.io/badge/autores-1-7565f0?style=flat-square" />
  <a href="https://github.com/victorverdoodt/vvpost-plugins/actions/workflows/publicar.yml"><img alt="index" src="https://github.com/victorverdoodt/vvpost-plugins/actions/workflows/publicar.yml/badge.svg" /></a>
  <a href="CONTRIBUTING.pt-BR.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-bem--vindos-2ea44f?style=flat-square" /></a>
</p>

## Conteúdo

- [⭐ Oficiais](#-oficiais) (30)
- [Como funciona](#como-funciona)
- [Enviar um plugin](#enviar-um-plugin)

> **Legenda:** 🔒 sem rede própria · 🌐 conecta aos hosts que declara · 🌍 rede livre · 🔑 recebe as credenciais do conector · ✍️ assinado pelo autor

## ⭐ Oficiais

_Mantidos pela equipe do VVPost em [`official/`](official), montados e assinados com a chave da curadoria a cada merge_

- **[Aseprite AI Artist](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-aseprite)** por [@victorverdoodt](https://github.com/victorverdoodt): Compila uma grade de pixel art em operações draw.batch para o Aseprite AI Artist, com validação de linhas, cores e transparência.  
  `v0.1.0` · 🔒 ✍️ · MIT
- **[Claude Code para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** por [@victorverdoodt](https://github.com/victorverdoodt): A CLI Claude Code como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Codex para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** por [@victorverdoodt](https://github.com/victorverdoodt): A CLI Codex como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator .NET](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código .NET (C#, F#) e o appsettings.json para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permiss  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator de contratos](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o que não é de uma linguagem para a documentação do backend: as tabelas, migrations e enums em SQL, o schema do Prisma, os serviços gRPC do .proto, as operações do GraphQL, as variáveis do .env.exa  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Go](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Go para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites por  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator IaC](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê a infraestrutura como código para a documentação do backend: Terraform, CloudFormation/SAM, Kubernetes e Helm (para o C4), as agendas, as flags por ambiente, os alertas do Prometheus, os dashboards  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Java](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Java e Kotlin e o application.yml para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissõ  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Node.js](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Node.js (TypeScript e JavaScript) para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissõ  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator PHP](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código PHP para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites po  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Python](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Python para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Ruby](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** por [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Ruby para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites p  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Aero (AeroSandbox + NeuralFoil)](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-aero)** por [@victorverdoodt](https://github.com/victorverdoodt): AeroSandbox e NeuralFoil sem tela no worker do VVBuilder, com o vv-aero: polar de perfil, polar e estabilidade do avião, STL para o CFD e motor + hélice, em JSON.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Blender](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-blender)** por [@victorverdoodt](https://github.com/victorverdoodt): Blender 4.2 LTS sem tela no worker do VVBuilder, com o vv-blender: render de malhas em PNG (cor ou traço) e scripts Python do Blender.  
  `v0.1.2` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Mídia](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-midia)** por [@victorverdoodt](https://github.com/victorverdoodt): ffmpeg, tesseract, faster-whisper e Piper sem rede no worker do VVBuilder; o MCP midia usa a camada quando ela está na imagem.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta OpenFOAM](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-openfoam)** por [@victorverdoodt](https://github.com/victorverdoodt): OpenFOAM sem tela no worker do VVBuilder, com o vv-foam: caso externo a partir de um STL, malha, coeficientes, polar em alfa e cortes em PNG, em JSON.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta OpenSCAD](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-openscad)** por [@victorverdoodt](https://github.com/victorverdoodt): OpenSCAD sem tela no worker do VVBuilder, com o vv-scad: parâmetros, peças e âncoras em JSON, malha por peça, conferência e vista.  
  `v0.3.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Plano de corte](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-plano-corte)** por [@victorverdoodt](https://github.com/victorverdoodt): Planos de corte em 1:1 sem tela no worker do VVBuilder, com o vv-corte: peças de JSON ou DXF, encaixe nas chapas, DXF e SVG em camadas e PDF em A4 com emendas, em JSON.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta re (Ghidra e oráculo de projeto)](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-re)** por [@victorverdoodt](https://github.com/victorverdoodt): Ghidra headless e o oráculo de projeto no worker do VVBuilder: o Ghidra já analisado e o C da recompilação para os agentes, pelo MCP oraculo. Os kits trazem a plataforma.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Remotion](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-remotion)** por [@victorverdoodt](https://github.com/victorverdoodt): Remotion sem rede no worker do VVBuilder, com o Chromium da imagem e fontes livres só para o render.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Gemini CLI para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** por [@victorverdoodt](https://github.com/victorverdoodt): A CLI Gemini CLI como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[GitHub Copilot CLI para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** por [@victorverdoodt](https://github.com/victorverdoodt): A CLI GitHub Copilot CLI como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[MongoDB](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** por [@victorverdoodt](https://github.com/victorverdoodt): Driver do MongoDB (o driver oficial empacotado): find, aggregate e outros comandos com parâmetros :nome no banco do conector, com limite de documentos e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[MySQL e MariaDB](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** por [@victorverdoodt](https://github.com/victorverdoodt): Driver do MySQL e do MariaDB: consulta SQL com parâmetros :nome no banco do conector, só leitura quando o comando só lê, com limite de linhas e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[OpenCode para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** por [@victorverdoodt](https://github.com/victorverdoodt): A CLI OpenCode como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Oracle](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** por [@victorverdoodt](https://github.com/victorverdoodt): Driver do Oracle (node-oracledb no modo thin, sem Instant Client): consulta SQL com parâmetros :nome no banco do conector, com limite de linhas e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[Postgres](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** por [@victorverdoodt](https://github.com/victorverdoodt): Driver do Postgres (9.6 ou mais novo): consulta SQL com parâmetros :nome no banco do conector, só leitura quando o comando só lê, com limite de linhas e dados pessoais mascarados.  
  `v1.2.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[SQL Server](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** por [@victorverdoodt](https://github.com/victorverdoodt): Driver do SQL Server: consulta SQL com parâmetros :nome no banco do conector, só leitura quando o comando só lê, com limite de linhas e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[VVBuilder](https://github.com/victorverdoodt/vvbuilder-community)** por [@victorverdoodt](https://github.com/victorverdoodt): Liga o VVBuilder community ao VVPost: chat das execuções no balão, esteira no Explorador, regras nos Documentos, "Pedir ao VVBuilder", estado na barra de status e os gates no Histórico.  
  `v0.46.1` · 🔒 ✍️ · Apache-2.0
- **[VVPost Security](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-security)** por [@victorverdoodt](https://github.com/victorverdoodt): Revisa relatórios locais de segurança, registra decisões e aplica políticas de entrega por projeto.  
  `v0.3.0` · 🔒 ✍️ · MIT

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

Uma organização pode ter o próprio **índice privado** neste layout: `vvpost plugin index init` cria, com o CI que chama o workflow reutilizável [`indice-privado.yml`](.github/workflows/indice-privado.yml), e `vvpost plugin index mirror <id>` copia para ele as versões aprovadas da Comunidade, com as assinaturas dos autores.

## Enviar um plugin

Leia o [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md). Em resumo: `vvpost plugin keygen`, `vvpost plugin build . --key <chave>` e um pull request com `plugins/<id>.json`, `owners/<id>.json` e a assinatura.

<sub>A revisão reduz o risco, não o elimina. Leia o <a href="https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.pt-BR.md#modelo-de-confiança">modelo de confiança</a> e avise de um plugin malicioso numa issue com o rótulo <code>security</code>.</sub>

<sub>Este README é gerado de <code>plugins/</code> pelo <code>scripts/readme.mjs</code>. Não edite à mão.</sub>
