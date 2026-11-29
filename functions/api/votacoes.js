import {
  deslocamento,
  json,
  limite,
  padraoBusca,
  placeholders,
  semAcentoSQL,
  slugify,
} from "./_lib.js";

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const condicoes = [];
  const binds = [];

  const resultado = url.searchParams.get("resultado");
  if (resultado) {
    condicoes.push("v.resultado = ?");
    binds.push(resultado);
  }

  const vereador = (url.searchParams.get("vereador") || "").trim();
  if (vereador) {
    const { results: nomes } = await env.DB.prepare(
      `SELECT vd.id, COALESCE(a.nome, vd.nome) AS nome
         FROM vereador vd
         LEFT JOIN vereador_autor va ON va.vereador_id = vd.id
         LEFT JOIN autores a ON a.id = va.autor_id`,
    ).all();
    const ids = (nomes || [])
      .filter((v) => slugify(v.nome) === vereador || String(v.id) === vereador)
      .map((v) => v.id);
    if (!ids.length) {
      return json({ total: 0, limite: 0, deslocamento: 0, itens: [] });
    }
    condicoes.push(
      `EXISTS (SELECT 1 FROM voto vo_f WHERE vo_f.votacao_id = v.id
               AND vo_f.vereador_id IN (${placeholders(ids)}))`,
    );
    binds.push(...ids);
  }

  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  if (q) {
    const alvo = padraoBusca(q);
    condicoes.push(`(
      ${semAcentoSQL("p.identificacao")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("m.ementa")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("v.resultado")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("v.fase")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("s.tipo")} LIKE ? ESCAPE '\\'
      OR EXISTS (
        SELECT 1 FROM voto vo_q
        JOIN vereador vd_q ON vd_q.id = vo_q.vereador_id
        LEFT JOIN vereador_autor va_q ON va_q.vereador_id = vd_q.id
        LEFT JOIN autores a_q ON a_q.id = va_q.autor_id
        WHERE vo_q.votacao_id = v.id
          AND ${semAcentoSQL("COALESCE(a_q.nome, vd_q.nome)")} LIKE ? ESCAPE '\\'
      )
    )`);
    binds.push(alvo, alvo, alvo, alvo, alvo, alvo);
  }

  const onde = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";
  const limit = limite(url, 50);
  const offset = deslocamento(url);

  const totalRow = await env.DB.prepare(
    `SELECT COUNT(*) AS n
       FROM votacao v
       JOIN sessao s ON s.id = v.sessao_id
       LEFT JOIN materia m ON m.id = v.materia_id
       LEFT JOIN materia_proposicao mp ON mp.materia_id = v.materia_id
       LEFT JOIN proposicoes p ON p.id = mp.proposicao_id
       ${onde}`,
  )
    .bind(...binds)
    .first();

  const { results } = await env.DB.prepare(
    `SELECT v.id, v.fase, v.resultado, v.votos_favor, v.votos_contra,
            v.abstencoes, v.sessao_id, s.data, s.tipo AS sessao_tipo,
            s.numero AS sessao_numero,
            COALESCE(p.identificacao,
                     m.tipo || ' ' || printf('%03d', m.numero) || '/' || m.ano) AS materia,
            p.identificacao
       FROM votacao v
       JOIN sessao s ON s.id = v.sessao_id
       LEFT JOIN materia m ON m.id = v.materia_id
       LEFT JOIN materia_proposicao mp ON mp.materia_id = v.materia_id
       LEFT JOIN proposicoes p ON p.id = mp.proposicao_id
       ${onde}
      ORDER BY s.data DESC, v.id DESC
      LIMIT ? OFFSET ?`,
  )
    .bind(...binds, limit, offset)
    .all();

  const ids = (results || []).map((v) => v.id);
  const votosPorVotacao = new Map();
  if (ids.length) {
    const { results: votos } = await env.DB.prepare(
      `SELECT vo.votacao_id, vo.voto, vd.nome, a.nome AS autor_nome
         FROM voto vo
         JOIN vereador vd ON vd.id = vo.vereador_id
         LEFT JOIN vereador_autor va ON va.vereador_id = vd.id
         LEFT JOIN autores a ON a.id = va.autor_id
        WHERE vo.votacao_id IN (${placeholders(ids)})
        ORDER BY vo.votacao_id, vd.nome`,
    )
      .bind(...ids)
      .all();
    for (const v of votos || []) {
      const nome = v.autor_nome || v.nome;
      const lista = votosPorVotacao.get(v.votacao_id) || [];
      lista.push({ nome, slug: slugify(nome), voto: v.voto });
      votosPorVotacao.set(v.votacao_id, lista);
    }
  }

  return json({
    total: totalRow.n,
    limite: limit,
    deslocamento: offset,
    itens: (results || []).map((v) => {
      const nominal = [];
      const vistos = new Set();
      for (const x of votosPorVotacao.get(v.id) || []) {
        if (vistos.has(x.slug)) continue;
        vistos.add(x.slug);
        nominal.push(x);
      }
      return {
        id: v.id,
        sessao_id: v.sessao_id,
        data: v.data,
        materia: v.materia || "",
        proposicao_slug: v.identificacao ? slugify(v.identificacao) : "",
        fase: v.fase || "",
        resultado: v.resultado || "",
        favor: v.votos_favor || 0,
        contra: v.votos_contra || 0,
        abstencoes: v.abstencoes || 0,
        sessao: `${v.sessao_tipo} ${v.sessao_numero}/${String(v.data).slice(0, 4)}`,
        sessao_slug: `${v.data}-${slugify(v.sessao_tipo)}-${String(v.sessao_numero).padStart(3, "0")}`,
        nominal,
      };
    }),
  });
}
