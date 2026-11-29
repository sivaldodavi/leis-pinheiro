import { erro, json } from "../../_lib.js";

// Ficha pública de um problema. Só dados publicados; correções internas,
// fotos pendentes e comentários não aprovados ficam de fora.
export async function onRequestGet({ env, params }) {
  const chave = decodeURIComponent(params.codigo || "");
  if (!/^[A-Za-z0-9-]{3,40}$/.test(chave)) {
    return erro("Código inválido.", 400);
  }

  const problema = await env.DB.prepare(
    `SELECT id, codigo, titulo, descricao, categoria, bairro, latitude,
            longitude, afeta, status, data_relato, data_resolucao, apoios,
            criado_em
       FROM mapa_problemas
      WHERE publicado = 1 AND (codigo = ? OR CAST(id AS TEXT) = ?)`,
  )
    .bind(chave, chave)
    .first();

  if (!problema) return erro("Problema não encontrado.", 404);

  const [
    { results: fotos },
    { results: eventos },
    { results: acoes },
    { results: opinioes },
    { results: comentarios },
    { results: oficios },
    { results: materias },
  ] = await Promise.all([
    env.DB.prepare(
      `SELECT chave_r2, tipo, data_foto FROM mapa_fotos
        WHERE problema_id = ? AND publicado = 1
        ORDER BY data_foto, id LIMIT 200`,
    )
      .bind(problema.id)
      .all(),
    env.DB.prepare(
      `SELECT data, tipo, descricao, fonte_url, oficio_protocolo, materia_id
         FROM mapa_eventos
        WHERE problema_id = ? AND publicado = 1
        ORDER BY data, id LIMIT 200`,
    )
      .bind(problema.id)
      .all(),
    env.DB.prepare(
      `SELECT titulo, esfera, tipo, status, data, fato, fonte_nome, fonte_url,
              versao_prefeitura, proximos_passos
         FROM mapa_acoes
        WHERE problema_id = ? AND publicado = 1
        ORDER BY data DESC, id DESC LIMIT 200`,
    )
      .bind(problema.id)
      .all(),
    env.DB.prepare(
      `SELECT texto, data, fonte_url FROM mapa_opinioes
        WHERE problema_id = ? AND publicado = 1
        ORDER BY data DESC, id DESC LIMIT 200`,
    )
      .bind(problema.id)
      .all(),
    env.DB.prepare(
      `SELECT texto, criado_em FROM mapa_comentarios
        WHERE problema_id = ? AND publicado = 1
        ORDER BY criado_em, id LIMIT 200`,
    )
      .bind(problema.id)
      .all(),
    env.DB.prepare(
      `SELECT protocolo, orgao, esfera, data_envio, prazo_dias,
              resposta_data, resposta_texto
         FROM mapa_oficios
        WHERE problema_id = ?
        ORDER BY data_envio, protocolo LIMIT 200`,
    )
      .bind(problema.id)
      .all(),
    env.DB.prepare(
      `SELECT materia_id FROM mapa_problema_materia
        WHERE problema_id = ? LIMIT 200`,
    )
      .bind(problema.id)
      .all(),
  ]);

  return json({
    ...problema,
    fotos: fotos || [],
    eventos: eventos || [],
    acoes: acoes || [],
    opinioes: opinioes || [],
    comentarios: comentarios || [],
    oficios: oficios || [],
    materias: (materias || []).map((m) => ({ materia_id: m.materia_id })),
  });
}
