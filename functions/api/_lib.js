// Utilitários compartilhados pelas funções de /api.
// Nenhum valor vindo da URL entra no texto do SQL: só os nomes fixos de
// colunas/expressões definidos aqui são interpolados; valores vão em bind().

export const PDF_BASE =
  "https://pub-3eda2201bb394590866d3cf4542e982c.r2.dev/documentos";

export const LIMITE_MAXIMO = 200;

export const PROP_SITUACAO_LABEL = {
  nao_informada: "Não informada",
  "Proposição aprovada": "Aprovada",
  "Proposição inclusa na Ordem do Dia": "Na Ordem do Dia",
  "Proposição retirada da Ordem do Dia": "Retirada da Ordem do Dia",
  "Proposição rejeitada pelo Plenário": "Rejeitada",
};

export const PROP_SITUACAO_CLASSE = {
  "Proposição aprovada": "ok",
  "Proposição rejeitada pelo Plenário": "no",
  "Proposição inclusa na Ordem do Dia": "wait",
  "Proposição retirada da Ordem do Dia": "off",
  nao_informada: "off",
};

export const PROP_TIPO_LABEL = {
  indicacao: "Indicação",
  mocao: "Moção",
  requerimento: "Requerimento",
  projeto_lei_ordinaria: "Projeto de Lei Ordinária",
  projeto_lei_legislativo: "Projeto de Lei do Legislativo",
  projeto_decreto_legislativo: "Projeto de Decreto Legislativo",
  projeto_resolucao: "Projeto de Resolução",
  emenda_lei_organica: "Emenda à Lei Orgânica",
  emenda_projeto_lei_legislativo: "Emenda ao Projeto de Lei do Legislativo",
  emenda_projeto_lei_ordinaria: "Emenda ao Projeto de Lei Ordinária",
  prestacao_contas_executivo: "Prestação de Contas do Executivo",
};

export const TEMA_LABEL = {
  infraestrutura_predial: "Infraestrutura predial",
  infraestrutura_viaria: "Infraestrutura viária",
  agua_saneamento: "Água e saneamento",
  saude: "Saúde",
  iluminacao_publica: "Iluminação pública",
  educacao: "Educação",
  esporte_lazer: "Esporte e lazer",
  seguranca: "Segurança",
  meio_ambiente_limpeza: "Meio ambiente e limpeza",
  planejamento_gestao: "Planejamento e gestão",
  assistencia: "Assistência social",
  economia: "Economia",
  cultura_turismo: "Cultura e turismo",
  patrimonio: "Patrimônio",
  transporte: "Transporte",
};

export const OBJETO_LABEL = {
  reparo_reforma: "Reparo e reforma",
  pavimentacao: "Pavimentação",
  agua_poco: "Água e poço",
  construcao: "Construção",
  iluminacao: "Iluminação",
  saude: "Saúde",
  aquisicao_equipamento: "Aquisição de equipamento",
  educacao: "Educação",
  esporte_lazer: "Esporte e lazer",
  seguranca: "Segurança",
  via_estrada: "Via e estrada",
  limpeza_meio_ambiente: "Limpeza e meio ambiente",
  ponte_drenagem: "Ponte e drenagem",
  climatizacao: "Climatização",
  servico_publico: "Serviço público",
  programa_social: "Programa social",
  equipamento_social: "Equipamento social",
  obra_reparo: "Obra e reparo",
  mobilidade_transito: "Mobilidade e trânsito",
  evento: "Evento",
  documentacao: "Documentação",
  terreno_doacao: "Terreno e doação",
  lazer_revitalizacao: "Lazer e revitalização",
  diagnostico: "Diagnóstico",
  cais_orla: "Cais e orla",
  semaforo_transito: "Semáforo e trânsito",
  qualificacao: "Qualificação",
  equipamento_saude: "Equipamento de saúde",
  desenvolvimento_economico: "Desenvolvimento econômico",
  concurso_pessoal: "Concurso e pessoal",
  agricultura: "Agricultura",
  turismo: "Turismo",
  transporte: "Transporte",
  telecomunicacao: "Telecomunicação",
  taxa_isencao: "Taxa e isenção",
  revitalizacao: "Revitalização",
  remuneracao_servidor: "Remuneração de servidor",
  programa_saude: "Programa de Saúde",
  politica_animal: "Política animal",
  limpeza: "Limpeza",
  equipamento_seguranca: "Equipamento de segurança",
  drenagem: "Drenagem",
  criacao_orgao: "Criação de órgão",
  contratacao_plano: "Contratação e plano",
  banheiro_publico: "Banheiro público",
  assessoria_tecnica: "Assessoria técnica",
  acessibilidade: "Acessibilidade",
};

export const LOCAL_TIPO_LABEL = {
  povoado: "Povoado",
  bairro: "Bairro",
  via: "Via",
  escola: "Escola",
};

export const TIPO_NORMA_LABEL = {
  lei_organica: "Lei Orgânica",
  codigo_posturas: "Código de Posturas",
  decreto_legislativo: "Decreto Legislativo",
  resolucao: "Resolução",
  portaria: "Portaria",
  lei_ordinaria: "Lei Ordinária",
  regimento_interno: "Regimento Interno",
  indicacao: "Indicação",
  mocao: "Moção",
  requerimento: "Requerimento",
};

export const SITUACAO_NORMA_LABEL = {
  vigente: "Em vigor",
  projeto_em_tramitacao: "Projeto em tramitação",
  prazo_expirado: "Prazo expirado",
  apresentada: "Apresentada",
  apresentado: "Apresentado",
  a_verificar: "A verificar",
};

