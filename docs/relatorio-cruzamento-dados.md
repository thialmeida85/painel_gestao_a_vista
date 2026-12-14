# Relatório de cruzamento de dados — números da TV (Tela 1 e demais telas)

> **Objetivo:** explicar, de forma auditável, **como cada número exibido na TV é calculado** (quais campos da carga, em qual granularidade) e **onde estavam as incoerências** que geravam percentuais errados na primeira tela. Complementa `docs/mapa-de-dados.md` (fontes e alvo).
>
> **Data:** 2026-12-14 · **Código:** `server/commercialSync.ts` (`buildCommercialSnapshot`), `server/commercialDb.ts` (fatos), `client/src/pages/Home.tsx` (Tela 1) e demais telas.

---

## 1. Fluxo dos dados

```
Google Sheets · aba BASE_COMERCIAL                         (fonte oficial)
  → server lê via CSV público (gviz/tq?tqx=out:csv) a cada 15 min + no boot
  → buildCommercialSnapshot(rows) agrega em 1 CommercialSnapshot JSON
  → Neon: commercial_snapshots.payload (+ commercial_sellers/regions)
  → TV lê GET /api/commercial (poll 15s) → Home / Rankings / Histórico
Upload manual (Admin · /api/imports/upload)
  → parseSpreadsheetBuffer() → commercial_facts (upsert por dedup_key)
  → mergeFactsIntoRows(): venda de Produção/NF (sale) substitui a BASE
    (não soma duas vezes); margem/meta entram como linhas-âncora (vol/valor 0)
  → mesmo buildCommercialSnapshot()
Fallback: sem snapshot → createCommercialDemoSnapshot() (source "demo" × "neon")
```

**Granularidade da carga (`BASE_COMERCIAL`):** 1 linha por *vendedor × mês* (`competencia`) — **mas nada no contrato garante 1 linha por vendedor/mês**: o mesmo vendedor pode aparecer em N linhas no mesmo mês (por cidade/família/pedido, ou duplicado). É essa ambiguidade que gerava as incoerências da seção 4.

**Campos lidos** (`CommercialRow` = `Record<string,string>`): obrigatórios `competencia`, `canal`, `vendedor`, `volume_kg`, `valor_brl`; opcionais `regiao`, `tipo_vendedor`, `cidade`, `margin1_brl`, `margin2_brl`, `meta_kg`, `meta_brl`, `previous_year_value_brl`, `populacao`, `consumo_aco_kg_capita`. Conversões: `volume_kg/1000 → t`; `meta_kg/1000 → t`; `parseNumber()` remove pontos de milhar e troca vírgula por ponto (formato pt-BR `1.234,56` → `1234.56`).

**Chaves de agregação:**

| Chave | Uso |
|---|---|
| `canal` (`Varejo`/`Atacado`, case-insensitive; outros são ignorados) | summaries |
| `canal + vendedor.lowercase()` | sellers (YTD/MTD, MCII, metas) |
| `competencia` (`YYYY-MM`) | monthly + mês corrente = **maior competência presente** |
| `regiao` (+ `cidade` p/ potencial) | regions/market share |
| `canal + vendedor + competencia` | **meta e comparativo anual — 1 leitura por mês/vendedor (correção da §4.1)** |

---

## 2. Como cada número é calculado

### 2.1 Tela 1 — Visão executiva (`Home.tsx` + `summaries[]`)

| Exibido | Fórmula | Fonte / observação |
|---|---|---|
| Valor vendido (card) | `compactMoney(summary.value)` = Σ `valor_brl` do canal (todos os meses da carga) | **YTD acumulado**, não só o mês corrente |
| Volume (t) | `number(summary.volume)` = Σ `volume_kg/1000` | YTD em toneladas |
| Margem 1 / Margem 2 (%) | `Σ margin{1,2}_brl / Σ valor × 100` ou `null` → "não informado" | Só se `hasMargin` (alguma linha com margem > 0) |
| Preço médio (R$/t) | `value / volume` (volume em t) | — |
| Ticket médio | `value / count`, `count` = **nº de linhas válidas** do canal | ⚠️ **Não é ticket real** (sem nº de pedidos) — ver §4.4 |
| Meta do período (%) | `value(YTD) / Σ metas mensais distintas × 100`, **prioridade `meta_brl` sobre `meta_kg`** (`value/targetValue`, senão `volume/targetVolume`); `null` sem nenhuma meta | Soma das metas de **todos os meses** presentes; ver §4.2 |
| `vs ano anterior` (card) | `(value/Σ previous_year_value_brl − 1) × 100` ou `null` | Ver §4.1/§4.3 |
| Consolidado (topo) | Σ `value` e Σ `volume` dos 2 canais + `snapshot.period` (mês/ano da **maior** competência) | — |
| Comparação anual (topo + painel) | `priorValue` reconstruído por inversão: Σ `value/(1+previousYear%/100)` (ignora canal com `previousYear ≤ −100` ou `null`), usa **só os canais com YoY**; `annualDelta = (total/priorValue − 1) × 100` | ⚠️ Denominador parcial — ver §4.3 |
| Meta global (%) | Média dos `targetPercent` dos canais **ponderada pelo `value`**, só canais com meta; senão `null` | ≠ Σvalor/Σmeta quando um canal não tem meta |

