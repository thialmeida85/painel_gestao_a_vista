# Inventário das fontes reais auditadas

Gerado em 2026-12-11. Os arquivos abaixo foram obtidos da pasta pública do Drive Grupo ABR e estão disponíveis em `data/raw/` para auditoria. A presença local não substitui automaticamente o snapshot do Neon: a promoção para o painel ocorre somente depois da normalização e validação da primeira carga.

**Pasta de origem:** `https://drive.google.com/drive/folders/1e-ZFOdh5PpIOjX1xFU87uhIKHveL5EpU`

## Resumo das oito fontes

| Arquivo | ID público | Papel | Entrada em `BASE_COMERCIAL` |
|---|---|---|---|
| `Clientes Inativos.xlsx` | `1WYq7zq_E_i5BoC6xT28sTWmXRSqi5KTu` | Clientes sem venda recente, cidade, UF, vendedor e região | Não diretamente; fonte auxiliar de clientes inativos |
| `Env Estoque.xlsx` | `1z8kAysFuwOFcmvjuAH95mflVVIboO9AJ` | Estoque por material, depósito, aging, quantidade e valor | Não diretamente; fonte auxiliar de estoque/aging |
| `Estoque Disponivel.xlsx` | `1k4f2Yic4cSivwDm-nSKQtLzhGEiZHlUf` | Saldo disponível por família, produto e depósito | Não diretamente; fonte auxiliar de estoque disponível |
| `Gestão da Produção.xlsx` | — | Pedidos, canal, vendedor, região, cliente, cidade, peso e valor | Sim, quando a linha tem data, canal, vendedor e peso/valor |
| `Gestão de Cotações.xlsx` | `1WEDuVMqjjKAAxTckQLKLueTVjTq6qBUs` | Funil e conversão de cotações, pedidos e notas fiscais | Não diretamente; fonte auxiliar de cotações/funil |
| `MargemResumo_GABR_20261127_envio.xlsx` | — | Receita, volume, margem, meta e cortes por canal/região/vendedor | Sim, nas abas e linhas com cabeçalho tabular válido |
| `Meta Varejo - tonelada por dia .xlsx` | — | Metas, lançamentos, rankings e histórico mensal de varejo | Sim para linhas de lançamentos/metas compatíveis |
| `Resumo Comercial.csv` | — | Fechamento por vendedor, tipo, região, segmento, peso e valor | Sim |

O importador lê todas as oito extensões/arquivos elegíveis. As quatro fontes auxiliares também são copiadas integralmente para `IMPORTAÇÃO_RAW` e registradas no log; elas não são convertidas artificialmente em vendas quando não possuem os campos comerciais mínimos.

## Detalhamento auditado

### `Clientes Inativos.xlsx`

- Tamanho: 2.519.280 bytes
- ID: `1WYq7zq_E_i5BoC6xT28sTWmXRSqi5KTu`
- Aba: `Clientes Inativos`
- Linhas de dados: 23.424
- Colunas: `Cód. Cliente`, `Nome do Cliente`, `Data Criação PN`, `Cidade`, `Estado`, `Limite de Crédito`, `Celular`, `E-mail`, `Menor dias última venda`, `Faixa última compra`, `Vendedor`, `Código Região`
- Uso: cadastro e análise de reativação. Não contém volume/valor de venda por competência; portanto não alimenta vendas, margem ou ranking diretamente.

### `Env Estoque.xlsx`

- Tamanho: 158.134 bytes
- ID: `1z8kAysFuwOFcmvjuAH95mflVVIboO9AJ`
- Aba: `Env Estoque 2601`
- Linhas de dados: 1.488
- Colunas principais: `Dt. Base`, `Unidade`, `Cod. material`, `Familia`, `Desc. material`, `Depósito`, `Descrição - Deposito`, `Aging`, `Quantidade`, `Valor`, `Custo médio por kg`, `GRUPO`
- Uso: estoque enviado/aging por material e depósito; não é venda e não deve ser somado aos indicadores comerciais.

### `Estoque Disponivel.xlsx`

