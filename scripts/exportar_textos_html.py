import html
import os
import re
import sqlite3
import unicodedata
from pathlib import Path


BASE = Path(os.environ.get("LEIS_BASE", Path(__file__).resolve().parents[1]))
DB = Path(os.environ.get("LEIS_DB", BASE / "db" / "legislacao_pinheiro.db"))
TEXTOS = BASE / "textos"
TITULO_LINHA = re.compile(r"^[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9 ,.\-ºª]{3,42}$")

NORMA_TIPO_LABEL = {
    "lei_organica": "Lei Orgânica", "codigo_posturas": "Código de Posturas",
    "decreto_legislativo": "Decreto Legislativo", "resolucao": "Resolução",
    "portaria": "Portaria", "lei_ordinaria": "Lei Ordinária",
    "regimento_interno": "Regimento Interno",
}
PROP_TIPO_LABEL = {
    "indicacao": "Indicação", "mocao": "Moção", "requerimento": "Requerimento",
    "projeto_lei_ordinaria": "Projeto de Lei Ordinária",
    "projeto_lei_legislativo": "Projeto de Lei do Legislativo",
    "projeto_decreto_legislativo": "Projeto de Decreto Legislativo",
    "projeto_resolucao": "Projeto de Resolução",
    "emenda_lei_organica": "Emenda à Lei Orgânica",
    "prestacao_contas_executivo": "Prestação de Contas do Executivo",
}


