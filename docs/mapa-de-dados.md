# Mapa de origem dos dados — Painel Comercial TV

> Objetivo: deixar claro **de onde cada número vem (hoje)** e **de onde deveria vir (alvo)**.
> Fontes analisadas: `planilhas de exemplo/` (8 arquivos) + fluxo atual do código.

## 1. Fluxo atual (como os dados chegam hoje)

```
Arquivos na pasta do Drive
  → Importador Google Apps Script cria a aba BASE_COMERCIAL (contrato canônico)
  → Servidor lê BASE_COMERCIAL via CSV público do Google Sheets (a cada 15 min + POST /api/commercial/sync)
  → commercialSync.ts agrega tudo em 1 snapshot JSON
  → Neon (commercial_snapshots.payload + commercial_sellers + commercial_regions)
  → TV lê GET /api/commercial (poll 15s)
```

**Contrato `BASE_COMERCIAL`** (`server/commercialSync.ts`):
- Obrigatórios: `competencia`, `canal`, `vendedor`, `volume_kg`, `valor_brl`
- Opcionais já lidos: `regiao`, `tipo_vendedor`, `previous_year_value_brl`, `margin1_brl`, `margin2_brl`, `meta_brl`, `meta_kg`, `populacao`, `consumo_aco_kg_capita`, `cidade`

**Limitações do agregador atual:**
- Só existe **1 período no snapshot** (o da última carga). Não guarda série histórica limpa por competência para YoY real nem ritmo diário.
- `ticket` é calculado como `valor / nº de linhas` — **não é ticket real** (sem nº de pedidos/clientes).
- `previousYear` só funciona se a planilha trouxer `previous_year_value_brl` por linha.
- Market share depende de `populacao` + `consumo_aco_kg_capita` + `cidade` por linha (hoje a fonte real disso não está nas planilhas de exemplo).

## 2. Arquivos de exemplo — o que cada um contém

### A. `Resumo Comercial.csv` (canônico do varejo/atacado)
Colunas: `Vendedor; Tipo; Região; Segmento; Peso total; Valor total`
- `Tipo`: ATACADO / VAREJO · `Segmento`: INTERNO, REPRESENTANTE, SUPERVISOR, CORPORATIVO, ESPECIALISTA, EXTERNO
- É a **melhor fonte para ranking por vendedor** (peso kg + valor R$, por segmento/região).
- ⚠️ Tem outlier evidente: `ATF - LARISSA TERRA` com `8.619.856 kg / R$ 55.967.300` e `ATF - JULIO MELO` com `6.083.667 kg` — valores que destoam muito dos demais (provável erro de carga ou unidade). **Precisa de regra de validação/alerta antes de ir para a TV.**

### B. `Meta Varejo - tonelada por dia.xlsx` — **a planilha de gestão do varejo** (15 abas)
| Aba | Conteúdo | Uso no painel |
|---|---|---|
| `1_Lançamentos Diários` | Data, Vendedor (nome curto), Peso dia (kg), Faturamento (R$), Região automática | **Ritmo diário / acumulado do mês** |
| `2_Ranking por Vendedor` | % meta mensal, vendas dia, acumulado, status ritmo | Ranking varejo por **% da meta** |
| `3_Ranking por Região` | % meta por região, vendas dia, meta acumulada, ritmo | Ranking de equipes/regiões |
| `4_Metas` | Mês, Região, Líder, Segmento, Vendedor, Meta mensal kg, dias úteis, meta diária | **Metas por vendedor** |
| `5_Configurações` | Data referência, mês referência, dias úteis, feriados | Calendário comercial |
| `6_Consolidado 12M e Ano` | Ano atual kg, 12M fechados kg, histórico mensal | **Histórico 12 meses** |
| `Histórico Mensal` / `_Base Mensal Consolidada` | Competência, Vendedor, Região, Peso kg, Faturamento | Série mensal por vendedor |
| `7_Upload Resumo Comercial` | Mesmo layout do CSV (carga manual) | Entrada |
| `8_Cadastro Vendedores` | Competência, Vendedor, Região, **Nomes no relatório (separe por \|)** | **De/para nome curto ↔ nome completo** (resolve “LEIZ” vs “VARE - LEIZ TORSO”) |
| `_GestaoProducao_Log`, `_Historico de Cargas`, `_Snapshots Acumulados` | Log de cargas | Auditoria |

