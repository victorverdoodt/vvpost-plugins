<!-- This README is generated from plugins/ by scripts/readme.mjs. Don't edit it by hand. -->
<p align="right"><b>English</b> · <a href="README.pt-BR.md">Português</a></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/victorverdoodt/vvpost-community/main/site/icon.svg" width="88" alt="VVPost" />
</p>

<h1 align="center">Awesome VVPost Plugins</h1>

<p align="center">
  A curated list of community plugins for <a href="https://github.com/victorverdoodt/vvpost-community">VVPost</a>, built from source and verified on every release.<br />
  Open <b>Extensions and Plugins</b> in VVPost, search, install.
</p>

<p align="center">
  <img alt="plugins" src="https://img.shields.io/badge/plugins-30-7565f0?style=flat-square" />
  <img alt="authors" src="https://img.shields.io/badge/authors-1-7565f0?style=flat-square" />
  <a href="https://github.com/victorverdoodt/vvpost-plugins/actions/workflows/publicar.yml"><img alt="index" src="https://github.com/victorverdoodt/vvpost-plugins/actions/workflows/publicar.yml/badge.svg" /></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-2ea44f?style=flat-square" /></a>
</p>

## Contents

- [⭐ Official](#-official) (30)
- [How it works](#how-it-works)
- [Submit a plugin](#submit-a-plugin)

> **Legend:** 🔒 no network of its own · 🌐 connects to the hosts it declares · 🌍 unrestricted network · 🔑 receives the connector credentials · ✍️ signed by the author

## ⭐ Official

_Maintained by the VVPost team in [`official/`](official), built and signed by the curator key on every merge_

- **[Aseprite AI Artist](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-aseprite)** by [@victorverdoodt](https://github.com/victorverdoodt): Compila uma grade de pixel art em operações draw.batch para o Aseprite AI Artist, com validação de linhas, cores e transparência.  
  `v0.1.0` · 🔒 ✍️ · MIT
- **[Claude Code para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** by [@victorverdoodt](https://github.com/victorverdoodt): A CLI Claude Code como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Codex para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** by [@victorverdoodt](https://github.com/victorverdoodt): A CLI Codex como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator .NET](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o código .NET (C#, F#) e o appsettings.json para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permiss  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator de contratos](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o que não é de uma linguagem para a documentação do backend: as tabelas, migrations e enums em SQL, o schema do Prisma, os serviços gRPC do .proto, as operações do GraphQL, as variáveis do .env.exa  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Go](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Go para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites por  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator IaC](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê a infraestrutura como código para a documentação do backend: Terraform, CloudFormation/SAM, Kubernetes e Helm (para o C4), as agendas, as flags por ambiente, os alertas do Prometheus, os dashboards  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Java](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Java e Kotlin e o application.yml para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissõ  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Node.js](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Node.js (TypeScript e JavaScript) para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissõ  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator PHP](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o código PHP para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites po  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Python](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Python para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Extrator Ruby](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#backend-fact-extractors)** by [@victorverdoodt](https://github.com/victorverdoodt): Lê o código Ruby para a documentação do backend: rotas e chamadas HTTP, tabelas e migrations, configuração e feature flags, filas e mensagens, jobs e agendamento, permissões, acesso, cache e limites p  
  `v2.4.0` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Aero (AeroSandbox + NeuralFoil)](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-aero)** by [@victorverdoodt](https://github.com/victorverdoodt): AeroSandbox e NeuralFoil sem tela no worker do VVBuilder, com o vv-aero: polar de perfil, polar e estabilidade do avião, STL para o CFD e motor + hélice, em JSON.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Blender](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-blender)** by [@victorverdoodt](https://github.com/victorverdoodt): Blender 4.2 LTS sem tela no worker do VVBuilder, com o vv-blender: render de malhas em PNG (cor ou traço) e scripts Python do Blender.  
  `v0.1.2` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Mídia](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-midia)** by [@victorverdoodt](https://github.com/victorverdoodt): ffmpeg, tesseract, faster-whisper e Piper sem rede no worker do VVBuilder; o MCP midia usa a camada quando ela está na imagem.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta OpenFOAM](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-openfoam)** by [@victorverdoodt](https://github.com/victorverdoodt): OpenFOAM sem tela no worker do VVBuilder, com o vv-foam: caso externo a partir de um STL, malha, coeficientes, polar em alfa e cortes em PNG, em JSON.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta OpenSCAD](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-openscad)** by [@victorverdoodt](https://github.com/victorverdoodt): OpenSCAD sem tela no worker do VVBuilder, com o vv-scad: parâmetros, peças e âncoras em JSON, malha por peça, conferência e vista.  
  `v0.3.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Plano de corte](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-plano-corte)** by [@victorverdoodt](https://github.com/victorverdoodt): Planos de corte em 1:1 sem tela no worker do VVBuilder, com o vv-corte: peças de JSON ou DXF, encaixe nas chapas, DXF e SVG em camadas e PDF em A4 com emendas, em JSON.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta re (Ghidra e oráculo de projeto)](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-re)** by [@victorverdoodt](https://github.com/victorverdoodt): Ghidra headless e o oráculo de projeto no worker do VVBuilder: o Ghidra já analisado e o C da recompilação para os agentes, pelo MCP oraculo. Os kits trazem a plataforma.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Ferramenta Remotion](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-ferramenta-remotion)** by [@victorverdoodt](https://github.com/victorverdoodt): Remotion sem rede no worker do VVBuilder, com o Chromium da imagem e fontes livres só para o render.  
  `v0.1.1` · 🔒 ✍️ · Apache-2.0
- **[Gemini CLI para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** by [@victorverdoodt](https://github.com/victorverdoodt): A CLI Gemini CLI como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[GitHub Copilot CLI para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** by [@victorverdoodt](https://github.com/victorverdoodt): A CLI GitHub Copilot CLI como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[MongoDB](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** by [@victorverdoodt](https://github.com/victorverdoodt): Driver do MongoDB (o driver oficial empacotado): find, aggregate e outros comandos com parâmetros :nome no banco do conector, com limite de documentos e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[MySQL e MariaDB](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** by [@victorverdoodt](https://github.com/victorverdoodt): Driver do MySQL e do MariaDB: consulta SQL com parâmetros :nome no banco do conector, só leitura quando o comando só lê, com limite de linhas e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[OpenCode para o VVBuilder](https://github.com/victorverdoodt/vvbuilder-community/blob/main/vvpost/docs/agentes.md)** by [@victorverdoodt](https://github.com/victorverdoodt): A CLI OpenCode como agente do VVBuilder, montada no worker pela instalação do VVPost, com as formas de entrar dela na aba Contas e regras.  
  `v1.0.0` · 🔒 ✍️ · Apache-2.0
- **[Oracle](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** by [@victorverdoodt](https://github.com/victorverdoodt): Driver do Oracle (node-oracledb no modo thin, sem Instant Client): consulta SQL com parâmetros :nome no banco do conector, com limite de linhas e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[Postgres](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** by [@victorverdoodt](https://github.com/victorverdoodt): Driver do Postgres (9.6 ou mais novo): consulta SQL com parâmetros :nome no banco do conector, só leitura quando o comando só lê, com limite de linhas e dados pessoais mascarados.  
  `v1.2.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[SQL Server](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/databases.md)** by [@victorverdoodt](https://github.com/victorverdoodt): Driver do SQL Server: consulta SQL com parâmetros :nome no banco do conector, só leitura quando o comando só lê, com limite de linhas e dados pessoais mascarados.  
  `v1.0.1` · 🌐 🔑 ✍️ · Apache-2.0
- **[VVBuilder](https://github.com/victorverdoodt/vvbuilder-community)** by [@victorverdoodt](https://github.com/victorverdoodt): Liga o VVBuilder community ao VVPost: chat das execuções no balão, esteira no Explorador, regras nos Documentos, "Pedir ao VVBuilder", estado na barra de status e os gates no Histórico.  
  `v0.46.1` · 🔒 ✍️ · Apache-2.0
- **[VVPost Security](https://github.com/victorverdoodt/vvpost-plugins/tree/main/official/vvpost-security)** by [@victorverdoodt](https://github.com/victorverdoodt): Revisa relatórios locais de segurança, registra decisões e aplica políticas de entrega por projeto.  
  `v0.3.0` · 🔒 ✍️ · MIT

## How it works

Authors keep each plugin in their own repository; this repository only lists them, one JSON file per plugin,
with every version pinned to a commit. VVPost fetches that commit, builds the plugin itself with a recipe it knows
(never a command from the author) and only installs it if the result has the SHA-256 the index announces.
Each plugin then runs in its own sandboxed process, with only the network it declares.

1. The author runs `vvpost plugin build . --key <key>` and opens a pull request with the entry.
2. **Validate** fetches each new version's commit, builds it and checks hash, manifest, permissions and signature.
3. A maintainer reviews the first submission and any version that asks for more. New versions from an owner, with the same key and no new permissions, are merged automatically.
4. **Publish** updates `index.json` (signed) and this README.

Official plugins live in [`official/`](official) in this repository: after a merge, **Official** builds the new version from the commit, signs it with the curator key and adds it to the index.

An organization can keep its own **private index** with this layout: `vvpost plugin index init` creates it, with a CI that calls the reusable [`indice-privado.yml`](.github/workflows/indice-privado.yml) workflow, and `vvpost plugin index mirror <id>` copies approved Community versions into it, with the authors' signatures.

## Submit a plugin

Read [CONTRIBUTING.md](CONTRIBUTING.md). In short: `vvpost plugin keygen`, `vvpost plugin build . --key <key>`, then a pull request with `plugins/<id>.json`, `owners/<id>.json` and the signature.

<sub>Review lowers the risk; it doesn't remove it. Read the <a href="https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#trust-model">trust model</a> and report a malicious plugin with an issue labeled <code>security</code>.</sub>

<sub>This README is generated from <code>plugins/</code> by <code>scripts/readme.mjs</code>. Don't edit it by hand.</sub>