def slugify(value):
    value = unicodedata.normalize("NFKD", (value or "").strip().lower())
    value = "".join(char for char in value if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-") or "proposicao"


def paragraphs(text):
    blocks = [block.strip() for block in re.split(r"\n\s*\n", text or "") if block.strip()]
    result = []
    for block in blocks:
        lines = [line.strip() for line in block.split("\n") if line.strip()]
        current = []
        for line in lines:
            if TITULO_LINHA.match(line) and not line.endswith("."):
                if current:
                    result.append((" ".join(current), False))
                    current = []
                result.append((line, True))
            else:
                current.append(line)
        if current:
            result.append((" ".join(current), False))
    return [(text, is_title) for text, is_title in result if text.strip()]


def attr(name, value):
    return f' {name}="{html.escape(str(value or ""), quote=True)}"'


def paragraph_html(text, class_name, searchable=None):
    extra = ""
    if searchable is not None:
        extra = (
            ' data-busca="true"'
            + attr("data-dispositivo-id", searchable["dispositivo_id"])
            + attr("data-rotulo", searchable["rotulo"])
            + attr("data-tipo-parte", searchable["tipo_parte"])
            + attr("data-identificador", searchable["identificador"])
        )
    return f'<p class="{class_name}"{extra}>{html.escape(text)}</p>'


def body_paragraphs(text, class_name, searchable=None):
    result = []
    for value, is_title in paragraphs(text):
        class_value = "texto-titulo" if is_title else class_name
        result.append(paragraph_html(value, class_value, searchable))
    return result


def normalizar_rotulo(rotulo):
    rotulo = (rotulo or "").strip()
    if re.match(r"^Art\.?\s*\d+[OA]$", rotulo):
        rotulo = rotulo[:-1] + "º"
    return rotulo


def tirar_rotulo(texto, rotulo):
    if not texto or not rotulo:
        return texto
    padrao = re.compile(
        r"^\s*" + re.escape(rotulo) + r"\s*[-–—.:]*\s*", re.IGNORECASE
    )
    return padrao.sub("", texto, count=1).strip() or texto


def render_dispositivo(device, parts):
    device_id = device["id"]
    rotulo = normalizar_rotulo(
        device["rotulo"] or device["titulo"] or device["capitulo"]
        or f"Dispositivo {device['ordem']}"
    )
    result = [f'<section class="dispositivo" id="disp-{device_id}">']

    if parts:
        if parts and parts[0].get("identificador"):
            result.append(
                f'<p class="dispositivo-rotulo-linha">'
                f'<span class="dispositivo-rotulo">{html.escape(rotulo)}</span></p>'
            )
        for index, part in enumerate(parts):
            searchable = {
                "dispositivo_id": device_id,
                "rotulo": rotulo,
                "tipo_parte": part["tipo"],
                "identificador": part["identificador"],
            }
            ident = normalizar_rotulo(part["identificador"] or "")
            texto = part["texto"] or ""
            if index == 0 and part["tipo"] == "caput":
                texto = tirar_rotulo(texto, rotulo)
            prefix = ""
            if ident:
                prefix = (
                    '<span class="dispositivo-rotulo-sub">'
                    + html.escape(ident)
                    + " </span>"
                )
            elif index == 0:
                prefix = (
                    '<span class="dispositivo-rotulo">'
                    + html.escape(rotulo)
                    + " </span>"
                )
            paragraphs_html = body_paragraphs(texto, "texto-paragrafo", searchable)
            if paragraphs_html and prefix:
                paragraphs_html[0] = paragraphs_html[0].replace(
                    ">", ">" + prefix, 1
                )
            result.extend(paragraphs_html)
    elif device["texto"]:
        searchable = {
            "dispositivo_id": device_id,
            "rotulo": rotulo,
            "tipo_parte": "caput",
            "identificador": "",
        }
        texto = tirar_rotulo(device["texto"], rotulo)
        paragraphs_html = body_paragraphs(texto, "texto-paragrafo", searchable)
        if paragraphs_html:
            paragraphs_html[0] = paragraphs_html[0].replace(
                ">", ">" + f'<span class="dispositivo-rotulo">{html.escape(rotulo)}</span> ', 1
            )
        result.extend(paragraphs_html)

    result.append("</section>")
    return result


def render_norma(norm, devices, parts_by_device, pending=False):
    if pending:
        return [
            '<article class="texto-legal" data-tem-texto="false">',
            '<p class="texto-indisponivel">A transcrição está pendente de revisão. '
            "Consulte o documento original.</p>",
            "</article>",
        ]

    sections = []
    has_text = False
    sections.append('<header class="texto-cabecalho">')
    sections.append(
        '<p class="texto-ato">%s nº %s</p>'
        % (html.escape(NORMA_TIPO_LABEL.get(norm["tipo"] or "", (norm["tipo"] or "Norma").replace("_", " ").title())), html.escape(norm["numero"] or ""))
    )
    sections.append(
        '<h1 class="texto-ementa">%s</h1>'
        % html.escape(norm["ementa"] or norm["id"])
    )
    meta = []
    if norm.get("data"):
        meta.append("Data: %s" % html.escape(norm["data"]))
    if norm.get("situacao"):
        meta.append("Situação: %s" % html.escape((norm["situacao"] or "").capitalize()))
    if meta:
        sections.append('<p class="texto-meta">%s</p>' % " · ".join(meta))
    sections.append("</header>")

    if devices:
        sections.append('<nav class="sumario-legislativo" aria-label="Índice da norma">')
        sections.append("<details><summary>Índice de artigos e dispositivos</summary><ol>")
        for device in devices:
            label = normalizar_rotulo(device["rotulo"] or device["titulo"] or device["capitulo"] or f"Dispositivo {device['ordem']}")
            sections.append(
                f'<li><a href="#disp-{device["id"]}">{html.escape(label)}</a></li>'
            )
        sections.extend(["</ol></details>", "</nav>"])
        for device in devices:
            rendered = render_dispositivo(device, parts_by_device.get(device["id"], []))
            has_text = has_text or any('data-busca="true"' in line for line in rendered)
            sections.extend(rendered)
    elif norm["texto_integral"]:
        paragraphs_html = body_paragraphs(norm["texto_integral"], "texto-paragrafo")
        has_text = bool(paragraphs_html)
        sections.extend(paragraphs_html)

    if not has_text:
        sections.append(
            '<p class="texto-indisponivel">A transcrição integral desta norma '
            "não está disponível. Consulte o documento original.</p>"
        )
    return [
        f'<article class="texto-legal" data-tem-texto="{str(has_text).lower()}">',
        *sections,
        "</article>",
    ]


def render_proposicao(prop, justification, devices, parts_by_device):
    sections = []
    has_text = False
    sections.append('<header class="texto-cabecalho">')
    sections.append(
        '<p class="texto-ato">%s %s</p>'
        % (html.escape(PROP_TIPO_LABEL.get(prop["tipo"] or "", (prop["tipo"] or "Proposição").replace("_", " ").title())), html.escape(prop["identificacao"] or ""))
    )
    sections.append(
        '<h1 class="texto-ementa">%s</h1>'
        % html.escape(prop.get("ementa") or prop.get("identificacao") or "")
    )
    meta = []
    if prop.get("situacao"):
        meta.append("Situação: %s" % html.escape((prop["situacao"] or "").capitalize().replace("_", " ")))
    if meta:
        sections.append('<p class="texto-meta">%s</p>' % " · ".join(meta))
    sections.append("</header>")
    if justification:
        paragraphs_html = body_paragraphs(
            justification, "texto-paragrafo proposicao-paragrafo"
        )
        has_text = bool(paragraphs_html)
        sections.extend(paragraphs_html)
    if devices:
        sections.append('<section class="dispositivos-proposicao">')
        sections.append("<h2>Dispositivos</h2>")
        for device in devices:
            rendered = render_dispositivo(device, parts_by_device.get(device["id"], []))
            has_text = has_text or any('data-busca="true"' in line for line in rendered)
            sections.extend(rendered)
        sections.append("</section>")
    if not has_text:
        sections.append(
            '<p class="texto-indisponivel">A transcrição integral desta proposição '
            "não está disponível no acervo digital.</p>"
        )
    return [
        f'<article class="texto-legal" data-tem-texto="{str(has_text).lower()}">',
        *sections,
        "</article>",
    ]


def main():
    if not DB.is_file():
        raise SystemExit(f"Banco não encontrado: {DB}")
    if TEXTOS.exists():
        raise SystemExit(
            f"A pasta {TEXTOS} já existe; a exportação não sobrescreve arquivos."
        )

    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    try:
        required = {
            "normas": "texto_integral",
            "dispositivos": "texto",
            "dispositivo_partes": "texto",
            "justificativas": "justificativa",
        }
        for table, column in required.items():
            columns = {
                row["name"] for row in conn.execute(f'PRAGMA table_info("{table}")')
            }
            if column not in columns:
                raise SystemExit(f"Coluna necessária para exportação ausente: {table}.{column}")
            total = conn.execute(
                f'SELECT COALESCE(SUM(length(COALESCE("{column}", ""))), 0) FROM "{table}"'
            ).fetchone()[0]
            if not total:
                raise SystemExit(f"Sem texto para exportar em {table}.{column}.")

        norms = conn.execute("SELECT * FROM normas ORDER BY id").fetchall()
        sources = {
            row["id"]: row
            for row in conn.execute("SELECT id, metodo_texto FROM fontes").fetchall()
        }
        all_devices = conn.execute(
            "SELECT * FROM dispositivos ORDER BY ordem, id"
        ).fetchall()
        parts = conn.execute(
            "SELECT * FROM dispositivo_partes ORDER BY ordem, id"
        ).fetchall()
        justifications = {
            row["proposicao_id"]: row["justificativa"] or ""
            for row in conn.execute(
                "SELECT proposicao_id, justificativa FROM justificativas ORDER BY proposicao_id"
            ).fetchall()
        }
        props = conn.execute(
            "SELECT id, identificacao, tipo, situacao, ementa FROM proposicoes ORDER BY ano DESC, id DESC"
        ).fetchall()
    finally:
        conn.close()

    devices_by_norma = {}
    devices_by_prop = {}
    for row in all_devices:
        device = dict(row)
        if device["norma_id"]:
            devices_by_norma.setdefault(device["norma_id"], []).append(device)
        elif device["proposicao_id"]:
            devices_by_prop.setdefault(device["proposicao_id"], []).append(device)
    parts_by_device = {}
    for row in parts:
        parts_by_device.setdefault(row["dispositivo_id"], []).append(dict(row))

    outputs = {}
    review_outputs = {}
    for norm in norms:
        norm = dict(norm)
        slug = norm["id"].lower()
        source = sources.get(norm["fonte_id"])
        pending = bool(
            source and "pendente_revisao" in (source["metodo_texto"] or "")
        )
        devices = devices_by_norma.get(norm["id"], [])
        outputs[f"normas/{slug}.html"] = render_norma(
            norm, [] if pending else devices, parts_by_device, pending
        )
        if pending and devices:
            review_outputs[f"revisao/normas/{slug}.html"] = render_norma(
                norm, devices, parts_by_device
            )

    used = {}
    for prop in props:
        prop = dict(prop)
        slug = slugify(prop["identificacao"])
        if slug in used:
            used[slug] += 1
            slug = f"{slug}-{used[slug]}"
        else:
            used[slug] = 1
        devices = devices_by_prop.get(prop["id"], [])
        outputs[f"proposicoes/{slug}.html"] = render_proposicao(
            prop,
            justifications.get(prop["id"], ""),
            devices,
            parts_by_device,
        )

    for relative, lines in {**outputs, **review_outputs}.items():
        target = TEXTOS / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(
        "Exportados %d HTMLs públicos (%d normas, %d proposições) e %d "
        "transcrições pendentes mantidas fora do site."
        % (
            len(outputs),
            len(norms),
            len(props),
            len(review_outputs),
        )
    )


if __name__ == "__main__":
    main()
