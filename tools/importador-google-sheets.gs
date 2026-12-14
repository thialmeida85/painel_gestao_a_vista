/**
 * Importador do Painel Comercial Grupo ABR.
 *
 * Fluxo recomendado:
 * 1. Execute prepararEstrutura() uma vez.
 * 2. Em CONFIG!B2 coloque o ID da pasta operacional do Drive.
 * 3. No Apps Script, habilite o serviço avançado Google Drive API.
 * 4. Execute iniciarImportacao() para criar a fila.
 * 5. Execute importarProximoLote() repetidamente até a fila terminar.
 *
 * O menu também oferece esses comandos. Cada execução processa um arquivo
 * por vez e grava o progresso em CONFIG/PropertiesService, evitando o limite
 * de tempo do Apps Script. A BASE_COMERCIAL não é apagada durante a carga.
 */

const ABAS = {
  config: 'CONFIG',
  raw: 'IMPORTAÇÃO_RAW',
  base: 'BASE_COMERCIAL',
  erros: 'ERROS_IMPORTAÇÃO',
  log: 'LOG_IMPORTAÇÕES'
};

const PROPRIEDADES = {
  fila: 'PAINEL_FILA_ARQUIVOS',
  indice: 'PAINEL_INDICE_FILA',
  execucao: 'PAINEL_ID_EXECUCAO'
};

const HANDLER_GATILHO = 'executarLoteAgendado';

const CABECALHO_BASE = [
  'competencia', 'data_venda', 'canal', 'tipo_vendedor', 'vendedor',
  'regiao', 'cidade', 'uf', 'cliente', 'volume_kg', 'valor_brl',
  'margin1_brl', 'margin2_brl', 'previous_year_value_brl', 'meta_kg', 'meta_brl',
  'ticket_brl', 'populacao', 'consumo_aco_kg_capita', 'fonte_arquivo', 'fonte_aba',
  'fonte_linha', 'importado_em'
];

const CABECALHO_RAW = ['fonte_arquivo', 'fonte_aba', 'fonte_linha', 'dados_origem'];
const CABECALHO_ERROS = ['arquivo', 'aba', 'linha', 'motivo'];
const CABECALHO_LOG = ['data_hora', 'arquivo', 'status', 'linhas_aceitas', 'linhas_rejeitadas', 'detalhes', 'id_execucao'];
const ARQUIVO_INVALIDO_KB = 8;

// Aliases genericos (espelhar em server/spreadsheetImport.ts e
// client/src/lib/spreadsheetPreview.ts). "Ler tudo" = qualquer aba com
// vendedor + volume/peso + valor/receita/faturamento, em qualquer linha
// de cabecalho ate a 10a.
const VENDEDOR_ALIASES = ['vendedor', 'representante', 'consultor', 'colaborador', 'nome do vendedor'];
const VOLUME_ALIASES = ['volume kg', 'peso total', 'peso', 'volume', 'kg', 'quantidade kg', 'peso liquido', 'peso bruto', 'estoque disponivel kg', 'estoque disponivel'];
const VALOR_ALIASES = ['valor brl', 'valor total', 'valor', 'receita liquida', 'receita', 'faturamento', 'valor venda', 'total venda', 'receita liquida real', 'rl real'];
const CANAL_ALIASES = ['canal', 'mercado', 'canal de venda', 'tipo'];
const COMPETENCIA_ALIASES = ['competencia', 'mes', 'mes referencia', 'periodo', 'data base', 'referencia'];
const DATA_ALIASES = ['data venda', 'data documento pedido', 'data nf', 'data nota fiscal', 'data cotacao', 'datacotacao', 'data emissao', 'emissao'];

function onOpen() {
  instalarMenu();
}

function instalarMenu() {
  SpreadsheetApp.getUi().createMenu('Painel comercial')
    .addItem('Preparar estrutura', 'prepararEstrutura')
    .addItem('Abrir painel de importação', 'abrirPainelImportacao')
    .addItem('Iniciar nova importação', 'iniciarImportacao')
    .addItem('Importar próximo lote', 'importarProximoLote')
    .addItem('Importar até concluir', 'importarAteConcluir')
    .addItem('Ativar atualização automática (15 min)', 'configurarAtualizacaoAutomatica')
    .addItem('Desativar atualização automática', 'desativarAtualizacaoAutomatica')
    .addItem('Validar base consolidada', 'validarBase')
    .addItem('Limpar fila/progresso', 'limparProgresso')
    .addToUi();
}

