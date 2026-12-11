# Entregas do Painel Comercial de Gestão à Vista

- [ ] **Tela 1 — visão executiva comercial** — Exibir vendas totais em volume e valor, Margem 1, Margem 2, comparação com o ano anterior e percentual de meta atingida, sempre com blocos separados para varejo e atacado.

- [ ] **Tela 2 — ranking de vendedores** — Exibir nome, região, volume, valor total, preço médio e percentual da meta atingida. Manter os três vendedores internos do atacado em bloco fixo e mostrar representantes em bloco separado com rolagem vertical lenta; separar varejo e atacado.

- [ ] **Tela 3 — histórico e território** — Exibir gráfico de 12 meses em colunas com linhas para valor versus mesmo período do ano anterior, Margem de Contribuição 1, Margem de Contribuição 2, preço médio e ticket médio. Exibir também market share por região, com base no potencial anual por cidade.

- [ ] **Cálculo de market share preparado** — Modelar `potencial anual = cidadãos da cidade × consumo de aço por cidadão` e `share = vendas dos últimos 12 meses ÷ potencial anual`, com região e cidade preservadas na ingestão.

- [ ] **Atualização para TV** — A aplicação deve ter navegação/rotação entre as telas, atualização automática em intervalo curto, timestamp e sinal de conexão.

- [ ] **Importação de dados** — A área administrativa deve aceitar CSV/XLSX, validar campos comerciais e registrar o histórico de arquivos, sem alterar as planilhas de origem.

- [ ] **Build e integração** — Rotas devem estar no manifesto, TypeScript e build devem passar, e o repositório antigo só deve ser substituído após a validação da nova aplicação.
