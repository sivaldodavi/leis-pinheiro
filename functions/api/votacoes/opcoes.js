import { json, slugify } from "../_lib.js";

// Resultados e vereadores que aparecem nas votações, para os filtros.
export async function onRequestGet({ env }) {
  const [{ results: resultados }, { results: vereadores }] = await Promise.all([
    env.DB.prepare(
      `SELECT DISTINCT resultado FROM votacao
        WHERE resultado IS NOT NULL AND resultado <> ''
        ORDER BY resultado`,
    ).all(),
    env.DB.prepare(
      `SELECT DISTINCT COALESCE(a.nome, vd.nome) AS nome
         FROM voto vo
         JOIN vereador vd ON vd.id = vo.vereador_id
         LEFT JOIN vereador_autor va ON va.vereador_id = vd.id
         LEFT JOIN autores a ON a.id = va.autor_id
        ORDER BY nome`,
    ).all(),
  ]);

  return json({
    resultados: (resultados || []).map((r) => r.resultado),
    vereadores: (vereadores || []).map((v) => ({
      valor: slugify(v.nome),
      rotulo: v.nome,
    })),
  });
}
