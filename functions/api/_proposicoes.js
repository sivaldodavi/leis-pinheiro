import {
  PROP_SITUACAO_CLASSE,
  PROP_SITUACAO_LABEL,
  PROP_TIPO_LABEL,
  PDF_BASE,
  autoriaLabel,
  categoriaAutoria,
  clampTexto,
  cleanWs,
  humaniza,
  localRotulo,
  placeholders,
  rotuloObjeto,
  rotuloTema,
  slugify,
} from "./_lib.js";

export async function carregarSubtipos(env) {
  const { results } = await env.DB.prepare(
    "SELECT codigo, nome, descricao FROM subtipos_ato",
  ).all();
  const mapa = {};
  for (const linha of results || []) mapa[linha.codigo] = linha;
  return mapa;
}

export async function carregarAutoresDe(env, ids) {
  const mapa = new Map();
  if (!ids.length) return mapa;
  const { results } = await env.DB.prepare(
    `SELECT pa.proposicao_id, a.id, a.nome
       FROM proposicao_autor pa
       JOIN autores a ON a.id = pa.autor_id
      WHERE pa.proposicao_id IN (${placeholders(ids)})
      ORDER BY a.nome`,
  )
    .bind(...ids)
    .all();
  for (const linha of results || []) {
    const lista = mapa.get(linha.proposicao_id) || [];
    lista.push({ id: linha.id, nome: linha.nome, slug: slugify(linha.nome) });
    mapa.set(linha.proposicao_id, lista);
  }
  return mapa;
}

export function derivarProposicao(linha, autores, subtipos) {
  const listaAutores = autores || [];
  const nAutores = listaAutores.length;
  const subtipo = subtipos[linha.subtipo] || {};
  const situacao = linha.situacao || "";
  const classeRotulo =
    subtipo.nome || humaniza(linha.subtipo) || "Outro ato";
  return {
    id: linha.id,
    identificacao: linha.identificacao,
    numero: linha.numero,
    ano: linha.ano,
    ano_label: linha.ano || "—",
    tipo: linha.tipo,
    especie_rotulo: PROP_TIPO_LABEL[linha.tipo] || linha.tipo || "",
    ementa_limpa: cleanWs(linha.ementa),
    ementa_curta: clampTexto(linha.ementa, 160),
    tema_rotulo: linha.tema ? rotuloTema(linha.tema) : "",
    objeto_rotulo: rotuloObjeto(linha.objeto || ""),
    local_rotulo: localRotulo(linha.local),
    classe: linha.subtipo || "outro_ato",
    classe_rotulo: classeRotulo,
    classe_curta: classeRotulo,
    classe_evidencia: subtipo.descricao || "",
    situacao,
    situacao_label: PROP_SITUACAO_LABEL[situacao] || situacao,
    situacao_classe: PROP_SITUACAO_CLASSE[situacao] || "off",
    slug: slugify(linha.identificacao) || `prop-${linha.id}`,
    pdf_url: linha.arquivo_pdf ? `${PDF_BASE}/${linha.arquivo_pdf}` : "",
    n_autores: nAutores,
    autoria_categoria: categoriaAutoria(nAutores),
    autoria_label: autoriaLabel(nAutores),
    autores: listaAutores,
    autores_nomes: listaAutores.map((a) => a.nome),
    n_sessoes: Number(linha.n_sessoes) || 0,
    votacao_resultado: linha.votacao_resultado || "",
  };
}