### 2.2 Telas 2 — Rankings (`Ranking*`)

- **Filtro:** interno = `Atacado + Interno`; varejo = `Varejo`; representantes = `Atacado + Representante`. **Ordenação por `value` YTD desc**, paginação de 8/página via `:page` na URL.
- **Vol./Faturamento ano** = YTD (`ytdVolume/ytdValue`); **Vol./Faturamento mês** = MTD (só linhas da maior competência); preço médio = YTD `value/volume`.
- **MCII** = `Σ margin2_brl / Σ valor × 100` (YTD); `—` se sem margem.
- **% meta ano** = `valueYTD / Σ metas mensais × 100` (prioridade BRL); **% meta mês** = `valueMTD / meta do mês corrente × 100` (o mês corrente é atribuído pela **maior competência**, tanto na meta do vendedor quanto no MTD). `—` sem meta.

### 2.3 Tela 3 — Histórico (`monthly[]`)

Por competência: `value` = Σ valor, `previousYear` = Σ comparativo (R$, ou `null` sem dado — **não é %**, é valor absoluto em R$, diferente dos cards), `margin1/margin2` = Σ margem/Σ valor × 100, `averagePrice` = value/volume, `ticket` = value/count linhas. Colunas = valor; linhas = indicadores com **escala própria por indicador** (não comparáveis entre si — nota na própria tela).

### 2.4 Market share (`regions[]`)

`potential` por região = Σ sobre cidades distintas de `populacao × consumo_aco_kg_capita` (kg/ano); `sales` = Σ valor das linhas com população/consumo (> 0); `share = sales/potential × 100`. A tela multiplica ambos por **1000** ao exibir (unidade). Sem `populacao`/`consumo` na carga → sem dados (estado vazio).

---

## 3. Exemplo numérico trabalhado (antes × depois do fix)

Vendedor com **2 linhas no mesmo mês** (`2026-02`, Atacado), cada uma: `volume_kg=1.000`, `valor_brl=4.000`, `margin2_brl=400`, `meta_kg=2.000`, `meta_brl=8.000`, `previous_year_value_brl=10.000`:

| Indicador | Antes (por linha) | Depois (1× por mês/vendedor) | Correto |
|---|---|---|---|
| Volume/valor mês | 2 t / R$ 8.000 | 2 t / R$ 8.000 | soma linhas ✓ |
| % meta mês | 8.000 / 16.000 = **50%** | 8.000 / 8.000 = **100%** | 100% |
| % meta ano | 8.000 / 16.000 = **50%** | **100%** | 100% |
| YoY (ano anterior) | 8.000/20.000 −1 = **−60%** | 8.000/10.000 −1 = **−20%** | −20% |

Teste automatizado: `itens("meta e ano anterior entram uma única vez por mês/vendedor...")` em `server/commercialSync.test.ts` cobre esse cenário (canal e vendedor).

---

## 4. Incoerências encontradas

### 4.1 🔴 Meta e comparativo anual somados por linha — **CORRIGIDO**
`meta_kg`, `meta_brl` e `previous_year_value_brl` são valores de **nível mês/vendedor**. Antes, cada linha repetida do vendedor no mês somava a meta/comparativo de novo (ex.: 10 linhas → meta ×10) → **% da meta artificialmente baixa e YoY distorcido** em todos os cards da Tela 1 e nas colunas dos rankings.
**Fix:** `levelSeen` com chave `canal|vendedor|competencia` — na 2ª+ linha do mês, meta/ano-anterior entram como 0 (canal, vendedor e mensal usam a mesma variável). Margens (`margin*_brl`) **continuam por linha** (são R$ por venda). Cobertura: teste novo + comportamento anterior preservado nos outros 3 testes.