- Tamanho: 45.736 bytes
- ID: `1k4f2Yic4cSivwDm-nSKQtLzhGEiZHlUf`
- Aba: `Estoque Disponivel`
- Linhas de dados: 479
- Colunas: `Familia`, `SubGrupo`, `Codigo`, `Descricao`, `Laminação`, `Espessura`, `Estoque Disponivel (Kg)`, `Deposito`, `NomeDeposito`
- Uso: saldo disponível por produto; fonte de operação/abastecimento, não de vendas.

### `Gestão da Produção.xlsx`

- Tamanho: 18.642.317 bytes
- Aba: `Gestao da ProdV6`
- Linhas de dados: 59.789
- Colunas comerciais principais: `Data Entrada Pedido`, `Data Documento Pedido`, `Pedido`, `CanaL`, `Vendedor`, `Região`, `Cliente`, `Cidade`, `UF`, `Qtd Pedido`, `Peso`, `Total`, além de status, produto e datas de faturamento/entrega.
- Uso: principal fonte transacional de volume, valor, canal, vendedores e geografia. A métrica oficial precisa escolher consistentemente pedido, faturamento ou NF antes de promover o snapshot.

### `Gestão de Cotações.xlsx`

- Tamanho: 8.759.076 bytes
- ID: `1WEDuVMqjjKAAxTckQLKLueTVjTq6qBUs`
- Aba: `Gestao de Cotacao`
- Linhas de dados: 50.176
- Colunas iniciais: `DataCotacao`, `HoraAdicaoCotacao`, `NumeroCotacao`, `NumeroEsboco`, `ChaveEsboco`, `PedidoDestino`, `DataAdicaoPV`, `HoraAdicaoPV`, `TempoCotacaoAtePV`, `DataNF`, `HoraNF`, `NumeroNF`.
- Uso: quantidade de cotações, conversão para pedido/NF e tempo de atendimento. Não é somada às vendas; a linha não tem, no cabeçalho inicial, canal/vendedor/volume/valor comercial.

### `MargemResumo_GABR_20261127_envio.xlsx`

- Tamanho: 650.501 bytes
- Abas: `Por família`, `Planilha1`, `Resumo_Vare`, `Resumo_Atac`, `Por vendedor`, `Meta`
- Linhas auditadas: 273, 5, 66, 64, 1.024 e 390, respectivamente.
- Uso: margem de contribuição 1/2, receita, volume, metas e cortes de varejo/atacado. As abas possuem blocos de relatório; o importador preserva o bruto e só normaliza linhas que tenham campos mínimos reconhecíveis.

### `Meta Varejo - tonelada por dia .xlsx`

- Tamanho: 323.988 bytes
- Abas: `_GestaoProducao_Log`, `1_Lançamentos Diários`, `2_Totais`, `2_Ranking por Vendedor`, `3_Ranking por Região`, `4_Metas`, `5_Configurações`, `_Snapshots Acumulados`, `_Historico de Cargas`, `6_Consolidado 12M e Ano`, `7_Upload Resumo Comercial`, `7_Base Original (preservada)`, `Histórico Mensal`, `_Base Mensal Consolidada`, `8_Cadastro Vendedores`.
- Uso: metas, lançamentos varejo, cadastro de vendedores e histórico mensal de 12 meses. A aba `_Base Mensal Consolidada` é especialmente relevante para o histórico, e `4_Metas` para atingimento.

### `Resumo Comercial.csv`

- Tamanho: 4.487 bytes
- Linhas de dados: 54
- Colunas: `Vendedor`, `Tipo`, `Região`, `Segmento`, `Peso total`, `Valor total`
- Uso: fechamento comercial por vendedor/canal/região; não possui competência explícita, portanto a data-base da carga deve ser definida no processo operacional e registrada no log, nunca inventada no front-end.

## Regras de integridade

- `IMPORTAÇÃO_RAW` preserva arquivo, aba, linha e conteúdo original das oito fontes.
- `BASE_COMERCIAL` só recebe linhas com competência/data, canal, vendedor e volume ou valor.
- Clientes inativos, estoque e cotações permanecem como fontes auxiliares até haver abas/tabelas próprias no contrato do Neon.
- Nenhuma fonte auxiliar é transformada em venda por preenchimento de zeros ou datas fictícias.
- O snapshot do Neon e a TV permanecem em estado vazio quando não houver uma carga comercial validada.
