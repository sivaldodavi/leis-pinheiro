import {
  deslocamento,
  erro,
  json,
  limite,
  padraoBusca,
  semAcentoSQL,
} from "../_lib.js";

const CATEGORIAS = new Set([
  "Infraestrutura",
  "Educação",
  "Saúde",
  "Saneamento",
  "Iluminação",
  "Segurança",
  "Meio Ambiente",
  "Outros",
]);

const STATUS = new Set(["nao", "notif", "resolvido"]);

function texto(valor, maximo) {
  return String(valor == null ? "" : valor).trim().slice(0, maximo);
}

function numeroOuNulo(valor) {
  if (valor === undefined || valor === null || valor === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

// Somente problemas publicados aparecem publicamente.
export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const condicoes = ["p.publicado = 1"];
  const binds = [];

  const categoria = url.searchParams.get("categoria");
  if (categoria && CATEGORIAS.has(categoria)) {
    condicoes.push("p.categoria = ?");
    binds.push(categoria);
  }

  const status = url.searchParams.get("status");
  if (status && STATUS.has(status)) {
    condicoes.push("p.status = ?");
    binds.push(status);
  }

  const bairro = (url.searchParams.get("bairro") || "").trim().slice(0, 100);
  if (bairro) {
    condicoes.push(`${semAcentoSQL("p.bairro")} LIKE ? ESCAPE '\\'`);
    binds.push(padraoBusca(bairro));
  }

  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  if (q) {
    const alvo = padraoBusca(q);
    condicoes.push(`(
      ${semAcentoSQL("p.titulo")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("p.descricao")} LIKE ? ESCAPE '\\'
      OR ${semAcentoSQL("p.bairro")} LIKE ? ESCAPE '\\'
    )`);
    binds.push(alvo, alvo, alvo);
  }

  const onde = `WHERE ${condicoes.join(" AND ")}`;
  const limit = limite(url, 50);
  const offset = deslocamento(url);

  const total = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM mapa_problemas p ${onde}`,
  )
    .bind(...binds)
    .first();

  const { results } = await env.DB.prepare(
    `SELECT p.id, p.codigo, p.titulo, p.descricao, p.categoria, p.bairro,
            p.latitude, p.longitude, p.afeta, p.status, p.data_relato,
            p.data_resolucao, p.apoios,
            (SELECT COUNT(*) FROM mapa_fotos f
              WHERE f.problema_id = p.id AND f.publicado = 1) AS fotos
       FROM mapa_problemas p
       ${onde}
      ORDER BY p.data_relato DESC, p.id DESC
      LIMIT ? OFFSET ?`,
  )
    .bind(...binds, limit, offset)
    .all();

  return json({
    total: total.n,
    limite: limit,
    deslocamento: offset,
    itens: results || [],
  });
}

// Relato do cidadão entra como pendente (publicado = 0) e não coleta
// nenhum dado pessoal ou de contato.
export async function onRequestPost({ env, request }) {
  let corpo;
  try {
    const bruto = await request.text();
    if (bruto.length > 20000) return erro("Relato muito grande.", 413);
    corpo = JSON.parse(bruto);
  } catch {
    return erro("Corpo inválido: envie JSON.", 400);
  }
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) {
    return erro("Corpo inválido: envie um objeto JSON.", 400);
  }

  const titulo = texto(corpo.titulo, 160);
  const descricao = texto(corpo.descricao, 3000);
  const categoria = texto(corpo.categoria, 40);
  const bairro = texto(corpo.bairro, 120);
  const afeta = texto(corpo.afeta, 200);
  const dataRelato = texto(corpo.data_relato, 10);
  const latitude = numeroOuNulo(corpo.latitude);
  const longitude = numeroOuNulo(corpo.longitude);

  if (titulo.length < 5) return erro("Informe um título com ao menos 5 caracteres.");
  if (!CATEGORIAS.has(categoria)) return erro("Categoria inválida.");
  if (bairro.length < 2) return erro("Informe o bairro.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataRelato)) {
    return erro("Informe a data do relato no formato AAAA-MM-DD.");
  }
  if (latitude !== null && (latitude < -90 || latitude > 90)) {
    return erro("Latitude fora do intervalo.");
  }
  if (longitude !== null && (longitude < -180 || longitude > 180)) {
    return erro("Longitude fora do intervalo.");
  }

  const temporario = `PEND-${crypto.randomUUID()}`;
  const resultado = await env.DB.prepare(
    `INSERT INTO mapa_problemas
       (codigo, titulo, descricao, categoria, bairro, latitude, longitude,
        afeta, status, data_relato, publicado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'nao', ?, 0)`,
  )
    .bind(
      temporario,
      titulo,
      descricao,
      categoria,
      bairro,
      latitude,
      longitude,
      afeta,
      dataRelato,
    )
    .run();

  const id = resultado?.meta?.last_row_id;
  const codigo = `MC-${String(id).padStart(4, "0")}`;
  await env.DB.prepare("UPDATE mapa_problemas SET codigo = ? WHERE id = ?")
    .bind(codigo, id)
    .run();

  return json(
    {
      codigo,
      publicado: false,
      mensagem:
        "Relato recebido. Ele será revisado antes de aparecer no mapa.",
    },
    201,
    "no-store",
  );
}