/** Cria abas e cabeçalhos sem apagar dados existentes. */
function prepararEstrutura() {
  prepararEstrutura_(true);
}

function prepararEstrutura_(mostrarAlerta) {
  const ss = SpreadsheetApp.getActive();
  const abas = prepararAbas_(ss);
  garantirCabecalho_(abas.config, ['parametro', 'valor']);
  garantirCabecalho_(abas.raw, CABECALHO_RAW);
  garantirCabecalho_(abas.base, CABECALHO_BASE);
  garantirCabecalho_(abas.erros, CABECALHO_ERROS);
  garantirCabecalho_(abas.log, CABECALHO_LOG);

  if (!abas.config.getRange('A2').getDisplayValue()) {
    abas.config.getRange('A2:B5').setValues([
      ['ID da pasta do Drive', ''],
      ['Tamanho mínimo de arquivo KB', ARQUIVO_INVALIDO_KB],
      ['Status da fila', 'Não iniciada'],
      ['Última atualização', '']
    ]);
  }
  abas.config.autoResizeColumns(1, 2);
  formatarPlanilha_(ss);
  if (mostrarAlerta) SpreadsheetApp.getUi().alert('Estrutura pronta. Informe o ID da pasta em CONFIG!B2 e inicie a importação.');
}

function abrirPainelImportacao() {
  const html = HtmlService.createHtmlOutputFromFile('importador-painel')
    .setTitle('Importador do painel comercial');
  SpreadsheetApp.getUi().showSidebar(html);
}

function obterStatusImportacao() {
  const props = PropertiesService.getDocumentProperties();
  const fila = lerFila_();
  const indice = Number(props.getProperty(PROPRIEDADES.indice) || 0);
  const atual = fila[indice] || null;
  const logs = SpreadsheetApp.getActive().getSheetByName(ABAS.log);
  const ultimos = logs && logs.getLastRow() > 1
    ? logs.getRange(Math.max(2, logs.getLastRow() - 4), 1, Math.min(5, logs.getLastRow() - 1), 7).getDisplayValues().reverse()
    : [];
  return {
    total: fila.length,
    indice,
    concluido: fila.length > 0 && indice >= fila.length,
    atual,
    fila: fila.map((item, i) => ({ nome: item.nome, tamanho: item.tamanho, ordem: i + 1, status: i < indice ? 'concluído' : i === indice ? 'próximo' : 'pendente' })),
    ultimos
  };
}

function enviarArquivosPeloPainel(arquivos) {
  if (!Array.isArray(arquivos) || !arquivos.length) throw new Error('Selecione pelo menos um arquivo.');
  const ss = SpreadsheetApp.getActive();
  const config = prepararAbas_(ss).config;
  const pastaId = config.getRange('B2').getDisplayValue().trim();
  if (!pastaId) throw new Error('Preencha CONFIG!B2 antes de enviar arquivos.');
  const pasta = DriveApp.getFolderById(pastaId);
  const enviados = [];
  arquivos.forEach(item => {
    if (!/\.(csv|txt|xlsx?|xlsm|xlsb|ods)$/i.test(item.nome || '')) throw new Error(`Formato não aceito: ${item.nome}`);
    const bytes = Utilities.base64Decode(String(item.dados || ''));
    if (bytes.length > 25 * 1024 * 1024) throw new Error(`${item.nome} excede o limite de 25 MB do upload pelo painel. Coloque esse arquivo diretamente no Drive.`);
    const existentes = pasta.getFilesByName(item.nome);
    let duplicado = false;
    while (existentes.hasNext()) {
      if (existentes.next().getSize() === bytes.length) { duplicado = true; break; }
    }
    if (!duplicado) {
      pasta.createFile(Utilities.newBlob(bytes, item.mimeType || MimeType.PLAIN_TEXT, item.nome));
      enviados.push(item.nome);
    }
  });
  return { enviados, quantidade: enviados.length };
}

function prepararEIniciarPeloPainel() {
  prepararEstrutura_(false);
  iniciarImportacaoSemAlerta_();
  return obterStatusImportacao();
}

