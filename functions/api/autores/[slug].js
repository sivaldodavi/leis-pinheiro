import {
  PROP_TIPO_LABEL,
  TSE_AJUDA,
  cleanWs,
  erro,
  humaniza,
  json,
  labelTse,
  localRotulo,
  placeholders,
  rotuloObjeto,
  rotuloTema,
  slugify,
} from "../_lib.js";
import { carregarSubtipos } from "../_proposicoes.js";

function normNome(valor) {
  return cleanWs(valor)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function displayNome(valor) {
  const s = cleanWs(valor);
  if (!s || s !== s.toUpperCase()) return s;
  const particulas = new Set([
    "de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "em", "no",
    "na", "nos", "nas", "ao", "aos", "pela", "pelo", "pelas", "pelos",
    "deste", "desta", "neste", "nesta",
  ]);
  return s
    .split(" ")
    .map((palavra, i) => {
      const nucleo = palavra.replace(/^[^\wÀ-ÿ]+|[^\wÀ-ÿ]+$/g, "");
      if (!nucleo) return palavra;
      const minuscula = nucleo.toLowerCase();
      if (i > 0 && particulas.has(minuscula)) {
        return palavra.replace(nucleo, minuscula);
      }
      if (minuscula.length <= 3 && nucleo === nucleo.toUpperCase()) {
        return palavra;
      }
      return palavra.replace(
        nucleo,
        minuscula.charAt(0).toUpperCase() + minuscula.slice(1),
      );
    })
    .join(" ");
}

function ordenarPorValor(objeto) {
  return Object.fromEntries(
    Object.entries(objeto).sort((a, b) => b[1] - a[1]),
  );
}

function somar(mapa, chave) {
  if (!chave) return;
  mapa[chave] = (mapa[chave] || 0) + 1;
}

export async function onRequestGet({ env, params }) {
  const chave = decodeURIComponent(params.slug || "");

  let autor;
  if (/^\d+$/.test(chave)) {
    autor = await env.DB.prepare(
      "SELECT id, nome FROM autores WHERE id = ?",
    )
      .bind(Number(chave))
      .first();
  } else {
    const { results } = await env.DB.prepare(
      "SELECT id, nome FROM autores ORDER BY nome",
    ).all();
    autor = (results || []).find((a) => slugify(a.nome) === slugify(chave));
  }

  if (!autor) return erro("Autor não encontrado.", 404);

  const [
    { results: mandatos },
    { results: vinculos },
    totalSessoes,
    { results: propriedades },
    { results: coautores },
    { results: contagensAutores },
    subtipos,
  ] = await Promise.all([
    env.DB.prepare(
      "SELECT * FROM autor_mandato WHERE autor_id = ? ORDER BY ano_eleicao",
    )
      .bind(autor.id)
      .all(),
    env.DB.prepare(
      `SELECT va.vereador_id, vp.partido_final
         FROM vereador_autor va
         LEFT JOIN vereador_partido vp ON vp.vereador_id = va.vereador_id
        WHERE va.autor_id = ?`,
    )
      .bind(autor.id)
      .all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM sessao").first(),
    env.DB.prepare(
      `SELECT p.id, p.tipo, p.subtipo, p.situacao, p.ano, p.tema, p.objeto, p.local
         FROM proposicao_autor pa
         JOIN proposicoes p ON p.id = pa.proposicao_id
        WHERE pa.autor_id = ?`,
    )
      .bind(autor.id)
      .all(),
    env.DB.prepare(
      `SELECT a.nome, COUNT(*) AS n
         FROM proposicao_autor pa
         JOIN proposicao_autor pb ON pb.proposicao_id = pa.proposicao_id
                                 AND pb.autor_id <> pa.autor_id
         JOIN autores a ON a.id = pb.autor_id
        WHERE pa.autor_id = ?
        GROUP BY a.nome
        ORDER BY n DESC, a.nome
        LIMIT 10`,
    )
      .bind(autor.id)
      .all(),
    env.DB.prepare(
      `SELECT pa.proposicao_id,
              (SELECT COUNT(*) FROM proposicao_autor x
                WHERE x.proposicao_id = pa.proposicao_id) AS n
         FROM proposicao_autor pa
        WHERE pa.autor_id = ?`,
    )
      .bind(autor.id)
      .all(),
    carregarSubtipos(env),
  ]);

  const listaMandatos = (mandatos || []).map((m) => {
    const nomeTse = displayNome(m.nome_tse);
    return {
      ano_eleicao: m.ano_eleicao,
      legislatura: m.legislatura,
      partido: m.partido,
      cargo: m.cargo,
      votos: m.votos,
      eleito: m.eleito,
      situacao_tse: m.situacao_tse,
      situacao_label: labelTse(m.situacao_tse),
      situacao_ajuda: TSE_AJUDA[(m.situacao_tse || "").toUpperCase()] || "",
      nome_tse: m.nome_tse,
      nome_tse_display: nomeTse,
      nome_tse_igual: Boolean(
        m.nome_tse && normNome(m.nome_tse) === normNome(autor.nome),
      ),
    };
  });

  const ultimo = listaMandatos[listaMandatos.length - 1] || {};
  const fotoMandato = [...(mandatos || [])].reverse().find((m) => m.foto);
  const vids = (vinculos || []).map((v) => v.vereador_id);
  const partidoCamara = (vinculos || []).find((v) => v.partido_final)
    ?.partido_final || "";

  let presencas = 0;
  let sessoesPresentes = [];
  let votos = [];
  if (vids.length) {
    const marcas = placeholders(vids);
    const [presencaTotal, sessoesRows, votosRows] = await Promise.all([
      env.DB.prepare(
        `SELECT COUNT(DISTINCT sessao_id) AS n FROM presenca
          WHERE vereador_id IN (${marcas})`,
      )
        .bind(...vids)
        .first(),
      env.DB.prepare(
        `SELECT DISTINCT s.id, s.data, s.tipo, s.numero
           FROM presenca p
           JOIN sessao s ON s.id = p.sessao_id
          WHERE p.vereador_id IN (${marcas})
          ORDER BY s.data DESC, s.id DESC
          LIMIT 5`,
      )
        .bind(...vids)
        .all(),
      env.DB.prepare(
        `SELECT DISTINCT votacao_id, voto FROM voto
          WHERE vereador_id IN (${marcas})`,
      )
        .bind(...vids)
        .all(),
    ]);
    presencas = presencaTotal?.n || 0;
    sessoesPresentes = (sessoesRows.results || []).map((s) => ({
      slug: `${s.data}-${slugify(s.tipo)}-${String(s.numero).padStart(3, "0")}`,
      data: s.data,
      tipo: s.tipo,
      numero: s.numero,
    }));
    votos = votosRows.results || [];
  }

  const props = propriedades || [];
  const nAutoresPorProp = new Map(
    (contagensAutores || []).map((c) => [c.proposicao_id, c.n]),
  );

  const stats = {
    total: props.length,
    aprovadas: 0,
    rejeitadas: 0,
    com_situacao: 0,
    taxa_aprovacao: 0,
    by_year: {},
    by_tipo: {},
    by_familia: {},
    by_situacao: {},
    by_classe: {},
    by_tema: {},
    by_objeto: {},
    by_local: {},
  };

  const impacto = {
    n_total: props.length,
    n_exclusiva: 0,
    n_dupla: 0,
    n_trio: 0,
    n_coletiva: 0,
    n_ampla: 0,
    autoria_equivalente: 0,
    taxa_exclusividade: 0,
    peso_medio: 0,
    anos: {},
    tipos: {},
  };

  for (const p of props) {
    const ano = String(p.ano || "");
    if (/^\d{4}$/.test(ano) && Number(ano) >= 2000 && Number(ano) <= 2030) {
      somar(stats.by_year, ano);
    }
    somar(
      stats.by_tipo,
      PROP_TIPO_LABEL[p.tipo] || p.tipo || "Não informado",
    );
    const classe =
      subtipos[p.subtipo]?.nome || humaniza(p.subtipo) || "Outro ato";
    somar(stats.by_classe, classe);
    somar(stats.by_tema, p.tema ? rotuloTema(p.tema) : "");
    somar(stats.by_objeto, p.objeto ? rotuloObjeto(p.objeto) : "");
    somar(stats.by_local, p.local ? localRotulo(p.local) : "");
    const situacao = p.situacao || "nao_informada";
    somar(stats.by_situacao, situacao);
    if (situacao.toLowerCase().includes("aprovada")) stats.aprovadas += 1;
    if (situacao.toLowerCase().includes("rejeitada")) stats.rejeitadas += 1;

    const n = Math.max(nAutoresPorProp.get(p.id) || 1, 1);
    impacto.autoria_equivalente += 1 / n;
    somar(impacto.anos, ano);
    somar(
      impacto.tipos,
      PROP_TIPO_LABEL[p.tipo] || p.tipo || "Não informado",
    );
    if (n <= 1) impacto.n_exclusiva += 1;
    else if (n === 2) impacto.n_dupla += 1;
    else if (n === 3) impacto.n_trio += 1;
    else if (n < 10) impacto.n_coletiva += 1;
    else impacto.n_ampla += 1;
  }

  stats.com_situacao =
    stats.total - (stats.by_situacao.nao_informada || 0);
  stats.taxa_aprovacao = stats.com_situacao
    ? Math.round((100 * stats.aprovadas) / stats.com_situacao)
    : 0;
  for (const campo of [
    "by_tipo", "by_situacao", "by_classe", "by_tema", "by_objeto", "by_local",
  ]) {
    stats[campo] = ordenarPorValor(stats[campo]);
  }
  stats.by_year = Object.fromEntries(
    Object.entries(stats.by_year).sort((a, b) => a[0].localeCompare(b[0])),
  );

  const filtros = {
    tipos: [...new Set(props.map((p) => PROP_TIPO_LABEL[p.tipo] || p.tipo || ""))]
      .filter(Boolean)
      .sort(),
    anos: [...new Set(props.map((p) => String(p.ano || "")))]
      .filter(Boolean)
      .sort()
      .reverse(),
    classes: [...new Set(
      props.map(
        (p) => subtipos[p.subtipo]?.nome || humaniza(p.subtipo) || "Outro ato",
      ),
    )].sort(),
  };

  impacto.taxa_exclusividade =
    impacto.n_total > 0 ? impacto.n_exclusiva / impacto.n_total : 0;
  impacto.peso_medio =
    impacto.n_total > 0 ? impacto.autoria_equivalente / impacto.n_total : 0;

  const parceiros = (coautores || []).map((c) => ({
    nome: c.nome,
    slug: slugify(c.nome),
    n: c.n,
  }));

  const votosFavor = votos.filter((v) => v.voto === "A Favor").length;
  const votosContra = votos.filter((v) => v.voto === "Contra").length;
  const abstencoes = votos.filter((v) => v.voto === "Abstenção").length;

  return json({
    id: autor.id,
    nome: autor.nome,
    slug: slugify(autor.nome),
    foto: fotoMandato?.foto || "",
    foto_ano: fotoMandato?.ano_eleicao || null,
    partido: ultimo.partido || "",
    partido_camara: partidoCamara,
    atual: listaMandatos.some((m) => m.ano_eleicao === 2024 && m.eleito),
    anterior: listaMandatos.some((m) => m.ano_eleicao === 2020 && m.eleito),
    legislaturas: [
      ...new Set(
        listaMandatos.filter((m) => m.eleito).map((m) => m.legislatura),
      ),
    ],
    votos: ultimo.votos,
    ano_tse: ultimo.ano_eleicao || null,
    situacao_tse: ultimo.situacao_tse || "",
    situacao_tse_label: ultimo.situacao_label || "",
    situacao_tse_ajuda: ultimo.situacao_ajuda || "",
    nome_urna: ultimo.nome_urna || "",
    nome_urna_display: displayNome(ultimo.nome_urna),
    nome_urna_igual: Boolean(
      ultimo.nome_urna && normNome(ultimo.nome_urna) === normNome(autor.nome),
    ),
    fonte_url: ultimo.fonte_url || "",
    n_proposicoes: props.length,
    presencas,
    pct_presenca: totalSessoes?.n
      ? Math.round((100 * presencas) / totalSessoes.n)
      : 0,
    total_sessoes: totalSessoes?.n || 0,
    votos_favor: votosFavor,
    votos_contra: votosContra,
    abstencoes,
    stats,
    impacto,
    impacto_equivalente_label: impacto.autoria_equivalente
      .toFixed(1)
      .replace(".", ","),
    n_coletivas: impacto.n_coletiva + impacto.n_ampla,
    parceiros,
    mandatos: listaMandatos,
    ultimas_sessoes: sessoesPresentes,
    filtros,
    destaques: [],
  });
}
