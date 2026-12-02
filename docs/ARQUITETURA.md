# Arquitetura

## Visão geral

O projeto é um site estático gerado a partir de um banco SQLite. Não há backend em produção: o Cloudflare Pages serve HTML, CSS, imagens e JSONs estáticos; os PDFs são servidos pelo Cloudflare R2.

```mermaid
flowchart TB
    subgraph Fontes
        A[Portal da Câmara]
        B[TSE — dados abertos]
    end

    A --> C[Coleta e normalização]
    B --> C
    C --> D[(SQLite)]
    D --> E[gen.py]
    E --> F[content/ Markdown]
    E --> G[data/ JSON]
    E --> H[static/dados/ JSON]
    F --> I[Hugo]
    G --> I
    H --> I
    I --> J[public/]
    J --> K[Cloudflare Pages]
    E --> L[URLs dos PDFs]
    L --> M[Cloudflare R2]
```

## Componentes

| Componente | Papel |
| --- | --- |
| `db/legislacao_pinheiro.db` | Fonte estruturada de normas, dispositivos, proposições, autores, sessões, presenças, votações e votos |
| `gen.py` | Lê o SQLite e gera páginas, JSONs, índices de busca e links de PDF |
| `content/` | Páginas Markdown editoriais e geradas |
| `data/` | Dados consumidos pelos templates Hugo |
| `layouts/` | Templates do site |
| `static/` | CSS, imagens, fotos, cards Open Graph e JSONs públicos em `static/dados/` |
| `og.py` | Geração dos cards Open Graph a partir de fotos e metadados |
| `wrangler.toml` | Configuração do Cloudflare Pages e binding D1 |
| Cloudflare R2 | Armazenamento e entrega dos PDFs |

## Fluxo de geração

1. O `gen.py` abre o banco em `LEIS_DB` e usa `LEIS_BASE` como raiz de saída.
2. Normas e dispositivos são lidos e transformados em páginas Markdown.
3. Proposições, autores, sessões, presenças, votações e votos são cruzados.
4. O script escreve:
   - `content/normas/*.md`
   - `content/proposicoes/*.md`
   - `content/sessoes/*.md`
   - `content/vereadores/*.md`
   - `content/votacoes.md`, `content/estatisticas.md`, `content/glossario.md`, `content/como-ler.md`
   - `data/*.json`
   - `static/dados/*.json`
5. O Hugo lê `content/`, `data/`, `layouts/` e `static/` e gera `public/`.
6. O Cloudflare Pages publica `public/` a partir da branch `main`.

O `gen.py` é idempotente: pode ser executado novamente sobre o mesmo banco. Páginas geradas são recriadas; páginas editoriais não são apagadas.

## Modelo de dados

As tabelas principais do banco são:

| Tabela | Conteúdo |
| --- | --- |
| `normas` | Leis, decretos, resoluções, portarias e demais atos |
| `dispositivos` | Artigos, parágrafos, incisos e itens das normas |
| `proposicoes` | Indicações, moções, requerimentos, projetos, emendas e proposições correlatas |
| `autores` | Pessoas e órgãos que assinam proposições |
| `proposicao_autor` | Relação entre proposição e autoria |
| `materia` | Matérias registradas nos relatórios das sessões |
| `materia_proposicao` | Correspondência entre matéria de sessão e proposição |
| `materia_autor`, `materia_destinatario` | Autores e destinatários das matérias |
| `sessao` | Sessões plenárias, data, tipo e número |
| `presenca` | Presença de cada vereador por sessão |
| `votacao` | Votações realizadas nas sessões |
| `voto` | Voto nominal de cada vereador em cada votação |
| `vereador`, `vereador_autor` | Perfis de vereadores e vínculo com autores |
| `arquivo_origem` | Rastreabilidade dos arquivos de origem (FK em `sessao`) |
| `fontes` | Rastreabilidade dos arquivos e origens |

O banco mantém apenas metadados, relações e classificações. Auditoria, logs de normalização e exceções foram migrados para `docs/audit/*.json` (ver `docs/audit/`). A busca textual usa a API D1 sobre `dispositivo_partes`.

## Geração de URLs

O `gen.py` monta os links dos documentos a partir de `PDF_BASE`:

```python
PDF_BASE = "https://pub-3eda2201bb394590866d3cf4542e982c.r2.dev/documentos"
```

O caminho relativo vem do campo `arquivo_pdf` da proposição ou do arquivo fonte da norma. Exemplo:

```text
mocoes/MOC_059_2026.pdf
→ https://pub-3eda2201bb394590866d3cf4542e982c.r2.dev/documentos/mocoes/MOC_059_2026.pdf
```

Os 300 relatórios de sessões ficam em outra base:

```text
https://pub-3eda2201bb394590866d3cf4542e982c.r2.dev/relatorios/relatorio_N.pdf
```

## Texto integral das leis e proposições

Desde a migração de dezembro de 2026, o texto integral não fica mais no SQLite. Ele é exportado em arquivos HTML separados em `textos/normas/<slug>.html` e `textos/proposicoes/<slug>.html` pelos scripts `scripts/exportar_textos_html.py` (exportação a partir do banco) e `scripts/limpar_textos_db.py` (limpeza do banco, com backup em `db/*.pre-texto`).

- O `gen.py` lê esses HTMLs e os inclui nas páginas do site e no índice `/dados/busca.json`.
- O SQLite mantém metadados, relações, situação, referências e as classificações (tema, objeto, local, classe) usadas pela página e pelas estatísticas.
- A busca continua funcionando pelo `/dados/busca.json`, sem texto integral nos JSONs publicados além do índice de trechos.
- Transcrições pendentes de revisão (ex.: Plano Diretor) ficam em `textos/revisao/` e não entram no site.

## Build e publicação

O repositório está conectado ao projeto `leis-pinheiro` do Cloudflare Pages, que publica
em <https://leis-pinheiro-ema.pages.dev/> a partir da branch `main`. O PDF não entra no
checkout do build.

## Decisões de arquitetura

- **Banco único**: o site usa um só SQLite, inclusive para sessões e votações.
- **PDF fora do Git**: o repositório guarda apenas dados e código; o acervo documental fica no R2.
- **Sem LFS**: não há dependência de Git LFS no build.
- **Sem backend**: todos os filtros e páginas de votações são resolvidos no navegador a partir dos JSONs estáticos.
- **Rastreabilidade**: decisões da migração e pendências ficam em `docs/audit/*.json` (exportados de `observacao`, `excecao`, `normalizacao_log`), em vez de comentários soltos no código.

## Limites operacionais

- O build depende do banco versionado; mudanças no banco exigem novo commit.
- O site não consulta a Câmara em tempo real.
- PDFs no R2 são públicos; a disponibilidade depende da configuração do bucket e da URL pública.
- A base é um recorte temporal e não substitui a publicação oficial.