function executarProximoPeloPainel() {
  importarProximoLote_(false);
  return obterStatusImportacao();
}

/** Cria a fila de arquivos elegíveis; não importa dados ainda. */
function iniciarImportacao() {
  iniciarImportacaoSemAlerta_();
  SpreadsheetApp.getUi().alert(`Fila criada. Consulte o painel para importar os arquivos em ordem.`);
}

function iniciarImportacaoSemAlerta_() {
  const ss = SpreadsheetApp.getActive();
  const abas = prepararAbas_(ss);
  garantirCabecalho_(abas.config, ['parametro', 'valor']);
  const pastaId = abas.config.getRange('B2').getDisplayValue().trim();
  if (!pastaId) throw new Error('Preencha CONFIG!B2 com o ID da pasta do Drive.');

  const pasta = DriveApp.getFolderById(pastaId);
  const arquivos = pasta.getFiles();
  const fila = [];
  while (arquivos.hasNext()) {
    const arquivo = arquivos.next();
    const nome = arquivo.getName();
    if (!/\.(csv|txt|xlsx?|xlsm|xlsb|ods)$/i.test(nome)) continue;
    fila.push({
      id: arquivo.getId(),
      nome,
      tamanho: arquivo.getSize(),
      atualizado: arquivo.getLastUpdated().toISOString()
    });
  }
  fila.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const props = PropertiesService.getDocumentProperties();
  const idExecucao = Utilities.getUuid();
  props.setProperties({
    [PROPRIEDADES.fila]: JSON.stringify(fila),
    [PROPRIEDADES.indice]: '0',
    [PROPRIEDADES.execucao]: idExecucao
  });
  atualizarStatus_(abas.config, `Fila criada: ${fila.length} arquivo(s)`, idExecucao);
  registrarLog_(ss.getSheetByName(ABAS.log), ['INÍCIO', '', 0, 0, `Fila com ${fila.length} arquivo(s)`, idExecucao]);

  return fila.length;
}

/** Compatibilidade com o nome anterior do menu/script. */
function importarPastaDrive() {
  iniciarImportacao();
}

/** Processa exatamente um arquivo da fila e salva o resultado incrementalmente. */
function importarProximoLote() {
  importarProximoLote_(true);
}

function importarProximoLote_(mostrarAlerta) {
  const ss = SpreadsheetApp.getActive();
  const abas = prepararAbas_(ss);
  const props = PropertiesService.getDocumentProperties();
  const fila = lerFila_();
  let indice = Number(props.getProperty(PROPRIEDADES.indice) || 0);
  const idExecucao = props.getProperty(PROPRIEDADES.execucao) || Utilities.getUuid();

  if (!fila.length) {
    throw new Error('A fila está vazia. Execute “Iniciar nova importação” primeiro.');
  }
  if (indice >= fila.length) {
    atualizarStatus_(abas.config, `Concluída: ${fila.length} arquivo(s)`, idExecucao);
    if (mostrarAlerta) SpreadsheetApp.getUi().alert('A fila já foi concluída.');
    return;
  }

  const item = fila[indice];
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(1500)) throw new Error('Já existe uma importação em andamento. Aguarde a conclusão do lote atual.');
  let aceitas = 0;
  let rejeitadas = 0;
  let detalhe = '';
  const inicio = new Date();

  try {
    const arquivo = DriveApp.getFileById(item.id);
    if (arquivo.getSize() < ARQUIVO_INVALIDO_KB * 1024) {
      detalhe = `Arquivo ignorado: tamanho menor que ${ARQUIVO_INVALIDO_KB} KB; valide a origem.`;
      registrarLog_(abas.log, [arquivo.getName(), 'IGNORADO', 0, 0, detalhe, idExecucao]);
    } else {
      const tabelas = lerArquivo_(arquivo);
      tabelas.forEach(tabela => {
        const resultado = processarTabela_(abas, tabela, arquivo.getName(), idExecucao, inicio);
        aceitas += resultado.aceitas;
        rejeitadas += resultado.rejeitadas;
      });
      detalhe = `${tabelas.length} aba(s) processada(s)`;
      registrarLog_(abas.log, [arquivo.getName(), 'SUCESSO', aceitas, rejeitadas, detalhe, idExecucao]);
    }
  } catch (erro) {
    detalhe = String(erro && erro.message ? erro.message : erro);
    registrarLog_(abas.log, [item.nome, 'ERRO', aceitas, rejeitadas, detalhe, idExecucao]);
  } finally {
    try {
      indice += 1;
      props.setProperty(PROPRIEDADES.indice, String(indice));
      atualizarStatus_(abas.config, `${indice}/${fila.length} arquivo(s) processado(s)`, idExecucao);
    } finally {
      lock.releaseLock();
    }
  }

  const restante = fila.length - indice;
  if (mostrarAlerta) SpreadsheetApp.getUi().alert(`Lote concluído: ${item.nome}\nAceitas: ${aceitas}\nRejeitadas: ${rejeitadas}\nRestantes: ${restante}`);
  return { arquivo: item.nome, aceitas, rejeitadas, restante };
}

