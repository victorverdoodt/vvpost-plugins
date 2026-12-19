# VVPost Security

Abra **Segurança** no workspace. Requer a edição do VVPost que inclui o armazenamento local de páginas e a diretiva `security` (0.5.57-beta). A análise não requer Vertex, conta externa ou VVBuilder.

## Verificações e revisão

- **Verificar projeto** usa Docker sem rede, a pasta do código em modo de leitura e um processo Python isolado. A primeira montagem pode baixar a imagem base. Na raiz do projeto confere lockfile Node, versões em requirements.txt, declaração de usuário no Dockerfile e regra para .env. São controles de higiene. Um arquivo ausente, grande ou inválido pode impedir uma leitura. O plugin não executa o código do projeto.
- **Importar relatório** aceita SARIF, Trivy JSON, Gitleaks JSON, OSV-Scanner JSON e `{"findings":[{"ruleId":"policy","severity":"high","file":"app.js","line":4}]}`. Um Markdown iniciado por título entra como uma revisão externa. O leitor procura Severity e CWE. Use um nome por relatório e por escopo. Não cole credenciais. Até 4 MB, 20 fontes e 500 itens, sujeitos ao limite de 512 KiB de dados locais. O corpo original não é salvo.
- Uma reimportação substitui a mesma combinação de formato e nome, reinicia as decisões correspondentes e invalida a aprovação anterior. IDs incluem escopo, regra e localização. Uma mudança de linha pode aparecer como remoção e adição. Referências OWASP e CWE são as declaradas, sem inferir conformidade.
- Os botões de revisão confirmam, reabrem ou dispensam um achado com justificativa. Os últimos 50 eventos ficam no perfil local, separados por plugin e pasta de código. Uma aprovação no painel não substitui aprovação protegida no CI.
- **Preparar correção** gera um pedido editável para o chat. Com o conector vvbuilder, escolha um repositório atualizado e confirme a criação. O job usa os commits disponíveis no VVBuilder. Confira a execução, rode o teste de regressão e importe uma nova leitura antes de encerrar.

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
```

Use `findings` para a tabela completa. Na revisão de um achado, **Citar achado** mostra o modelo `{{> security finding <id>}}` e **Citar evidência** mostra `{{> security evidence <id>}}` com fonte, data, decisão e último estado observado da execução de correção. `history` mostra os últimos eventos. Um achado ausente gera diagnóstico de erro. Uma ocorrência ausente na nova leitura pode refletir mudança de escopo. O estado do job não comprova que o problema foi corrigido.

A exportação inclui as linhas citadas, inclusive nomes de arquivos quando pedidos. Mensagens brutas, trechos de código e valores detectados não fazem parte da projeção. Revise o resultado antes de compartilhar.

Para uma montagem reproduzível no CI, em **Segurança → Documentação → Ver JSON para CI**, revise o JSON e salve-o em `docs/security.json`. Acrescente `snapshot` ao bloco, por exemplo `{{> security summary snapshot}}`. Essa forma usa somente o arquivo versionado. Atualize-o ao aceitar uma nova revisão.
