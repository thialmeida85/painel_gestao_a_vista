# Alimentação do painel comercial

## Fluxo recomendado

```text
Arquivos CSV/XLSX na pasta do Drive
        ↓
Google Sheets · aba IMPORTAÇÃO_RAW
        ↓ normalização e validação
Google Sheets · aba BASE_COMERCIAL
        ↓ sincronização periódica
Neon/PostgreSQL · snapshot comercial
        ↓
Painel TV Grupo ABR
```

A planilha operacional autorizada para este projeto é `Alimentação painel comercial` (`12h0nbn7HACJO1koLsS-Ch1dOTCc21w_7ZsLRU73eH8M`). Na auditoria, ela estava pública para leitura, vazia e com apenas `Página1`; portanto ainda não há dados reais nela para o painel consumir. A planilha anterior (`Regiões de atendimento - monitoramento de concorrencia`) é uma fonte auxiliar de regiões/cidades, não uma base de vendas.

Para iniciar, renomeie `Página1` para `BASE_COMERCIAL` e cole a primeira linha do arquivo `templates/BASE_COMERCIAL.csv`. Essa etapa já foi realizada na planilha compartilhada; ela contém o cabeçalho canônico, mas ainda não contém linhas comerciais.

## Abas da planilha do painel

| Aba | Finalidade |
|---|---|
| `CONFIG` | ID da pasta do Drive, data-base, unidade de peso e regras de importação. |
| `IMPORTAÇÃO_RAW` | Cópia das linhas extraídas dos arquivos, preservando arquivo, aba e linha de origem. |
| `BASE_COMERCIAL` | Uma linha por competência, canal, vendedor, região e cidade, já normalizada. É a única aba lida pelo painel. |
| `BASE_METAS` | Metas por competência, canal, vendedor e região. |
| `BASE_MARGENS` | Margem de Contribuição 1 e 2 em valor e percentual, com a fonte da margem. |
| `BASE_REGIÕES` | Região, cidade, população, consumo de aço per capita, potencial anual e vendas dos últimos 12 meses. |
| `ERROS_IMPORTAÇÃO` | Linhas rejeitadas, motivo, arquivo e número da linha para correção. |
| `LOG_IMPORTAÇÕES` | Data/hora, arquivos encontrados, linhas aceitas/rejeitadas e status. |

## Contrato canônico da BASE_COMERCIAL

Os campos abaixo devem ser mantidos com estes nomes. O importador aceita nomes equivalentes nos arquivos de origem, mas grava sempre o contrato canônico.

`competencia`, `data_venda`, `canal`, `tipo_vendedor`, `vendedor`, `regiao`, `cidade`, `uf`, `cliente`, `volume_kg`, `valor_brl`, `margin1_brl`, `margin2_brl`, `previous_year_value_brl`, `meta_kg`, `meta_brl`, `ticket_brl`, `populacao`, `consumo_aco_kg_capita`, `fonte_arquivo`, `fonte_aba`, `fonte_linha`, `importado_em`.

Campos obrigatórios para uma linha comercial: `competencia`, `canal`, `vendedor`, `volume_kg` ou `valor_brl`. Linhas sem competência, canal ou identificador de vendedor vão para `ERROS_IMPORTAÇÃO`; o importador não inventa zero.

## Como alimentar no dia a dia

1. Salve ou receba os arquivos comerciais na pasta do Drive configurada em `CONFIG`.
2. Rode o menu **Painel comercial → Importar arquivos da pasta** na planilha. O script reconhece **CSV, TXT, XLS, XLSX, XLSM, XLSB e ODS**, copia o conteúdo bruto, identifica a origem e normaliza os campos. Qualquer aba com **vendedor + volume/peso + valor/receita/faturamento** é aceita (cabeçalho em qualquer uma das 10 primeiras linhas; competência por coluna de mês/data, data da venda ou nome do arquivo, ex.: `relatorio-2026-11.xlsx`).
3. Confira `ERROS_IMPORTAÇÃO` (`cabecalho_nao_reconhecido`, `competencia_invalida`, `canal_nao_reconhecido`, `vendedor_ausente`, `volume_e_valor_ausentes`). Uma linha com coluna desconhecida, data inválida, valor monetário ilegível ou duplicidade não entra na base consolidada.
4. Confira `LOG_IMPORTAÇÕES` e `BASE_COMERCIAL`. O painel só promove uma carga quando o lote está válido.
5. O sincronizador do painel lê a aba publicada `BASE_COMERCIAL` e atualiza o snapshot no Neon no início do servidor e a cada 15 minutos. Nenhum número da interface é alterado manualmente.