/** Executa lotes enquanto houver tempo; se parar, retome em “Importar próximo lote”. */
function importarAteConcluir() {
  const inicio = Date.now();
  const limiteMs = 5 * 60 * 1000;
  while (lerFila_().length && Number(PropertiesService.getDocumentProperties().getProperty(PROPRIEDADES.indice) || 0) < lerFila_().length) {
    importarProximoLoteSemAlerta_();
    if (Date.now() - inicio > limiteMs) break;
  }
  const fila = lerFila_();
  const indice = Number(PropertiesService.getDocumentProperties().getProperty(PROPRIEDADES.indice) || 0);
  SpreadsheetApp.getUi().alert(`Processamento interrompido ou concluído: ${indice}/${fila.length} arquivo(s).`);
}

/** Cria um único gatilho instalável; a execução só processa se houver fila pendente. */
function configurarAtualizacaoAutomatica() {
  removerGatilhosPorHandler_(HANDLER_GATILHO);
  ScriptApp.newTrigger(HANDLER_GATILHO).timeBased().everyMinutes(15).create();
  const config = prepararAbas_(SpreadsheetApp.getActive()).config;
  config.getRange('A7:B7').setValues([['Atualização automática', 'Ativa · a cada 15 minutos']]);
  SpreadsheetApp.getUi().alert('Atualização automática ativada. O próximo arquivo pendente será processado a cada 15 minutos.');
}

function desativarAtualizacaoAutomatica() {
  removerGatilhosPorHandler_(HANDLER_GATILHO);
  const config = prepararAbas_(SpreadsheetApp.getActive()).config;
  config.getRange('A7:B7').setValues([['Atualização automática', 'Desativada']]);
  SpreadsheetApp.getUi().alert('Atualização automática desativada.');
}

function executarLoteAgendado() {
  const fila = lerFila_();
  const indice = Number(PropertiesService.getDocumentProperties().getProperty(PROPRIEDADES.indice) || 0);
  if (!fila.length || indice >= fila.length) return;
  try {
    importarProximoLote_(false);
  } catch (erro) {
    const abas = prepararAbas_(SpreadsheetApp.getActive());
    registrarLog_(abas.log, ['AGENDADO', 'ERRO', 0, 0, String(erro && erro.message ? erro.message : erro), PropertiesService.getDocumentProperties().getProperty(PROPRIEDADES.execucao) || '']);
  }
}

function removerGatilhosPorHandler_(handler) {
  ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === handler).forEach(trigger => ScriptApp.deleteTrigger(trigger));
}

function importarProximoLoteSemAlerta_() {
  importarProximoLote_(false);
}

function detectarDelimitador_(texto) {
  const primeira = String(texto || '').replace(/^\uFEFF/, '').split(/\r?\n/)[0] || '';
  let melhor = ',';
  let maior = -1;
  [';', ',', '\t', '|'].forEach(d => {
    const n = primeira.split(d).length - 1;
    if (n > maior) { maior = n; melhor = d; }
  });
  return melhor;
}