### 4.2 🟡 "% da meta" do canal é **acumulado do ano**, não do mês
`targetPercent` do canal = `valueYTD / Σ metas mensais`. Com carga de 12 meses, o card "Meta do período" mostra o **% do ano**, enquanto nos rankings a coluna "% meta mês" é do mês corrente — os dois "% meta" da mesma tela medem coisas diferentes (rótulo é genérico). Não é bug aritmético, mas induz leitura errada.
**Recomendação:** rotular "Meta do ano" no card ou exibir o % do mês corrente (MTD/meta do mês) — decisão de produto; não alterado neste ciclo.

### 4.3 🟠 Comparação anual global usa denominador parcial
`Home.tsx:23-24` reconstrói `priorValue` só dos canais com `previousYear` válido e compara com o `total` **dos dois canais**. Se só o Atacado tiver comparativo, o delta mistura bases diferentes (numerador maior) e sai inflado. Idem `meta global` (média ponderada só dos canais com meta).
**Recomendação:** comparar apenas dentro do universo com dado (total×priorValue dos mesmos canais) ou exibir "—" quando faltar comparativo em algum canal. Não alterado neste ciclo (mudaria semântica do KPI sem confirmação).

### 4.4 🟠 Ticket médio = valor / nº de linhas
`ticket = value/count` conta **linhas da carga**, não pedidos. Se a aba tiver 1 linha por vendedor/mês, o "ticket" é receita por linha — número sem significado comercial, mas exibido como R$ na Tela 1 e no histórico.
**Recomendação:** remover o card ou renomear ("valor por linha"); ticket real exige `pedido`/`cliente` por linha (ver mapa de dados §4).

### 4.5 🟡 Prioridade `meta_brl` sobre `meta_kg` pode mascarar falta de dado
Se existir `meta_brl` em qualquer vendedor/mês, o % usa valor para tudo (inclusive volume-only). Sellers usam a mesma prioridade por vendedor (`yearTarget%` BRL, senão kg; mês idem).
**Recomendação:** confirmar com o negócio qual meta é a oficial (kg×PVL ou R$ de receita) e manter uma só fonte na carga.

### 4.6 🟡 Margem pode estourar com linhas-âncora sobrepostas
Fatos `margin` via upload entram como linhas com `volume/valor=0` e somam em `Σ margin` sobre o valor das vendas `sale`. Se a Produção trouxer margem própria **e** houver fato `margin` do mesmo vendedor/mês, a margem conta 2×. Sem margem em nenhuma fonte → `null` (correto, não inventa zero).
**Recomendação:** garantir fonte única de margem por vendedor/mês na carga (Produção **ou** MargemResumo).

### 4.7 🟢 Market share e potencial dependem de campos opcionais
`populacao`, `consumo_aco_kg_capita` e `cidade` por linha; se a carga não os trouxer, a Tela 3B fica em estado vazio (by design). Potencial soma **cidades distintas** por região (mapa), então duplicidade de cidade não infla.

### 4.8 🔵 Sem itens duplicados no snapshot
Cada sync cria **novo** snapshot vigente (`is_current`) sem apagar os antigos — comportamento esperado; `GET /api/commercial` lê apenas o vigente.

---

## 5. O que continua dependendo da carga (não é bug de código)

1. **Granularidade real da `BASE_COMERCIAL`** — se ela tiver 1 linha por vendedor/mês, o fix da §4.1 é inócuo; se tiver N linhas, agora está correto. Vale confirmar no Apps Script que gera a aba.
2. **YoY** só existe se `previous_year_value_brl` vier preenchido **por vendedor/mês** com o valor do mesmo período do ano anterior.
3. **Metas**: preencher `meta_kg` **ou** `meta_brl` (uma fonte só) por vendedor/mês.
4. **Margens em R$** (`margin1_brl`/`margin2_brl`) por linha de venda, ou via upload `margin` — uma fonte só.
5. **Market share**: `populacao` + `consumo_aco_kg_capita` + `cidade`.
6. **Ticket real**: exige `pedido` e `cliente` por linha.

## 6. Arquivos tocados neste ciclo

- `server/commercialSync.ts` — correção §4.1 (`levelSeen`/`levelKey` + comentários de seção).
- `server/commercialSync.test.ts` — teste de regressão do cenário "2 linhas no mês".
- `client/src/index.css` — bloco **TV LEGIBILITY 2×** (linhas 429+, escopo `.tv-stage-scale`): fontes ~2× (rótulos de 8–9px até ~3×) com espaçamentos compactados para caber nos 1080px do palco; Admin fora do palco intacto.
- Este relatório: `docs/relatorio-cruzamento-dados.md`.

> **Limite desta auditoria:** não foi possível baixar a `BASE_COMERCIAL` real neste ambiente (CSV > 5 MB — a leitura é feita pelo servidor em runtime via rede). As §4–§5 foram validadas contra o código e os testes; confirme a granularidade da aba conforme §5.1.

