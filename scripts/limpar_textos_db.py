import os
import re
import shutil
import sqlite3
import unicodedata
from pathlib import Path

BASE = Path(os.environ.get("LEIS_BASE", Path(__file__).resolve().parents[1]))
DB = Path(os.environ.get("LEIS_DB", BASE / "db" / "legislacao_pinheiro.db"))
TEXTOS = BASE / "textos"
BACKUP = DB.with_name(DB.name + ".pre-texto")


def slugify(value):
    return re.sub(r"[^a-z0-9]+", "-", (value or "").strip().lower()).strip("-") or "proposicao"


def verificar():
    if not TEXTOS.is_dir():
        raise SystemExit(f"Pasta de textos ausente: {TEXTOS}")
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    try:
        normas = [r["id"] for r in conn.execute("SELECT id FROM normas").fetchall()]
        for nid in normas:
            alvo = TEXTOS / "normas" / f"{nid.lower()}.html"
            if not alvo.is_file() or not alvo.read_text(encoding="utf-8").strip():
                raise SystemExit(f"HTML de norma ausente ou vazio: {alvo}")

        proposicoes = conn.execute(
            "SELECT id, identificacao FROM proposicoes ORDER BY ano DESC, id DESC"
        ).fetchall()
        usados = {}
        for row in proposicoes:
            slug = slugify(row["identificacao"])
            if slug in usados:
                usados[slug] += 1
                slug = f"{slug}-{usados[slug]}"
            else:
                usados[slug] = 1
            alvo = TEXTOS / "proposicoes" / f"{slug}.html"
            if not alvo.is_file() or not alvo.read_text(encoding="utf-8").strip():
                raise SystemExit(f"HTML de proposição ausente ou vazio: {alvo}")

        print(f"Verificados {len(normas)} normas e {len(proposicoes)} proposições.")
    finally:
        conn.close()


def main():
    verificar()
    if BACKUP.exists():
        raise SystemExit(f"Backup já existe: {BACKUP}")
    shutil.copy2(DB, BACKUP)
    print(f"Backup criado em {BACKUP}")

    conn = sqlite3.connect(DB)
    try:
        antes = {
            "normas.texto_integral": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(texto_integral,''))),0) FROM normas"
            ).fetchone()[0],
            "dispositivos.texto": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(texto,''))),0) FROM dispositivos"
            ).fetchone()[0],
            "dispositivo_partes.texto": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(texto,''))),0) FROM dispositivo_partes"
            ).fetchone()[0],
            "justificativas.justificativa": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(justificativa,''))),0) FROM justificativas"
            ).fetchone()[0],
        }
        conn.execute("UPDATE normas SET texto_integral = NULL")
        conn.execute("UPDATE dispositivos SET texto = NULL")
        conn.execute("UPDATE dispositivo_partes SET texto = NULL")
        conn.execute("UPDATE justificativas SET justificativa = NULL")
        conn.commit()
        conn.execute("VACUUM")
        depois = {
            "normas.texto_integral": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(texto_integral,''))),0) FROM normas"
            ).fetchone()[0],
            "dispositivos.texto": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(texto,''))),0) FROM dispositivos"
            ).fetchone()[0],
            "dispositivo_partes.texto": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(texto,''))),0) FROM dispositivo_partes"
            ).fetchone()[0],
            "justificativas.justificativa": conn.execute(
                "SELECT COALESCE(SUM(length(COALESCE(justificativa,''))),0) FROM justificativas"
            ).fetchone()[0],
        }
        print("Caracteres removidos:")
        for campo in antes:
            print(f"  {campo}: {antes[campo]} -> {depois[campo]}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
