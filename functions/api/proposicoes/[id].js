import { erro, json, slugify } from "../_lib.js";
import {
  carregarAutoresDe,
  carregarSubtipos,
  derivarProposicao,
} from "../_proposicoes.js";

// Detalhe da proposição: tramitação, última votação e destinatários.
export async function onRequestGet({ env, params }) {
  const id = Number.parseInt(params.id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return erro("Identificador inválido.", 400);
  }

  const linha = await env.DB.prepare(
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
      WHERE p.id = ?`,
  )
    .bind(id)
    .first();

  if (!linha) return erro("Proposição não encontrada.", 404);

  const [{ results: autores }, subtipos, { results: sessoes }, materia] =
    await Promise.all([
      env.DB.prepare(
        `SELECT a.id, a.nome FROM proposicao_autor pa
           JOIN autores a ON a.id = pa.autor_id
          WHERE pa.proposicao_id = ?
          ORDER BY a.nome`,
      )
        .bind(id)
        .all(),
      carregarSubtipos(env),
      env.DB.prepare(
        `SELECT po.secao, s.id AS sessao_id, s.data, s.tipo, s.numero
           FROM materia_proposicao mp
           JOIN pauta_ocorrencia po ON po.materia_id = mp.materia_id
           JOIN sessao s ON s.id = po.sessao_id
          WHERE mp.proposicao_id = ?
          ORDER BY s.data, s.id`,
      )
        .bind(id)
        .all(),
      env.DB.prepare(
        "SELECT materia_id FROM materia_proposicao WHERE proposicao_id = ?",
      )
        .bind(id)
        .first(),
    ]);

  const proposicao = derivarProposicao(
    linha,
    (autores || []).map((a) => ({
      id: a.id,
      nome: a.nome,
      slug: slugify(a.nome),
    })),
    subtipos,
  );

  let votacao = null;
  let destinatarios = [];

  if (materia && materia.materia_id) {
    const votacaoRow = await env.DB.prepare(
      `SELECT v.id, v.sessao_id, v.fase, v.resultado,
              v.votos_favor, v.votos_contra, v.abstencoes
         FROM votacao v
         JOIN materia_proposicao mp ON mp.materia_id = v.materia_id
        WHERE mp.proposicao_id = ?
        ORDER BY v.sessao_id DESC, v.id DESC
        LIMIT 1`,
    )
      .bind(id)
      .first();

    if (votacaoRow) {
      const { results: votos } = await env.DB.prepare(
        `SELECT vo.vereador_id, vo.voto, vd.nome, a.nome AS autor_nome
           FROM voto vo
           JOIN vereador vd ON vd.id = vo.vereador_id
           LEFT JOIN vereador_autor va ON va.vereador_id = vd.id
           LEFT JOIN autores a ON a.id = va.autor_id
          WHERE vo.votacao_id = ?
          ORDER BY vd.nome`,
      )
        .bind(votacaoRow.id)
        .all();

      const vistos = new Set();
      const nominal = [];
      for (const v of votos || []) {
        const nome = v.autor_nome || v.nome;
        const chave = slugify(nome);
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        nominal.push({ nome, slug: chave, voto: v.voto });
      }

      votacao = {
        id: votacaoRow.id,
        sessao_id: votacaoRow.sessao_id,
        materia: proposicao.identificacao,
        proposicao_slug: proposicao.slug,
        fase: votacaoRow.fase || "",
        resultado: votacaoRow.resultado || "",
        favor: votacaoRow.votos_favor || 0,
        contra: votacaoRow.votos_contra || 0,
        abstencoes: votacaoRow.abstencoes || 0,
        nominal,
      };
    }

    const { results: destinos } = await env.DB.prepare(
      `SELECT d.nome,
              COALESCE(md.cargo_categoria, md.cargo_original, '') AS cargo
         FROM materia_destinatario md
         JOIN destinatario d ON d.id = md.destinatario_id
        WHERE md.materia_id = ?
        ORDER BY d.nome`,
    )
      .bind(materia.materia_id)
      .all();
    destinatarios = destinos || [];
  }

  return json({
    ...proposicao,
    sessoes: (sessoes || []).map((s) => ({
      sessao_id: s.sessao_id,
      slug: `${s.data}-${slugify(s.tipo)}-${String(s.numero).padStart(3, "0")}`,
      data: s.data,
      tipo: s.tipo,
      numero: s.numero,
      secao: s.secao,
    })),
    votacao,
    destinatarios,
  });
}
