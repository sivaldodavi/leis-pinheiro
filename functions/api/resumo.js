import { json, slugify } from "./_lib.js";
import { carregarGlossario } from "./_glossario.js";
import {
  carregarAutoresDe,
  carregarSubtipos,
  derivarProposicao,
} from "./_proposicoes.js";

// Números da home e das barras de topo. Uma única chamada substitui os
// antigos camara.json, autores.json e glossario.json.
export async function onRequestGet({ env }) {
  const [normas, situacoes, proposicoes, aprovadas, semSituacao, autores] =
    await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM normas").first(),
      env.DB.prepare(
        "SELECT situacao, COUNT(*) AS n FROM normas GROUP BY situacao",
      ).all(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM proposicoes").first(),
      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM proposicoes WHERE situacao = 'Proposição aprovada'",
      ).first(),
      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM proposicoes WHERE COALESCE(situacao, '') IN ('', 'nao_informada')",
      ).first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM autores").first(),
    ]);

  const { results: recentes } = await env.DB.prepare(
    `SELECT id, identificacao, tipo, ano, ementa, subtipo, situacao, arquivo_pdf,
            tema, objeto, local, 0 AS n_sessoes, NULL AS votacao_resultado
       FROM proposicoes
      ORDER BY ano DESC, id DESC
      LIMIT 6`,
  ).all();

  const [subtipos, autoresPorProp] = await Promise.all([
    carregarSubtipos(env),
    carregarAutoresDe(env, (recentes || []).map((p) => p.id)),
  ]);

  const porSituacao = {};
  for (const linha of situacoes.results || []) {
    porSituacao[linha.situacao || "nao_informada"] = linha.n;
  }

  const camara = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM sessao) AS sessoes,
       (SELECT COUNT(*) FROM presenca) AS presencas,
       (SELECT COUNT(*) FROM materia) AS materias,
       (SELECT COUNT(*) FROM votacao) AS votacoes,
       (SELECT COUNT(*) FROM voto) AS votos,
       (SELECT COUNT(*) FROM vereador) AS vereadores,
       (SELECT MIN(data) FROM sessao) AS periodo_inicio,
       (SELECT MAX(data) FROM sessao) AS periodo_fim`,
  ).first();

  const { results: ultimasSessoes } = await env.DB.prepare(
    `SELECT s.id, s.data, s.tipo, s.numero,
            (SELECT COUNT(*) FROM presenca p WHERE p.sessao_id = s.id) AS presentes,
            (SELECT COUNT(DISTINCT po.materia_id) FROM pauta_ocorrencia po
              WHERE po.sessao_id = s.id) AS pauta,
            (SELECT COUNT(*) FROM votacao v WHERE v.sessao_id = s.id) AS votacoes
       FROM sessao s
      ORDER BY s.data DESC, s.id DESC
      LIMIT 3`,
  ).all();

  const glossario = await carregarGlossario(env, 3);

  return json({
    normas: { total: normas.n, situacoes: porSituacao },
    proposicoes: {
      total: proposicoes.n,
      aprovadas: aprovadas.n,
      com_situacao: proposicoes.n - semSituacao.n,
      taxa_aprovacao:
        proposicoes.n - semSituacao.n > 0
          ? Math.round(
              (100 * aprovadas.n) / (proposicoes.n - semSituacao.n),
            )
          : 0,
      recentes: (recentes || []).map((p) =>
        derivarProposicao(p, autoresPorProp.get(p.id), subtipos),
      ),
    },
    autores: { total: autores.n },
    camara: {
      resumo: camara,
      ultimas_sessoes: (ultimasSessoes || []).map((s) => ({
        slug: `${s.data}-${slugify(s.tipo)}-${String(s.numero).padStart(3, "0")}`,
        data: s.data,
        tipo: s.tipo,
        numero: s.numero,
        presentes: s.presentes,
        pauta: s.pauta,
        votacoes: s.votacoes,
      })),
    },
    glossario,
  });
}
