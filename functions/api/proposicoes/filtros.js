import {
  PROP_TIPO_LABEL,
  json,
  localRotulo,
  rotuloObjeto,
  rotuloTema,
  slugify,
} from "../_lib.js";

// Opções dos seletores da lista. São dicionários pequenos; listas longas
// (locais) ficam limitadas aos 200 termos mais frequentes.
export async function onRequestGet({ env }) {
  const [tipos, anos, situacoes, classes, temas, objetos, locais, autores] =
    await Promise.all([
      env.DB.prepare(
        "SELECT tipo AS valor, COUNT(*) AS n FROM proposicoes GROUP BY tipo ORDER BY n DESC",
      ).all(),
      env.DB.prepare(
        "SELECT ano AS valor, COUNT(*) AS n FROM proposicoes GROUP BY ano ORDER BY ano DESC",
      ).all(),
      env.DB.prepare(
        "SELECT COALESCE(situacao, 'nao_informada') AS valor, COUNT(*) AS n FROM proposicoes GROUP BY 1 ORDER BY n DESC",
      ).all(),
      env.DB.prepare(
        `SELECT p.subtipo AS valor, COALESCE(s.nome, p.subtipo) AS rotulo, COUNT(*) AS n
           FROM proposicoes p
           LEFT JOIN subtipos_ato s ON s.codigo = p.subtipo
          GROUP BY p.subtipo
          ORDER BY n DESC`,
      ).all(),
      env.DB.prepare(
        "SELECT tema AS valor, COUNT(*) AS n FROM proposicoes WHERE tema IS NOT NULL AND tema <> '' GROUP BY tema ORDER BY n DESC",
      ).all(),
      env.DB.prepare(
        `SELECT objeto AS valor, COUNT(*) AS n FROM proposicoes
          WHERE objeto IS NOT NULL AND objeto NOT IN ('', 'nao_identificado', 'nao_aplicavel')
          GROUP BY objeto ORDER BY n DESC`,
      ).all(),
      env.DB.prepare(
        `SELECT local AS valor, COUNT(*) AS n FROM proposicoes
          WHERE local IS NOT NULL AND local <> ''
          GROUP BY local ORDER BY n DESC LIMIT 200`,
      ).all(),
      env.DB.prepare(
        `SELECT a.id, a.nome, COUNT(pa.proposicao_id) AS n
           FROM autores a
           LEFT JOIN proposicao_autor pa ON pa.autor_id = a.id
          GROUP BY a.id
          ORDER BY a.nome
          LIMIT 200`,
      ).all(),
    ]);

  const ordenar = (lista, campo) =>
    (lista.results || []).map((x) => ({
      valor: x.valor ?? x.id,
      rotulo: campo ? campo(x) : x.rotulo ?? x.valor,
      n: x.n,
    }));

  return json({
    tipos: ordenar(tipos, (x) => PROP_TIPO_LABEL[x.valor] || x.valor),
    anos: ordenar(anos, (x) => x.valor || "—"),
    situacoes: situacoes.results || [],
    classes: classes.results || [],
    temas: ordenar(temas, (x) => rotuloTema(x.valor)),
    objetos: ordenar(objetos, (x) => rotuloObjeto(x.valor)),
    locais: ordenar(locais, (x) => localRotulo(x.valor)),
    autores: (autores.results || []).map((a) => ({
      valor: slugify(a.nome),
      rotulo: a.nome,
      n: a.n,
    })),
    categorias: [
      { valor: "exclusiva", rotulo: "Exclusiva" },
      { valor: "dupla", rotulo: "Dupla" },
      { valor: "trio", rotulo: "Trio" },
      { valor: "coletiva", rotulo: "Coletiva (4–9)" },
      { valor: "ampla", rotulo: "Coletiva ampla (10+)" },
    ],
  });
}
