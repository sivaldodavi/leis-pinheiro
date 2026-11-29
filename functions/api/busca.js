import {
  cleanWs,
  json,
  limite,
  padraoBusca,
  semAcentoSQL,
} from "./_lib.js";

// Busca no texto dos dispositivos, no lugar do antigo busca.json (1,6 MB).
export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const q = cleanWs(url.searchParams.get("q") || "").slice(0, 100);
  if (q.length < 2) {
    return json({ q, total: 0, itens: [] });
  }

  const alvo = padraoBusca(q);
  const limit = limite(url, 60);

  const { results } = await env.DB.prepare(
    `SELECT p.id AS parte_id, p.tipo, p.identificador, p.texto,
            d.id AS dispositivo_id, d.rotulo, d.norma_id,
            n.numero AS norma_numero
       FROM dispositivo_partes p
       JOIN dispositivos d ON d.id = p.dispositivo_id
       JOIN normas n ON n.id = d.norma_id
      WHERE ${semAcentoSQL("p.texto")} LIKE ? ESCAPE '\\'
         OR ${semAcentoSQL("d.texto")} LIKE ? ESCAPE '\\'
         OR ${semAcentoSQL("d.rotulo")} LIKE ? ESCAPE '\\'
         OR ${semAcentoSQL("p.identificador")} LIKE ? ESCAPE '\\'
         OR ${semAcentoSQL("n.numero")} LIKE ? ESCAPE '\\'
      ORDER BY n.data DESC, d.ordem, p.ordem
      LIMIT ?`,
  )
    .bind(alvo, alvo, alvo, alvo, alvo, limit)
    .all();

  return json({
    q,
    total: (results || []).length,
    itens: (results || []).map((r) => ({
      norma_id: r.norma_id,
      norma_slug: String(r.norma_id || "").toLowerCase(),
      norma_numero: r.norma_numero,
      dispositivo_id: r.dispositivo_id,
      rotulo: r.rotulo || "",
      anchor: `disp-${r.dispositivo_id}`,
      tipo_parte: r.tipo || "caput",
      identificador: r.identificador || "",
      texto: cleanWs(r.texto),
    })),
  });
}