### C. `Gestão da Produção.xlsx` (ERP — 60.007 linhas, 59 colunas)
Linha granular por **item do pedido**: Pedido, Canal, Vendedor, Região/Unidade, Cliente, Cidade/UF, Família, Peso, Preço após desconto, Total, Forma/Condição de pagamento, OP/Produção, Picking, NF, Romaneio, Frete.
- É a **fonte mais rica** para: ticket real (por pedido/cliente), preço médio por família, mix, prazo de entrega, produção não atendida, frete.
- ⚠️ Pesada (60 mil linhas). **Não deve ir inteira para a aba BASE** — deve ser agregada na importação.

### D. `Gestão de Cotações.xlsx` (ERP — 50.177 linhas)
Data/Hora cotação, Nº cotação, Pedido destino (PV), Tempo cotação→PV, Data NF, Status (Perdida/Ganhada/Faturada), Vendedor, Cliente, Família, Peso, Preço kg, Total, Estoque PA.
- Base para **funil comercial**: taxa de conversão cotação→pedido, tempo médio, valor em aberto/perdido.

### E. `MargemResumo_GABR_20261127_envio.xlsx` (6 abas) — **margem e metas**
| Aba | Conteúdo |
|---|---|
| `Por família` | Volume Real/Meta/Var/% (mês + acumulado 74 dias), MCII Reposição %, MCII Estoque %, Receita líquida Real/Meta, MCII R$ |
| `Resumo_Vare` | Volume, MCII Repo/Estoque %, RL por **região do varejo** |
| `Resumo_Atac` | Idem por **região do atacado** |
| `Por vendedor` | Idem por **vendedor × família** (1069 linhas) |
| `Meta` | Meta por vendedor×família: Volume, PVL (preço/linha), Rec. Líq., MCII, MCII %, MCII/un + grade diária |
| `Planilha1` | Contadores: vendido em estoque/trânsito/volume de compra, estoque livre |
- Conceitos: **MCII** = margem de contribuição II (Reposição e Estoque), **RL** = receita líquida, **PVL** = preço de venda líquido/kg.

### F. `Meta Distribuição por Vendedor - dez-26.xlsx`
Distribuição de meta em kg por vendedor (Atacado total 2.232.000 kg · Varejo 1.176.000 kg), por região. **Fonte simples de meta mensal por vendedor** (substituível pela aba `Meta` do MargemResumo).

### G. `Env Estoque.xlsx` (1.489 linhas) e `Estoque Disponivel.xlsx` (480 linhas)
- `Env Estoque`: Dt. Base, Unidade, Cod. material, Família, Descrição, Depósito, Agente, Quantidade, Valor, Custo médio/kg, Grupo, Tipo, **Mercado (Varejo/Atacado)**.
- `Estoque Disponível`: Família, SubGrupo, Código, Descrição, Laminação, Espessura, **Estoque Disponível (Kg)**, Depósito.
- Base para **cobertura de estoque** (estoque ÷ giro/venda) e itens críticos/zerados.

### H. `Clientes Inativos.xlsx` (2.405 clientes)
Código, Nome, Data criação PN, Cidade/UF, Limite crédito, Celular, E-mail, **Menor dias última venda, Faixa última compra, Vendedor, Código região, Região, Segmento, Tipo de vendedor**.
- Base para **base inativa / reativação**: clientes sem venda há X dias por vendedor/região (decisão comercial direta).

## 3. Chaves de cruzamento (para juntar as fontes)

