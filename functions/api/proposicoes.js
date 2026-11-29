import {
  deslocamento,
  json,
  limite,
  padraoBusca,
  semAcentoSQL,
  slugify,
} from "./_lib.js";
import {
  carregarAutoresDe,
  carregarSubtipos,
  derivarProposicao,
} from "./_proposicoes.js";

const FILTROS = {
  tipo: "p.tipo = ?",
  ano: "p.ano = ?",
  situacao: "p.situacao = ?",
  classe: "p.subtipo = ?",
  tema: "p.tema = ?",
  objeto: "p.objeto = ?",
  local: "p.local = ?",
};

const AUTORIA = {
  exclusiva: "<= 1",
  dupla: "= 2",
  trio: "= 3",
  coletiva: "BETWEEN 4 AND 9",
  ampla: ">= 10",
};

function montarFiltros(url, autorId) {
  const condicoes = [];
  const binds = [];

  for (const [param, sql] of Object.entries(FILTROS)) {
    const valor = url.searchParams.get(param);
    if (valor) {
      condicoes.push(sql);
      binds.push(valor);
    }
  }

  if (autorId != null) {
    condicoes.push(
      `EXISTS (SELECT 1 FROM proposicao_autor pa WHERE pa.proposicao_id = p.id AND pa.autor_id = ?)`,
    );
    binds.push(autorId);
  }

  const autoria = url.searchParams.get("autoria");
  if (autoria && AUTORIA[autoria]) {
    condicoes.push(
      `(SELECT COUNT(*) FROM proposicao_autor pa_c WHERE pa_c.proposicao_id = p.id) ${AUTORIA[autoria]}`,
    );
  }

  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  if (q) {
    const alvo = padraoBusca(q);
    condicoes.push(`(
      ${semAcentoSQL("p.identificacao")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("p.ementa")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("p.tema")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("p.objeto")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("p.local")} LIKE ? ESCAPE '\\'
      OR EXISTS (
        SELECT 1 FROM proposicao_autor pa_q
        JOIN autores a_q ON a_q.id = pa_q.autor_id
        WHERE pa_q.proposicao_id = p.id
          AND ${semAcentoSQL("a_q.nome")} LIKE ? ESCAPE '\\'
      )
    )`);
    binds.push(alvo, alvo, alvo, alvo, alvo, alvo);
  }

  return {
    onde: condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "",
    binds,
  };
}

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);

  let autorId = null;
  const autor = (url.searchParams.get("autor") || "").trim();
  if (autor) {
    const { results } = await env.DB.prepare("SELECT id, nome FROM autores").all();
    const achado = (results || []).find(
      (a) => String(a.id) === autor || slugify(a.nome) === autor,
    );
    if (!achado) {
      return json({ total: 0, limite: 0, deslocamento: 0, itens: [] });
    }
    autorId = achado.id;
  }

  const { onde, binds } = montarFiltros(url, autorId);
  const limit = limite(url, 50);
  const offset = deslocamento(url);

  const totalRow = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM proposicoes p ${onde}`,
  )
    .bind(...binds)
    .first();

  const { results } = await env.DB.prepare(
    `SELECT p.id, p.identificacao, p.tipo, p.ano, p.ementa, p.subtipo,
            p.situacao, p.arquivo_pdf, p.tema, p.objeto, p.local,
            (SELECT COUNT(DISTINCT po.sessao_id)
               FROM materia_proposicao mp
               JOIN pauta_ocorrencia po ON po.materia_id = mp.materia_id
              WHERE mp.proposicao_id = p.id) AS n_sessoes,
            (SELECT vo.resultado
               FROM materia_proposicao mp
               JOIN votacao vo ON vo.materia_id = mp.materia_id
              WHERE mp.proposicao_id = p.id
              ORDER BY vo.sessao_id DESC, vo.id DESC
              LIMIT 1) AS votacao_resultado
       FROM proposicoes p
       ${onde}
      ORDER BY p.ano DESC, p.id DESC
      LIMIT ? OFFSET ?`,
  )
    .bind(...binds, limit, offset)
    .all();

  const ids = (results || []).map((p) => p.id);
  const [subtipos, autoresPorProp] = await Promise.all([
    carregarSubtipos(env),
    carregarAutoresDe(env, ids),
  ]);

  return json({
    total: totalRow.n,
    limite: limit,
    deslocamento: offset,
    itens: (results || []).map((p) =>
      derivarProposicao(p, autoresPorProp.get(p.id), subtipos),
    ),
  });
}
