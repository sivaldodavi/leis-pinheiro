import { cleanWs, rotuloTipoNorma } from "./_lib.js";

// Termo procurado na ementa para achar um exemplo real de cada verbo,
// igual ao que o gen.py fazia ao montar o glossário.
const BUSCA_VERBO = {
  criar: "cria",
  instituir: "institui",
  "regulamentar / dispor sobre": "regulamenta",
  denominar: "denomina",
  reconhecer: "reconhece",
  suspender: "suspende",
  "alterar / dar nova redação": "altera",
  revogar: "revoga",
  designar: "designa",
  julgar: "julga",
  "requerer / indicar": "indica",
  "homenagear / aplaudir": "aplausos",
};

export async function carregarGlossario(env, limite = 200) {
  const [{ results: verbetes }, { results: normas }] = await Promise.all([
    env.DB.prepare(
      "SELECT verbo, definicao, exemplo FROM glossario ORDER BY verbo LIMIT ?",
    )
      .bind(limite)
      .all(),
    env.DB.prepare(
      `SELECT id, numero, tipo, data, ementa FROM normas
        WHERE ementa IS NOT NULL AND trim(ementa) <> ''
        ORDER BY data DESC`,
    ).all(),
  ]);

  const normalizadas = (normas || []).map((n) => ({
    ...n,
    ementaBusca: String(n.ementa || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, ""),
  }));

  return (verbetes || []).map((r) => {
    const verbo = cleanWs(r.verbo);
    const termo = (
      BUSCA_VERBO[verbo.toLowerCase()] || verbo.split(" / ")[0] || ""
    )
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "");
    const alvo = termo
      ? normalizadas.find((n) => n.ementaBusca.includes(termo))
      : null;
    return {
      verbo,
      definicao: cleanWs(r.definicao),
      exemplo: cleanWs(r.exemplo),
      norma: alvo
        ? {
            id: alvo.id,
            slug: String(alvo.id).toLowerCase(),
            numero: alvo.numero,
            tipo_label: rotuloTipoNorma(alvo.tipo),
            data: alvo.data,
            ementa: cleanWs(alvo.ementa),
          }
        : null,
    };
  });
}