| Chave | Onde aparece | Observação |
|---|---|---|
| **Vendedor (código)** `ATF/ATR/VARE/VCORP/VARC/CMP/SUP - NOME` | Resumo, Produção, Cotações, MargemResumo, Metas | Prefixo define canal/segmento. Usar código como chave, nome como exibição. |
| **Vendedor (nome curto)** `LEIZ, HELOÁ, JULIO MELO…` | Meta Varejo (Lançamentos, Metas, Histórico) | Resolver via `8_Cadastro Vendedores` (de/para com `\|`). |
| **Região** | Todas | Cuidado com variações: `SP - CAPITAL` vs `Regional SP`; `MICRO-REGIÃO/MICRO`; `BRAG. PTA.` vs `BRAGANÇA PAULISTA`; `POÇOS` vs `POCOS CALDAS`. **Normalizar em catálogo único.** |
| **Competência (mês)** | BASE, Histórico Mensal, MargemResumo `2026-11` | Chave temporal para YoY e 12M. |
| **Família/Grupo** | Produção, Cotações, MargemResumo, Estoque | Grupo ABR: Aços Longos, Chapa, Chapa Slitada, Laminado, Perfil Estrutural, Rolo Rebaixado, Acessórios, Tubo/Metalon… |
| **Cliente (código)** `C021935` | Cotações, Inativos, Produção (nome) | Chave para inativos/ticket. |
| **Pedido / Cotação / NF** | Produção, Cotações | Chave para funil e ticket real. |

## 4. O que falta na BASE_COMERCIAL hoje (para decidir)

Para exibir as métricas abaixo, a carga precisa passar a trazer (ou o sync precisa agregar de outras abas):
1. `data` (dia da venda) — para ritmo diário e acumulado vs meta do mês.
2. `pedido` + `cliente` — para ticket real e nº de clientes ativos.
3. `familia` — para mix e preço médio por família.
4. `meta_kg`/`meta_brl` **por vendedor e por família** (já existe suporte parcial; usar aba `Meta`).
5. `mc1_pct`/`mc2_pct` (MCII Reposição/Estoque) e `receita_liquida_brl` — margem real (hoje `margin1_brl/margin2_brl` em R$ são tentativas).
6. `estoque_kg` por família/mercado — cobertura.
7. `ultima_venda_data` por cliente — inativos.
8. Catálogo de **região normalizada** + de/para de vendedores.

## 5. Indicadores sugeridos para a TV (por tela)

### Tela 1 — Visão executiva (decisão rápida)
- **Meta do mês (kg e R$/RL)**: realizado × meta, falta para meta, ritmo (% esperado hoje pelos dias úteis vs % realizado).
- **Margem**: MCII Reposição % e MCII Estoque % (varejo × atacado) vs meta da família/região.
- **Crescimento**: YoY do mês e acumulado 12M (kg/R$).
- **Funil**: cotações abertas, perdidas, convertidas; tempo médio cotação→pedido.
- **Estoque**: cobertura (meses) por mercado; itens zerados.
- **Base**: clientes inativos > 90 dias (total e por região).

### Tela 2 — Força de vendas (rankings paginados)
- Ranking por **% da meta** (não só por valor) + volume, valor, preço médio R$/kg, margem %.
- Ritmo: vendas hoje, acumulado, meta diária, status (acima/abaixo do ritmo).
- Separar: Atacado interno · Atacado representantes · Varejo (por região/líder).

### Tela 3 — Histórico 12 meses
- Colunas: kg e R$ por mês (atual × mesmo mês ano anterior).
- Linhas: MCII %, preço médio R$/kg, ticket real (R$ por pedido), cobertura de estoque.
- Marca mês atual (em andamento) vs fechados.

### Tela 4 — Território / market share (quando houver população/consumo)
- Share por região normalizada + potencial aberto (R$/kg).
- Cruzar com **clientes inativos por região** (oportunidade de reativação).

## 6. Próximo passo sugerido (quando você definir a exposição)
1. Fechar o **catálogo normalizado** (regiões + vendedores de/para) na aba `8_Cadastro`/BASE.
2. Decidir se a TV lê **uma aba única agregada** (`BASE_COMERCIAL` estendida) ou **abas separadas por fonte** (vendas, metas, margem, estoque, inativos) — recomendo separadas por fonte, cada uma com seu `competencia`.
3. Agregação no importador (não na TV): ticket por pedido, ritmo diário, YoY, MCII %.
4. Regra de sanidade: alerta/bloqueio para outliers (ex.: volume 100× a mediana do vendedor).

