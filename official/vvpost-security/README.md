# VVPost Security

Abra **Segurança** no workspace. Requer a edição do VVPost que inclui o armazenamento local de páginas e a diretiva `security` (0.5.58-beta). A análise não requer Vertex, conta externa ou VVBuilder.

## Verificações e revisão

- **Verificar projeto** usa Docker sem rede, a pasta do código em modo de leitura e um processo Python isolado. A primeira montagem pode baixar a imagem base. Na raiz do projeto confere lockfile Node, versões em requirements.txt, declaração de usuário no Dockerfile e regra para .env. São controles de higiene. Um arquivo ausente, grande ou inválido pode impedir uma leitura. O plugin não executa o código do projeto.
- **Importar relatório** aceita SARIF, Trivy JSON, Gitleaks JSON, OSV-Scanner JSON e `{"findings":[{"ruleId":"policy","severity":"high","file":"app.js","line":4}]}`. Um Markdown iniciado por título entra como uma revisão externa. O leitor procura Severity e CWE. Use um nome por relatório e por escopo. Não cole credenciais. Até 4 MB, 20 fontes e 500 itens, sujeitos ao limite de 512 KiB de dados locais. O corpo original não é salvo.
- Uma reimportação substitui a mesma combinação de formato e nome, reinicia as decisões correspondentes e invalida a aprovação anterior. IDs incluem escopo, regra e localização. Uma mudança de linha pode aparecer como remoção e adição. O painel distingue as tags declaradas das categorias derivadas do [OWASP Top 10 2021](https://owasp.org/Top10/2021/).
- Os botões de revisão confirmam, reabrem ou dispensam um achado com justificativa. Os últimos 50 eventos ficam no perfil local, separados por plugin e pasta de código. Uma aprovação no painel não substitui aprovação protegida no CI.
- **Preparar correção** gera um pedido editável para o chat. Com o conector vvbuilder, escolha um repositório atualizado e confirme a criação. O job usa os commits disponíveis no VVBuilder. Confira a execução, rode o teste de regressão e importe uma nova leitura antes de encerrar.

## Controles e governança

- Em **Controles**, execute Gitleaks, Trivy Config ou OSV-Scanner. Docker precisa de rede para montar as imagens. O contêiner de verificação trabalha sem rede em cópia temporária de até 15 mil arquivos e 150 MiB. Não percorre histórico Git, links simbólicos ou dependências instaladas em node_modules. OSV usa arquivos de dependências npm, PyPI, Go, crates.io, RubyGems, Packagist e NuGet (.NET) com base atualizada na primeira montagem de cada semana. Bases com mais de 14 dias e falhas de execução ficam pendentes.
- Importe um ou vários arquivos no [formato de achado OpenHack](https://github.com/hadriansecurity/OpenHack/blob/main/templates/finding.md) ou o JSON de achado e triagem. O resumo preserva cenário, caminho, gravidade e confiança quando disponíveis. Revise os caminhos antes de compartilhar documentos.
- Em **Segunda opinião**, confira o perfil e os metadados. O agente de leitura compara candidatos por regra ou referência e proximidade no arquivo. Só uma pessoa pode dispensar o achado. O agente da correção precisa ser diferente. O painel consulta um vínculo por vez a cada 30 segundos na visão geral, em Controles ou Triagem, enquanto estiver visível. O worker com kit Security 0.3.0 repete o controle sobre os arquivos do commit entregue mesmo com o VVPost fechado. No painel, um resultado válido exige testes aprovados, o mesmo controle e commit. Sem prova do worker, a revisão local usa um checkout limpo do commit. Reimporte relatórios externos. A prova fica vinculada ao commit e não fecha o achado.
- Exceções precisam de responsável e justificativa e duram até 90 dias. **Projetos** mostra contagens dos projetos locais do workspace. O diário local em `.audit.jsonl` registra metadados das decisões e transições observadas pelo plugin desde esta versão. Não inclui o conteúdo das conversas nem ações internas dos agentes.
- MCP também oferece `security_gitleaks`, `security_trivy`, `security_osv`, `security_profiles`, `security_clusters`, `security_requirements`, `security_exceptions`, `security_coverage`, `security_compliance` , `security_history` e `security_trend`.

### .NET e NuGet

O OSV lê `packages.lock.json`, `packages.config` e `*.deps.json`. O kit converte `obj/project.assets.json` em uma cópia temporária com as versões resolvidas por framework, incluindo transitivas. Para revalidar no worker, versionar `packages.lock.json` em cada projeto é a opção mais confiável. Os arquivos em obj e bin costumam ficar fora do Git. Um projeto C#, F# ou VB sem nenhum desses arquivos fica com verificação incompleta. O scanner não executa MSBuild nem restaura pacotes.

### Revalidação e histórico

Atualize o orquestrador e o worker juntos e reconstrua o kit Security. O worker usa o controle solicitado pela correção iniciada no painel. Para OSV, Trivy e Gitleaks, qualquer achado do controle mantém a revalidação pendente de revisão. A prova da entrega não altera a autorização de merge. Refaça a montagem do kit semanalmente para manter a base OSV atualizada. Uma base vencida, kit ausente ou árvore acima de 150 MiB ou 15 mil arquivos não gera aprovação.

Em **Histórico**, abra uma conversa ou execução para consultar tarefas e todas as páginas de eventos no VVBuilder. O painel obtém IDs, horários, etapas, tipos e estado das tarefas sem trazer o texto dos logs para o relatório. A evolução exibe as últimas 180 medições por pasta de código, incluindo achados ativos, gravidade, cobertura e exceções.

## Automação

O MCP oferece `security_report`, `security_policy`, `security_explain` e `security_baseline`. São leituras, sem permissão para aprovar ou iniciar correções. A CLI usa `vvpost security report`, `policy`, `explain --id ...` e `baseline`. A verificação pela CLI retorna uma leitura independente.

A política local começa desligada. Básica bloqueia críticos, recomendada bloqueia altos e críticos, rigorosa exige revisão a partir da gravidade média e aprovação, personalizada usa o limite escolhido. Gravidade desconhecida exige revisão se a política estiver ativa.

No Flow Studio, adicione **Política de segurança** e forneça o relatório JSON e o limiar. O nó interrompe o fluxo quando um item atingir o limiar ou não tiver gravidade conhecida. O nó avalia a própria entrada e não confia em dispensas do painel. Use dados de uma fonte confiável.

No VVBuilder, habilite o kit Security e selecione **Exigir vv-security** em Código ou Correção. O worker verifica novamente a pasta real e bloqueia se houver falha nos controles locais ou se não houver controles aplicáveis. O resultado do painel não autoriza entregas remotas.

#### Revisão de segurança

A citação lê a última revisão do **VVPost Security** para o projeto aberto quando a página é montada. Só os blocos escritos na página aparecem. Não há uma opção de publicação separada. Use uma diretiva por linha.

```markdown
{{> security summary}}

{{> security policy}}

{{> security controls}}

{{> security changes}}

{{> security references}}
{{> security coverage}}
{{> security requirements}}
{{> security compliance}}
{{> security exceptions}}
{{> security triage}}
{{> security trace}}
{{> security trend}}
```

O bloco `trend` mostra até 180 medições recentes do projeto. Os blocos `coverage`, `requirements` e `compliance` mostram quantos controles foram medidos, o resultado por requisito e a contagem de atendidos, falhas e pendências. A cobertura é dos controles locais definidos pelo plugin. Não representa certificação ou percentual de linhas testadas. `exceptions` lista responsável, motivo e validade. Confira a data de vencimento mesmo ao usar um snapshot. `triage` cita o parecer consultivo e `trace` liga achado, execução, commit, testes e revalidação. `references` distingue as referências declaradas do mapeamento de CWE para OWASP Top 10 2021.

Use `findings` para a tabela completa. Na revisão de um achado, **Citar achado** mostra o modelo `{{> security finding <id>}}` e **Citar evidência** mostra `{{> security evidence <id>}}` com fonte, data, decisão e último estado observado da execução de correção. `history` mostra os últimos eventos. Um achado ausente gera diagnóstico de erro. Uma ocorrência ausente na nova leitura pode refletir mudança de escopo. O estado do job não comprova que o problema foi corrigido.

A exportação inclui as linhas citadas, inclusive nomes de arquivos quando pedidos. Mensagens brutas, trechos de código e valores detectados não fazem parte da projeção. Revise o resultado antes de compartilhar.

Para uma montagem reproduzível no CI, em **Segurança → Documentação → Ver JSON para CI**, revise o JSON e salve-o em `docs/security.json`. Acrescente `snapshot` ao bloco, por exemplo `{{> security summary snapshot}}`. Essa forma usa somente o arquivo versionado. Atualize-o ao aceitar uma nova revisão.