A primeira carga pode ser feita manualmente para validar o mapeamento. Depois, o menu da planilha pode ser acionado por gatilho horário, por exemplo a cada 15 minutos. O modo TV continua apenas exibindo o último snapshot válido; se uma carga falhar, o último snapshot válido é preservado e a falha aparece no log.

## Mapeamento das fontes encontradas

| Fonte | Uso previsto |
|---|---|
| `Clientes Inativos.xlsx` | Clientes sem venda recente, cidade, UF, vendedor e região. É fonte auxiliar de reativação; não vira venda sem volume/valor e competência. |
| `Env Estoque.xlsx` | Estoque por material, depósito, aging, quantidade e valor. É fonte operacional de estoque; não entra na soma de vendas. |
| `Estoque Disponivel.xlsx` | Saldo disponível por família/produto/depósito. É fonte operacional de estoque; não entra na soma de vendas. |
| `Gestão da Produção.xlsx` | Pedidos, canal, vendedor, região, cidade, peso e valor. Deve ser definido se o indicador oficial usa pedido, faturamento ou nota fiscal; o importador preserva os três quando disponíveis. |
| `Gestão de Cotações.xlsx` | Funil de cotações, pedidos e notas fiscais, incluindo datas e tempo de conversão. Não é somada às vendas. |
| `Resumo Comercial.csv` | Fechamento por vendedor, tipo, região, segmento, peso e valor. |
| `MargemResumo_GABR_20261127_envio.xlsx` | Volume, receita líquida, meta, MCII/Margem de Contribuição e cortes por canal, região e vendedor. |
| `Meta Varejo - tonelada por dia.xlsx` | Metas, lançamentos diários, ranking varejo e histórico mensal de 12 meses. |
| `Regiões de atendimento - monitoramento de concorrencia` | Cadastro de regiões/cidades e base auxiliar de potencial; não é uma das oito planilhas comerciais da pasta e não é fonte de vendas. |

## Regras de cálculo no painel

- Volume é exibido em toneladas, convertido a partir de `volume_kg`.
- Valor total é a soma de `valor_brl` da métrica oficial escolhida para a carga; pedido, faturamento e nota fiscal não são misturados.
- Margem de Contribuição 1 e 2 vêm de `BASE_MARGENS`; quando uma delas não existir na fonte, a tela mostra `não informado`, nunca zero fabricado.
- A comparação anual só aparece quando houver o mesmo período do ano anterior na base.
- Atingimento de meta é `real / meta`. Meta ausente aparece como `sem meta cadastrada`.
- Market share municipal/regional é `vendas dos últimos 12 meses / potencial anual`. O potencial exige população e consumo per capita do aço com fonte registrada; sem esses campos, a região fica pendente em `ERROS_IMPORTAÇÃO`.

## Estado atual

Os oito arquivos reais públicos foram identificados e baixados para a auditoria local. O importador lê CSV/XLS/XLSX/XLSM, grava todas as linhas em `IMPORTAÇÃO_RAW` e tenta normalizar somente linhas compatíveis com o contrato comercial. Clientes inativos, estoque e cotações são preservados no bruto e rejeitados da `BASE_COMERCIAL` quando não possuem os campos mínimos, com motivo registrado em `ERROS_IMPORTAÇÃO`; isso evita transformar estoque ou funil em venda.

O snapshot demonstrativo ainda não deve ser considerado entrega final até que a primeira carga normalizada seja conferida e promovida ao Neon.