function lerArquivo_(arquivo) {
  const nome = arquivo.getName().toLowerCase();
  if (nome.endsWith('.csv') || nome.endsWith('.txt')) {
    const texto = arquivo.getBlob().getDataAsString('UTF-8');
    let linhas;
    try {
      linhas = Utilities.parseCsv(texto, detectarDelimitador_(texto));
    } catch (e) {
      linhas = texto.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(detectarDelimitador_(texto)).map(c => c.trim()));
    }
    return [{ sheetName: 'CSV', matrix: linhas }];
  }

  // Requer o serviço avançado Google Drive API habilitado.
  let convertido = null;
  try {
    convertido = Drive.Files.insert({ title: arquivo.getName(), mimeType: MimeType.GOOGLE_SHEETS }, arquivo.getBlob());
    const temporaria = SpreadsheetApp.openById(convertido.id);
    return temporaria.getSheets().map(sheet => ({ sheetName: sheet.getName(), matrix: sheet.getDataRange().getValues() }));
  } finally {
    if (convertido && convertido.id) DriveApp.getFileById(convertido.id).setTrashed(true);
  }
}

function cabecalhoBase_(matrix) {
  const limite = Math.min(matrix.length, 10);
  for (let i = 0; i < limite; i += 1) {
    const headers = matrix[i];
    if (colunaIndice_(headers, VENDEDOR_ALIASES) >= 0 &&
        colunaIndice_(headers, VOLUME_ALIASES) >= 0 &&
        colunaIndice_(headers, VALOR_ALIASES) >= 0) return i;
  }
  return -1;
}

function colunaIndice_(headers, aliases) {
  const canonicos = headers.map(h => canon_(h));
  const wanted = aliases.map(a => canon_(a));
  let idx = canonicos.findIndex(h => wanted.includes(h));
  if (idx >= 0) return idx;
  for (const w of wanted) {
    idx = canonicos.findIndex(ch => ch.length > 0 && (ch.includes(w) || w.includes(ch)));
    if (idx >= 0) return idx;
  }
  return -1;
}