export const TSE_LABEL = {
  "ELEITO POR QP": "Eleito por quociente partidário",
  "ELEITO POR MÉDIA": "Eleito por média",
  SUPLENTE: "Suplente",
  "#NULO": "",
};

export const TSE_AJUDA = {
  "ELEITO POR QP":
    "O partido conquistou a vaga pelo quociente partidário: divide-se o total de votos válidos pelo quociente eleitoral para saber quantas cadeiras cada partido ou federação preenche. A vaga fica com os mais votados da lista.",
  "ELEITO POR MÉDIA":
    "A vaga veio na distribuição das sobras, pela média: divide-se a votação do partido pelo número de cadeiras que ele já obteve mais um. Quem tiver a maior média fica com a vaga.",
  SUPLENTE:
    "Não assumiu a cadeira na eleição, mas ficou na suplência da coligação ou do partido e pode ser convocado.",
};

export function json(data, status = 200, cache = "public, max-age=300") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cache,
    },
  });
}

export function erro(mensagem, status = 400) {
  return json({ erro: mensagem }, status, "no-store");
}

export function cleanWs(valor) {
  return String(valor == null ? "" : valor)
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(valor) {
  return cleanWs(valor)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function humaniza(codigo) {
  if (!codigo || codigo === "nao_aplicavel" || codigo === "nao_identificado") {
    return "";
  }
  const texto = String(codigo).replace(/_/g, " ").trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1).toLowerCase();
}

export function labelTse(valor) {
  const s = cleanWs(valor);
  if (!s) return "";
  return TSE_LABEL[s.toUpperCase()] ?? s.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function clampTexto(valor, limite) {
  const s = cleanWs(valor);
  if (s.length <= limite) return s;
  let corte = s.slice(0, limite);
  const pos = corte.lastIndexOf(" ");
  if (pos > limite * 0.6) corte = corte.slice(0, pos);
  return corte.replace(/[\s,;:.]+$/, "") + "…";
}

export function limite(url, padrao = 50) {
  const n = Number.parseInt(url.searchParams.get("limit"), 10);
  if (!Number.isFinite(n) || n < 1) return padrao;
  return Math.min(n, LIMITE_MAXIMO);
}

export function deslocamento(url) {
  const n = Number.parseInt(url.searchParams.get("offset"), 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100000) : 0;
}

export function inteiro(valor, padrao = null) {
  if (valor == null || valor === "") return padrao;
  const n = Number.parseInt(valor, 10);
  return Number.isFinite(n) ? n : padrao;
}

// Deixa a busca insensível a maiúsculas e acentos sem depender de FTS.
const ACENTOS = {
  á: "a", à: "a", â: "a", ã: "a", ä: "a",
  é: "e", è: "e", ê: "e", ë: "e",
  í: "i", ì: "i", î: "i", ï: "i",
  ó: "o", ò: "o", ô: "o", õ: "o", ö: "o",
  ú: "u", ù: "u", û: "u", ü: "u",
  ç: "c", ñ: "n",
};

const PARES_ACENTO = [];
for (const [acentuada, simples] of Object.entries(ACENTOS)) {
  PARES_ACENTO.push([acentuada, simples], [acentuada.toUpperCase(), simples]);
}

export function semAcentoSQL(coluna) {
  let expr = `lower(coalesce(${coluna}, ''))`;
  for (const [de, para] of PARES_ACENTO) {
    expr = `replace(${expr}, '${de}', '${para}')`;
  }
  return expr;
}

export function padraoBusca(texto) {
  const escapado = String(texto).replace(/[\\%_]/g, "\\$&");
  return `%${escapado}%`;
}

export function localRotulo(local) {
  const loc = cleanWs(local);
  if (!loc) return "";
  const i = loc.indexOf(":");
  const tipo = i >= 0 ? loc.slice(0, i) : "";
  const nome = cleanWs(i >= 0 ? loc.slice(i + 1) : loc);
  const rotuloTipo = LOCAL_TIPO_LABEL[tipo] || humaniza(tipo);
  return (rotuloTipo + " " + nome).trim();
}

export function rotuloTema(codigo) {
  return TEMA_LABEL[codigo] || humaniza(codigo);
}

export function rotuloObjeto(codigo) {
  if (codigo === "nao_identificado" || codigo === "nao_aplicavel") return "";
  return OBJETO_LABEL[codigo] || humaniza(codigo);
}

export function rotuloTipoNorma(codigo) {
  return TIPO_NORMA_LABEL[codigo] || codigo || "";
}

export function categoriaAutoria(n) {
  if (n <= 1) return "exclusiva";
  if (n === 2) return "dupla";
  if (n === 3) return "trio";
  if (n < 10) return "coletiva";
  return "ampla";
}

export function autoriaLabel(n) {
  if (n <= 1) return "Autoria exclusiva";
  if (n < 10) return `${n} autores`;
  return `Autoria coletiva (${n})`;
}

export function chaveNumerica(valor) {
  return /^\d+$/.test(String(valor || ""));
}

// Monta uma lista de placeholders segura a partir de uma lista de valores.
export function placeholders(lista) {
  return lista.map(() => "?").join(",");
}

export function metricasAgregadas(linhas, chave, rotulo = (x) => x) {
  const mapa = new Map();
  for (const linha of linhas) {
    const k = chave(linha);
    const atual = mapa.get(k) || { label: rotulo(linha), n: 0 };
    atual.n += 1;
    mapa.set(k, atual);
  }
  return [...mapa.values()].sort((a, b) => b.n - a.n);
}
