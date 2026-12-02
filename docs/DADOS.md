# Dados

## Snapshot atual

| Indicador | Total |
| --- | ---: |
| Normas | 109 |
| Dispositivos publicados | 1.252 |
| Proposições | 1.911 |
| Autores | 34 |
| Vereadores | 33 |
| Sessões | 246 |
| Presenças | 3.205 |
| Matérias de sessão | 1.825 |
| Votações | 416 |
| Votos nominais | 5.441 |
| PDFs no R2 | 1.745 |

Período: **27/03/2023 a 25/11/2026**.

O banco tem `PRAGMA integrity_check = ok` no snapshot publicado.

## Entidades

### Normas e dispositivos

Cada norma tem identificação, tipo, número, data, situação, ementa e, quando disponível, texto integral e dispositivos. O site publica 1.252 dispositivos; o banco contém 1.503 registros, incluindo estruturas auxiliares de numeração e hierarquia.

### Proposições

As proposições cobrem indicações, moções, requerimentos, projetos de lei, projetos de decreto legislativo, projetos de resolução, emendas e prestações de contas. Cada registro pode ter:

- identificação e ano;
- tipo e classe;
- situação;
- ementa/assunto;
- autores;
- tema, objeto e local;
- texto integral ou justificativa;
- arquivo PDF de origem;
- vínculo com sessões e votações.

### Autores e vereadores

`autores` representa quem assina proposições, incluindo o Executivo e outros órgãos. `vereador` representa os parlamentares e seus mandatos. O vínculo `vereador_autor` conecta as duas visões.

Os dados eleitorais vêm do TSE: nome de urna, nome completo, partido, votos, situação da candidatura e legislatura. Quando um autor não tem correspondência direta com um vereador, o perfil é mantido separado.

### Sessões, presenças e votações

- `sessao`: 246 sessões, com data, tipo e número.
- `presenca`: 3.205 registros de presença.
- `materia`: 1.825 matérias registradas nos relatórios.
- `votacao`: 416 votações.
- `voto`: 5.441 votos nominais.

As votações são exibidas por sessão e por proposição. O voto nominal é preservado com o nome do vereador e o resultado.

## Correspondência entre matérias e proposições

O processo de unificação adotou estas regras:

1. Matérias com identificação compatível foram ligadas a proposições existentes.
2. Matérias sem correspondência e com ano válido viraram novas proposições com `origem_registro = 'relatorio'`.
3. Matérias com ano inválido ficaram fora de `proposicoes` e foram registradas em `docs/audit/observacao.json` como exceção.
4. Autores sem perfil correspondente receberam um novo registro em `autores`.

Resultado do snapshot:

- **1.819 matérias mapeadas** para proposições;
- **155 proposições novas** vindas dos relatórios;
- **6 matérias com ano inválido** fora da base de proposições;
- **2 autorias novas** pendentes de revisão.

## PDFs

O acervo documental tem 1.745 PDFs no Cloudflare R2:

- **1.445** documentos de proposições e normas em `documentos/`;
- **300** relatórios de sessões em `relatorios/`.

O site referencia **1.440 URLs únicas** de proposições e normas. Os 300 relatórios estão armazenados, mas não são linkados nas telas do site. Cinco documentos do acervo não aparecem em links no snapshot atual.

Os PDFs não são versionados no Git. O `gen.py` monta as URLs a partir de `PDF_BASE`; o restante do acervo é publicado no R2.

### LDO 2027

A Lei nº 3.001/2026 (LDO do exercício de 2027) está cadastrada com metadados e PDF original no R2. O banco auxiliar foi importado ao D1 em tabelas `ldo_2027_*_ocr`, em estado `ocr_pendente_revisao`. Ele contém 49 programas, 49 descrições, 421 ações e 50 artigos. Como há erros e duplicações na extração, esses textos e números não alimentam as páginas públicas até serem conferidos contra o PDF.

**Como lidar com o OCR (LDO):**
1. Abrir o PDF original no R2 (`documentos/.../LDO_2027_Lei_3001_2026.pdf`).
2. Comparar cada programa/ação com o PDF; corrigir texto e números nas tabelas `ldo_2027_*_ocr`.
3. Marcar como revisado (mudar `ocr_pendente_revisao` → `revisado`).
4. Só então liberar para as páginas públicas.

Enquanto não revisado, o site exibe apenas metadados + link do PDF.

### PPA 2026–2029 e Plano Diretor

Os PDFs originais da Lei nº 2.981/2025 (PPA) e da Lei nº 2.467/2008 (Plano Diretor) estão no R2 e vinculados às páginas do site de leis. O PPA está cadastrado apenas com metadados; seu OCR não foi processado nesta etapa. A transcrição do Plano Diretor permanece oculta e sua revisão fica pendente. Nenhum texto OCR adicional ou dado derivado desses documentos foi inserido no D1.

**Como lidar com OCR (PPA / Plano Diretor):**
1. **PPA**: processar o OCR do PDF (`documentos/planejamento/PPA_2026-2029_Lei_2981_2025.pdf`) e inserir em tabelas `ppa_*_ocr` (a criar), seguindo o mesmo padrão da LDO.
2. **Plano Diretor**: revisar a transcrição oculta em `textos/normas/` (já existe, mas marcada como pendente) contra o PDF original.
3. Em ambos os casos, só publicar o texto após conferência manual contra o PDF original.

## Observações e qualidade

Decisões e pendências da migração (antiga tabela `observacao`) estão em `docs/audit/observacao.json`. Exemplos de categorias:

- **Correção do relatório** — ajustes feitos durante a migração;
- **Exceção** — matérias que não entraram na base principal;
- **Limitação** — decisões de escopo e dados que ficaram fora;
- **Pendência de revisão** — autorias ou correspondências que precisam de conferência.

Essas observações são parte da documentação viva da base. Antes de alterar uma regra de migração, consulte os registros existentes para não perder o contexto.

## Limitações conhecidas

- O recorte termina em **25/11/2026**.
- A correspondência entre matérias e proposições é heurística e pode ter casos ambíguos.
- Seis matérias com ano inválido ficaram fora de `proposicoes`.
- Duas autorias novas ainda não têm revisão manual concluída.
- Nem todo PDF possui link no site; os relatórios são um acervo à parte.
- A base não substitui a publicação oficial no Diário Oficial nem os sistemas da Câmara.

## Consultas úteis

```sql
-- Proposições por ano
SELECT ano, COUNT(*) AS total
FROM proposicoes
GROUP BY ano
ORDER BY ano;

-- Vereadores com mais presenças
SELECT v.nome, COUNT(*) AS presencas
FROM presenca p
JOIN vereador v ON v.id = p.vereador_id
GROUP BY v.id
ORDER BY presencas DESC
LIMIT 10;

-- Votações por resultado
SELECT resultado, COUNT(*) AS total
FROM votacao
GROUP BY resultado
ORDER BY total DESC;

-- Observações da migração (agora em docs/audit/observacao.json)
-- SELECT categoria, status, COUNT(*) AS total FROM observacao GROUP BY categoria, status;
```