function competenciaDoNome_(nome) {
  const s = String(nome || '');
  let m = s.match(/(20\d{2})[-_](0?[1-9]|1[0-2])(?:[-_](?:0[1-9]|[12]\d|3[01]))?(?!\d)/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = s.match(/(20\d{2})(0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?!\d)/);
  if (m) return `${m[1]}-${m[2]}`;
  m = s.match(/\b(0?[1-9]|1[0-2])[-_](20\d{2})\b/);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  return null;
}

function competenciaDe_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'yyyy-MM');
  const s = String(valor || '').trim();
  const ymd = s.match(/^(20\d{2})[-/.](0?[1-9]|1[0-2])(?:[-/.]\d{1,2})?$/);
  if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}`;
  const mdy = s.match(/^(0?[1-9]|1[0-2])[-/.](20\d{2})$/);
  if (mdy) return `${mdy[2]}-${mdy[1].padStart(2, '0')}`;
  const compacto = s.match(/^(20\d{2})(0[1-9]|1[0-2])$/);
  if (compacto) return `${compacto[1]}-${compacto[2]}`;
  return null;
}

function processarTabela_(abas, tabela, arquivo, idExecucao, agora) {
  const matrix = tabela.matrix || [];
  if (!matrix.length) return { aceitas: 0, rejeitadas: 0 };
  const raw = [];
  const base = [];
  const erros = [];
  const chavesExistentes = carregarChaves_(abas.base);
  const fileComp = competenciaDoNome_(arquivo);
  const hi = cabecalhoBase_(matrix);
  matrix.forEach((row, index) => {
    if (!row || !row.some(celula => String(celula || '').trim())) return;
    const linha = index + 1;
    raw.push([arquivo, tabela.sheetName, linha, JSON.stringify(row)]);
    if (hi < 0) {
      erros.push([arquivo, tabela.sheetName, linha, 'cabecalho_nao_reconhecido']);
      return;
    }
    if (index <= hi) return; // titulo/cabecalho: so RAW, sem erro
    const normalizado = normalizar_(matrix[hi], row, arquivo, tabela.sheetName, linha, agora, fileComp);
    if (normalizado.erro) {
      erros.push([arquivo, tabela.sheetName, linha, normalizado.erro]);
    } else {
      const chave = chaveDaLinha_(normalizado.values);
      if (chavesExistentes.has(chave)) return;
      chavesExistentes.add(chave);
      base.push(normalizado.values);
    }
  });
  appendRows_(abas.raw, raw);
  appendRows_(abas.base, base);
  appendRows_(abas.erros, erros);
  return { aceitas: base.length, rejeitadas: erros.length };
}

function normalizar_(headers, row, arquivo, aba, linha, agora, fileComp) {
  const get = aliases => {
    const i = colunaIndice_(headers, aliases);
    return i >= 0 ? row[i] : '';
  };
  const vendedorBruto = String(get(VENDEDOR_ALIASES) || '').trim();
  const canalCol = colunaIndice_(headers, CANAL_ALIASES);
  const canalExplicit = canalCol >= 0 ? normalizarCanal_(get(CANAL_ALIASES), vendedorBruto) : '';
  const canal = canalExplicit || (canalCol < 0 ? 'Atacado' : '');
  const volume = numero_(get(VOLUME_ALIASES));
  const valor = numero_(get(VALOR_ALIASES));
  const margin1 = numero_(get(['margin1_brl', 'margem 1', 'margem de contribuição 1', 'mcii reposição', 'mcii reposicao']));
  const margin2 = numero_(get(['margin2_brl', 'margem 2', 'margem de contribuição 2', 'mcii estoque', 'mcii']));
  const previousYear = numero_(get(['previous_year_value_brl', 'valor ano anterior', 'mesmo periodo ano anterior']));
  const metaKg = numero_(get(['meta kg', 'meta_kg', 'meta volume', 'meta mensal kg', 'meta toneladas']));
  const metaBrl = numero_(get(['meta brl', 'meta_brl', 'meta valor']));
  const populacao = numero_(get(['população', 'populacao', 'habitantes']));
  const consumoAco = numero_(get(['consumo aço kg capita', 'consumo aco kg capita', 'consumo per capita aço', 'consumo per capita aco']));
  const dataValor = get(DATA_ALIASES);
  const data = data_(dataValor);
  const compTxt = get(COMPETENCIA_ALIASES);
  if (!canal || (canalCol >= 0 && !canalExplicit)) return { erro: 'canal_nao_reconhecido' };
  if (!vendedorBruto) return { erro: 'vendedor_ausente' };
  if (volume === null && valor === null) return { erro: 'volume_e_valor_ausentes' };
  const competencia = (data ? Utilities.formatDate(data, Session.getScriptTimeZone(), 'yyyy-MM') : null)
    || competenciaDe_(compTxt) || fileComp || null;
  if (!competencia) return { erro: 'competencia_invalida' };

  const vendedor = String(vendedorBruto).replace(/^(VARE|VARC|VCORP|ATF|ATR|CMP|SUP)\s*-\s*/i, '').trim();
  const regiao = get(['região', 'regiao', 'micro-região', 'micro-regiao']);
  const cidade = get(['cidade', 'município', 'municipio']);
  const values = [competencia, data, canal, tipoVendedor_(vendedorBruto), vendedor,
    regiao, cidade, get(['uf', 'estado']), get(['cliente', 'razão social', 'razao social']),
    volume, valor, margin1, margin2, previousYear, metaKg, metaBrl,
    volume && valor ? valor / (volume / 1000) : null, populacao, consumoAco,
    arquivo, aba, linha, agora];
  return { values };
}

function validarBase() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(ABAS.base);
  if (!sheet) throw new Error('A aba BASE_COMERCIAL não existe. Execute prepararEstrutura().');
  const values = sheet.getDataRange().getValues();
  const chaves = new Set();
  const duplicadas = [];
  values.slice(1).forEach((row, i) => {
    const chave = chaveDaLinha_(row);
    if (!chave) return;
    if (chaves.has(chave)) duplicadas.push([row[19], row[20], i + 2, 'duplicidade da chave comercial']);
    chaves.add(chave);
  });
  SpreadsheetApp.getActive().getSheetByName(ABAS.config).getRange('B6').setValue(`Validação: ${values.length - 1} linhas; ${duplicadas.length} duplicidades`);
  SpreadsheetApp.getUi().alert(`Validação concluída: ${values.length - 1} linhas e ${duplicadas.length} duplicidades.`);
}

function carregarChaves_(sheet) {
  const chaves = new Set();
  if (sheet.getLastRow() < 2) return chaves;
  sheet.getRange(2, 1, sheet.getLastRow() - 1, CABECALHO_BASE.length).getValues()
    .forEach(row => chaves.add(chaveDaLinha_(row)));
  return chaves;
}

function chaveDaLinha_(row) {
  // A chave não é gravada na planilha; é calculada apenas para deduplicação.
  return [row[0], row[2], row[4], row[5], row[6], row[7], row[8], row[19], row[20], row[21]]
    .map(canon_).join('|');
}

function limparProgresso() {
  PropertiesService.getDocumentProperties().deleteAllProperties();
  const config = SpreadsheetApp.getActive().getSheetByName(ABAS.config);
  if (config) atualizarStatus_(config, 'Não iniciada', '');
  SpreadsheetApp.getUi().alert('Fila e progresso removidos. As bases existentes foram preservadas.');
}

function prepararAbas_(ss) {
  Object.values(ABAS).forEach(nome => { if (!ss.getSheetByName(nome)) ss.insertSheet(nome); });
  return {
    config: ss.getSheetByName(ABAS.config),
    raw: ss.getSheetByName(ABAS.raw),
    base: ss.getSheetByName(ABAS.base),
    erros: ss.getSheetByName(ABAS.erros),
    log: ss.getSheetByName(ABAS.log)
  };
}

function garantirCabecalho_(sheet, header) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, header.length).setValues([header]);
}

function appendRows_(sheet, rows) {
  if (!rows.length) return;
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function registrarLog_(sheet, registro) {
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, 7).setValues([[new Date()].concat(registro)]);
}

function atualizarStatus_(config, status, idExecucao) {
  config.getRange('A4:B6').setValues([
    ['Status da fila', status],
    ['Última atualização', new Date()],
    ['ID da execução', idExecucao]
  ]);
}

function formatarPlanilha_(ss) {
  const azul = '#123c69';
  const azulClaro = '#eaf2f8';
  const abas = prepararAbas_(ss);
  [abas.config, abas.raw, abas.base, abas.erros, abas.log].forEach(sheet => {
    const ultimaColuna = sheet.getLastColumn();
    if (!ultimaColuna) return;
    const cabecalho = sheet.getRange(1, 1, 1, ultimaColuna);
    cabecalho.setBackground(azul).setFontColor('#ffffff').setFontWeight('bold')
      .setHorizontalAlignment('center').setWrap(true);
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 32);
    sheet.getDataRange().setVerticalAlignment('middle');
    if (sheet.getLastRow() > 1) {
      sheet.getBandings().forEach(banding => banding.remove());
      sheet.getRange(2, 1, sheet.getLastRow() - 1, ultimaColuna)
        .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
    }
    sheet.autoResizeColumns(1, Math.min(ultimaColuna, 12));
  });
  abas.config.getRange('A1:B6').setBorder(true, true, true, true, true, true, '#d5dee8', SpreadsheetApp.BorderStyle.SOLID);
  abas.config.getRange('A1:A6').setBackground(azulClaro).setFontWeight('bold');
  [abas.base, abas.raw].forEach(sheet => {
    const filtro = sheet.getFilter();
    if (filtro) filtro.remove();
    if (sheet.getLastColumn() && sheet.getLastRow()) sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).createFilter();
  });
}

function lerFila_() {
  const valor = PropertiesService.getDocumentProperties().getProperty(PROPRIEDADES.fila);
  return valor ? JSON.parse(valor) : [];
}

function canon_(v) {
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function numero_(v) {
  if (v === '' || v == null) return null;
  const texto = String(v).replace(/R\$|%|\s/g, '');
  const normalizado = texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto.replace(/,/g, '');
  const n = Number(normalizado);
  return isNaN(n) ? null : n;
}

function data_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return v;
  const s = String(v || '').trim();
  if (!s) return null;
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const data = br ? new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1])) : new Date(s);
  return isNaN(data.getTime()) ? null : data;
}

function normalizarCanal_(v, vendedor) {
  const s = canon_(v);
  if (s.includes('varejo') || s === 'vare') return 'Varejo';
  if (s.includes('atacado') || s === 'atf' || s === 'atr') return 'Atacado';
  const vend = String(vendedor || '');
  if (/^(vare|varc|vcorp)\b/i.test(vend)) return 'Varejo';
  if (/^(atf|atr)\b/i.test(vend)) return 'Atacado';
  return '';
}

function tipoVendedor_(v) {
  return /\b(ATR|ATACADO.*REPRESENTANTE|REPRESENTANTE)\b/i.test(String(v)) ? 'Representante' : 'Interno';
}
