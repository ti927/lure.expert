# Contexto Persistente do Projeto lure.expert

## O que estamos construindo
**lure.expert** (domínio lure.expert) — SaaS financeiro AI native pra PME brasileira.
Cliente conecta as fontes (banco, ERP, cartões, adquirentes) e o expert — o
consultor virtual dentro do app — organiza, categoriza, reconcilia, monta
DRE/BP/DFC, calcula indicadores e conversa com o cliente sobre tudo em
linguagem natural. Substitui o controller que a empresa não tem.

Marca: derivada da consultoria Lure (controladoria, processos, estratégia).
**Tese central:** substitui a controladoria, não a operação financeira do cliente.
O time financeiro do cliente continua existindo; o expert substitui a camada
acima — análise, estruturação, recomendação.

## Documentos de referência (na pasta `docs/` deste projeto)
- `docs/PLANO_DE_CONSTRUCAO.md` — mapa do MVP, fases, deliverables, definition of done
- `docs/SCHEMA_INICIAL.md` — fonte da verdade do schema (18 tabelas)
- `docs/GUIA_OPERACIONAL.md` — protocolo de execução com Claude Code (ritual de fase, template de sessão, subdivisão em sessões)
- `docs/AI_VOICE.md` — voz do expert (criado na Fase 0.5)
- `docs/STATE_PATTERNS.md` — 5 estados canônicos (criado na Fase 0.5)
- `docs/SCHEMA_DECISIONS.md` — decisões de implementação que saíram do schema original (criado conforme necessário)
- `docs/DATA_TABLE_PATTERN.md` — padrão obrigatório para toda tabela de dados do app (viewport-fill, filtro-no-header, rodapé unificado)
- `docs/FORMATO_DE_IMPORTACAO.md` — a especificação do arquivo de importação, com **três leitores**: a pessoa que tabula à mão, a IA do MCP que converte *para* ele, e o parser. Implementação em `src/lib/import-contract.ts`
- `docs/SESSION_LOG.md` — histórico detalhado de sessões anteriores (arquivos alterados, bugs, código) — consultar sob demanda

**IMPORTANTE: antes de criar qualquer tabela de dados, LER `docs/DATA_TABLE_PATTERN.md`.**

Antes de qualquer mudança estrutural (schema, fase, decisão de produto),
LER o documento correspondente. Se houver conflito entre o que peço e
o que está documentado, PARAR e me consultar.

### Quem vence quando dois documentos discordam (estabelecido em 24/ago/2026)

A varredura de 24/ago achou o `PLANO_DE_CONSTRUCAO.md` **seis dias e ~14 sessões atrás** — ele
numerava `FASE 10 = Agente Proativo` enquanto este arquivo já numerava `FASE 10 = Dimensões`, e a
divergência era silenciosa. Foi corrigido, e a hierarquia ficou escrita nos dois lados:

| Documento | Autoridade sobre |
|---|---|
| **`CLAUDE.md`** (este) | **onde estamos agora** — fase corrente, status, próximo passo. **Vence sempre** |
| `PLANO_DE_CONSTRUCAO.md` | o mapa e o **porquê** de cada fase. Divergiu do status → é defeito dele |
| `GUIA_OPERACIONAL.md` | a **lista de sessões** de cada fase, com o DoD de cada uma |
| `SCHEMA_DECISIONS.md` | o **porquê** de decisão não-óbvia já tomada |
| `SESSION_LOG.md` | o que foi feito, sessão a sessão |

**A regra de método que saiu daquela varredura:** **fase só fecha contra a lista de sessões do
`GUIA_OPERACIONAL.md`, uma por uma** — nunca contra o resumo de deliverables do plano. A Fase 2 foi
dada por concluída pelo resumo, e três das doze sessões (2.1, 2.8, 2.10) nunca existiram. O item que
"provou" o DoD — *"parser LLM lida com qualquer formato BR"* — é verdade sobre **extrair colunas** e
falso sobre **produzir um lançamento completo**.

⚠️ **Duas numerações de fase convivem hoje.** As deste arquivo (0 a 12) e as do **plano de
23/ago/2026** (0 a 5, incluindo a 4.5). "Sessão 3.3" é a Fase 3 **do plano de 23/ago** (MCP), não a
Fase 3 daqui (Categorização).

## Nomenclatura crítica
- Os agentes/IA dentro do app são SEMPRE chamados de **expert** (minúsculo,
  sem aspas, sem itálico). Nunca "IA", "assistente", "Lure", "AI" ou similares.
- Cliente "chama expert", "consulta expert", "pede análise ao expert",
  "conversa com expert".
- Microcopy em todos os componentes segue isso: "expert está analisando...",
  "expert recomenda", "expert detectou".

## Princípios não-negociáveis
1. **Multi-tenancy via RLS sempre.** Toda query DEVE respeitar `organization_id`.
2. **LLM é última opção.** Sempre tente código → regras → recorrência →
   embeddings antes de chamar IA.
3. **Haiku para tudo.** O chat Sonnet morreu na Fase 0; sobraram tres
   consumidores, todos Haiku: categorizador e os dois parsers.
4. **Ative prompt caching em system prompts longos.**
5. **Operações pesadas vão pra Inngest, nunca síncronas.**
6. **Tudo em português** (interface, dados, comentários de código).
7. **Antes de gerar texto pelo expert, leia `docs/AI_VOICE.md`.** Tom é
   "especialista calmo, direto, sem firulas".
8. **Antes de criar componente novo, verifique se já existe** em `/components/ui`,
   `/components/financial`, `/components/states`,
   `/components/transacoes-shared` e `/components/budget`. Quando duas telas
   precisarem do mesmo componente, **mova** o existente para `/components/` e
   atualize os imports **no mesmo commit** — nunca duplique "por enquanto".
9. **Toda tela que carrega dado implementa os 5 estados**
   (loading/empty/error/partial/success). Nunca tela em branco carregando.
10. **Mutações via expert (Tipo B) seguem o pattern preview+confirm:**
    expert propõe → cliente confirma → expert executa → tudo em `agent_events`
    com `proposed_change`, `confirmed_at`, `applied_at`.
11. **Reconciliação entre fontes é automática + fila de revisão pra ambíguos.**
    Match >85% → automático; 50-85% → revisão; <50% → órfã sinalizada.
12. **Transferências entre contas próprias são detectadas automaticamente**
    e categorizadas como `transfer` (não impactam DRE).
13. **Cartão de crédito corporativo é passivo intermediário:** compras
    impactam DRE na data da compra; pagamento da fatura é `transfer`,
    não despesa nova.
14. **REVOGADO na Fase 0 (23/ago/2026).** Dizia: *"Custo de IA é interno (Lure
    paga). NÃO expor 'tokens' ao cliente."* Passou a valer o contrário — chave
    de IA **própria por organização, obrigatória**, e a visibilidade do consumo
    **depende de quem paga**: organização com chave própria vê tokens e R$;
    organização na chave da plataforma (exceção explícita, `aiKeySource`) vê
    unidades de valor. **Motivo:** havia clientes usando o app sem supervisão e
    consumindo os créditos da Lure, sem teto, alerta nem atribuição. Toda
    medição vive em `agent_events`, escrita só por `registrarUsoDeIa`.
15. **REVOGADO na Fase 0.** Dizia que a memória do expert era híbrida
    (`conversations`+`messages` + `organization_facts` curada). O chat morreu e
    as três tabelas ficaram sem escritor. O papel de memória passa ao Project do
    claude.ai, com `docs/AI_VOICE.md` como instrução e o MCP como ferramentas.

## Stack
- Next.js 14 (App Router) + TypeScript + Tailwind + shadcn/ui
- Supabase (Postgres + Auth + Storage + pgvector)
- Drizzle ORM
- Inngest pra jobs em background
- Anthropic SDK (Claude Haiku 4.5 apenas — o Sonnet saiu com o chat na Fase 0)
- Vercel deploy

## Identidade visual (ver `docs/DESIGN_TOKENS.md`)
- Cor primária: emerald-700 (verde-floresta)
- Tipografia: Inter (com tabular-nums em números)
- Paleta neutra: slate
- Semânticas: emerald-600 (+), rose-600 (−), amber-500 (alerta), sky-600 (info)
- CSS: variáveis HSL bare channels (ex: `161 96% 24%`) — NÃO usar oklch com hsl(var())

## Convenções de código
- Tabelas em snake_case plural (`transactions`, `contacts`,
  `organization_facts`)
- Funções em camelCase (`categorizeTransaction`, `proposeRecategorization`)
- Componentes React em PascalCase (`TransactionList`, `ExpertDrawer`)
- Sempre validar input com Zod
- **Todo campo Zod que o MCP publica e cuja semântica não é óbvia pelo nome
  precisa de `.describe()`**, dizendo *quando usar* e não o que é. `z.toJSONSchema`
  leva **apenas** o texto de `.describe()` — JSDoc não chega ao modelo, e o que
  ele não lê ele conclui que não existe. Quando dois campos dependem um do outro,
  diga isso nos **dois**. Ver Decisão 23 e 24.1
- Sempre logar operações importantes em `agent_events` (incluindo o que
  expert propõe, confirma e executa)
- NUNCA expor `service_role` key pro client

## Estrutura de pastas
- `/app/(authenticated)` — rotas protegidas (dashboard, transacoes, dre, fluxo, contas, configuracoes, upload)
- `/app/(public)` — rotas públicas (login — ainda em `/app/login` por ora)
- `/components/ui` — base shadcn/ui (Button, Card, Input, etc.)
- `/components/financial` — CurrencyDisplay, PercentageDelta, KPICard, DataTable, `Num` (célula das matrizes de 12 meses)
- `/components/states` — EmptyState, LoadingState, ErrorState, PartialDataBanner
- `/components/layout` — AppShell, Sidebar (criados na Fase 0.5)
- `/components/transacoes-shared` — o que /transacoes, /dre, /fluxo e /balanco compartilham:
  `DrillDownDialog`, `ColHeader`, filtros (`MultiSelectFilter`, `DescFilter`, `AmountFilter`,
  `DirectionFilter`), `DimFilter`, `CellCombobox`, `CategoryCellCombobox`, `BatchClassifyDialog`,
  **`TransactionsTable`** (a tabela inteira de `/transacoes`, também usada pela conferência de saldo),
  e o rateio: `AllocationDialog`, `BatchAllocationDialog`, `WeightRowsEditor` (a tabela peso +
  4 dimensões, do lote e do editor de modelos), `AllocationTemplateBar`; mais `column-resize`
  (`useColumnWidths` + `ResizeHandle`), a largura de coluna arrastável — **opt-in**, ver
  `docs/DATA_TABLE_PATTERN.md` seção 9
- `/components/budget` — o que /orcamento e /dre compartilham: `SeriesDialog` (criar/editar
  lançamento, com os 3 escopos), `ScopeConfirmDialog`, `BudgetDrillDownDialog`
- `/lib/recurrence-detect.ts` — `detectarRecorrencias`: as descrições que se repetem nos últimos
  180 dias. Nasceu em `server/fluxo.ts` para a projeção de 90 dias, que **morreu em 26/ago**; hoje
  só alimenta "aceitar recorrências detectadas" em `/orcamento`, onde ela **sugere o que orçar** em
  vez de prever
- `/components/dashboard` — o painel configurável (Fase 5.C): `DashboardGrid` (grade de 12
  colunas, seletores, modo Organizar), `BlockView` (**um ramo por tipo de bloco, e nenhum
  consulta nada** — o dado chega pronto do servidor), `AlertsSection`, `IndicatorItem` +
  `CATALOGO_DE_INDICADORES`, `SharePanelDialog`, `NomeDoPainelDialog`
- `/components/charts` — a biblioteca de gráficos (Fase 5.A): `chart-theme` (paleta categórica
  `--chart-1..8`, `COR_ENTRADA/SAIDA` + projeções, formatadores), `chart-container` (tooltip e
  defaults de eixo), `BarChart`, `LineChart`, `AreaChart`, `ComposedChart`, `PieChart`,
  `HorizontalBarChart`. **Nunca escolher cor de gráfico à mão** — sempre via `chart-theme`
- `/lib` — utilitários, clientes (supabase, anthropic, inngest)
- `/lib/parsers` — parsers via LLM: `excel-csv.ts` (Excel/CSV/TXT → Claude Haiku), `pdf.ts` (PDF → Claude Haiku document API)

**Lógica que vive em `/lib` e NÃO em `/server`.** A diretiva `'use server'` só deixa exportar função
async, e — mais importante — o que está fora dela pode ser exercitado direto contra o banco num
script, sem sessão HTTP. É como o miolo de cada feature acaba testado:

| Arquivo | O que concentra |
|---|---|
| `dre-calc.ts` | `computeSubtotals` (cascata do P&L), `generateMonthRange`, `verticalShare` (AV%) |
| `dre-layout.ts` | `LAYOUT`, `buildBlocks` genérico (árvore Tipo → Pai → Filho) |
| `sql-dimensions.ts` | `dimensionFilters(alias, filtros)` — o único trecho que entra via `sql.raw`; `dimensionExistsFilter` (agora também `category_id`), `semNaturezaFilter` e os fragmentos do rateado (`naturezasDoRateioSql`, `rateioComParteSemNaturezaSql`). **"Sem natureza" é pergunta às LINHAS** desde a 0033 |
| `category-visibility.ts` | `filtroDeVisibilidade(alias, campo)` + `campoDoRegime` — os selos "ocultar na DRE/no Fluxo", **herdando do pai**. Uma regra, cinco leituras |
| `format.ts` | `fmtNum`/`fmtMoney`/`fmtBRL`/`fmtPct`/`fmtPctSigned`, `monthLabel`, `parseAmount` |
| `column-widths.ts` | a largura das colunas: faixa (60–900), `lerLarguras` tolerante, `larguraParaSalvar` (**só o que difere do padrão**) e `COLUNAS_TRANSACOES` — a lista real mora aqui para o teste afirmar sobre ela. Persistência por **navegador**; per-usuário é v2 e exigiria migration |
| `budget-types.ts` | constantes, Zod e tipos do orçamento (importável pelo cliente) |
| `budget-recurrence.ts` | `expandSeries` — expansão pura, o que permite o preview ao vivo no diálogo |
| `budget-scope.ts` | `planSeriesUpdate` (decisão pura) + `applySeriesUpdate`/`Delete` (recebem o `tx`) |
| `budget-copy.ts` | `buildCopyDrafts`, `shapeMonthly`, `collectActuals`, `applyDraftsToBudget`, `applyDuplicateVersion` |
| `budget-import.ts` | `parseBudgetCsv`, `buildRecurrenceCandidates`, `timesPerMonth` |
| `budget-read.ts` | `fetchBudgetRows` — a leitura do orçado que `/dre` e `/orcamento` compartilham |
| `allocations-write.ts` | a escrita do rateio: `gravarAllocations` (natureza por parte desde a 0033 — **ausente = herda** via `naturezaPadrao`, `null` = sem natureza; recusa herdar quando as partes divergem), `validarNaturezas` (só a ESCOLHIDA), lote com validação na prévia |
| `balance-sheet-read.ts` | o SQL do Balanço (`lerLinhasDoBalanco`, `somarBalancoPorDocumento`), pela view — fora de `'use server'` para ser conciliável |
| `category-usage.ts` | quantos lançamentos usam cada natureza, contando partes do rateio — substituiu o subselect que vivia em zero |
| `allocation-math.ts` | aritmética do rateio em centavos inteiros: `toCents`, `splitEqually`, `applyProportion` (maior resto), `reduceWeights` (MDC), `normalizeWeights`/`formatProportion` |
| `ai-pricing.ts` | tabela de preço por modelo, `calcCostUsd`, conversão USD→BRL, `estimarCustoCategorizacao` |
| `oauth/tokens.ts` | geração e hash (SHA-256) dos tokens, TTLs, `tokenVivo` — **revogação vence validade** |
| `oauth/pkce.ts` | PKCE só com `S256`; `plain` é recusado porque anularia a proteção |
| `oauth/clients.ts` | registro dinâmico (RFC 7591), validação de redirect por igualdade **exata**, catálogo de escopos |
| `crypto.ts` | AES-256-GCM para segredos que precisam **voltar** ao texto claro (a chave da Anthropic do cliente). Nada a ver com `encryptApiKey` de `sefaz.ts`, que é só base64 |
| `ai-key-test.ts` | `testarChaveAnthropic` — chamada de 1 token que valida a chave antes de gravá-la, com erro traduzido para algo acionável |
| `ai-access.ts` | `resolverAcessoIa(organizationId, exec?)` — o funil que responde "pode chamar a IA agora, e com qual chave?". Recusa é descritiva, não exceção |
| `ai-usage.ts` | `registrarUsoDeIa` — **único ponto de escrita de custo em `agent_events`** — e `tokensDaResposta` |
| `query/scope.ts` | `QueryScope` (tipo marcado) + `scopeFromSession`/`scopeFromMcpGrant`/`scopeFromJob`. Nenhum construtor emite sem confirmar membership aceita |
| `query/spec.ts` | `comparacaoSchema` (orçado / período anterior / ano anterior) e `querySpecSchema` — **um Zod, três consumidores**: motor, ferramenta MCP `consultar` e bloco de dashboard. **Campo com semântica não óbvia exige `.describe()`**: JSDoc não chega ao modelo, e o que ele não lê ele conclui que não existe |
| `query/engine.ts` | `runQuery` — a **única** função de `lib/query/**` que chama o banco — e `explicarQuery`. Com `comparacao`, roda uma **segunda leitura** de mesmos agrupamentos/filtros/medidas e une pelas chaves (união EXTERNA) |
| `query/validate-filters.ts` | `validarFiltros` — id de filtro que não existe vira ERRO nomeando o que não casou. Sem ela, nome no lugar do id devolve zero linhas e o vazio passa por resposta |
| `query/sources/` | um descritor por fonte. **A fonte não escreve a cláusula de organização**; o motor a emite a partir de `orgColumn` |
| `query/derive.ts` | `withSubtotals` — a cascata do P&L sobre o resultado do motor, envolvendo `computeSubtotals` |
| `dashboard/block-spec.ts` | `blockSpecSchema` — a spec de bloco, que **embute `querySpecSchema`**. Validada na escrita E na leitura |
| `transactions-list-filters.ts` | `condicoesDaListagem` — os filtros da URL da tabela de lançamentos, com `regime` (competência em `/transacoes`, caixa na conferência); `dataDeCaixaSql` |
| `account-ledger.ts` | a conferência de saldo: saldo inicial (`gravarSaldoInicial`), `lerExtratoDaConta` (saldo corrido + fechamento do dia por janela, **antes** dos filtros), `lerFaturasDaConta` (cartão de crédito, por vencimento), `descreverConta` (conta manual: do cadastro). Decisões 29 e 30 |
| `payroll-types.ts` | (client-safe) os componentes da folha, o mapa de naturezas, os Zod do quadro em **pontos percentuais** (o banco guarda fração) e `paraPessoaCalc` |
| `payroll-calc.ts` | **cálculo puro** do custo de uma pessoa por componente e mês (regimes, 13º, terço de férias, complemento, datas de caixa). Sem `@/db`, por isso roda também no navegador (prévia ao vivo do diálogo) |
| `payroll-build.ts` | `montarFolha`: transforma o cálculo em lançamentos — natureza (benefício > exceção da pessoa > mapa), dimensões e partição pela alocação (maior resto, via `allocation-math`) |
| `payroll-write.ts` | a escrita: CRUD do quadro, mapa, prévia (`preverFolha`) e geração com substituição **só da origem `folha`**; `copiarQuadro`; `agent_events` `folha.gerada`. Recebe o `tx` |
| `payroll-guard.ts` | `recusaSeFolha`: recusa **todo** caminho que editaria série/ocorrência `folha` (ações, prévias, lote por origem) com "editar no quadro de pessoal" |
| `payroll-uj.ts` | (puro) lê o FormData da unidade jurídica em pontos %, valida o regime e devolve frações; `folhaMudou` decide se o admin+ é exigido |
| `fornecedores.ts` | a análise de fornecedores: `lerSaidasPorFornecedor` + `consolidar` (agrupamento da org → contato → nome no extrato → CNPJ → descrição; rateio desconsiderado), mesa (`salvarItemMesa`/`tirarDaMesa`) e agrupamentos. Os puros (curva 70/20/10, `mesesBase`, `aplicarReducao`, Zod) em `fornecedores-types.ts`. Decisão 33 |
| `lancamento-manual.ts` | criar lançamento à mão (só conta manual, autoria no `metadata`), `registrarApagamentoDeManuais` (retrato antes do DELETE), `restaurarLancamentoManual`, `descreverUserAgent`. O que é puro e vai ao navegador mora em `lancamento-manual-types.ts` |

**A regra que separa leitura analítica de operacional** (Fase 1):

> **Analítica** (agrega, agrupa, soma) → passa pelo motor → lê `transaction_lines`, conta com
> `COUNT(DISTINCT transaction_id)`.
> **Operacional** (uma linha por lançamento) → lê `transactions` → filtra dimensão com
> `dimensionExistsFilter`.

Sem rateio a view degenera na linha de hoje, então nenhum número muda; com rateio o número
conserta. `getTransactions` e a fila de revisão já estão do lado certo.

**Desde a 0033 (30/set) a regra vale para a NATUREZA também.** Num lançamento rateado
`transactions.category_id` é nulo por regra do banco — qualquer leitura nova que agregue por natureza
lendo `transactions` direto **joga o rateado em "sem natureza"**. Natureza pergunta-se às linhas:
`transaction_lines`, `dimensionExistsFilter(…, 'category_id', …)` ou `semNaturezaFilter`. E toda escrita
de natureza/dimensão em lançamento usa `semRateio` (de `transactions-write.ts`) para pular os rateados.
- `/server` — server actions, lógica de backend
- `/jobs` — definições Inngest
- `/db` — schema Drizzle, migrations
- `/prompts` — prompts pro expert (system prompts, tools), separados em arquivos
- `/docs` — todos os documentos de planejamento e referência

## Regra de backup obrigatória

**Sempre executar `git push origin main` após qualquer commit ou atualização de status do projeto.**
Nunca encerrar uma sessão de trabalho sem confirmar que o GitHub está atualizado com os commits locais.

## O que NÃO fazer
- NÃO criar features fora do escopo da fase atual
- NÃO criar componente novo sem checar se já existe na biblioteca
- NÃO mudar stack sem discutir
- NÃO usar localStorage pra dados sensíveis
- NÃO fazer query sem RLS
- NÃO chamar LLM em código síncrono (sempre via Inngest)
- NÃO commitar `.env`
- NÃO usar emoji em texto gerado pelo expert (ver AI_VOICE.md)
- NÃO referir-se aos agentes como "IA", "assistente" ou "Lure" — sempre
  "expert"
- NÃO chamar a Anthropic sem passar por `registrarUsoDeIa` — o que não é
  medido não entra em teto
- NÃO executar mutação via expert sem preview+confirm humano
- NÃO implementar Tipo C (mutações autônomas — pagar, enviar mensagem
  pra terceiro) — fora do escopo

## Histórico de fases concluídas

**Fase 0 — Scaffolding (CONCLUÍDA)**
- 0.1: Next.js 14 + TypeScript + Tailwind + shadcn/ui
- 0.2: `/login` (e-mail + senha) + middleware Supabase SSR
- 0.3: deploy Vercel → https://lure-expert.vercel.app
- Repositório: https://github.com/ti927/lure.expert.git (branch `main`)

**Fase 0.5 — Fundações de Design e Voz (CONCLUÍDA)**
- 0.5.1: Design tokens — `tailwind.config.ts` + `globals.css` (HSL bare channels) + `/style-guide`
- 0.5.2: Biblioteca de 19 componentes — `/style-guide/components`
- 0.5.3: Voz do expert — `docs/AI_VOICE.md`
- 0.5.4: Padrões de estado — `docs/STATE_PATTERNS.md` + `PartialDataBanner`
- 0.5.5: Arquitetura de informação — `AppShell`, `Sidebar` colapsável (localStorage),
  `ExpertTrigger` (FAB + drawer placeholder), route group `(authenticated)`,
  6 rotas placeholder: `/dashboard`, `/transacoes`, `/dre`, `/fluxo`, `/contas`, `/configuracoes`

**Fase 1 — Schema de Dados e Multi-tenancy (CONCLUÍDA)**
- 1.1: Drizzle ORM + extensões (pgcrypto, vector, pg_trgm) + `organizations`, `memberships`, `data_sources` + RLS
- 1.2: `contacts`, `categories`, `categorization_rules` + RLS + índice GIN trigram
- 1.3: `fixed_assets`, `loans`, `equity_movements`, `inventory_snapshots` + RLS
- 1.4: `credit_card_invoices`, `documents`, `transactions` + RLS + HNSW + FKs circulares
- 1.5: `templates`, `conversations`, `messages`, `organization_facts`, `agent_events` + RLS
- 1.6: Seed plano de contas (52 categorias DRE padrão) + trigger automático no INSERT de organizations
- 1.7: Onboarding (`/onboarding`): cria org + membership (transação atômica); AppShell/Sidebar com
  prop `user`; avatar + dropdown; `/configuracoes` real com OrgForm editável.
- 1.8: Teste de isolamento RLS 18/18 tabelas. Fix de recursão infinita na policy SELECT de
  `memberships`. Migrations em `db/migrations/rls/0005_rls_*.sql`.

Schema original: 18 tabelas (Fase 1), RLS ativa e testada. Fonte da verdade: `docs/SCHEMA_INICIAL.md` v2.0.
Tabelas adicionadas em fases posteriores: `transactions_staging` (Fase 2.3) — ver `docs/SCHEMA_DECISIONS.md`.
Colunas adicionadas em fases posteriores: `transactions_staging.effective_date` (migration 0021, Fase 6) — ver `docs/SCHEMA_DECISIONS.md` Decisão 7.

---

## Fase atual

**Status: o PLANO DE 23/ago/2026 ESTÁ COMPLETO.** As seis fases fecharam — motor de consulta,
chave de IA por organização, OAuth/MCP, convites e papéis, o contrato de importação (4.5) e o
dashboard configurável (5.A a 5.D). Depois vieram **duas baterias de hardening** a partir de
diagnósticos que o Julio rodou pelo claude.ai contra o MCP real (8 achados + 3), e o catálogo
terminou com **31 ferramentas**. O `/dashboard` deixou de ser tela fixa: é um painel de blocos que
o expert monta pelo claude.ai.

**Última mudança de produto — 26/ago, a pedido do Julio: o app deixou de afirmar saldo.** O `/fluxo`
perdeu os 4 cartões de saldo, o gráfico de projeção e a lista de recorrências, ficando só com a
tabela de geração de caixa; o `/dashboard` perdeu o KPI "Saldo em Caixa"; e a regra de alerta
`saldo-negativo` saiu junto, porque lia o mesmo número. Duas razões distintas, em
`docs/SCHEMA_DECISIONS.md` **Decisão 23**: (1) somar movimento e chamar de posição é pior que não
mostrar nada — e as duas telas nem batiam entre si; (2) projeção estatística por recorrência
perdeu sentido diante do orçamento da Fase 9. A **detecção** de recorrências sobreviveu, em
`lib/recurrence-detect.ts`, servindo só ao `/orcamento`; `server/fluxo.ts` foi apagado.

**Última sessão — 13/dez: VERSÃO NA SIDEBAR + MIGRATION 0039 (updated_at nas dimensões).**
Duas entregas avulsas e uma correção de schema:

| Entrega | Commit | Estado |
|---|---|---|
| Versão e data do deploy na sidebar (ao lado de "lure.expert") — hash do git + data do commit, injetados no build via `next.config.mjs` | `b3e2246` | no ar |
| Botão "Levar ao orçamento" por lançamento individual no bloco 3 de `/fornecedores` (complemento da mesa) | `bfdca91` | no ar |
| Migration **0039**: `updated_at` + trigger em `business_units` e `cost_centers` — as duas tabelas de dimensão que nasceram sem ele na Fase 3 | `47d25d2` | **aplicada por Julio em 13/dez** |

A 0039 nasceu ao investigar duas UENs "Modificações" duplicadas na Quick — sem `updated_at` não havia como
saber qual foi renomeada. Backfill `updated_at = created_at` para linhas existentes; trigger `BEFORE UPDATE`.
Reversa: `0039_down_dimension_updated_at.sql`. A duplicada ainda precisa ser identificada (pela contagem de
lançamentos) e renomeada.

**Mesmo dia, sem código: orçamento Realista 2027 da Quick montado a partir de duas planilhas.**
Despesas → 66 séries no Planejamento (R$ 4,42 mi/ano). Quadro de pessoal → **102 pessoas em
`budget_people`** (80 PJ, 18 CLT, 4 pró-labore), gravadas por `salvarPessoa`. **Regra que ficou:
planilha de pessoal vai para o QUADRO, nunca direto em séries** — a primeira tentativa gravou 102 séries
no Planejamento sem encargos e teve de ser apagada. **Falta, e é do Julio, para o "Gerar folha":** regime
tributário das 3 UJs da Quick (todas nulas) e o mapa de naturezas da folha (`honorario_pj` sem sugestão).
Detalhe em `docs/SESSION_LOG.md`.

**Sessão anterior — 10/dez: DA MESA DE NEGOCIAÇÃO PARA O ORÇAMENTO, no ar** (0038 aplicada por Julio no Studio e conferida; merge `81e5dd4`; a tela aguarda o olho do Julio. Julio:
"pode seguir, bote no ar"). Na mesa de `/fornecedores`, coluna **Orçamento** com o botão **"Levar ao
orçamento"**: escolhe a versão, o modo (**só a economia**, como redutor na natureza, ou **gasto completo**
depois da redução — a prévia sugere pelo que a versão já orça), o formato (média ou mês a mês do ano anterior)
e o mês inicial; prévia natureza × mês; confirmar grava séries `source='fornecedor'`. No orçamento ficam **só
leitura** (como a folha); a mesa mostra a versão, "desatualizado", "levar de novo" e "tirar". Ver **Decisão 34**.
**Subiu na ordem certa: a 0038 antes do merge** — sem ela o botão falharia no CHECK (o resto do app não muda).
Verificado 62/62 (`scripts/verify-mesa-orcamento.ts`, ROLLBACK contra a produção) e `next build` limpo.

**Antes dela — 24/nov: ANÁLISE DE FORNECEDORES + MESA DE NEGOCIAÇÃO, no ar** (0037 aplicada por Julio no Studio e conferida; merge `f483979`; seed da Quick aplicado — 2 agrupamentos e as 4 marcações do painel; as telas aguardam o olho do Julio).
Pedido do Julio: um Pareto das despesas por fornecedor (não por natureza, rateio desconsiderado) para
detalhar o orçamento da Quick. Começou como painel no claude.ai e veio para o app quando os envolvidos
precisaram marcar fornecedores para negociar. Tela `/fornecedores` (menu "Fornecedores") com três abas —
visão geral (curva ABC **70/20/10**, naturezas, fora da curva), lançamentos (natureza × mês → fornecedor ×
mês → lançamentos) e **mesa de negociação** (redução em % ou R$/mês digitada na linha, antes/depois, economia
em 12 meses) — e `/configuracoes/agrupamentos-de-fornecedor`. Mesa e agrupamentos: **admin+**. Ver
**Decisão 33**.

**Subiu nesta ordem em 24/nov:** (1) aplicar a **0037** no Studio (duas tabelas novas, nada em tabela existente — sem
ela só `/fornecedores` e a tela de agrupamentos quebram); (2) merge e deploy; (3) `scripts/seed-fornecedores-quick.ts
--aplicar` cria os 2 agrupamentos da Quick (folha em TED de lote, câmbio Ebury) e leva à mesa as 4 marcações
do painel de 24/nov — **reler a mesa do painel antes**, porque alguém pode ter marcado mais. Verificado:
`verify-fornecedores` 36/36 contra a produção com ROLLBACK; a tela dá R$ 61.564,50 a menos que o painel,
exatamente os 27 lançamentos pendentes/duplicados que ela exclui. O painel do claude.ai
(https://claude.ai/artifact/YDJB9t3FwKQ6p4pdH9CsuB) é um retrato de 24/nov e fica como está.

**Antes dela — 18/nov: FOLHA DE PAGAMENTO NO ORÇAMENTO, no ar** (0036 aplicada por mim em 18/nov, autorizado — "pode subir"; merge `fd790a3`; as telas aguardam o olho do Julio). Pedido do Julio: o orçamento de
pessoal era valor total digitado; agora se cadastra o **quadro de pessoal por versão** (CLT, PJ, pró-labore,
estagiário e vaga a contratar) e o app **gera a folha**, com encargos pelo **regime da unidade jurídica**,
nas naturezas mapeadas. Aba nova **"Quadro de pessoal"** em `/orcamento`; os lançamentos da folha (origem
`folha`) aparecem no Planejamento **só para leitura**. Ver **Decisão 32** em `docs/SCHEMA_DECISIONS.md`.
Spec e plano em `docs/superpowers/`. 8 tarefas, 9 commits (`4bbb01a`..`d23d010`) mais o de documentação.

**A ordem de subida é esta, e inverter quebra a tela:** (1) aplicar a **0036** (Studio ou o roteiro de
subida autônoma, com dump e `lock_timeout` curto) e conferir o catálogo; (2) só então o merge e o deploy
— **não é só o `/orcamento`**: as colunas novas de `legal_entities` estão no schema Drizzle, e **todo
`select().from(legalEntities)` do app as pede** — `/configuracoes`, os filtros de entidade de `/transacoes`,
`/dre`, `/fluxo`, o orçamento, o MCP. Deploy antes da 0036 = erro de coluna inexistente em boa parte do app. Reversa: `0036_down_folha_orcamento.sql`. **Subiu nessa ordem em 18/nov:** tag
`backup/antes-folha-2026-11-18` + dump `lure-expert-2026-11-18-antes-0036.dump` (restaurado e idêntico à
produção), validação com ROLLBACK na produção 46/46, 0036 em `psql -1` pelo session pooler, catálogo
conferido e retrato idêntico antes e depois (15.275 lançamentos, orçamento 1.839.972,68). O branch `feat/pluggy-hardening` estava em espera, e por isso esta é a Decisão **32**
(a 31 mora naquele branch).

**Limitações declaradas da v1:** **sem rescisão** (aviso prévio, multa de 40% do FGTS, férias indenizadas — o
mês de saída só encerra os lançamentos; as provisões vão a caixa no dia 10 do mês seguinte); INSS/IRRF do
empregado fora (o custo é o bruto); sem hora extra, PLR, comissão nem CPRB; **Simples com Anexo IV E outro
anexo** não é coberto (`simples_anexo_iv` é um booleano por unidade jurídica); **viewers veem os botões
de escrita** (o servidor recusa — o botão escondido por papel é a frente seguinte); **apagar um centro
de custo ou UEN deixa a dimensão das séries da folha nula** (FK `SET NULL`) sem acender o aviso de
desatualização; sem MCP do quadro nem importação do quadro por planilha (v1.1); datas de caixa fixas.
**Renomear (ou arquivar) uma unidade jurídica marca o quadro que a usa como desatualizado**: o gatilho move
`legal_entities.updated_at` em QUALQUER UPDATE da linha, e a desatualização compara esse `updated_at` com o
`gerado_em` — é falso positivo declarado, resolvido gerando de novo. **Quadro esvaziado depois de gerar**:
"Gerar folha" vira **"Remover a folha"** e apaga as séries `folha` da versão sem gravar nada no lugar.
**Alíquotas da UJ em `numeric(8,6)`** (RAT × FAP = 3% × 1,2345 = 3,7035%); a tela aceita até 4 casas em pontos.
Apagar UJ com gente no quadro, ou natureza do mapa da folha / de benefício, é **recusado com motivo**
(as FKs são RESTRICT). Geração medida no banco local: **100 CLT × 2 alocações + 1 benefício = 2.400 séries /
28.800 ocorrências em ~6 s** — na produção, pelo pooler, será mais.

**Antes dela — 9 a 11/nov: EXPORTAR O /FLUXO PARA EXCEL, no ar** (merge `b159f70`; o botão aguarda o olho do Julio).
Sem migration. Botão **"Exportar para Excel"** no `/fluxo` (ao lado de "Recolher todos") → `GET /fluxo/exportar`
com o período **aplicado** e os filtros de CC/UEN/entidade da tela; todo papel pode. Miolo em
`lib/fluxo-export.ts`, com as **mesmas regras** de `getFluxoMensalData`. Duas abas: **"Fluxo de caixa"**
(a tabela da tela com SOMASES + subtotais pai, OPEX/CAPEX e Total líquido) e **"Lançamentos"** (uma linha
por parte do rateio, nomes das 4 dimensões, "Valor no fluxo" com sinal, e os que a tela exclui com
**"Entra no fluxo? = Não" + motivo**). A chave do SOMASES é "código – nome", porque "4.1" e "4.10"
seriam o mesmo número para o Excel. Verificado: `scripts/verify-fluxo-export.ts` **61/61** (7 orgs, 2
períodos, filtro de CC; só leitura) e o Excel real recalculando as 1.040 fórmulas sem diferença.
O `/fluxo` não tem filtro de contato, então a exportação também não.

**24/nov: HARDENING DO SYNC DO PLUGGY, mergeado** (feito em 03/nov; subiu em 24/nov, depois dos fornecedores). **Falta a 0035 no Studio** e a conferência só lendo — passos 2 e 3 abaixo. **Conferido em 10/dez: ainda não aplicada** (461 datas UTC a alinhar; 0 pares marcados). Merge `ce19f7d`, deploy confirmado.
Origem: `relatorio-pluggy-lure-expert.md` (raiz, fora do git). Ver **Decisão 31**. Verificado 39/39
(`scripts/verify-pluggy-sync.ts`, ROLLBACK contra a produção) + `next build` limpo.

**Roteiro para subir, nesta ordem:**
1. Julio diz "pode subir" → merge do branch no `main` + push (é o deploy). Conferir o deploy pela
   API do GitHub (`/repos/ti927/lure.expert/commits/<sha>/status`).
2. **Depois** do deploy, Julio roda `db/migrations/rls/0035_pluggy_datas_e_pendentes.sql` no SQL
   Editor do Studio (só dados). **Medido em 24/nov, com ROLLBACK, logo após o deploy: 592 datas + 35 pares na fila** (eram 530 + 34 em 03/nov — o sync antigo seguiu gravando UTC até o deploy). Nessa ordem, nada entra com data UTC
   no intervalo entre as duas coisas.
3. Conferir só lendo: 0 lançamentos do Pluggy com data UTC ≠ data de Brasília, e 35 com
   `metadata->>'reconciliationKind' = 'pendente'`. **Não** rodar o `verify-pluggy-sync` inteiro
   para isso — depois da 0035 a asserção "havia datas UTC para alinhar" falha por construção.
4. Opcional, depois: `PLUGGY_WEBHOOK_SECRET` na Vercel + `?token=<mesmo valor>` na URL do webhook
   no painel da Pluggy + redeploy. Só a variável, sem a URL nova = webhooks recusados (o cron segue).

**Efeito esperado:** a primeira releitura de cada conexão ainda usa a janela longa antiga e atualiza
de uma vez o status dos ~1.631 pendentes congelados; os que o Pluggy não devolve mais saem das somas
— totais recentes de cartão podem mudar. **Para conferir na tela:** uma data de fim de mês em
`/transacoes`; os pares em `/contas` → Revisar ("Pendente no banco" × "Efetivada no banco").

**Ainda aberto:** defeito 3 do relatório (aviso ao reconectar banco já conectado). E o achado do dia:
o filtro de conta de `/transacoes` duplica a opção quando a mesma conta tem tipos diferentes nos
lançamentos (`getDataSourcesWithTransactions` agrupa por tipo e número) — o Cartão Quick foi alinhado
pelo lápis e **deve continuar "Outra"** (Julio controla cartão por saldo); o código não foi corrigido.

**Antes dela — 27/out (2ª parte): CONTA MANUAL NA CONFERÊNCIA, no ar** (merge `538be34`; a tela aguarda o olho do Julio).
Sem migration. Ver **Decisão 30**. Quatro entregas:

| Entrega | O quê |
|---|---|
| Tipo **"Cartão pré-pago"** (`PREPAID_CARD`) | Os 4 Pagseguro são pré-pagos (recarga entra, compra sai) e estavam como "Cartão". Julio reclassifica pelo lápis em `/contas`. Regra única `temSaldoCorrido`. Conta manual lê o tipo do **cadastro** |
| Aviso de **saldo de abertura duplicado** | "IMPLANTAÇÃO DE SALDO" na data do saldo inicial ou depois soma o saldo duas vezes |
| **Fatura** no cartão de crédito manual | `/contas/[conta]` vira lista de vencimentos (compras, pagamentos, diferença, saldo devedor); `/contas/[conta]/fatura/[vencimento]` abre os lançamentos. Grupos **sem vencimento** marcados. Cartão do **Pluggy** fica fora (frente: `billId` + API de faturas) |
| **Lançamento à mão** (só conta manual) | Botão "Lançar" nas telas da conta; autoria no `metadata` (quem, quando, navegador/sistema, IP, id do navegador); selo **"Manual"** + filtro de **origem** em `/transacoes` e na conferência; apagar guarda o retrato e **"Apagados" → Restaurar** (90 dias, mesmo id, com o rateio) |

Verificado: conferência 81/81, lançamento manual 36/36, larguras 37/37, build limpo. **Lição:** um
script reaplicou a 0034 sobre a tabela em uso e deixou sessão órfã com trava exclusiva — Julio
rodou `pg_terminate_backend`. Scripts contra a produção usam `lock_timeout` curto.

**Antes dela — 27/out: CONFERÊNCIA DE SALDO, no ar** (0034 aplicada por Julio, merge no `main`). Pedido do Julio: um lugar separado de `/transacoes` para checar se o saldo bate com o
banco. `/contas/[accountId]` (o `account_id` do lançamento — Pluggy ou `arq:<slug>`) mostra a tabela
de transações pela **data de caixa**, com o **saldo inicial** informado por quem confere e a coluna
**Saldo**: corrido em toda linha e **fechamento do dia** destacado na última linha visível. A data é
sempre a ordem principal; clicar em Valor/Descrição/Natureza ordena **dentro do dia**. Filtros são os
de `/transacoes` menos o de conta, e **não mudam o saldo** (calculado antes deles). Decisões do Julio:
saldo inicial digitado e salvo; saldo em toda linha + fechamento; saldo real sob filtro; data de
caixa. Cartão fica fora da v1. Ver **Decisão 29**.

| Sessão | Entrega | Estado |
|---|---|---|
| 1 | Migration **0034** (`account_opening_balances`) + reversa; `lib/account-ledger.ts`; filtros de `getTransactions` movidos para `lib/transactions-list-filters.ts`. **48/48** contra a produção numa transação revertida | ✅ `beb9665` |
| 2 | A tabela de `/transacoes` movida para `components/transacoes-shared/transactions-table.tsx` (`contas` opcional, `modoSaldo`); `/transacoes` virou casca, mesmas chaves de `localStorage` | ✅ |
| 3 | `/contas/[accountId]` (página, `loading`, `error`, os 5 estados), `server/account-ledger.ts`, links "Conferir saldo" em `/contas` | ✅ `next build` limpo |
| 4 | Decisão 29, este arquivo | ✅ |

**Subiu na ordem certa:** 0034 primeiro, merge depois — ao contrário a página quebraria, porque
lê a tabela nova. O auto mode do Claude Code **bloqueia aplicar migration na produção** mesmo com
autorização na conversa; quem aplicou foi o Julio, pelo Studio. **Nesta máquina não há Docker, psql nem o dump** — o banco local do rateio
não existe aqui; a validação foi com ROLLBACK contra a produção, e os scripts precisam da URL do
**pooler** (a direta do `.env.local` dá `ENOENT`). **O que falta é o olho do Julio:** `/transacoes`
tem de estar idêntica (a tabela mudou de arquivo), e a conferência ainda não foi vista renderizada.

**Sessão de 20/out: quatro entregas avulsas, todas no ar** (detalhe na tabela de histórico):

| Entrega | Commit | Estado |
|---|---|---|
| Rateio visível na janela de detalhamento (selo "Rateio n/N", lançamento inteiro e partes, Editar rateio) + drill-down do `/fluxo` passa a filtrar por **caixa** | `2dee26f` | no ar, tela não confirmada |
| MCP "expert de fato": `detalhar_lancamentos` (R3) + agrupar por `descricao`/`descricao_normalizada` + medida `naturezas_distintas` — catálogo **32** (13 leitura) | `171ee2e` | no ar, falta repetir o pedido no claude.ai |
| Rótulo de conta = nome · tipo · número (`rotuloDaConta` em `import-contract.ts`) — acabou o "OTHER" das contas de caixa | `b30c441` | no ar |
| Conta manual editável (nome, tipo, número, badge, logo), com identidade fixa e **apelidos** de importação | `64b3591` | ✅ **validada por Julio na tela em 20/out** |

**Pendentes novos, registrados:** reimportar sob o nome NOVO de uma conta renomeada um arquivo já importado
sob o antigo não deduplica (a chave usa o slug do nome escrito no arquivo); a coluna Data da janela de
detalhamento do `/fluxo` mostra a competência, embora a lista seja por caixa; `verify-staging-import`
tem uma asserção (69/70) que espera o Haiku PERDER "Data de caixa" num cabeçalho fora do padrão — ele
achou; ajustar a asserção para não depender do modelo; as suítes HTTP do MCP não rodaram em 20/out
(Docker parado, sem banco local) — contagens já atualizadas para 13.

**Sessão anterior — 29 e 30/set: RATEIO DE NATUREZA, completo e no ar.** Pedido do Julio: um TED que
paga vários fornecedores e um PIX que junta serviço e devolução são UM lançamento no extrato e
várias naturezas na DRE. A parte do rateio ganhou natureza, e **o lançamento rateado fica sem ela**
(a mesma regra das dimensões; o banco recusa o contrário) — revoga em parte a Decisão 16, ver
**Decisão 28**. Todas as partes têm o mesmo sentido do lançamento (sentido oposto ficou fora).
Estendeu-se o rateio em vez de desmembrar o lançamento, para não quebrar dedup, conciliação e Pluggy.

| Sessão | Entrega | No ar |
|---|---|---|
| 1 | As 10 leituras que liam `transactions` passam pela view (KPIs, indicadores, Balanço, copiar do realizado, recorrências, uso de natureza, "sem natureza", filtros de natureza) — conciliadas contra os módulos antigos extraídos da tag de backup, 224/224 | 30/set 01:41 |
| 2 | Migration **0033** + reversa; `gravarAllocations` grava natureza por parte (ausente = herda, via `naturezaPadrao`; `validarNaturezas`); classificação e categorizador respeitam rateado | 30/set 01:41 |
| 3 | Telas: coluna Natureza no diálogo de rateio, no lote e nos modelos (vazio no peso = "natureza do lançamento"); `/transacoes` mostra a natureza do rateado; drill-down trava | 30/set 10:30 |
| 4 | MCP: `prever_rateio_em_lote` aceita `categoryId` por peso, com `.describe()`; `listar_modelos_de_rateio` mostra a natureza | 30/set 10:30 |

**Como foi feito, e vale repetir:** backup antes de tudo (tag `backup/antes-rateio-natureza-2026-09-29`
+ dump em `C:\Users\Julio\backups\lure-expert\`, restauração conferida); **todo o desenvolvimento
contra um banco LOCAL** restaurado do dump (`scripts/local-db.sh`); as sessões 1–2 subiram **por mim,
sozinho, de madrugada**, autorizado, por roteiro com critério de abortar (validação 22/22 contra a
produção → dump novo → retrato → 0033 em `psql -1` → `--comparar` 110/110 → merge `ba22049` → deploy →
`--comparar` de novo). As sessões 3–4 subiram de dia (merge `41abb63`), autorizadas — "não tem
ninguém on-line". Spec e plano em `docs/superpowers/`.

**Defeitos achados de passagem, corrigidos:** o contador de uso das naturezas
(`getCategoriesWithTxCount`) e o de uso dos modelos de rateio (`usageCount`) **viviam em zero** —
Decisão 18, terceira e quarta mordidas. A reversa da 0033 falhava em transação única ("pending trigger
events") → `SET CONSTRAINTS ALL IMMEDIATE`. Duas revisões finais por revisor novo acharam 4 problemas
importantes, todos corrigidos com teste: natureza herdada revalidada (quebrava rateio só de CC em
natureza arquivada), filtro de lote do MCP lendo a coluna do lançamento, rateio sem natureza sobre
partes divergentes apagando-as em silêncio (agora recusa), e "Salvar como modelo" cravando a natureza
herdada no modelo.

**Pendentes pequenos, registrados:** "realizado sem categoria" do orçado × realizado conta partes, não
lançamentos (`server/budget.ts`); rateados antigos com `needs_review` seguem na fila de revisão;
aplicar modelo sobre rateio de naturezas divergentes no diálogo deixa as partes sem natureza (o aviso
âmbar aparece); `0033_down` não é idempotente; ordenar `/transacoes` por natureza põe o rateado entre
os sem natureza; corrida rara em `gravarAllocations` (lê a natureza fora da transação).

**Sessão de 1/set: as colunas de `/transacoes` passam a ser arrastáveis (v1).** Julio mandou o
print com os cabeçalhos truncados e pediu o levantamento. A tela já tinha o substrato (`table-fixed`
+ `<colgroup>`), então foi sessão e não reescrita. **Três coisas ficaram declaradas:** a persistência
é por **navegador** (`localStorage`, chave própria — per-usuário exige tabela de preferência e
migration, e virou a v2); as larguras antigas eram **proporção, não tamanho** (`w-full` +
`min-w-[1470px]` sobre uma soma de 1.462px, com o navegador distribuindo a diferença), o que faria
arrastar uma encolher as outras; e **ver/ocultar coluna ficou de fora**, a pedido dele, para a
conversa seguinte. Ver `docs/DATA_TABLE_PATTERN.md` seção 9 — o padrão é **opt-in**, e as matrizes de
12 meses ficam fora de propósito.

**Sessão de 1/set: a conta declarada por linha no arquivo passa a valer.** Julio preencheu a
coluna `Conta` da planilha modelo com duas contas diferentes e a tela ignorou. O contrato já
prometia que a coluna vence o cabeçalho e o código já produzia as colunas certas; o que faltava era
o **vínculo** (`data_source_id` era um por arquivo, e `/contas` conta por ele), a **coluna na tela**
e um **texto que não contradissesse o contrato**. Ver `docs/SCHEMA_DECISIONS.md` **Decisão 26** —
inclusive as duas regras que ficaram: o arquivo **nunca cria conta** (a tela cria), e "sem conta" é
sem **vínculo**, não sem as colunas, porque a conta entra na chave de dedup.

**Falta a confirmação humana da Fase 5** — 5.A confirmada em 25/ago; 5.C (a tela nova) e 5.D (as
ferramentas de painel) aguardam o olho do Julio, listadas em *Confirmações na tela que Julio ainda
deve*. Nada bloqueia.

**A migration `0033` foi aplicada e conciliada em 30/set** — nenhuma pendência de banco em aberto.

**Próximo passo é uma escolha de rumo**, não uma continuação: as frentes abertas estão na tabela
*Frentes anteriores, ainda abertas* (Fase 8 adquirentes, 11 agente proativo, 12 onboarding/billing,
contato pela NF-e, e as duas de coluna — **ver/ocultar**, que Julio já disse que vem depois, e
largura por usuário), mais as **três** pendências de produto registradas — o plano patrimonial padrão
do BP, o `DROP` das três tabelas do chat e, agora, **se o saldo bancário deve passar a existir de
verdade** (ver abaixo).

**Frente nova, e é a mais quente:** a tabela *Capacidade analítica* mais abaixo, com as 9
recomendações que sobraram do relatório que Julio encomendou. As duas mais baratas — **período
incompleto** (R5) e **higiene de schema** (R8) — cabem numa sessão e matam falsos positivos que
aparecem todo começo de mês.

**Pendência de produto nova, aberta pela Decisão 23:** o app tirou o saldo porque não o controla.
Passar a controlá-lo é possível e não foi decidido — a API do Pluggy devolve o saldo das contas
(`fetchAccounts` → `balance`), mas **o sync o descarta** (grava em `metadata.accounts` só nome,
tipo e número; corrigido em 27/out, ver Decisão 29). Gravá-lo e ancorar nele daria um saldo **de
verdade** para as contas conectadas (não para as importadas por arquivo, que continuariam sem
âncora). **Desde 27/out existe a âncora MANUAL**, na conferência de saldo — a automática seria o
passo seguinte dela. Isso é fase própria,
não um cartão de volta: exige decidir o que mostrar para quem tem as duas origens misturadas.

**As 4 configurações de painel que a 4.A exigia FORAM FEITAS em 25/ago** e estão registradas na
seção *Infraestrutura de Produção* (Supabase Auth — e-mail e convites), porque vivem no painel,
não no repositório — mesma classe de risco da região `gru1`.

**Uma decisão de produto ficou aberta na 4.5, e ela bloqueia o BP de verdade:**
`seed_categories_for_org` **não cria nenhuma natureza de Balanço** (conferido: a função não menciona
os 5 tipos patrimoniais; das 6 organizações só "Empresa Testes 1" tem, criadas à mão). Os dois
defeitos de código foram corrigidos, mas uma organização nova importa o BP com sucesso e `/balanco`
continua vazio, porque `getBpData` soma por tipo de categoria. A tela avisa; falta escolher qual é o
plano patrimonial padrão.

Fase 10 — Dimensões (cliente/fornecedor + rateio) **concluída** (10.0 a 10.5 ✅).
Fase 9 — Orçamento e Previsão **concluída** (9.0 a 9.8 ✅). Fases 0–7 **100% concluídas**.
Fase 8 (Adquirentes) pausada em 8.1.

**Renumeração:** a Fase 10 passou a ser Dimensões; Agente Proativo vira **11** e
Onboarding/Billing vira **12**.

**Sessões — orçado na DRE:**
- ✅ 9.6: Terceira coluna por mês + análise vertical (AV% sobre a Receita Líquida). Cabeçalho de duas linhas, `verticalShare` em `lib/dre-calc.ts`, `tone="muted"` no `Num`
- ✅ 9.7: Orçado lado a lado — botão Orçamento + seletor de versão na barra; a terceira coluna vira Var%. `lib/budget-read.ts` (`fetchBudgetRows`) é a MESMA query que a aba Orçado × Realizado usa
- ✅ 9.8: Drill-down do orçado na DRE + edição do lançamento pelo `SeriesDialog`. `components/budget/` reúne `series-dialog`, `scope-confirm-dialog` e o novo `budget-drilldown-dialog` (extraído da aba de comparação)

**A regra da terceira coluna:** ela existe sempre e troca de significado. Orçamento **oculto** → `Valor`
+ `AV%` (variação vertical, participação na Receita Líquida). Orçamento **visível** → `Real` + `Orç` +
`Var%` (variação horizontal, desvio sobre o orçado). A coluna Total segue a mesma regra. As duas leituras
nunca aparecem juntas. Ver `docs/SCHEMA_DECISIONS.md` 13.14 e 13.15.

## Próximo passo

**Em andamento: o plano de motor de consulta + MCP + dashboard configurável**, aprovado em
23/ago/2026. Plano completo em `C:\Users\Julio\.claude\plans\glimmering-discovering-wirth.md`.

| Fase | Entrega | Status |
|---|---|---|
| 0 | Corte do chat + medição de IA + tela de consumo + fix do `forceRun` | ✅ (aguardando confirmação na tela) |
| 1.0 | Motor de consulta: escopo, spec Zod, fonte `realizado`, `runQuery` | ✅ (aguardando confirmação na tela) |
| 1.1 | ~~Organização ativa (cookie + seletor)~~ **adiada** — cada usuário tem exatamente 1 organização hoje, e Julio não tem vínculo nas dos clientes. Volta com os convites, na Fase 4. Só o `orderBy` latente foi corrigido | ⏸️ |
| 1.2 | Fontes `orcado` e `nfe`. `balanco` **não entrou**: é snapshot por documento e não há um único documento de balanço no banco para conferir contra | ✅ (aguardando confirmação na tela) |
| 1.3 | `getTopExpenseCategories` e `getCashFlowChart` migradas para o motor + `derive.ts` (cascata do P&L) + agrupamento por `dia` | ✅ (aguardando confirmação na tela) |
| 1.4 | Tabelas de dashboard (migration 0028) + `block-spec.ts` antecipados da Fase 5 | ✅ |
| 2.0 | Chave de IA por organização (AES-256-GCM), teto, alerta e degradação — **backend** | ✅ |
| 2.1 | Tela de cadastro da chave e do teto | ✅ (aguardando confirmação na tela) |
| 3.0 | Miolo do OAuth: tabelas `mcp_oauth_*` (migration 0030), tokens com hash, PKCE, validação de cliente | ✅ migration aplicada e conferida |
| 3.1 | Endpoints OAuth: descoberta, registro dinâmico, `/authorize` com consentimento, `/token`, `/revoke` + tela de conexões | ✅ (aguardando confirmação na tela) |
| 3.2 | Servidor MCP + ferramentas de leitura | ✅ **9 de leitura** hoje: `listar_organizacoes`, `descrever_organizacao`, `listar_categorias`, `listar_dimensoes`, `listar_modelos_de_rateio`, `listar_versoes_de_orcamento`, `listar_regras`, `consultar`, `explicar_consulta`. Falta `detalhar_lancamentos` e o grupo de dashboard (Fase 5) |
| 3.3 | Ferramentas de escrita com preview→confirm | ✅ **seis pares**: classificação, rateio, lançamento de orçamento, cópia do realizado, regras e importação |
| **4.A** | **Convites e aceite** — `/configuracoes/membros`, convite por e-mail (Supabase Auth cria a conta), `/auth/confirm` + `/convite/definir-senha`, aceite in-app no `/onboarding` e em `/configuracoes`, matriz de papéis valendo DENTRO da gestão de membros, auditoria em `agent_events`. Sem migration. **41/41** | ✅ **confirmada na tela em 25/ago** (convite de ponta a ponta; configs do painel feitas) |
| **4.B** | **Organização ativa + papéis valendo.** Cookie `lure_org` (propõe; a membership dispõe — `resolverOrganizacaoAtiva` em `lib/members.ts`), seletor na sidebar (`OrgSwitcher`), troca leva ao dashboard. Consolidação TOTAL: 19 cópias locais de `getAuthContext` + 3 inline em `documents.ts` + `settings.ts` + 8 páginas — o canônico agora devolve `papel`. Enforcement v1: `deleteTransactions`/`deleteDocument`/contas/conexões (Pluggy, SEFAZ, adquirente) = admin+; chave/teto de IA e dados da empresa = owner; **MCP: ferramenta de escrita recusa viewer POR organização**, no despacho, antes da validação de argumentos. **58/58 + 134/134** | ✅ **confirmada na tela em 25/ago** (operador recusado ao apagar; seletor visto) |
| **4.5.A** | **O contrato e o modelo de colunas** — `docs/FORMATO_DE_IMPORTACAO.md`, `lib/import-contract.ts`, `lib/import-dedup.ts`, planilha modelo gerada, script de conformidade. **Nenhum insert tocado** | ✅ |
| **4.5.B** | **A tela cumpre o contrato** — data de caixa chega na staging, BP funciona, dedup liga, e **conta manual passa a existir** (`data_sources` com `provider='manual'`). DoD cumprido: mesmo arquivo duas vezes → 0 inserções na segunda. **54/54** | ✅ migration 0031 aplicada e conferida |
| **4.5.C** | **O asfalto do MCP** — cabeçalho canônico lido **sem Haiku** (o princípio nº 2 saindo do papel), `prever_importacao` publica o nível de arquivo do contrato, e **BP pelo MCP passa a ser possível**. **132/132** | ✅ |
| **5.A** | **Paleta categórica + biblioteca de gráficos** — `--chart-1..8` (light+dark), `src/components/charts/` (7 arquivos), `/dashboard` e `/fluxo` migrados no mesmo commit, vitrine `/style-guide/charts` | ✅ **confirmada na tela em 25/ago** (paleta aprovada; /dashboard e /fluxo idênticos) |
| 5.B | O miolo de painéis em `/lib`: CRUD + seed virtual + execução de bloco + compartilhamento com papel. **111/111** | ✅ |
| 5.C | O renderizador: `/dashboard` vira painel de blocos. **113/113** | ✅ (aguardando confirmação na tela) |
| 5.D | O grupo MCP de dashboard (8 ferramentas). **157/157** | ✅ (aguardando confirmação no claude.ai) |
| — | **Hardening do MCP**, 2 baterias de diagnóstico do Julio: os 8 achados de 26/ago + os 3 da bateria irreversível. Catálogo 21 → **31** | ✅ |
| — | **Corte do saldo e da projeção** (26/ago): `/fluxo` fica só com a tabela, dashboard perde o 4º KPI, `server/fluxo.ts` apagado. Migration **0032 aplicada e conferida** | ✅ |

### Fase 5 — dashboard configurável (CONCLUÍDA — 5.A a 5.D)

**As 4 decisões de fechamento, respondidas por Julio em 25/ago antes de codificar:**

1. **Tela gerencia, expert cria.** A tela cria/renomeia painéis, reordena, redimensiona, remove
   blocos e compartilha; **bloco novo e edição da consulta ficam com o expert via MCP**. O
   formulário de QuerySpec na tela é v1.1.
2. **Só admin+ cria e compartilha painel** — member e viewer consomem. Isso muda o *seed
   preguiçoso* do plano: criar painel em nome de quem visita violaria a matriz, então o painel
   padrão dos 8 blocos é **virtual** (renderizado sem gravar) para quem não tem painel, e
   admin+ ganha o botão que o materializa para personalizar. A matriz de papéis da v1 ganha a
   linha "Criar/editar/compartilhar painéis — admin+" quando a 5.B aplicar o enforcement.
3. **7 tipos de bloco na v1** (kpi, serie, ranking, composicao, indicador, alertas, texto — os
   já validados no `block-spec.ts`); `matriz`/`tabela` ficam para v1.1.
4. **Paleta categórica derivada por mim, conferida por Julio** em `/style-guide/charts`.

| Sessão | Entrega | Status |
|---|---|---|
| 5.A | Paleta `--chart-1..8` + `components/charts/` (chart-theme, chart-container, bar, line, area, composed, pie, horizontal-bar) + migração de `/dashboard` e `/fluxo` + vitrine | ✅ |
| 5.B | Miolo em `/lib`: CRUD de painéis/blocos (Zod nas duas direções), painel padrão virtual, execução de bloco (spec → motor; escotilhas `indicador`/`alertas` extraídas para `/lib`), compartilhamento com enforcement admin+. **111/111** contra o banco + conciliação 54 comparações / 0 divergências | ✅ |
| 5.C | `/dashboard` virou carregador de painel; grade de 12 colunas + `BlockView` (um ramo por tipo); seletor de painel, organizar (mover/redimensionar/remover), compartilhar; heranças preservadas. **113/113**, com conciliação de 144 comparações reais / 0 divergências | ✅ (aguardando confirmação na tela) |
| 5.D | MCP: as 8 de painel (2 leitura + 6 escrita). `adicionar_bloco`/`editar_bloco` executam a consulta e devolvem as linhas; `previa: true` não grava. **157/157** escrita, 37/37 leitura | ✅ (aguardando confirmação no claude.ai) |

**Da 5.D, o que ficou decidido no código:**

- **A prévia do painel é um PARÂMETRO, não um par de ferramentas.** Os seis pares
  `prever_`/`aplicar_` existem porque a escrita deles é destrutiva (reclassifica, sobrescreve
  orçamento, importa em lote) e aplicar sobre fotografia velha apaga trabalho alheio. Criar bloco
  não destrói nada — o pior caso é um bloco errado, que `remover_bloco` desfaz. O que o modelo
  precisa aqui é **ver o número que construiu**, e é isso que `previa: true` entrega: valida,
  executa a consulta uma vez e devolve as linhas, sem gravar.
- **`adicionar_bloco` publica o `blockSpecSchema` INTEIRO** — ao contrário da importação, onde a
  entrada é uma simplificação. Aqui não há o que simplificar: a spec já foi desenhada para ser
  preenchida por um modelo, e traduzi-la criaria um segundo vocabulário para manter.
- **Segundo portão de papel.** O despacho do `/api/mcp` recusa viewer em qualquer escrita; painel
  exige **admin+**, então um operador passa lá e para no store. Dois portões com regras diferentes,
  de propósito.
- **`Ferramenta`/`ContextoMcp` mudaram para `tools-types.ts`** — `tools.ts` importa a lista de
  dashboard, e `dashboard-tools.ts` importando `tools.ts` de volta fecharia um ciclo. Reexportados
  do lugar antigo, então nenhum consumidor mudou.

**Da 5.C, o que ficou decidido no código:**

- **`server/dashboard.ts` encolheu de 548 para 166 linhas.** Os 4 KPIs e os 7 indicadores já
  tinham mudado de casa na 5.B; o Top 5 e o gráfico de 90 dias **viraram blocos** (`ranking` e
  `serie` por cima do motor) e as quatro funções ficaram sem chamador. Foram removidas: em arquivo
  `'use server'` **todo export é um endpoint HTTP**, e quatro sem chamador é superfície sem
  propósito. Sobrou `getDashboardCategoryDrillDown`, que não é agregação — lista lançamentos e
  assina URLs de logo pelo Storage.
- **A tela edita LAYOUT, o expert edita CONTEÚDO.** "Organizar" move, redimensiona (em passos de 3
  colunas) e remove blocos; criar bloco e mudar a consulta são do claude.ai. O painel vazio e o
  virtual dizem isso na tela, com exemplo de pedido.
- **Drill-down só no ranking por natureza.** A leitura de detalhe filtra por categoria; ranking por
  unidade de negócio não tem por onde abrir. Declarado, não escondido — a linha só vira botão
  quando `agruparPor[0] === 'categoria'`.
- **O catálogo dos 7 indicadores virou DADO** (`CATALOGO_DE_INDICADORES`), com rótulo, ícone,
  formato, limiares e a explicação do popover. Eram 7 blocos de JSX repetidos; como mapa, o bloco
  `indicador` escolhe quais mostrar — que é o que o `block-spec` promete desde a 1.4.
- **A inversão do delta de despesas sobreviveu**, agora declarada: `menorEhMelhor` faz o
  `KPICard` receber `-deltaPct`, no lugar do `delta={-kpis.despesas.delta}` que a tela fazia na mão.

**Da 5.B, o que ficou decidido no código:**

- **`lib/dashboard/` reúne o miolo**, e três coisas MUDARAM DE CASA de `server/dashboard.ts` e de
  `dashboard-client.tsx` (movidas, não copiadas): `kpis.ts` (os 4 KPIs + as listas de tipos +
  `resolveMonthRange`), `indicators.ts` (os 7 indicadores) e `alerts.ts` (as 8 regras, que eram um
  `useMemo` de 88 linhas). As listas `TIPOS_DESPESA`/`TIPOS_RESULTADO`/`TIPOS_SAIDA_CAIXA` passaram a
  ter **um dono só** — o painel padrão monta os filtros a partir delas.
- **O painel padrão é VIRTUAL** (consequência de "só admin+ cria"): quem não tem painel vê os 8
  blocos renderizados sem nada ir ao banco; admin+ tem `materializarPainelPadrao` para gravá-los e
  personalizar. Seed preguiçoso criaria linha em nome de um viewer que visitasse primeiro.
- **A janela do período é do BLOCO, o regime é da CONSULTA.** `periodo.janela` ∈ mes |
  ultimos_meses | ultimos_dias | acumulado ancora no mês do painel e substitui as datas;
  competência/caixa continua vindo de `query.periodo`. `acumulado` **não tem período anterior** —
  delta nulo, não zero (o Saldo em Caixa).
- **`inverterSinal` + `menorEhMelhor` no KPI**: com tipos de despesa, `valor_liquido` sai negativo;
  o cartão mostra o gasto positivo e sabe que subir é ruim. Sem isso, "Despesas" apareceria −4.000.
- **KPI recusa `agruparPor` e exige 1 medida** na escrita: agrupar produziria N linhas e só a
  primeira apareceria — truncar em silêncio na leitura é pior que recusar na escrita.
- **Reordenar exige a lista COMPLETA e idêntica ao conjunto atual** (a defesa da assinatura de plano
  da 3.3): se alguém adicionou um bloco no intervalo, reordenar por cima apagaria o que o autor da
  lista nunca viu.
- **Papel vem antes do compartilhamento.** admin+ para criar/editar/compartilhar; **só o dono**
  apaga, compartilha e define o próprio padrão — nem o owner da organização mexe em painel alheio
  sem share `editar`, e share `editar` **não** dá direito de apagar. Compartilhar com pessoa exige
  membership **aceita**.
- **Agrupamento `semana` novo no motor** (`DATE_TRUNC('week')`, ISO — a chave é a segunda-feira),
  que o gráfico de 90 dias usa. O teste prova a convenção: 5/mar (quinta) e 8/mar (**domingo**) caem
  na MESMA semana.

**Da 5.A:** a regra nova de design — **nunca escolher cor de gráfico à mão em componente**; o
acesso é por `chart-theme.ts` (`CHART_PALETTE`, `corCategorica`, `COR_ENTRADA/SAIDA` e as
projeções `_PROJETADA`). Rose ficou FORA da paleta categórica de propósito (fatia de pizza não
pode parecer prejuízo). Os defaults de eixo/grade são **objetos de props para espalhar**
(`{...GRADE}`), porque o Recharts inspeciona o tipo dos filhos diretos e embrulhá-los em
componente próprio quebraria. O rótulo humano de série vai em `name={label}` — legenda e
tooltip herdam, e `legendFormatter` deixou de existir.

### Fase 4 — convites e papéis (CONCLUÍDA — 4.A e 4.B confirmadas na tela em 25/ago)

**A matriz da v1** (decidida em 25/ago, registrada em `lib/members-types.ts`):

| Ação | viewer | member | admin | owner |
|---|---|---|---|---|
| Ver telas, DRE, consultas (e MCP leitura) | ✓ | ✓ | ✓ | ✓ |
| Importar, classificar, ratear, orçar, regras | — | ✓ | ✓ | ✓ |
| Escrita via MCP (escopo no consentimento) | — | ✓ | ✓ | ✓ |
| Apagar em lote, documentos, contas, conexões | — | — | ✓ | ✓ |
| Convidar, alterar papel, remover membro | — | — | ✓* | ✓ |
| Chave de IA, teto, dados da org, apagar org | — | — | — | ✓ |

*admin não mexe em owner — nem rebaixa, nem remove, nem promove alguém a owner.

**Na 4.A a matriz vale só DENTRO da gestão de membros** (mais a regra do último owner, que é de
contagem, não de matriz); os demais pontos são a 4.B. **Convite tem dois caminhos**: e-mail novo →
`inviteUserByEmail` cria a conta na hora (por isso `memberships.user_id` seguiu `NOT NULL`, sem
migration) → link do e-mail → `/auth/confirm` (verifyOtp server-side) → `/convite/definir-senha`
aceita todos os pendentes; e-mail já cadastrado → o Supabase recusa reconvidar, então vira convite
pendente **in-app**, aceito no `/onboarding` (quem não tem organização) ou em `/configuracoes`
(quem já tem) — e **o APP envia o aviso por e-mail** via API do Resend (`lib/email.ts`, mesma
chave do SMTP), porque o Supabase não envia nada nesse caso; Julio pegou isso testando em 25/ago.
O convite NÃO depende do aviso: falha de e-mail vira `avisoErro` na tela, nunca convite perdido. Aceitar uma 2ª organização já funciona, mas ela só fica VISÍVEL com o seletor da
4.B — o `getAuthContext` devolve a mais antiga.

**Defeito achado pelo verify-members.ts, fora do escopo e corrigido no mesmo commit:** o Drizzle
0.45 embrulha o erro do driver (`DrizzleQueryError`) e o código do Postgres mora em `err.cause` —
o `createOrganization` do onboarding checava `err.code` direto, então CNPJ duplicado caía na
mensagem genérica desde o upgrade. Os três catches de `23505` agora aceitam os dois formatos.

**A 4.B, no essencial.** O cookie `lure_org` PROPÕE e a membership aceita DISPÕE
(`resolverOrganizacaoAtiva`, em `lib/members.ts` para ser exercitável por script — cookie de
organização de onde o usuário saiu cai no fallback determinístico em silêncio). `getAuthContext`
passou a devolver **`papel`**, e TODA resolução de organização do app converge nele: as 19 cópias
locais em `src/server/`, as 3 inline de `documents.ts`, `settings.ts` e 8 páginas foram
consolidadas — a limpeza de imports achou de tabela o **`updateOrganization` substituindo
`settings` inteiro** (salvar os dados da empresa apagaria `autoCategorize`; virou merge). O
enforcement v1 usa `recusaDePapel` (recusa descritiva que diz a QUEM pedir): destrutivos = admin+,
chave de IA e dados da empresa = owner, e no MCP o portão fica **no despacho, por organização,
antes da validação de argumentos** — consentimento de escrita não sobrepõe membership, e o mesmo
usuário pode ser admin numa empresa e Leitor noutra. O que NÃO entrou (declarado): viewer
read-only nas ~130 actions restantes é a "frente própria" do plano; o enforcement de
compartilhamento chega com a Fase 5.

### Fase 4.5 — o formato padrão de colunas

**O artefato central é a PLANILHA, não o código.** Uma especificação de colunas, **três leitores**:
a pessoa que tabula à mão, a IA no MCP que converte qualquer extrato *para este formato*, e o
parser do app. Hoje os três produzem coisas diferentes — e é por isso que existem **quatro
`INSERT INTO transactions` independentes, com zero código compartilhado** (`sync-pluggy`,
`approveAndInsert`, `import-write`, `sync-acquirer`). O contrato interno é **consequência** do
formato do arquivo, não premissa.

**O trabalho de fundo:** `transactions` tem 28 colunas e ninguém nunca decidiu quais o arquivo
carrega. Entregue na 4.5.A: **17 colunas, 4 obrigatórias** (competência, descrição, valor **positivo**
e sentido). Opcionais: data de caixa; moeda; conta/tipo/número; natureza, CC, UEN, entidade, contato;
documento; id de origem; observação. Coluna em branco é legítima — vazio significa "não sei", e o
pipeline segue.

**DRE, DFC e BP não são três importações — são duas.** DRE e DFC são o **mesmo lançamento lido
duas vezes**: competência alimenta a DRE, caixa alimenta o fluxo. Não existe "importar uma DFC". Já
o **BP é fotografia por documento**: `getBpData` acha o documento de balanço mais recente com
`reference_date <= X` e soma `transactions WHERE document_id = <esse doc>`.

**Correção da 4.5.A — são dois NÍVEIS, não dois layouts.** Eu havia proposto um segundo layout de
planilha, "Saldos". É desnecessário e contraria o desenho existente: a migration 0015 diz no próprio
comentário que o BP viria *"via importação de relatórios classificados como transações com categorias
de tipo BP, **igual ao fluxo do DRE**"*. O balanço não precisa de outras colunas — precisa que **o
arquivo** declare o que a linha não carrega (que é um balanço, e a data de referência). Ver
`docs/SCHEMA_DECISIONS.md` Decisão 21.

| Nível | O que carrega |
|---|---|
| **Arquivo** | origem, `tipoDeRelatorio` (movimentos \| balanço), `dataDeReferencia`, conta, moeda |
| **Linha** | as 17 colunas canônicas |

**Correlato: documento de BP não deduplica.** Reenviar o balanço de janeiro corrigido geraria as
mesmas chaves, a segunda importação deduplicaria inteira, e `getBpAllDates` — que escolhe o documento
**mais recente** da data — passaria a ler o vazio. Snapshot se substitui, não se acumula.

**O BP estava quebrado em TRÊS lugares, não num.** A frase original aqui era *"a tela cobre BP; a IA
externa não"* — falso nos dois sentidos:

| # | Onde | Estado |
|---|---|---|
| 1 | **Tela:** `approveAndInsert` filtrava `r.date && r.amount && r.direction`, e uma linha de balanço não tem data nem sentido próprios — tem a data do ARQUIVO. Toda linha caía em `skipped` | ✅ corrigido na 4.5.B |
| 2 | **MCP:** `aplicarImportacao` cravava `reportType: 'other'`, então BP pelo MCP nunca virava BP; e em silêncio, `domainFromReportType('other')` → `'dre'` | ✅ corrigido na 4.5.C |
| 3 | **Plano de contas:** `seed_categories_for_org` **não cria uma única natureza de BP** — conferido no banco, a função não menciona nenhum dos 5 tipos patrimoniais. Das 6 organizações, só "Empresa Testes 1" tem (26, criadas à mão) | 🔲 **decisão de produto** |

O terceiro só apareceu ao escrever o teste, e é o mais consequente: uma organização nova importaria
o balanço com sucesso e `/balanco` continuaria vazio, porque `getBpData` soma por tipo de categoria e
ignoraria toda linha sem natureza. A 4.5.B **avisa na tela** ("esta organização não tem nenhuma
natureza de Balanço") em vez de decidir sozinha qual é o plano patrimonial padrão.

**É por isso que nunca existiu um BP no banco:** 0 documentos `balance_sheet`, os 10.353 lançamentos
todos de natureza DRE, e `/balanco` devolvendo `null` desde sempre.

**Sobre datas, que é a dúvida que originou a fase: só duas importam.** `date` = competência
(quando o fato ocorreu; compra no cartão = data da compra), `effective_date` = caixa (quando o
dinheiro se moveu; **em branco = igual à competência**; compra no cartão = vencimento da fatura).
`created_at`/`updated_at` são de sistema; as datas de `documents` descrevem o documento, não a
linha. Nada disso está escrito onde o usuário vê.

**Medido em 24/ago:**

| | Pluggy | Upload |
|---|---:|---:|
| `account_id` / `type` / `number` / `name` | 2.592 de 2.592 | **0** de 7.762 |
| `external_id` (dedup) | 2.592 | **0** — o mesmo arquivo duas vezes dobra a contabilidade |
| logo e badge | automáticos | **0**, e inatingíveis: `/contas` filtra `provider='pluggy'` |
| `currency` | do provedor (12 em USD) | fixo `BRL` |

Consequência não-cosmética: a identidade da regra é `(descrição, conta)`, então **em base
importada toda regra é global**.

**Campos mortos encontrados na varredura** — nunca tiveram escritor: `cleaned_description` (só
lida, sempre nula; `upsertRule` cai no fallback) e **`credit_card_invoice_id`**, que é justamente
o que resolveria a data de caixa do cartão.

**A decisão a tomar antes de codificar — data de caixa do cartão.** `effective_date` **nunca
difere** de `date` em nenhuma linha da base. Pior onde mais dói: **752 lançamentos de cartão,
R$ 204.446,74**, todos com caixa = competência — a compra sai do fluxo na data da compra e o
pagamento da fatura sai de novo, contra o princípio 13. Ironia útil: o **único** escritor que faz
a data divergir de verdade é `sync-acquirer-item` (`saleDate` × `settlementDate`) — o desenho
certo já existe, num código pausado que nunca rodou. Mais **1.361 lançamentos do Pluggy com
`effective_date` nulo** (21–22/mai, antes da migration 0021), que um backfill resolve.

**A causa mecânica de "a caixa nunca difere" era UMA LINHA, e está corrigida (4.5.B).**
`src/jobs/process-document.ts` montava o insert do staging com `date`, `amount`, `direction`,
`description` e **nada mais**. Os **dois** parsers já produziam `effectiveDate` no `StagingRow` e a
coluna existia desde a migration 0021; `approveAndInsert` fazia `r.effectiveDate ?? r.date` e caía
sempre no `date` porque o valor era descartado antes de chegar. Eu havia escrito que "os parsers já
extraem, a staging já guarda, `approveAndInsert` já copia" — o **meio** era falso.

**O número na base só anda com arquivo NOVO.** Os 10.365 lançamentos existentes continuam com caixa
= competência; nada os alcança retroativamente.

**O que a 4.5.B entregou:**

1. `process-document.ts` — a linha do `effectiveDate`
2. `src/lib/staging-import.ts` — `planejarStaging`, **o mesmo código** que a tela usa para avisar e
   que o insert usa para gravar. Calcular por caminhos diferentes faria o aviso mentir justamente
   sobre o número que decide o clique
3. `approveAndInsert` — `.orderBy(rowIndex)` (**crítico**: a numeração de ocorrência da chave de dedup
   precisa ser determinística), data de BP herdando `documents.reference_date`, normalização pelo
   contrato, `external_id` + `onConflictDoNothing`, e o relatado passando a ser o que **entrou**
4. `src/lib/accounts.ts` — conta manual como `data_sources` com `provider='manual'` (Decisão 22)
5. `review-client.tsx` — coluna Data de caixa ("= competência" em cinza quando vazia, nunca repetindo
   a data), bloco de conta, modo de balanço, aviso de duplicadas e preenchimento de caixa em lote
6. `/contas` — seção **Contas manuais**, com criar e apagar

**A conciliação prevista foi substituída por algo melhor.** O plano pedia rodar o `approveAndInsert`
antigo contra o novo exigindo igualdade — mas o comportamento **precisa** divergir (é o ponto da
sessão: antes não deduplicava, agora deduplica; antes engolia balanço, agora não). O que vale é o
`scripts/verify-staging-import.ts`, que exercita cada divergência declarada contra o banco real numa
organização descartável: **54/54**.

Plano completo em `C:\Users\Julio\.claude\plans\glimmering-discovering-wirth.md`.

**Catálogo hoje: 32 ferramentas** — **13 de leitura** (9 de contexto/consulta + `listar_contas` + `detalhar_lancamentos` +
`listar_paineis` e `ler_painel`) + **19 de escrita** (os seis pares = 12, mais 7 de painel).
Um consentimento só de leitura enxerga 13; com escrita, 32. O catálogo é lido a cada conexão, então
ferramenta nova não exige reconsentimento — só reconectar quando o **escopo** muda.

**A importação não sobe arquivo, e isso é o desenho, não um atalho.** O plano dizia "o arquivo nunca
trafega em base64 dentro do JSON-RPC" e concluía "URL assinada de upload". A conclusão certa era
outra: **quem tem o arquivo é a pessoa, e ela já o anexa na conversa**. O claude.ai lê CSV, Excel e
PDF melhor que o parser Haiku — então ele tabula e manda as **linhas**. Este caminho não usa Storage,
não usa `transactions_staging`, não usa o job `process-document` e **não chama a Anthropic nenhuma
vez**. Preserva o que não é acessório: registro em `documents` (origem rastreável e filtro
"importação" em `/transacoes`), `data_sources` própria, a camada 0 (natureza do arquivo casada contra
o plano de contas) e o disparo da categorização do que sobrou. Ver `docs/SCHEMA_DECISIONS.md`
Decisão 20.

**Do rateio de natureza (30/set) — o teste que fecha o pedido:** em `/transacoes`, clicar no ícone de
ratear de um lançamento; a coluna **Natureza** vem preenchida com a dele. Dividir em duas partes com
naturezas diferentes e salvar → a célula de natureza do lançamento mostra "2 naturezas" (leitura, não
combobox); clicar mostra as partes, cada uma com a sua; a `/dre` mostra o valor dividido. No lote e
em `/configuracoes/modelos-de-rateio`, a coluna Natureza vazia diz **"natureza do lançamento"**, e a
contagem de uso dos modelos passa a mostrar número (vivia em zero). Em `/configuracoes/categorias`,
o "N tx" ao lado de cada natureza aparece pela primeira vez. Pelo claude.ai, **reconectar** e pedir um
rateio em lote "com natureza diferente em cada parte".

**Das colunas arrastáveis (1/set):** em `/transacoes`, passar o mouse na borda direita de qualquer
cabeçalho (ex.: entre **Descrição** e **Valor**) faz aparecer uma alça verde — arrastar muda a
largura, e a tabela cresce para a direita com a rolagem lateral. **Duplo-clique na alça** devolve
aquela coluna ao padrão; o botão **Larguras** (aparece na barra dos filtros, ao lado de "Limpar", só
depois que algo é arrastado) devolve todas. Recarregar a página tem de manter o que você deixou.
**O que não pode acontecer:** arrastar não pode abrir o filtro nem inverter a ordenação da coluna, e
nenhuma coluna some — o piso é 60px. Feche o navegador e abra em outra máquina e as larguras **não**
vão junto: isso é a v1, por navegador.

**Da agenda de sync (1/set):** em `/configuracoes`, card **Automação**, logo abaixo da categorização
automática — dois seletores (hora e frequência) e a frase que resume ("todo dia às 03:00" /
"a partir das 07:00, a cada 6 horas (07:00, 13:00, 19:00, 01:00)"). Mudar e recarregar a página tem de
manter o valor. **O que não pode mudar:** quem não tocar nisso continua sincronizando às 03:00.

**Da conta por linha (1/set), e é o caminho mais curto de conferir:** em `/contas`, ter as duas
contas manuais; em `/upload`, baixar a planilha modelo, preencher **Conta** com "Caixa Av. D" e
"Caixa Espécie" em linhas diferentes **e uma terceira com um nome que não existe**; subir. Na revisão
tem de aparecer a **coluna Conta** com as três (a inexistente em âmbar, com aviso nomeando-a antes do
clique), o bloco do cabeçalho deixa de dizer "vale para as 4 linhas", e a conta de cada linha pode ser
trocada — uma, ou várias selecionadas. Depois de importar, **`/contas` mostra a contagem certa em cada
uma**, e não mais "0 lançamentos". Pelo claude.ai, `listar_contas` passa a mostrar `contasSemUso`.

**Confirmações na tela que Julio ainda deve** (nada bloqueia, mas nenhuma foi vista por olho humano):
diálogo de rateio em lote em `/transacoes` (o aviso *"N já rateados"* voltou a aparecer com o fix do
`jaRateado`), diálogo de classificação em lote (o caminho mudou para `/lib`), `/orcamento` (criar
lançamento e copiar do realizado agora passam pelo mesmo código do MCP), `/configuracoes/regras`
(criar/editar mudaram de caminho, e o badge `aplicada N×` passa a aparecer **depois da próxima
categorização**), `/configuracoes/consumo` e `/configuracoes/conexoes`.

**Da folha no orçamento (18/nov), nada visto por olho humano ainda** — depois que a 0036 subir: (1) em
`/configuracoes/entidades-juridicas`, cadastrar a **unidade jurídica com regime** (Lucro Presumido) e ver os
campos de alíquota com os padrões; (2) em `/orcamento` → **Quadro de pessoal**, salvar o **mapa de
naturezas** (o pré-preenchido casa com 5.1.x); (3) cadastrar um **CLT de 5.000** nessa unidade e conferir o
custo ano **90.533,33** (igual com 13º/férias em provisão ou no pagamento); (4) **Gerar folha** — a prévia
mostra componente × mês e as recusas; confirmar; (5) no **Planejamento**, ver os lançamentos "Folha" **sem
poder editá-los** (a recusa manda para o quadro); (6) ver a folha na **DRE orçada** e a nota de
13º/férias no Orçado × Realizado em Competência; (7) **duplicar a versão** e conferir que o quadro foi junto
e que gerar de novo não dobra a folha.

**Da 4.5.B**, todas em `/upload/[id]/review` e `/contas`: a coluna **Data de caixa** (mostra
"= competência" em cinza quando vazia, e o preenchimento em lote aparece quando há linhas sem ela);
o bloco **Conta deste arquivo**, que oferece as contas existentes e aceita nome novo; o **modo de
balanço** (sem coluna de data nem Direção, "Valor" vira "Saldo", "Descrição" vira "Conta", a data de
referência no cabeçalho); o **aviso de duplicadas** antes do clique; e a seção **Contas manuais** em
`/contas`. O caminho mais rápido de conferir o DoD: subir um CSV, importar, subir **o mesmo arquivo**
de novo e ver o aviso azul dizendo que nada é novo.

**Da 4.5.C:** baixar a **planilha modelo** em `/upload` e subi-la — ela tem de importar sem consumir
IA (confira em `/configuracoes/consumo`, que não deve registrar chamada nova). E, pelo claude.ai,
pedir a importação de um **balanço**, que passa a funcionar pela primeira vez.

**O teste da comparação (27/ago) — é o pedido original do Julio:** no claude.ai, **reconectar** e
pedir *"monte um gráfico de orçado × realizado por natureza pai"*. O expert deve criar um bloco
`serie` com `comparacao: { tipo: "orcado", versaoOrcamento: ... }`, e o painel mostrar **duas barras
por natureza**. Vale testar também *"e contra o mesmo período do ano passado"*, que usa a mesma
primitiva. **Eu não montei painel nenhum** — o que foi construído é a capacidade; quem monta é ele.

**O teste que fecha o motivo real (26/ago):** no claude.ai, **reconectar** e pedir *"um gráfico de
OPEX × CAPEX dos últimos meses"*. O expert tinha dito que não dava, porque somava as transferências;
agora a descrição do schema o manda usar `visibilidade: 'caixa'`, e o CAPEX passa de −50.572 para
**−88.528** — que é o total de "Investimentos Financeiros e Patrimoniais" da tela.

**Da visibilidade herdada (26/ago):** em `/fluxo`, o ramo **Devoluções** tem de sumir — é o pai que
você marcou e que antes não fazia efeito (31 lançamentos saem). Em `/configuracoes/categorias`, o
botão FC/DRE do **pai** agora diz "e todos os filhos" ao passar o mouse. E o que **não** pode mudar:
`/dre`, `/orcamento` e o dashboard das outras cinco empresas, que a conciliação provou idênticos.

**Do corte do saldo (26/ago) — a 0032 já está aplicada e conferida:** em `/dashboard`, a linha de
KPIs tem **três** cartões e nenhum de saldo, e o bloco de **alertas** continua funcionando (a
leitura dos 22 blocos foi conferida por script; o que falta é o olho). Em `/fluxo`, a tela é só a
tabela de geração de caixa, ocupando a altura toda, com a rolagem dentro dela. E em `/orcamento`,
na aba de Planejamento, **"aceitar recorrências detectadas" tem de continuar listando o mesmo que
listava** — foi a única coisa que sobreviveu ao corte, e mudou de arquivo.

**Da 5.A: CONFIRMADA em 25/ago** — Julio conferiu a paleta em `/style-guide/charts` e aprovou;
`/dashboard` e `/fluxo` idênticos. Sai da lista de pendências.

**Da 5.C, o que precisa de olho humano** — `/dashboard` mudou de natureza (é um painel de blocos
agora), e nada disso passa por script: (1) a tela deve estar **igual à de sempre** — 4 KPIs,
alertas, gráfico de 90 dias, Top 5 e indicadores, nessa ordem; (2) o botão **Personalizar**
(admin+), que materializa o padrão e libera o **Organizar** — mover, estreitar/alargar e remover
bloco; (3) o **seletor de painel** e o **Compartilhar** (com a empresa ou com pessoas, em ler ou
editar); (4) o seletor de mês e o **drill-down** clicando numa linha do Top 5.

**Da 5.D, o teste que fecha o plano inteiro:** no claude.ai, **reconectar** (o escopo não mudou,
mas o catálogo é lido na conexão) e pedir algo como *"crie um painel chamado Diretoria e monte
nele um ranking das 5 unidades de negócio com maior despesa nos últimos 12 meses"*. O expert deve
mostrar os números ANTES de gravar (é o `previa: true`), e o painel aparecer em `/dashboard` no
seletor. Vale testar também o erro que ensina: pedir **NF-e agrupada por centro de custo** — a
recusa tem de dizer quais dimensões a fonte tem.

**Da 4.A: CONFIRMADA em 25/ago** — o convite de ponta a ponta rodou na tela (convidar → e-mail →
definir senha → dashboard). Sai da lista de pendências.

**Da 4.B: CONFIRMADA em 25/ago** — o teste decisivo foi o operador tentando apagar e sendo
recusado com a mensagem do papel. Sai da lista de pendências.

**A regra de roteamento que a 3.1 estabeleceu** — vale para tudo que vier no MCP:

> **`/oauth/*`** é HUMANO: autentica por cookie, passa pelo middleware, pode usar `redirect()`.
> A tela de consentimento e a rota de decisão moram aí.
> **`/api/oauth/*`** e **`/api/mcp`** são MÁQUINA: a credencial vai no corpo, não veem cookie,
> e ficam **fora do matcher do middleware** — `updateSession` faria uma ida ao Supabase por
> requisição sem nenhum cookie para renovar, e penduraria `Set-Cookie` numa resposta JSON.

Consequência prática: a rota de decisão do consentimento é `POST /oauth/authorize/decidir`
(route handler, não server action) porque o que ela faz de mais importante é um **303 para um
endereço externo** combinado com o cliente OAuth — um handler emite isso nativamente, e uma
server action dependeria de o roteador do cliente traduzir o redirecionamento. Como ela
autentica por cookie, é a única das rotas de OAuth que precisa de defesa de CSRF: confere
`Origin` (com `Referer` de mesma origem como segunda prova).

**Pendência da Fase 0:** o `DROP` de `organization_facts` → `messages` → `conversations`
espera Julio confirmar que não quer o histórico do chat. As três têm FK entre si, então saem
juntas ou não saem. Ao dropar, remover as três de
`db/migrations/rls/test_rls_isolation.sql` no mesmo commit — o script lista tabelas
nominalmente e já quebrou assim na migration 0015.

---

### Capacidade analítica — o relatório de 26/ago e o que sobrou dele

Julio encomendou ao claude.ai, na posição de analista/controller, uma análise das 31 ferramentas do
MCP. Voltou com 10 recomendações. **A nº 1 (comparação) foi entregue em 27/ago** — o resto está
aberto, e as afirmações abaixo foram **conferidas contra o banco**, não aceitas de saída:

| # | O quê | Estado |
|---|---|---|
| R1 | `comparacao` na consulta (orçado / anterior / ano anterior) | ✅ 27/ago, Decisão 25 |
| R5 | **Mês parcial contra mês inteiro** — a janela `mes` compara [01–31] contra [01–31], mas o mês corrente só tem dado até hoje. Falso positivo estrutural todo começo de mês (o alerta "receita caiu 43%") | 🔲 **confirmado**, e é o mais barato |
| R8 | `tiposDeCategoria` é `array<string>` livre, **sem enum e sem `.describe()`** — o filtro com que se monta qualquer painel é invisível no schema. Mais: sinalizar janela maior que a base | 🔲 **confirmado**, barato |
| R3 | `detalhar_lancamentos` — não existe leitura de lançamento individual; toda investigação para no primeiro "por quê". Já constava como pendência desde a 3.2 | ✅ 20/out, junto do agrupamento por descrição e da medida `naturezas_distintas` |
| R7 | Bloco `indicador` mostra 6 traços em vez de omitir o que não tem insumo. Medido: a base tem 26 naturezas de BP e **zero documentos de balanço** — não é defeito de cálculo, é falta de dado | 🔲 confirmado |
| R2 | Medidas derivadas (catálogo fechado: % do total, margem, execução orçamentária) | 🔲 depende de R1, que já existe |
| R6 | Limiares de alerta configuráveis + perfil pessoa física (EBITDA não significa nada numa base pessoal) | 🔲 |
| R4 | `secao_dfc` (operacional/investimento/financiamento) no lugar de `opex_capex` | 🔲 **decisão de modelagem**, não sessão de código |
| R9, R10 | Projeção de fechamento e diagnóstico de qualidade da base | 🔲 |

**Três coisas do relatório NÃO procedem, e ficam registradas para não voltarem:**

1. *"Não é possível montar orçado × realizado"* — era verdade **só no MCP**. `/dre` tem a coluna com
   Var% desde a 9.7 e `/orcamento` tem a aba inteira desde a 9.2. O analista só enxergou pelo MCP.
2. *"`opex_capex` do pai e dos filhos discordam"* — não discordam: a coluna **só tem significado na
   Natureza Pai**, e o filho herda por JOIN (está na migration 0020). O valor no filho é ruído de
   default. O ponto de fundo (dois estados onde a DFC pede três) continua de pé.
3. *"O exemplo numérico de `visibilidade` aponta para o lado errado"* — **procede, e o erro era meu.**
   Citei `valor_liquido` (−50.572 → −88.528), que fica mais negativo ao filtrar e lê como aumento.
   Com `saidas` o efeito é o intuitivo: 428.139 → 88.528. 🔲 corrigir o texto.

### Frentes anteriores, ainda abertas

| Frente | O que falta | Tamanho |
|---|---|---|
| **Fase 8 — Adquirentes** (pausada em 8.1) | 8.2 upload de extratos, 8.3 Cielo, 8.4 reconciliação lote × vendas, 8.5 UX + MDR | média |
| **Fase 11 — Agente Proativo** | job diário de insights, alertas WhatsApp/e-mail, fechamento mensal narrado | ~2 semanas |
| **Fase 12 — Onboarding, Billing, Lançamento** | onboarding guiado, Stripe, planos com limites, trial que expira, `/pricing` | 2–3 semanas |
| **Contato pela NF-e** (avulsa) | `invoices.contact_id` existe e nunca foi escrito; alimentaria sozinha a dimensão da Fase 10 | curta |
| **Ver/ocultar e reordenar coluna** (avulsa) | **A v1.1 do que Julio pediu em 1/set** — a v1 entregou só o arrasto, a pedido dele. Esconder a coluna que não se usa resolve o cabeçalho truncado melhor que redimensionar, e o encanamento já está pronto: mesma lista `COLUNAS_TRANSACOES`, mesmo `localStorage`, mesma chave. Reordenar é o passo seguinte e custa mais (a ordem entra no `<colgroup>` E na ordem dos `<td>` de cada linha) | curta |
| **Largura de coluna por USUÁRIO** (v2 da mesma frente) | Hoje é por navegador, porque não existe tabela de preferência de usuário — `memberships` guarda papel e convite, sem jsonb. Exige migration + RLS + teste, e a decisão de onde morar (coluna `settings` em `memberships`, que a torna por usuário-E-organização, ou tabela própria) | média |
| **`vercel.json` com `regions`** | versionar a região `gru1`, hoje só no painel (ver Infraestrutura) | trivial |
| **Fatura de cartão do Pluggy** (27/out) | 9 cartões conectados sem conferência: o sync grava a compra como caixa. O lançamento traz `raw_data.creditCardMetadata.billId` (em parte deles) e a API `fetchCreditCardBills` dá vencimento e **total oficial do banco** — conferência mais forte que a do manual | média |
| **Mesa → orçamento, v1.1** (10/dez) | A v1 está feita (Decisão 34). Fica: **"levar todos"** (laço sobre a mesma função), CC/UEN pela proporção das partes, par `prever_`/`aplicar_` no MCP, e o aviso de desatualizado perceber lançamento novo do fornecedor | curta |
| **Lixeira para todo lançamento** (27/out) | Hoje só o manual apagado é restaurável. O do Pluggy volta por ressincronização, mas sem classificação; o importado, reimportando | média |

Recomendação registrada: **contato pela NF-e** tem a melhor relação custo/benefício agora — é curta
e faz o cadastro de contatos crescer sozinho, que hoje depende de digitação. Se a prioridade for
vender, a **Fase 12** é a que destrava.

---

**Fase 10 — Dimensões: cliente/fornecedor e rateio. CONCLUÍDA.** Migrations 0025, 0026 e 0027
aplicadas e conferidas contra o banco; 10.4 e 10.5 confirmadas na tela.

| Sessão | Entrega | Status |
|---|---|---|
| 10.0 | Cadastro de contatos (migration 0025, CRUD, rota, CSV) + conserto do `__null__` | ✅ |
| 10.1 | Contato como 4ª dimensão nas telas: filtro, coluna, batch, regras, Haiku | ✅ |
| 10.2 | Schema do rateio: `transaction_allocations` + view `transaction_lines` | ✅ |
| 10.3 | As leituras que filtram/agrupam por dimensão passam a respeitar o rateio | ✅ |
| 10.4 | UI do rateio: diálogo por lançamento, linha expansível, rateio em lote | ✅ |
| 10.5 | Modelos de rateio reutilizáveis (migration 0027) | ✅ |

**Modelo do rateio (revisto na 10.2 — ver `docs/SCHEMA_DECISIONS.md` Decisão 16):** rateio é
**sub-lançamento**, não percentual por dimensão. Um lançamento de R$ 999 vira N partes com valor
próprio, e **cada parte carrega as quatro dimensões**. O desenho anterior (divisão independente por
dimensão, cruzada por uma view) foi descartado por inventar combinações que o cliente nunca afirmou
e por reintroduzir fração de centavo na multiplicação das proporções.

A **natureza NÃO é rateada** (um lançamento tem uma categoria só, então nenhuma linha da DRE se
parte); `/transacoes` mostra **uma linha por lançamento, expansível**; **só o realizado** — o
orçamento segue com uma dimensão por lançamento. Armazenamento: `transaction_allocations` (valor
por parte, Σ = `transactions.amount` **exato**) + view `transaction_lines` com
`security_invoker = true`. Sem rateio a view devolve exatamente a linha de hoje.

**As regras vivem no banco**, num `CONSTRAINT TRIGGER` deferido até o commit: ou zero partes, ou
soma exata; com rateio as dimensões do lançamento pai ficam vazias; teto de 50 partes. Editar o
valor de um lançamento rateado é recusado até as partes fecharem o novo total.

**Fase 8 — Connectors de Adquirentes**, pausada em 8.1 (Stone). Faltam 8.2 (upload de extratos),
8.3 (Cielo), 8.4 (reconciliação lote × vendas) e 8.5 (UX + MDR).

Candidatas avulsas, nunca comprometidas:
- Expert lendo o orçamento no system prompt ("você está 18% acima do orçado em SG&A")
- Orçado no `/fluxo`, por data de caixa — a mecânica da DRE serve, mudando o regime
- Contato preenchido automaticamente pela NF-e (`invoices.contact_id` existe e nunca foi escrito)
- **Blocos livres em sandbox** (discutido em 25/ago, na abertura da Fase 5): IA gerando o
  CÓDIGO do gráfico (ex.: mapa), rodando em iframe de origem separada + CSP sem rede, dados
  entrando prontos por postMessage — o app roda a consulta, o código só desenha. Fase própria
  (~3-4 sessões) SE o cardápio de blocos se provar apertado com frequência. Até lá: gráfico
  livre já existe na conversa do claude.ai; visual recorrente vira tipo de bloco novo. A
  decisão travada "nunca executar código gerado" segue de pé dentro do app

**Renumeração:** o módulo de Orçamento assumiu o número 9. As fases antes numeradas
9 (Agente Proativo) e 10 (Onboarding/Billing) passam a **10** e **11**.

**Sessões Fase 9 — Orçamento:**
- ✅ 9.0: Schema (`budget_versions`, `budget_series`, `budget_entries`), migration 0024, `budget-types.ts`, `budget-recurrence.ts` (expansão pura), extrações `dre-calc.ts` / `sql-dimensions.ts` / `auth-context.ts`
- ✅ 9.1: `src/server/budget.ts` (13 server actions), rota `/orcamento` com 3 abas, `series-dialog.tsx` com os 4 modos e preview ao vivo, tabela de séries com ocorrências expansíveis e edição inline, aba Versões, item na sidebar
- ✅ 9.2: Aba Orçado × Realizado — matriz 12 meses, toggle Competência/Caixa, 4 modos de célula, colunas Orçado ano / Realizado YTD / Projeção ano / Var. proj., drill-down duplo. Extrações `dre-layout.ts`, `num-cell.tsx`, `dim-filter.tsx`
- ✅ 9.3: Escopos de edição/exclusão (esta / daqui / todas) com preservação de ajustes manuais, confirmação two-phase e auto-cura. Lógica pura em `lib/budget-scope.ts`
- ✅ 9.4: Copiar do realizado (prévia + commit, 2 eixos: formato mensal/média × detalhamento categoria/dimensões) + duplicar versão (CTE único com mapa old→new de `series_id`, preserva `adjusted_fields` e `sequence`). Lógica em `lib/budget-copy.ts`
- ✅ 9.5: Importar planilha (grade de 12 meses, prévia+commit, linha inválida não derruba o arquivo) + aceitar recorrências detectadas (com mensalização e categoria obrigatória). Lógica em `lib/budget-import.ts`

**Decisões estruturais do orçamento** (ver `docs/SCHEMA_DECISIONS.md` Decisão 13): orçado em
tabelas separadas de `transactions`; ocorrências materializadas em `budget_entries` (fonte da
verdade) geradas por `budget_series` (regra); `adjusted_fields text[]` protege edições manuais
de alterações em lote; exercício = ano civil validado só na competência (caixa pode vazar);
duas datas por lançamento (`competence_date` → DRE Orçada, `cash_date` → Fluxo Projetado).

**Sessões Fase 8 (pausada):**
- ✅ 8.0: Schema `acquirer_connections`, migration 0023, `acquirer-provider.ts` (Abstract + Stone/Cielo/Rede stubs), server actions CRUD, aba Adquirentes em `/contas`
- ✅ 8.1: Stone connector real (`stone-client.ts` OAuth2, `StoneProvider` implementado, job `sync-acquirer-item`, cron `sync-all-acquirer-items`)
- 🔲 8.2: Upload de extratos de adquirentes (CSV/PDF fallback)
- 🔲 8.3: Cielo connector
- 🔲 8.4: Reconciliação lote bancário × vendas individuais
- 🔲 8.5: UX polish + MDR calculado

**Hardening intercalado (sessão de incidente, fora de fase):**
- ✅ Fix connect Pluggy em produção — clicar "Conectar conta" dava 500. Diagnóstico via `vercel logs`: `HTTPError 400` da API Pluggy (`clientId must be a UUID`), não BOM/ByteString. Causa raiz: caractere invisível (newline/BOM/zero-width) colado no `PLUGGY_CLIENT_ID`/`SECRET` na Vercel — reproduzido 1:1 (`clientId + "\n"` → 400). Fix: `sanitizeSecret()` em `getPluggyClient()` apara as pontas (code points, sem invisíveis no fonte), cobrindo o último consumidor de credencial que ainda não sanitizava. Commit `602a6cd`. Detalhes em `docs/SESSION_LOG.md`.
- ✅ Pipeline de upload — chunking do parser Haiku (120 linhas/call), catch loud em `documents.ts` (falha de `inngest.send` agora deleta doc e retorna erro visível), watchdog cron `*/10 * * * *` que marca docs travados em `pending` >15min ou `processing` >30min como `failed`, `maxDuration=300` na rota `/api/inngest`. Commit `178c0f8`. Detalhes em `docs/SESSION_LOG.md`.
- ✅ Parser CSV redesenhado — substitui chunking + LLM-por-linha por `csv-parse` determinístico. LLM agora chamado **uma vez** por upload, só pra detectar índice das colunas semânticas (date/amount/description/direction). Fallback heurístico por keyword em PT-BR se LLM falhar. Tempo: 1.3s vs 3-5min anteriores. Commit `46b43cc`. Detalhes em `docs/SESSION_LOG.md`.
- ✅ UX upload review + categoryHints — banner "Marcar todas como Entrada/Saída" pra CSVs sem coluna explícita de direção; `__categoryHints` em `rawData` propagado pra `metadata.categoryHints`, injetado no prompt do Haiku como sinal forte. Commit `895dd83`.
- ✅ UX /transacoes — seletor `?pageSize=100/500/1000` no rodapé, persistido em `localStorage` via `FILTER_KEYS`. Helper compartilhado em `src/lib/transactions-page-size.ts` (fora de arquivo `'use server'`, que rejeita exportar constantes). Limite de delete em lote subiu de 500 → 1000. Commits `000ebc3` / `8948106` / `37b5c30`.
- ✅ Hardening pipeline de categorização — 4 fixes encadeados: catch loud em `approveAndInsert` (com flag `categorizationDispatched` pro frontend), chunking interno do `categorize-transactions` em `step.run`s de 50 (sobrevive ao maxDuration=300 do Vercel), chunking de evento `transaction/batch-inserted` em 3000 IDs/event (limite real do Inngest é 256KB, não 512KB — `sendCategorizationEvents` helper em `lib/inngest.ts`), sanitização de BOM/zero-width nas envs Anthropic e Inngest no startup (causa do `TypeError: Cannot convert argument to a ByteString`). Commits `b040a23` / `37026ef` / `cec830a` / `2bd4cf1`. Detalhes em `docs/SESSION_LOG.md`.
- ✅ Layer 0 de categorização — match determinístico do CSV antes do LLM. Parser detecta colunas autoritativas (`Categoria/Natureza Pai/Filho`, `Conta Contábil`, `Plano de Contas`, `Tipo Natureza`) por regex no header. `findCategoryByCsvMapping` faz lookup normalizado (lowercase + sem acento + colapsa dash/barra/parênteses em espaço). Desempate cumulativo: nome → tipo (`TIPO_ALIASES`: `Receita`→`receita_operacional`, `CMV`/`CPV`→`cpv`, etc) → pai. `approveAndInsert` pré-classifica no INSERT (linhas casadas não entram no evento Inngest). Resultado: CSVs de ERP com plano alinhado importam zero-Haiku. Commits `d587644` / `d72ec37` / `35400e6`. Decisão arquitetural em `docs/SCHEMA_DECISIONS.md` Decisão 12.

**Migration aplicada no Supabase Studio (13/dez):**
- ✅ `db/migrations/rls/0039_dimension_updated_at.sql` — **aplicada por Julio em 13/dez** — `updated_at timestamptz NOT NULL DEFAULT now()` + trigger `BEFORE UPDATE` em `business_units` e `cost_centers`. Backfill `updated_at = created_at`. Reversa: `0039_down_dimension_updated_at.sql`.

**Migration aplicada no Supabase Studio (10/dez):**
- ✅ `db/migrations/rls/0038_orcamento_origem_fornecedor.sql` — **aplicada por Julio em 10/dez** e conferida (`scripts/confere-0038.ts` 3/3) — `'fornecedor'` no CHECK de `budget_series.source`
  + índice parcial `idx_budget_series_fornecedor`. Só estrutura, nenhum dado. Validada com ROLLBACK contra a
  produção (62/62, incluindo reaplicar). Reversa: `0038_down_…` (apaga as séries
  `fornecedor`; a mesa fica intacta).

**Migrations aplicadas no Supabase Studio (24/nov):**
- ✅ `db/migrations/rls/0037_fornecedores.sql` — **aplicada por Julio em 24/nov** e conferida (2 tabelas, RLS, 8 policies, 6 CHECKs, 2 gatilhos) — `supplier_negotiations` (a mesa, única por organização+chave) e
  `supplier_groupings` (com `sobrepoe_contato`), RLS com 4 policies cada, gatilhos `updated_at`. Validada com
  ROLLBACK contra a produção (36/36, incluindo reaplicar = idempotente). Reversa: `0037_down_fornecedores.sql`.

**Migrations aplicadas no Supabase Studio:**
- ✅ `db/migrations/rls/0036_folha_orcamento.sql` — **aplicada em 18/nov** (por mim, `psql -1` pelo session
  pooler, autorizado pelo Julio) e conferida: 5 tabelas com RLS e 4 policies cada, alíquotas `numeric(8,6)`
  com os padrões, `'folha'` no CHECK de origem; retrato idêntico antes e depois. Sete colunas em `legal_entities` (regime tributário, Anexo IV do Simples e as quatro
  alíquotas patronais, em fração, com CHECK 0..1); cinco tabelas — `budget_payroll_settings`,
  `budget_people`, `budget_people_allocations`, `budget_people_benefits`, `payroll_category_map` — com
  CHECKs, índices, gatilhos `updated_at` e RLS (4 policies cada); e `'folha'` no CHECK de
  `budget_series.source`. Validada com ROLLBACK (45/45 na primeira rodada). **Tem de subir ANTES do
  merge**: todo `select().from(legalEntities)` do app lê as colunas novas (configurações, filtros de
  `/transacoes`, `/dre`, orçamento) — não só o `/orcamento`. Reversa: `0036_down_folha_orcamento.sql` (apaga as séries
  `folha`, devolve o CHECK antigo, dropa as 5 tabelas e as colunas — perde o quadro; idempotente).
- ✅ `db/migrations/rls/0034_account_opening_balances.sql` — **aplicada por Julio em 27/out** e
  conferida (`scripts/confere-0034.ts`: tabela, RLS com 4 policies, gatilho `updated_at`,
  unicidade por conta). O saldo inicial da conferência de saldo. Validada 48/48 com ROLLBACK antes
  e depois. Reversa: `0034_down_account_opening_balances.sql` (perde os saldos informados).
- ✅ `db/migrations/rls/0033_rateio_de_natureza.sql` — **aplicada em 30/set 01:40** (por mim, via
  `psql -1` pelo pooler, autorizado pelo Julio), junto do merge `ba22049`. `category_id` em
  `transaction_allocations` e `allocation_template_lines`, índice, função e gatilho da invariante
  cobrindo a natureza, view `transaction_lines` tirando a natureza da parte. Efeito: 113 partes
  receberam natureza, 53 lançamentos rateados ficaram sem. Validada 22/22 com ROLLBACK contra a
  produção imediatamente antes; conciliação 110/110 (66 meses de 5 organizações idênticos) antes e
  depois do deploy. Dump de antes: `C:\Users\Julio\backups\lure-expert\lure-expert-2026-09-30-antes-0033.dump`.
  Reversa: `0033_down_rateio_de_natureza.sql` (perda declarada: rateio com naturezas diferentes volta
  com a de maior valor).
- ✅ `db/migrations/rls/0032_alerta_saldo_negativo.sql` — **aplicada e conferida contra o banco**
  (11/12; a única falha era **da asserção**, não da migration — ver abaixo). Não mexe em estrutura
  nenhuma: tira `'saldo-negativo'` do `jsonb` das specs de bloco `alertas` já gravadas. Era
  obrigatória junto do deploy — `REGRAS_DE_ALERTA` é validado **na leitura** também, então sem ela
  os blocos de alerta dos painéis materializados viriam com `erroDeSpec`. Duas sentenças, e
  **a ordem importa**: a 1ª apaga a chave `regras` de quem só tinha essa (lista vazia falharia no
  `.min(1)`; sem a chave, o default das 7 vale), a 2ª remove o elemento de quem tem outras,
  preservando a ordem. Validada antes com ROLLBACK (13/13), incluindo o teste que dá sentido a ela
  — a spec resultante volta a passar por `lerBlockSpec`, e a spec ANTIGA é recusada pelo enum novo.
  Idempotente. **Conferida depois:** 0 blocos ainda carregam a regra e **os 22 blocos do banco leem
  sem erro**. A asserção que falhou assumia que todo bloco `alertas` carrega as 7 regras — e um
  deles, criado pelo expert com subconjunto escolhido, tem 3. É exatamente o caso que a 2ª sentença
  existe para tratar, e ela tratou: **bloco com lista parcial não é anomalia, é uso previsto da spec**
- ✅ `db/migrations/rls/0017_category_visibility_flags.sql` — `hide_in_dre` e `hide_in_cashflow` em `categories`
- ✅ `db/migrations/rls/0018_transactions_account_fields.sql` — `account_id`, `account_number`, `account_type`, `account_name` em `transactions`
- ✅ `db/migrations/rls/0019_reset_categorization_rules.sql` — `DELETE FROM categorization_rules` (reset para introduzir escopo por accountId)
- ✅ `db/migrations/rls/0020_category_opex_capex.sql` — `opex_capex text NOT NULL DEFAULT 'opex'` em `categories`; seed defaults CAPEX para tipos 8/9/10
- ✅ `db/migrations/rls/0021_staging_effective_date.sql` — `effective_date text` em `transactions_staging`
- ✅ `db/migrations/rls/0022_sefaz_invoices.sql` — tabelas `sefaz_connections` e `invoices` + coluna `invoice_id` em `transactions` + RLS em ambas
- ✅ `db/migrations/rls/0023_acquirer_connections.sql` — tabela `acquirer_connections` + RLS
- ✅ `db/migrations/rls/0024_budget.sql` — `budget_versions`, `budget_series`, `budget_entries` + índices + CHECKs + RLS (12 policies) + 3 triggers `updated_at`
- ✅ `db/migrations/rls/0026_transaction_allocations.sql` — `transaction_allocations` + view `transaction_lines` + RLS + os gatilhos da invariante do rateio. Aplicação conferida contra o banco (22/22): 12 colunas, 2 CHECKs, 6 índices, RLS com as 4 policies, os 2 gatilhos com `tgdeferrable` e `tginitdeferred` verdadeiros, `security_invoker=true` na view, e as regras exercitadas de verdade — soma que não fecha, dimensão no pai, edição do valor e 51 partes recusadas, tudo revertido ao fim
- ✅ `db/migrations/rls/0031_dedup_prefix_arq.sql` — **aplicada e conferida** (0 chaves `mcp:` no banco, `idx_tx_dedup` único e parcial). Uma sentença: `UPDATE transactions SET external_id = 'arq:' || substr(external_id, 5) WHERE external_id LIKE 'mcp:%'`. **0 linhas hoje** — a escrita pelo MCP entrou em 24/ago e nenhuma importação chegou a ser gravada por lá. Existe para que "a chave de dedup é a mesma nas duas portas de arquivo" seja verdade sobre a base inteira, não só sobre o futuro. O hash **não** inclui o prefixo, então a troca é injetora e não pode criar colisão no índice único. **Não faz backfill** dos 7.762 lançamentos já importados pela tela — eles não têm `external_id` e continuam sem; reimportar aquele arquivo ainda duplica, e isso é risco declarado. Validada com ROLLBACK (5/5): a linha semeada vira `arq:` com o **mesmo hash**, nenhuma `mcp:` sobra, `idx_tx_dedup` segue de pé, e nada persistiu fora da transação
- ✅ `db/migrations/rls/0030_oauth_mcp.sql` — `mcp_oauth_clients`, `mcp_oauth_access_grants`, `mcp_oauth_authorization_codes`, `mcp_oauth_tokens` + 5 índices + 6 CHECKs + 4 FKs + RLS (2 policies, só em `access_grants`). **Prefixo `mcp_` obrigatório:** o Supabase já tem `auth.oauth_clients`, `auth.oauth_consents` e `auth.oauth_authorizations` — conferido no banco. Validada antes (45/45 com ROLLBACK) e conferida depois contra o banco (33/33): os **3 guardas de array vazio usando `cardinality`** e não `array_length`, `S256` preso no CHECK, os 2 índices parciais, `token_hash` UNIQUE, 3 FKs em CASCADE e `replaced_by` em SET NULL — e as regras exercitadas de verdade: PKCE `plain` recusado, consentimento sem organização e sem escopo recusados, hash duplicado recusado, apagar o token substituído deixando o novo vivo, e apagar o cliente levando consentimentos, códigos e tokens pela cadeia
- ✅ `db/migrations/rls/0029_organization_ai_settings.sql` — `organization_ai_settings` (chave cifrada, teto, alerta) + 5 CHECKs + RLS (4 policies) + trigger + **backfill das organizações existentes em `'platform'`**. Validada antes (22/22 com ROLLBACK) e conferida depois contra o banco: `numeric(10,2)` no teto, os 5 CHECKs, as 4 policies, e o backfill com 6/6 organizações em `platform` e nenhuma chave cadastrada
- ✅ `db/migrations/rls/0028_dashboards.sql` — `dashboards` + `dashboard_blocks` + `dashboard_shares` + 8 índices + RLS (12 policies) + 2 triggers `updated_at`. Validada antes (24/24 com ROLLBACK) e conferida depois contra o banco (27/27 no total das duas): índice parcial do painel padrão, índice único do alvo de compartilhamento, CASCADE do painel para blocos, e as regras de coerência recusando de verdade
- ✅ `db/migrations/rls/0027_allocation_templates.sql` — `allocation_templates` + `allocation_template_lines` + `transaction_allocations.allocation_template_id` + 5 índices + RLS (8 policies) + 2 triggers `updated_at`. Validada antes com ROLLBACK (19/19) e conferida depois contra o banco (22/22): `weight numeric(18,6)`, os 3 CHECKs, CASCADE da linha, SET NULL no carimbo e nas 4 dimensões, índice único e índice parcial, RLS com as 4 policies em cada tabela, e as regras exercitadas de verdade — nome duplicado por caixa/espaço recusado, peso de 9 dígitos e de 6 decimais gravados, CASCADE ao apagar o modelo, tudo revertido ao fim
- ✅ `db/migrations/rls/0025_contacts_dimension.sql` — `contacts` ganha `is_active`, `code`, `is_customer`, `is_supplier` + policy de DELETE (faltava desde a 0002) + `ON DELETE SET NULL` nas FKs de `transactions.contact_id` e `categorization_rules.target_contact_id` (eram `no action`). Aplicação conferida contra o banco: colunas, defaults, índice, 4 policies e `confdeltype = 'n'` nas duas FKs

**Scripts de teste RLS (`db/migrations/rls/`):**
- `test_rls_budget.sql` — migration 0024: estrutura, CHECKs, triggers e isolamento das 3 tabelas de orçamento
- `test_rls_isolation.sql` — as 14 tabelas gerais. Era 18; a migration 0015 dropou `fixed_assets`, `loans`, `equity_movements` e `inventory_snapshots`, e o script ficou quebrado desde então (`relation "fixed_assets" does not exist`) até ser corrigido na sessão 9.0

**Convenção crítica — date vs effective_date em `transactions`:**
- `date` (competência) → alimenta **DRE** e **BP** (quando o fato econômico ocorreu)
- `effective_date` (caixa) → alimenta **FC, saldo de caixa e gráfico de fluxo** (quando o dinheiro se moveu)
- Queries de caixa usam `COALESCE(t.effective_date, t.date)` — compatibilidade retroativa para dados históricos onde `effective_date` é `NULL`
- Queries de competência (`dre.ts`, `balance-sheet.ts`, KPIs de resultado em `dashboard.ts`) usam `t.date` diretamente — não alterar

**Plano de contas:** 15 tipos (10 DRE + 5 BP), estrutura 3 níveis (Tipo → Pai → Filho). Apenas Natureza Filho pode ser atribuída a transações. Ver `docs/SCHEMA_DECISIONS.md` para decisões arquiteturais não-óbvias.

**Fase futura — Ampliação de contexto do expert:**
Atualmente o system prompt do expert inclui apenas os 4 KPIs do dashboard. Numa fase posterior, enriquecer com:
- DRE completo do mês atual (e comparativo com mês anterior): receita bruta, deduções, CPV, lucro bruto, SGA, EBITDA, resultado financeiro, LAIR, lucro líquido — via `getDreData` já existente
- BP (ativo/passivo circulante) quando a org tiver lançamentos classificados nesses tipos
- Histórico de N meses para permitir análise de tendência ("você perguntou sobre a queda de margem em março...")
- `organization_facts` curados como memória de longo prazo do expert

---

## Histórico de sessões

Detalhes completos (arquivos alterados, bugs corrigidos, código implementado) em `docs/SESSION_LOG.md`.
Decisões arquiteturais não-óbvias e WHYs em `docs/SCHEMA_DECISIONS.md`.

| Sessão | O que foi entregue |
|---|---|
| **Versão na sidebar + 0039 updated_at dimensões (13/dez)** | Versão do deploy na sidebar (`next.config.mjs` injeta hash+data do git). Botão "Levar ao orçamento" por lançamento individual no bloco 3. Migration **0039**: `updated_at` + trigger em `business_units` e `cost_centers`, com backfill. Aplicada em 13/dez. Commits `b3e2246`, `bfdca91`, `47d25d2`. **Sem código:** Realista 2027 da Quick — 66 séries de despesas no Planejamento e 102 pessoas no Quadro de pessoal (via `salvarPessoa`); falta regime das UJs + mapa de naturezas para gerar a folha |
| **Mesa → orçamento (10/dez)** | "Levar ao orçamento" na mesa de `/fornecedores`: séries `source='fornecedor'` por natureza (maior resto), modo economia (redutor `inflow`) ou gasto completo, média ou mês a mês, prévia que sugere o modo e recusa se os números mudaram. `recusaSeFolha` → `recusaSeOrigemTravada` (folha e fornecedor só leitura no orçamento); drill-down do orçado devolve `source`; duplicar versão preserva a origem; tirar da mesa recusado com o fornecedor orçado. Migration **0038**. 62/62 com ROLLBACK; build limpo. Decisão 34 |
| **Análise de fornecedores (24/nov, no ar — merge `f483979`)** | `/fornecedores` (curva ABC 70/20/10, matriz natureza × mês → fornecedor × mês → lançamentos, mesa de negociação com redução na linha e antes/depois) e `/configuracoes/agrupamentos-de-fornecedor`. Migration **0037** (2 tabelas), aplicada. Fornecedor como chave de texto, não FK; `sobrepoe_contato` achado pelo teste (a folha perdia R$ 110 mil para o contato das partes do rateio). `verify-fornecedores` 36/36 com ROLLBACK; `tsc`, lint e build limpos. Decisão 33 |
| **Folha de pagamento no orçamento (18/nov, no ar — merge `fd790a3`)** | Quadro de pessoal **por versão** (CLT, PJ, pró-labore, estagiário, vaga), encargos pelo regime da unidade jurídica, 13º/férias em provisão ou no pagamento, benefícios, alocação em % por CC/UEN, mapa de naturezas com exceção por pessoa. Migration **0036** (5 tabelas + 7 colunas em `legal_entities` + `'folha'` em `budget_series.source`), aplicada em 18/nov. Cálculo puro (`payroll-calc`), montagem, escrita com prévia+confirmação e proteção das séries `folha` em todo caminho; aba "Quadro de pessoal" com prévia ao vivo. Exemplo do spec (CLT 5.000, Lucro Presumido) fecha **90.533,33** nos dois modos. Placares: cálculo 139/139, escrita 88/88 (banco local), migration 45 verificações (44 OK na releitura — ver `SESSION_LOG`), `tsc` limpo. Decisão 32 |
| **Exportar o /fluxo para Excel (9–11/nov)** | Botão no `/fluxo` → `/fluxo/exportar` (route handler, xlsx via SheetJS). `lib/fluxo-export.ts`: `lerLinhasParaExportar` (uma linha por parte do rateio, motivo de ficar fora), `montarMatriz`, `montarPlanilhaDoFluxo` (aba "Fluxo de caixa" em SOMASES com valor em cache + aba "Lançamentos"). Período e filtros de dimensão da tela. 61/61 contra a produção (só leitura) + 1.040 fórmulas recalculadas no Excel sem diferença. Merge `b159f70` |
| **Conta manual na conferência (27/out)** | Tipo "Cartão pré-pago"; aviso de saldo de abertura duplicado; cartão de crédito manual confere por **fatura** (lista de vencimentos + fatura aberta); **lançamento à mão** só em conta manual, com autoria no `metadata`, selo "Manual", filtro de origem e restauração do apagado. Decisão 30. Sem migration. 81/81 + 36/36 contra a produção, revertidos |
| **Conferência de saldo (27/out)** | `/contas/[accountId]`: a tabela de transações pela data de caixa, com saldo inicial informado e salvo (migration **0034**, aplicada) e coluna Saldo — corrido por linha + fechamento do dia, este independente da ordem dentro do dia. Saldo calculado por janela **antes** dos filtros e da paginação. A tabela de `/transacoes` foi movida para `components/transacoes-shared/transactions-table.tsx` e os filtros para `lib/transactions-list-filters.ts`. Decisão 29. Verificado 48/48 com ROLLBACK contra a produção (conta Sicredi, 1.762 lançamentos), `next build` limpo, larguras 37/37 |
| **Conta manual editável: nome, tipo, número, badge e logo (20/out)** | Pedido do Julio: conta manual configurável como as do Pluggy. Logo e badge já funcionavam no servidor (as actions não distinguem provedor) — faltava a tela; o envio de logo saiu da janela do Pluggy para `contas/logo-editor.tsx`, usado pelas duas. **Renomear é de verdade** (decisão dele): `editarContaManual` (`lib/accounts.ts`) muda cadastro E as colunas `account_*` dos lançamentos numa transação, **sem mudar a identidade** (`arq:<slug>` está em cada lançamento e na chave de dedup); o slug do nome novo (e do antigo) vira **apelido** em `metadata.aliases`, e `garantirContaManual`/`mapaDeContasManuais` passam a achar por ele — planilha com o nome antigo ou novo cai na mesma conta. Nome de outra conta é recusado. **Dois defeitos achados de passagem:** (1) `garantirContaManual` reescrevia o metadata inteiro a cada importação que citava a conta — teria apagado logo e badge; agora preserva; (2) as duas portas de arquivo gravavam no lançamento a conta **escrita no arquivo**, não a do cadastro — com apelido, partiria a conta em duas no filtro; agora `colunasDeConta` grava a do cadastro (a chave de dedup segue a do arquivo, regra de 1/set). Verificado: **20/20** contra a produção numa transação revertida (renomeando "Cartão QCK", 174 lançamentos), `verify-conta-por-linha` 52/52, `verify-staging-import` 69/70 — a falha é a asserção que esperava o Haiku **perder** "Data de caixa" num cabeçalho fora do padrão, e ele achou (depende do modelo, não desta sessão). **Validada por Julio na tela em 20/out** |
| **Rótulo de conta: nome, não "OTHER" (20/out)** | Na Quick Aviação as contas de caixa ("Caixa Av. D", "Caixa Espécie") apareciam como "OTHER" na coluna de `/transacoes` e na janela de detalhamento, e o filtro de conta da janela as tornava indistinguíveis: o rótulo era só tipo + número, e caixa tem tipo `OTHER` e nenhum número. Uma regra só, `rotuloDaConta` em `lib/import-contract.ts` (client-safe): **nome · tipo · número**, sem o tipo genérico. Usada na coluna, no filtro da janela e no filtro "Banco/Conta" de `/transacoes` (este com o nome da conexão, como antes, para o Pluggy). `ACCT_LABELS` e o mapa duplicado de `connections.ts` saíram. Conferido sobre as 14 contas da Quick: nenhum "OTHER", nenhum rótulo repetido entre contas |
| **O MCP passa a ler lançamento e descrição (20/out)** | Julio pediu ao expert "lançamentos com a mesma descrição e naturezas diferentes" e ouviu que as ferramentas não deixavam ver a descrição — verdade: `consultar` só agrupava por natureza/dimensão/conta/período e nada devolvia lançamento individual (R3). **Duas peças, uma sessão:** (A) **`detalhar_lancamentos`** (`lib/transactions-read.ts`), leitura OPERACIONAL — uma linha por lançamento, rateado uma vez com as partes dentro, natureza/dimensão perguntadas às linhas —, paginada até 200 com `total`/`totais`/`temMais` por COUNT, e o filtro **estende** `filtroLancamentosBase` das escritas em lote (o mesmo filtro corrige o que a leitura achou), com regime, descrição exata/normalizada, tipo, as 4 dimensões com `__null__`, revisão e rateado; ids passam por `validarFiltros` (achado 10). (B) no motor, agrupamentos **`descricao`** e **`descricao_normalizada`** (`lib/descricao-normalizada.ts`: minúsculas, sem acento por `translate` — o banco não tem `unaccent` —, só letras) e a medida **`naturezas_distintas`** (`COUNT(DISTINCT tl.category_id)`, pela linha), mais `filtros.descricaoContem`/`descricaoNormalizada`; fontes sem descrição recusam. Tudo com `.describe()`. Catálogo 31 → **32** (13 de leitura). Verificado: **31/31** contra a produção, só leitura — normalização SQL × TS sobre 902 descrições reais, cada grupo do motor contra cálculo independente, o detalhe contra o motor (71 lançamentos e 6 naturezas em "ted pagamento fornecedor"), paginação sem repetir nem pular, partes somando ao centavo; motor 39/39; build limpo. **Não rodadas:** as suítes HTTP do MCP (exigem `next start` e gravam numa org descartável; o banco local estava fora, Docker parado) — contagens delas atualizadas para 13. Na Quick Aviação, **62 descrições** estão em 2+ naturezas |
| **Rateio visível no drill-down (20/out)** | Pedido do Julio: na janela de detalhamento (DRE, Fluxo, Orçado × Realizado, Top 5 do dashboard — é **um** componente), a linha que é parte de rateio ganha selo **"Rateio 1/3"** e o valor inteiro abaixo ("de −1.000"); clicar no selo **expande** o lançamento inteiro (valor, data, conta) e **todas** as partes, cada uma marcada "esta linha" / "também nesta janela" / "fora desta janela" (outra natureza ou barrada por filtro), com botão **Editar rateio** que abre o `AllocationDialog` e recarrega matriz e janela (`onReload`, opcional — o /balanco não o passa). As três consultas de drill-down ganharam `colunasDoRateioSql()` (`lib/sql-dimensions.ts`): posição, nº de partes e valor do pai, nulos fora do rateio, subconsultas com alias próprio (Decisão 18). As partes vêm de `getAllocations`, a mesma leitura de /transacoes. **Defeito achado de passagem e corrigido:** o drill-down do `/fluxo` filtrava por **competência** enquanto a tabela soma por **caixa** — **193 lançamentos** da base já têm as duas datas diferentes, e neles a janela não fechava com a célula. Verificado: **8/8** contra a produção (só leitura) — 274 partes de 132 lançamentos, contagem e valor do pai batendo com a soma das partes ao centavo; tsc, lint e build limpos. A tela aguarda o olho do Julio |
| **Convites: expirado, Reenviar, Copiar link (15/out)** | Convite cujo link expirou virava beco sem saída: a conta nasce no `inviteUserByEmail`, e o reconvite a tratava como ativa, mandando link de login para quem nunca teve senha. Agora conta não confirmada recebe link novo (`usuarioPorEmail().ativada`). Convite pendente ganhou **Reenviar convite** e **Copiar link** (para WhatsApp; `generateLink`, invalida o anterior) — o link passa por `/convite/abrir`, que só consome o token no clique, porque a pré-visualização do WhatsApp gastaria o token num GET direto. Senha temporária, pedida por Julio, foi trocada por isto. O "não chega" seguinte era typo no e-mail — conferir o destinatário no Resend antes de suspeitar do envio. Verificado 6/6 contra o Supabase com conta descartável; o clique na tela aguarda o convite real. Commits `3970acb`, `8e0b4b7` |
| **Rateio de natureza — sessões 1 a 4 (29–30/set)** | **A parte do rateio ganhou natureza; o lançamento rateado fica sem ela** (Decisão 28, revoga em parte a 16). Antes de tocar em código: **backup** (tag + dump do banco, restauração conferida) e um **banco local** restaurado do dump (`scripts/local-db.sh`) — nada foi testado contra a produção, exceto validações com ROLLBACK. **S1:** as 10 leituras que liam `transactions` passaram pela view, conciliadas extraindo os módulos ANTIGOS da tag e comparando função por função (224/224); `lib/balance-sheet-read.ts` e `lib/category-usage.ts` novos. **S2:** migration 0033 + reversa (22/22 com ROLLBACK, também contra a produção); a reversa falhava em transação única — `SET CONSTRAINTS ALL IMMEDIATE`; retrato de 5 organizações × 66 meses idêntico antes e depois (110/110); escrita com natureza por parte, herança (`naturezaPadrao`), validação de domínio só da natureza ESCOLHIDA. **S3:** coluna Natureza no diálogo, no lote e nos modelos ("natureza do lançamento" como vazio do peso), célula de leitura no rateado em `/transacoes`. **S4:** `categoryId` por peso no MCP, com `.describe()` e teste sobre o JSON Schema publicado. **Decisão 18 mordeu duas vezes mais** — uso das naturezas e uso dos modelos viviam em zero. Duas revisões por revisor novo: 4 achados importantes, corrigidos com teste RED→GREEN. **Subidas:** S1–2 por mim, sozinho, às 01:41 de 30/set, por roteiro com critério de abortar; S3–4 às 10:30. Placar final: escrita 114, MCP escrita 193, MCP leitura 39, motor 39, painéis 117, visibilidade 24, telas 9 |
| **Colunas arrastáveis em /transacoes — v1 (1/set)** | **Julio mandou o print com os cabeçalhos truncados ("V...", "Banco/...", "Tip", "C. cu...") e pediu o levantamento antes de qualquer código.** A tela já tinha o substrato certo — `table-fixed` + `<colgroup>` — e é a única do app que tem: com layout fixo a largura sai do `<col>` e não do conteúdo, então arrastar é mudar um valor. **O levantamento separou quatro dificuldades, e três viraram decisão.** (1) **"Por usuário" não existe no app**: toda preferência de tela é `localStorage` (27 ocorrências em 11 arquivos), ou seja por NAVEGADOR, e não há tabela de preferência de usuário — `memberships` guarda papel e convite, sem jsonb. Julio escolheu a v1 por navegador, e a limitação ficou **escrita no topo de `lib/column-widths.ts`** para não virar promessa implícita. (2) **As larguras de hoje eram proporção, não tamanho**: a tabela era `w-full min-w-[1470px]` sobre uma soma de **1.462px**, e o navegador distribuía a diferença entre as colunas — arrastar uma faria as outras encolherem sozinhas, que lê como defeito. Agora a largura da tabela é a soma e `min-w-full` cobre a tela larga. (3) **O cabeçalho já tem três zonas clicáveis** (ordenar, filtrar, limpar), então a alça é faixa absoluta de 8px com `setPointerCapture` e `stopPropagation` — sem isso o gesto abre o popover. (4) **1.000 linhas por página**: `setState` por `pointermove` re-renderizaria as mil a cada pixel, então o arrasto escreve `style.width` direto no `<col>` e o estado só é tocado ao soltar. **Grava só o que difere do padrão** — salvar as 13 congelaria o layout de hoje no navegador de quem mexeu numa só, e coluna nova ou padrão ajustado num deploy futuro nunca alcançaria essa pessoa (o teste prende os dois lados). **Chave própria**, separada da de filtros: largura não é filtro, e "Limpar" não pode levar o layout junto. **O teste achou dois defeitos meus:** `clampLargura(Infinity)` caía no PISO (só o `NaN` precisa de ramo — ele atravessa `Math.max`/`Math.min` intacto e viraria `width: NaNpx`, descartado em silêncio); e eu havia contado as colunas de utilidade como 9px, o número da classe `w-9`, em vez de 36 — a soma é 1.462, não 1.408. **Fora de escopo, a pedido:** ver/ocultar e reordenar coluna. Verificado: **37/37**, sem banco |
| **Agenda de sync por organização (1/set)** | **Julio perguntou se o cron das 03:00 podia ser configuração — e o levantamento mudou a pergunta.** Medido: **nenhum ponto do app chama `updateItem`**, a única chamada que faz a Pluggy consultar o banco. O cron e o botão "Atualizar" de `/contas` leem o **cache** da Pluggy; quem vai ao banco é ela, no ciclo dela (`nextAutoSyncAt` +24h nos 4 itens da Quick), e ao terminar dispara `item/updated`, que já roda o sync na hora. Então o horário do nosso cron quase não muda a frescura do dado — é rede de segurança para quando o webhook falha, e a tela diz isso em vez de prometer o que não entrega. Sabendo disso, Julio escolheu só o agendamento da releitura: **hora inicial + a cada N horas**, em `/configuracoes`, **só bancos**. **Cron do Inngest é estático** (registrado no deploy, igual para todos), então o padrão é o inverso: cron **de hora em hora** que lê `organizations.settings.syncBancos` e despacha só quem está na hora — a hora lida DENTRO do `step.run` para a retentativa despachar o mesmo conjunto. **O padrão preserva o comportamento anterior, e é asserção**: somando as 24 execuções do dia, cada conexão é despachada **exatamente 1×** (10 de 10 hoje) — sem isso a tela nova mudaria em silêncio quem nunca a abriu. **Leitura tolerante, escrita recusa**: `lerAgenda` roda dentro do cron que serve TODAS as organizações, e um `settings` corrompido numa não pode derrubar as outras. **`Intl` com `America/Sao_Paulo`, não `−3` fixo** — o comentário antigo assumia que o Brasil não usa horário de verão (verdade desde 2019, revogável por decreto), e o erro seria de uma hora, sem exceção nenhuma; mais `hourCycle: 'h23'`, porque `pt-BR` com `hour12:false` devolve "24" à meia-noite em parte das versões de ICU. Sem migration. Verificado: **31/31**, incluindo a simulação do despacho contra o banco real |
| **A conta por linha vira vínculo (1/set)** | **Julio preencheu a coluna `Conta` com duas contas diferentes no mesmo arquivo, e a tela não reconheceu.** Ele estava certo, e metade já funcionava: o contrato publicado promete que a coluna **vence o cabeçalho**, e `normalizarLancamento` já fazia isso — as quatro colunas `account_*` saíam certas e diferentes por linha. **O que quebrava era o VÍNCULO:** `data_source_id` era um só por arquivo, e `/contas` conta por ele — as duas contas ficariam com "0 lançamentos" para sempre (e o filtro de `/transacoes` rotularia todas com o nome da conta do cabeçalho). Mais dois: a revisão **não tinha coluna Conta**, e o texto do bloco dizia *"vale para as 4 linhas deste arquivo"* enquanto o docstring afirmava *"é de ARQUIVO e não de linha"* — a intenção de 24/ago que a implementação já superara. **O código estava mais certo que a documentação interna dele.** Agora a fonte é resolvida **por linha** contra `mapaDeContasManuais` (identidade `arq:<slug>`, a mesma de `garantirContaManual`), a reserva virou **preguiçosa** (arquivo 100% resolvido não cria mais a `data_sources` genérica sem uso), e a tela mostra **e edita** a conta por linha, uma ou várias selecionadas. **Duas decisões, ambas do Julio ou declaradas:** (1) **o arquivo nunca cria conta** — nome que não casa entra **sem vínculo**, com a tela nomeando quais e quantas linhas antes do clique; um typo em 500 linhas criaria 500 contas fantasma, e apagar conta com lançamento é recusado de propósito; (2) **"sem conta" é sem VÍNCULO, não sem as colunas** — a conta entra na chave de dedup, então zerá-la faria o mesmo arquivo gerar chaves diferentes antes e depois de a conta existir, **duplicando a contabilidade em silêncio**. Corolário preso por teste: a **resolução** contra o cadastro nunca entra na chave (trocar a conta de uma linha a torna nova; criar a conta e reimportar continua deduplicando). A edição mora em `raw_data.__conta`, **ao lado** de `__contrato` e não por cima — sobrescrever apagaria a diferença entre "o arquivo disse Caixa" e "alguém corrigiu para Caixa". No **balanço a coluna não existe**, porque lá o ramo do contrato lê só o cabeçalho. O MCP levou a mesma correção, e ali o campo de conta do ARQUIVO **passa a de fato criar** — a descrição publicada ao modelo promete isso desde a 4.5.C e o código nunca fez; `listar_contas` ganhou `contasSemUso`, sem o qual uma conta recém-criada era invisível justamente para quem precisa nomeá-la. **A verificação achou coisa:** `verify-staging-import` falhou no isolamento acusando 5 chaves `arq:` fora da organização de teste — eram de **26/ago 14:29**, da bateria irreversível que o Julio autorizou. **O erro era da asserção**, que afirmava "o banco está limpo" em vez de "esta execução não escreveu fora"; vinha falhando havia seis dias. Verificado: **51/51** no script novo, 70/70 staging, 188/188 escrita MCP, 39/39 leitura |
| **Comparação na consulta (27/ago)** | **O gráfico de orçado × realizado passa a ser possível pelo MCP** — era o pedido do Julio e a recomendação nº 1 do relatório de capacidade analítica que ele encomendou ao claude.ai. Não dava mesmo: `fonte` é escalar, um bloco carrega uma consulta, e nenhuma combinação das 31 ferramentas produzia duas fontes no mesmo gráfico. **Uma primitiva, três perguntas:** `comparacao: { tipo: orcado | periodo_anterior | mesmo_periodo_ano_anterior }`. O motor roda a segunda leitura com os **mesmos** agrupamentos, filtros e medidas — simetria que não é economia de código, é o que torna a comparação legítima (a regra dos *filtros simétricos nos dois lados* da 9.2). **União EXTERNA**, como na 9.7: o desvio mais grave que existe — orçado e não realizado — seria o único invisível se fosse interna. Cada linha ganha `comparacao` e `variacao` (abs + pct), com **`pct` NULO quando o comparado é zero** (Infinity vira "cresceu infinito%" na boca do modelo) e o percentual **sobre o comparado**, que é o que "20% acima do orçado" quer dizer. Recusa nomeando o que falta: comparar com orçado agrupando por `conta` para ANTES da segunda leitura, senão o erro viria de dentro falando de uma fonte que o usuário nunca escolheu. O bloco `serie` desenha duas séries e o `kpi` mostra a variação; como o schema do bloco embute o da consulta, o MCP ganhou tudo no mesmo commit, com `.describe()`. **Contrato preservado, e é asserção**: sem `comparacao`, a linha não ganha campo novo e o número não muda. Fora de escopo, declarado: ordenar por variação (a união é em JS, depois do LIMIT) e comparação com 2 eixos. Verificado: **39/39** motor (era 27), 117/117 painéis, 188/188 escrita MCP, 39/39 leitura, 22/22 visibilidade |
| **O expert cego para os próprios filtros (26/ago)** | **`spec.ts` não tinha UMA `.describe()`, e por isso o expert dizia que não dava.** O motivo real do pedido do selo em branco veio depois: o claude.ai afirmou que não podia montar um gráfico OPEX × CAPEX porque somava as transferências. **O fim já estava resolvido** — medido na base real: `visibilidade: 'todas'` (o padrão, o que ele usou) dá CAPEX **−50.572,86 / 131 lançamentos**; `visibilidade: 'caixa'` dá **−88.528,41 / 20**, que é exatamente o total de "Investimentos Financeiros e Patrimoniais" da tela. **A causa era DESCOBERTA, pela terceira vez** (achados 7 e 9 do hardening foram iguais): `z.toJSONSchema` publica **apenas** o texto de `.describe()`, e toda a documentação dos filtros vivia em JSDoc, que não chega ao modelo — ele recebia `visibilidade` como o enum cru `['dre','caixa','todas']` e nenhuma pista. Corrigido em `visibilidade`, `excluirBalanco` e `agruparPor`, este dizendo que `opex_capex` vem da natureza PAI e exige o filtro. **Descrição que não chega ao modelo é descrição que não existe, e nada quebra quando ela some** — o schema segue válido, tudo compila, os testes passam. Por isso `verify-query-engine` ganhou uma seção que afirma sobre o **JSON Schema publicado**, não sobre o fonte: sem ela, remover uma `.describe()` seria regressão invisível. `opex_capex` **não** ficou em branco — não resolveria (toda categoria cai em algum balde) e é lido num lugar só. Verificado: **27/27** motor (era 23), 22/22 visibilidade, 188/188 escrita MCP, 39/39 leitura |
| **Visibilidade herda do pai (26/ago)** | **O selo "ocultar na DRE / no Fluxo" da Natureza Pai era inerte — sempre.** Julio marcou "Devoluções" como oculta no fluxo, o ramo continuou na tela, e perguntou se podia deixar o selo OPEX/CAPEX em branco. O levantamento separou as duas coisas: **`opex_capex` não é o mecanismo** (é lido em UM lugar, do PAI, só para escolher a seção do `/fluxo`; DRE, Balanço, dashboard e orçamento não o leem — em branco a categoria continuaria aparecendo). O mecanismo certo já existia e já estava ligado: `hide_in_dre`/`hide_in_cashflow`. **O defeito era estrutural:** só Natureza Filho recebe lançamento (conferido — **zero lançamentos em categoria de nível 1** nas seis organizações) e as cinco leituras consultavam o selo da categoria DO LANÇAMENTO, então selo em pai nunca era alcançado. Agora `lib/category-visibility.ts` escreve a regra uma vez e as cinco a importam. **`EXISTS` com alias próprio (`cat_pai`), não coluna qualificada** — Decisão 18, que já mordeu três vezes: dentro de subconsulta correlacionada, coluna sem qualificação é capturada pelo escopo interno e a correlação vira constante **sem erro**. O `EXISTS` também dispensa join do pai, o que importa no motor. **A conciliação é o número que dá confiança: 5 das 6 organizações IDÊNTICAS ao comportamento antigo**, e só a Financeiro Pessoal muda — 31 lançamentos, com os dois pais ocultos nomeados na saída. O teste **encontrou** uma divergência: a réplica de `fetchBudgetRows` em `verify-query-engine` fixava a regra velha; foi atualizada **com JOIN**, não com o helper — duas formulações de SQL concordando valem mais que a implementação repetida contra si mesma. `type='transfer'` **continua só semântico** por decisão de Julio (mudar o padrão mexeria nos 123 lançamentos da ZARUR sem ninguém pedir). Verificado: **22/22** visibilidade, 23/23 motor, 117/117 painéis, 188/188 escrita MCP, 39/39 leitura, 3/3 migração |
| **Corte do saldo e da projeção (26/ago)** | **O `/fluxo` perdeu três das quatro seções, e o dashboard perdeu um KPI — os dois cortes são o mesmo corte.** Pedido do Julio, com duas razões distintas. **(1) Os cartões de SALDO não mediam saldo:** somavam todo lançamento existente, sem saldo inicial e — no `/fluxo` — sem sequer um corte de data. Numa base com seis meses importados, "Saldo Atual" era a soma desses seis meses: uma medida de MOVIMENTO apresentada como medida de POSIÇÃO. Pior, os dois nem batiam entre si (o `/fluxo` excluía naturezas ocultas no caixa, o dashboard não). O app não controla saldo bancário, então parou de afirmar um. **(2) A PROJEÇÃO de 90 dias adivinhava o futuro pela média dos intervalos passados** — o que fazia sentido enquanto não havia orçamento. Desde a Fase 9 há, com data de competência, data de caixa, versão e responsável; dois futuros na mesma tela, derivados de regras diferentes, é pior que um. **A detecção de recorrências NÃO morreu** — ela tem um segundo dono desde a 9.5: em `/orcamento`, "aceitar recorrências detectadas" a usa para SUGERIR o que orçar, que é o oposto de substituir o orçamento. Mudou de casa para `lib/recurrence-detect.ts` (de `server/fluxo.ts`, que **deixou de existir**: com o último export sem chamador, manter um arquivo `'use server'` seria endpoint HTTP aberto sem propósito). O corte alcançou o alerta `saldo-negativo`, que lia o mesmo número — e **alerta é o pior lugar para um número que não mede o que promete**: o KPI errado informa mal, o alerta errado INTERROMPE. Migration **0032** era obrigatória junto do deploy, porque `REGRAS_DE_ALERTA` é validado na LEITURA e os blocos de alerta gravados carregam a regra por extenso — **aplicada por Julio no mesmo dia e conferida**: 0 blocos ainda a carregam e os 22 do banco leem sem erro. O padrão caiu de 8 para 7 blocos, com os 3 KPIs passando a 4 colunas (3 × 4 = 12, a linha fecha); **painel já materializado não é reescrito**. `/fluxo` virou tabela única em viewport-fill. Verificado: **117/117** painéis (com a janela `acumulado` ainda provada ponta a ponta, por um bloco montado à mão — ela segue publicada no schema), 13/13 da migration com ROLLBACK, 188/188 escrita MCP, 39/39 leitura, 23/23 motor, e a conciliação de 108 comparações reais / 0 divergências |
| **Motor + MCP (plano de 23/ago)** | |
| Hardening 3ª bateria (26/ago) | **Julio autorizou a bateria irreversível — as 5 `aplicar_*` executadas contra dado real — e trouxe 3 achados.** Zero regressão; dedup, prévia consumida e maior resto confirmados em execução (R$ 100 em 1:1:1 → [33,34 / 33,33 / 33,33], e o `consultar` devolvendo 5 lançamentos por centro de custo, não 15 partes). **(9) `prever_lancamento_de_orcamento` "sumiu": NÃO tinha sumido** — estava no catálogo e não era achada pela busca, mesma classe do achado 7. A descrição abria com o comportamento ("mostra as ocorrências") em vez do propósito; agora abre com *criar, orçar, planejar, lançar*. Teste novo: **toda `aplicar_` tem a `prever_` que gera o previaId dela** — um par quebrado é ferramenta de gravação inutilizável. **(10) `filtros.contas` falhava em SILÊNCIO**, o pior defeito possível numa ferramenta analítica: passar o NOME onde se espera o id devolvia `linhas: []`, indistinguível de "não houve movimento", e o modelo reporta isso com confiança. `validate-filters.ts` valida contas, categorias, as 4 dimensões, versão de orçamento e tipos (estes sem ir ao banco), nomeando o que não casou e apontando a ferramenta que lista. O sentinela `__null__` segue aceito, e id que existe sem movimento continua devolvendo vazio — aí o vazio é a resposta. **O teste pegou um defeito meu na primeira versão:** `ANY(${'{array}'})` emite `ANY(($2))` e o driver não converte, então a query falhava e a falha virava recusa — **o id CERTO também era recusado**. Só apareceu porque a asserção afirma os dois sentidos; virou `IN (…)` com `sql.join`, o padrão que o motor já usava. **(11) Precedência de regra não documentada** — a regra escopada à conta vence a global (`applyRules` já ordenava assim desde a Fase 6), e a identidade de uma regra é o par descrição+conta, o que explica a prévia dizer "criar" para descrição que já tem regra global. Documentado em `listar_regras` e `prever_regras`. Verificado: **188/188** escrita, 39/39 leitura, 23/23 motor, 113/113 painéis, 3/3 migração |
| Hardening do MCP (26/ago) | **Os 8 achados do diagnóstico que Julio rodou pelo claude.ai, corrigidos.** Nenhuma função tinha quebrado — todos eram de contrato, cobertura ou descoberta. **(1+2) O schema oferecia o que não existe:** `fonte: 'balanco'` e `periodo.tipo: 'snapshot'` estavam no enum sem descritor, aceitos pelo Zod e recusados pelo motor; e o bloco publicava `balanco` enquanto `consultar` não, dois schemas irmãos discordando. Saíram do `SOURCE_IDS` e do `periodoSchema` — o `QuerySource` interno mantém `'balanco'`, que é a preparação legítima do descritor. O `tsc` apontou o código que virou inalcançável e ele foi limpo. **(3) `explicar_consulta` não exigia `organizationId`** — pior, o recebia e ignorava, porque `explicarQuery` é pura. Num consentimento multiempresa, a ferramenta que existe para VALIDAR era a única que não validava. Agora exige e confere o escopo. **(4) Não havia `listar_contas`**, embora `contaId` apareça cru em `listar_regras` e o filtro `contas` em quatro ferramentas: o diagnóstico achou duas contas "itau" indistinguíveis no dado real. `listarContasUsadas` lê de `transactions` (é onde o id vive — as 4 colunas de conta são desnormalizadas e sem FK) e marca `nomeAmbiguo`. O dado real revelou ainda o mesmo `account_id` com dois números (cartão adicional), daí `numerosDistintos`. **(5)** `descrever_organizacao` contava natureza inativa e `listar_categorias` não — 80 × 79; agora as duas filtram `isActive`. **(6)** `ticket_medio` voltava com 13 casas ao lado de valores com 2, porque divide; `arredondar` respeita o `formato` declarado da medida. **(7) `adicionar_bloco` exigiu QUATRO buscas para ser encontrada** — e é a ferramenta que `criar_painel` indica como próximo passo, então o fluxo travava onde o produto manda seguir. Causa: 16KB de schema, com os 4 tipos que consultam repetindo `query` inteiro. `reused: 'ref'` no `z.toJSONSchema` fatora em `$defs` e derruba para **7KB (−55%)**; as descrições ganharam os termos de busca. **(8) `criar_painel` sem `apagar_painel`** deixava painel vazio que só a tela removia — agora existe, com a palavra literal de confirmação e dizendo o que apagou. Verificado: **177/177** escrita, 39/39 leitura, 23/23 motor, 113/113 painéis |
| 5.D (MCP de painel) | **As 8 ferramentas de painel, e o plano de 23/ago FECHA.** Catálogo: 21 → **29** (11 leitura + 18 escrita). **A prévia aqui é um PARÂMETRO, não um par** — e a diferença tem razão: os seis pares `prever_`/`aplicar_` protegem escrita destrutiva, onde aplicar sobre fotografia velha apaga trabalho alheio; criar bloco não destrói nada, e o pior caso é um bloco errado que `remover_bloco` desfaz. O que o modelo precisa é **ver o número que construiu**, então `previa: true` valida, executa a consulta uma vez e devolve as linhas sem gravar (testado nos dois sentidos: a prévia não deixa rastro, e o `previa: false` grava). `adicionar_bloco` publica o **`blockSpecSchema` inteiro** — 17KB de JSON Schema, 7 variantes — porque a spec já foi desenhada para um modelo preencher, e traduzi-la criaria um segundo vocabulário. **Segundo portão de papel**: o despacho recusa viewer em toda escrita, e o store exige **admin+** para painel, então um operador passa lá e para aqui. `Ferramenta`/`ContextoMcp` mudaram para `tools-types.ts` (o catálogo já tinha 1.581 linhas e importar de volta fecharia ciclo), reexportados do lugar antigo. Verificado: **157/157 escrita** contra um `next start` real, 37/37 leitura, 113/113 painéis — incluindo o viewer recusado ao criar, reordenar com lista incompleta recusado, NF-e por centro de custo recusada COM as alternativas, e o viewer passando a enxergar o painel depois do compartilhamento. A barreira `src/lib/mcp/**` → `src/server/**` foi testada quebrando de propósito |
| 5.C (o renderizador) | **`/dashboard` deixou de ser tela e virou painel de blocos.** `page.tsx` é carregador; `dashboard-client.tsx` (727 linhas) foi **dissolvido** em `components/dashboard/`: `dashboard-grid` (grade de 12 colunas, seletor de painel e de mês, modo Organizar), `block-view` (um ramo por tipo, e **nenhum ramo consulta nada** — o dado chega pronto, que é o que permite o mesmo componente servir o painel virtual, o gravado e a prévia do MCP), `alerts-section`, `indicator-item` e os dois diálogos. **`server/dashboard.ts` caiu de 548 para 166 linhas**: o Top 5 e o gráfico de 90 dias viraram os blocos `ranking` e `serie`, e as quatro funções órfãs foram removidas — em `'use server'` todo export é endpoint HTTP, e quatro sem chamador é superfície sem propósito; sobrou o drill-down, que lista lançamentos e assina URL de logo. **A tela edita LAYOUT, o expert edita CONTEÚDO** (decisão de 25/ago): mover, redimensionar em passos de 3 colunas e remover ficam na tela; bloco novo e mudança de consulta são do claude.ai, e a tela diz isso com exemplo de pedido. O **catálogo dos 7 indicadores virou dado** (`CATALOGO_DE_INDICADORES`) — eram 7 blocos de JSX repetidos, e como mapa o bloco escolhe quais mostrar. Drill-down só no ranking **por natureza**, porque a leitura de detalhe filtra por categoria — declarado, e a linha só vira botão nesse caso. Heranças preservadas: dismiss de alerta por mês no `localStorage`, e a inversão do delta de despesas agora declarada em `menorEhMelhor`. Verificado: **113/113**, incluindo a conciliação do DoD — **144 comparações sobre as 6 organizações REAIS (52 com dado), 0 divergências** entre o que os blocos calculam e o cálculo clássico |
| 5.B (miolo dos painéis) | **`lib/dashboard/`: store, executor de bloco, painel padrão virtual — e três mudanças de casa.** `getDashboardKPIs` e `getFinancialIndicators` viraram cascas de 3 linhas (o SQL foi para `kpis.ts`/`indicators.ts`) e as 8 regras de alerta saíram de um `useMemo` de 88 linhas no cliente para `alerts.ts` — o bloco `alertas` precisa delas no SERVIDOR, e como função pura ficam legíveis pelo MCP. **O painel padrão é virtual**, consequência direta de "só admin+ cria": seed preguiçoso gravaria linha em nome do primeiro visitante, que pode ser viewer. **A janela é do bloco, o regime é da consulta** — `mes`/`ultimos_meses`/`ultimos_dias`/`acumulado` ancoram no mês do painel e substituem as datas, e `acumulado` não tem anterior (delta **nulo**, não zero). KPI ganhou `inverterSinal` (senão "Despesas" mostra −4.000, porque `valor_liquido` é entrada−saída) e recusa `agruparPor` na ESCRITA. Reordenar exige a lista completa e idêntica — a defesa da assinatura de plano da 3.3, contra apagar bloco que o autor da ordem nunca viu. Papel vem ANTES do share: admin+ edita, **só o dono** apaga/compartilha/define o próprio padrão, share `editar` não dá direito de apagar. Agrupamento **`semana`** novo no motor (ISO, chave na segunda). Verificado: **111/111** contra o banco numa organização descartável, incluindo os 4 KPIs batendo com o cálculo clássico, bloco lido do jsonb devolvendo o mesmo número, spec corrompida quebrando SÓ o próprio bloco, e o isolamento entre organizações; mais **conciliação de 54 comparações (6 organizações × 9 meses) com 0 divergências** entre o SQL antigo e o novo |
| 5.A (gráficos) | **Paleta categórica + biblioteca `components/charts/`.** `--chart-1..8` (light+dark, classes `bg-chart-N`), com **rose fora de propósito** — fatia de pizza não pode parecer prejuízo — e slate como "outros"; projeções ganharam tokens (`--color-positive-soft`/`--color-negative-soft`, os emerald-300/red-300 que `/fluxo` usava como literais). 7 arquivos: `chart-theme` (paleta, `corCategorica` cíclica, formatadores, tipo `ChartSeries`), `chart-container` (tooltip genérico + defaults `GRADE`/`EIXO_X`/`EIXO_Y` como **objetos de props para espalhar**, porque o Recharts inspeciona o tipo dos filhos diretos), `bar` (agrupado/empilhado/misto por `stackId`), `line`, `area`, `composed` (série declara `visual`), `pie` (pizza/rosca, % no tooltip), `horizontal-bar` (ranking). **`name={label}` elimina formatter de legenda** — o mapeamento chave→humano acontece uma vez, na série. `/dashboard` e `/fluxo` migrados no mesmo commit perdendo `yFormatter`/`ChartTooltip`/`legendFormatter` locais; cores preservadas com exatidão (os hex antigos são os valores das variáveis novas). Vitrine `/style-guide/charts` + navegação entre as 3 páginas do style-guide. Verificado: `tsc`, lint e build limpos (41 rotas); o visual aguarda o olho do Julio |
| 4.A (convites) | **Convites e aceite, sem migration** — o schema da Fase 1 antecipava tudo (`role`, `invited_email`, `invited_by_user_id`, `accepted_at`), e a escolha do e-mail automático manteve `user_id NOT NULL`: `inviteUserByEmail` cria a conta ANTES da membership. **Dois caminhos de convite** porque o Supabase recusa reconvidar e-mail cadastrado: novo → e-mail → `/auth/confirm` (verifyOtp server-side; o template PRECISA usar `{{ .TokenHash }}` — o padrão manda os tokens no fragmento, que nunca chega ao servidor) → `/convite/definir-senha` aceita todos os pendentes de uma vez; existente → convite pendente in-app, no `/onboarding` e em `/configuracoes`. **Miolo em `lib/members.ts`** (exercitável por script) com a matriz pura em `lib/members-types.ts` (client-safe, padrão `budget-types`); `server/members.ts` é casca. Regra do último owner é de CONTAGEM, não de matriz — e owner pendente não conta nem é protegido. Aceite/recusa autorizam pelo WHERE (id + user + pendente), sem oráculo de ids. Auditoria: 5 tipos de evento em `agent_events`. `destinoSeguro` mudou de casa para `lib/redirect-seguro.ts` (o `/auth/confirm` reusa a defesa do `?next=`). **Defeito achado pelo teste:** Drizzle 0.45 embrulha o erro do driver e o `23505` mora em `err.cause` — o catch do onboarding estava cego desde o upgrade (CNPJ duplicado caía na mensagem genérica); os três catches corrigidos. Verificado: **41/41** contra o banco em organizações descartáveis, `next build` limpo com 3 rotas novas. **Não verificado automaticamente** (exige SMTP + service key + template no painel): o envio real do e-mail e o `verifyOtp` do link |
| 4.5.C (o MCP) | **O princípio nº 2 sai do papel na importação:** o parser era LLM-first — chamava Haiku em todo upload, de todo formato, porque nunca houve um formato para esperar. Agora testa o cabeçalho contra o documento publicado ANTES de qualquer chamada de IA; casou, lê direto. Coluna extra desconhecida não desqualifica, e cabeçalho que não casa cai no caminho de hoje **inalterado** — a promessa da Fase 2 continua de pé. `extraction_method='template'` ganhou significado novo ("lido sem IA") e um contador no relatório de conformidade. **O defeito que a planilha modelo expôs: o parser não lia "Saída"** — `deriveDirection` comparava `/saida/` sobre o texto cru, e `"Saída".toLowerCase()` mantém o acento; nunca casava. Toda linha de saída de um CSV que escrevesse a palavra corretamente saía sem direção, mascarado por três fallbacks. Apareceu quando o arquivo que NÓS oferecemos foi lido pelo nosso próprio parser. **BP pelo MCP passa a existir:** `reportType: 'other'` era cravado, e em silêncio — `getBpData` filtra `balance_sheet` e `domainFromReportType('other')` devolve `'dre'`. A ferramenta ganhou o nível de arquivo (tipo, data de referência, conta), revalidado no apply; `resolverNaturezas` ganhou filtro de domínio e passou a delegar a `findCategoryByText`, a MESMA regra da tela — tinha cópia própria, e duas cópias significam que o mesmo arquivo entra diferente conforme a porta; `accountId` deixou de receber texto cru do modelo. **`data`/`descricao`/`sentido` viraram opcionais** (balanço não tem nenhuma), com o tipo de relatório exigindo cada uma — e o teste cobre os dois sentidos. Quando TODAS as linhas eram recusadas, a resposta dizia "nenhuma linha para importar" **sem o motivo**; agora diz. Verificado: **132/132** escrita, 70/70 tela, 36/36 leitura |
| 4.5.B (a tela) | **O DoD da Sessão 2.8 do guia, escrito em 2026 e nunca construído, foi cumprido:** subir o mesmo arquivo duas vezes dá **0 inserções na segunda**. A causa de "a caixa nunca difere" era **uma linha** — `process-document.ts` montava o insert do staging com date/amount/direction/description e nada mais, enquanto os DOIS parsers já produziam `effectiveDate` e a coluna existia desde a 0021; `approveAndInsert` fazia `r.effectiveDate ?? r.date` e caía sempre no `date` porque o valor era descartado antes. **Sem migration para o que importa:** staging, campos de conta, `reference_date` e o índice único de dedup já existiam; a 0031 troca só o prefixo (0 linhas). `lib/staging-import.ts` é **o mesmo código** que a tela usa para avisar e o insert para gravar — calcular separado faria o aviso mentir justamente sobre o número que decide o clique. **O balanço estava quebrado em TRÊS lugares, não num:** o filtro `date && amount && direction` na tela (corrigido), o `reportType: 'other'` do MCP (Sessão C) e — achado ao escrever o teste — **o seed não cria uma única natureza de BP**, então uma organização nova importaria com sucesso e `/balanco` continuaria vazio; a tela passa a avisar em vez de eu decidir o plano patrimonial padrão. **Conta manual passa a existir** (`data_sources` com `provider='manual'`, Decisão 22), respondendo à pergunta do Julio: `/contas` lê cadastro de **conexão**, não de conta, e o array de contas é JSON que só o Pluggy escreve. **A Decisão 18 mordeu pela terceira vez** — `${dataSources.id}` em subconsulta sem join zerava a contagem de uso e teria autorizado apagar conta em uso; o teste pegou porque a asserção era "a contagem SOBE". Verificado: **54/54** contra o banco numa organização descartável, migration 5/5 com ROLLBACK, 116/116 e 36/36 no MCP |
| 4.5.A (contrato) | O contrato de importação, **sem mexer em nenhum insert** — critério da sessão cumprido literalmente (`git diff` não toca `staging.ts`, `sync-pluggy-item.ts`, `sync-acquirer-item.ts` nem `process-document.ts`). `docs/FORMATO_DE_IMPORTACAO.md` + `src/lib/import-contract.ts` (colunas com aliases, dois níveis — arquivo e linha —, `resolverCabecalho`, `contaCanonica`, `normalizarLancamento`) + `src/lib/import-dedup.ts`. **A chave de dedup mudou de casa e de prefixo** (`mcp:` → `arq:`): ela precisa ser a MESMA nas duas portas de arquivo, senão subir pela tela o que a IA importou duplicaria — a dedup ficaria cega justamente entre os dois caminhos que ela une; o hash não inclui o prefixo, então migrar é um `UPDATE`. **Separação por empacotamento:** o hash saiu do contrato porque `csv-templates.ts` roda no cliente e `node:crypto` não existe lá — o `tsc` não pega, o `next build` pega. `parseDate` e `norm` mudaram para `format.ts` (a 3ª e 4ª cópias; `normalizeForMatch` do categorizador fica quieta de propósito — ela decide classificação). Planilha modelo **gerada a partir das colunas**, nunca redigitada. `scripts/verify-import-contract.ts` mede as portas e **já achou coisa**: `caixa ≠ competência = 0 em toda a base` (o campo é descartado no insert do staging), upload com 0% de dedup e 0% de conta, e os cabeçalhos reais do único ERP importado — que renderam 3 aliases novos (`data venda`, `nome produto`, `num nf`). Verificado: 116/116 escrita, 36/36 leitura, build limpo |
| 3.3 (importação) | Sexto par, e a 3.3 fecha. **O arquivo não trafega — as linhas trafegam.** Quem tem o arquivo é a pessoa, e ela já o anexa no claude.ai, que lê CSV/Excel/PDF melhor que o parser Haiku; a URL assinada do plano resolvia um problema que ninguém tinha, porque o modelo não tem arquivo para subir. Sem Storage, sem `transactions_staging`, sem `process-document`, **sem uma chamada à Anthropic**. **A deduplicação é o coração:** o caminho da tela nunca deduplicou nada — subir o mesmo extrato duas vezes dobra a contabilidade — e isso sobreviveu porque gente não reenvia sem perceber; modelo, sim, justamente quando a chamada pareceu falhar e deu certo. Sem migration: o índice único `idx_tx_dedup` em `(data_source_id, external_id)` já existia, e cada linha ganha `external_id = mcp:sha256(data|valor|sentido|descrição normalizada|conta|**ocorrência**)`. A **ocorrência** é o que faz funcionar: dois cafés de R$ 15 no mesmo dia são dois lançamentos legítimos e recebem chaves distintas, enquanto o mesmo arquivo reimportado produz as mesmas N chaves. `ON CONFLICT DO NOTHING` é a segunda barreira, e o relatado é o que **entrou**, não o prometido. `deleteDocument` aprendeu a pular o Storage quando o caminho é `mcp://` (fachada para o NOT NULL de um documento sem arquivo). Verificado: **116/116**, incluindo o mesmo arquivo duas vezes dando 0 novas e lote sobreposto de 3 linhas inserindo só 1 |
| 3.3 (regras, correções) | Três defeitos que o próprio MCP encontrou em uso, e o pior deles ele não podia ver. **`match_count` nunca teve escritor** — a coluna nasceu na Fase 1 com `DEFAULT 0 NOT NULL`, e o banco tinha 518 regras com 518 zeros. A tela mostrava "aplicada N×" que jamais apareceu, e o modelo concluiu "500 de 500 nunca aplicadas" — resposta idêntica à que sairia se cada uma pegasse mil por dia. Agora `applyRules` devolve `ruleId`, o job agrega por bloco e `somarMatchCount` faz **um** `UPDATE ... FROM (VALUES …)` (não 7.762), **sem tocar `updated_at`** — a lista ordena por ele, e mexer embaralharia a ordem a cada importação. O passado não volta, então cada regra declara `contadorConfiavel`; anterior a `CONTADOR_VIVO_DESDE`, o zero dela não prova nada, e a ferramenta diz isso. **`total` mentia:** devolvia `regras.length`, o tamanho da página — pior que não ter total, porque quem lê conclui que viu tudo e o número parece confirmar. **Sem `offset`:** "Empresa Testes 1" tem 510 regras e o teto de 500 cortava 10 em silêncio; o `orderBy` ganhou desempate por `id`, senão `updated_at` empatado (um lote nasce no mesmo instante) faria páginas repetirem e pularem linhas. Verificado: **98/98 escrita** — incluindo a cadeia inteira, regra gravada pelo MCP → `categorizeTransaction` decidindo por ela na camada 1 sem IA → contador subindo, e a soma recusada com a organização errada |
| 3.3 (regras) | Quinto par + `listar_regras`. **A regra do `${tabela.coluna}` dentro de subconsulta, agora medida:** a lista do SELECT só qualifica quando a consulta tem **join**; o WHERE qualifica **sempre**. Sem qualificação, o `"id"` é capturado pelo escopo do EXISTS e a correlação vira `f.parent_id = f.id` — constante, sem erro. Já mordeu duas vezes: `jaRateado` (3.3 do rateio) e agora **`atribuivel` de `listar_categorias`, que vivia TRUE para tudo desde a 3.2** — o MCP anunciava natureza pai como destino válido. Medido em produção: 152 de 180 são folha, e a ferramenta dizia 180. A nota completa mora em `lib/sql-dimensions.ts`. **A prévia conta o ALCANCE** porque o casamento é por trecho: "UBER" alcança 5 lançamentos onde "UBER *TRIP 001" alcança 1, e sem esse número ninguém enxerga que pediu largo demais. Piso de 3 caracteres na descrição (a tela aceita 1, que é inofensivo num formulário e catastrófico em lote). **A assinatura, e não só a contagem:** se alguém criar a mesma regra no intervalo, um `criar` vira `atualizar` — a quantidade é a mesma e o efeito passa a ser sobrescrever algo que o humano nunca viu; o apply recusa. Regra **não reclassifica o passado**, e a ferramenta diz isso na descrição e no resultado. Verificado: **88/88 escrita, 36/36 leitura, 56/56 OAuth** |
| 3.3 (orçamento) | Terceiro e quarto pares. A Fase 9 já tinha posto quase tudo em `/lib`; o que faltava — `validarAlvos`, `carregarVersaoEditavel`, `criarSerie`, `planejarCopia` — **mudou de casa** para `lib/budget-write.ts`, e `server/budget.ts` perdeu ~200 linhas virando casca. **A entrada da ferramenta NÃO é o schema interno:** `budgetSeriesInputSchema` tem 20 campos sem default porque o diálogo da tela os preenche; publicá-lo cru faria o modelo inventar `adjustmentEvery` e `seasonalAmounts` em toda chamada. A entrada do MCP descreve o caso comum e **deduz o modo** de qual campo de valor veio (`valorMensal`→fixo, `valorTotal`→parcelado, `valoresMensais`→sazonal, com `reajustePct`→reajuste), e fala em **pontos percentuais** (5 = 5%) porque o schema interno guarda fração decimal e ninguém diz "0,05 por cento". Verificado: **63/63**, com o dente da prévia exercitado no caso mais realista de todos — classificar um lançamento entre prever e aplicar muda o realizado, e a cópia é recusada |
| 3.3 (rateio) | Segundo par de escrita + escolha de escopo no consentimento. **Defeito de anos achado pelo teste:** o Drizzle só qualifica a coluna num `sql` template quando a consulta tem **join**; sem join emite `"id"` puro, e dentro de `EXISTS (… FROM transaction_allocations a WHERE a.transaction_id = "id")` o escopo interno vence — virava `a.transaction_id = a.id`, sempre falso. Era o aviso *"N já rateados serão substituídos"* do diálogo de rateio em lote, **zerado desde a 10.4**. O `isAllocated` de `getTransactions` tem join e por isso escapou; `dimensionExistsFilter` escapa por a view `transaction_lines` **não ter coluna `id`** — acidente documentado no arquivo, porque se a view ganhar `id` todo filtro de dimensão de `/transacoes` quebra em silêncio. Correção: `${transactions}.id`, não `${transactions.id}`. **A tela de consentimento passou a deixar recusar a escrita** — o claude.ai pede todo escopo anunciado, então sem a escolha o usuário ganhava escrita sem decidir; `leitura` fica desabilitada (e caixa desabilitada não é enviada, daí a rota forçá-la). `filtroClassificacaoSchema` virou `filtroLancamentosSchema`: um vocabulário de filtro só para todas as escritas em lote. Miolo do rateio **mudou de casa** para `lib/allocations-write.ts`. Verificado: **46/46**, incluindo R$ 400 em 3:2 virando [240, 160] e R$ 100 em três partes virando [33,34 / 33,33 / 33,33] com a sobra visível na prévia |
| 3.3 (primeiro par) | Escrita pelo MCP. **A prévia mora em `agent_events`, sem tabela nova** — é onde o princípio 10 já manda registrar proposta/confirmação/aplicação, e o id do evento É o `previaId`. Três dentes, porque sem eles preview+confirm é decoração quando quem confirma é o próprio modelo: (1) `aplicar_` exige a palavra literal `"aplicar"`, o que faz o texto da confirmação aparecer na conversa onde o humano lê; (2) o apply **recalcula e compara** com o resumo gravado — divergiu contagem ou total, recusa, porque aplicar sobre fotografia velha apaga o trabalho de outra pessoa; (3) a prévia é consumida **atomicamente** (`UPDATE … WHERE payload->>'consumidoEm' IS NULL RETURNING`, o mesmo truque do código OAuth). O filtro é **estreito de propósito** e o Zod recusa filtro vazio — sem isso ele casaria com a base inteira. **Lançamento rateado sai do lote** quando a classificação mexe em dimensão: o gatilho da 0026 recusaria, e um único rateado derrubaria o lote todo; a prévia conta quantos ficaram de fora. `dimensionSchema`, `assertLeafCategory`, `upsertRule` e o miolo **mudaram de casa** para `lib/transactions-write.ts` (não foram copiados) e `batchClassifyTransactions` virou casca. Verificado: **31/31 numa organização criada só para o teste** — escrever no dado de um cliente para testar seria reclassificar a contabilidade dele |
| 3.2 (fatia fina) | `/api/mcp` — servidor MCP **sem sessão**, e isso não é simplificação: numa função serverless instâncias diferentes atendem requisições seguidas e não compartilham memória, então um servidor com sessão em memória funcionaria no teste e falharia em produção. **Sem SDK**: o Streamable HTTP sem sessão é um POST com JSON entrando e saindo, e o que o spec exige de nós — audiência, `WWW-Authenticate` no 401, não vazar `redirect()` — não está em SDK nenhum. `resources/list` e `prompts/list` devolvem lista vazia em vez de erro: alguns clientes perguntam mesmo sem o servidor anunciar, e o erro aparece como conexão quebrada. Argumento inválido volta como `isError` no resultado, **não** como erro de protocolo — assim o modelo lê e corrige; erro de protocolo o cliente trata como falha de transporte. `z.toJSONSchema(…, { io: 'input' })`: no modo de saída todo campo com `.default()` viraria obrigatório e o modelo preencheria `filtros`, `limite` e `ordenarPor` à força em toda chamada. A barreira `src/lib/mcp/**` → `src/server/**` virou `no-restricted-imports` no ESLint, testada quebrando de propósito. Verificado: **31/31 contra `next start`**, com usuário e organização REAIS (usuário sintético devolveria lista vazia e o teste passaria sem provar nada) — a soma dos 14 meses fechando com o total, `top 5 unidades de negócio` respondendo, NF-e por centro de custo recusada com alternativas, e organização fora do consentimento devolvendo **erro**, nunca vazio |
| 3.1 | Endpoints OAuth. Descoberta por `rewrites` no `next.config`, **não** por pasta `app/.well-known/`: nome de diretório com ponto é tratado como oculto por boa parte da cadeia de build, e o caminho é MUST do spec. As **variantes com sufixo** (`/.well-known/oauth-authorization-server/api/mcp`) existem porque o RFC 8414 deixa o cliente inserir o caminho do recurso — só a forma curta faria metade dos clientes falhar. `lerPedido` concentra a regra contraintuitiva do `/authorize`: erro em `client_id` ou `redirect_uri` **não pode voltar por redirecionamento** — sem o par provado, redirecionar é o ataque, e o app viraria encaminhador aberto emprestando o domínio; provado o par, o erro volta pela URL com o `state`. O mesmo `lerPedido` roda na tela e na decisão, senão o formulário concederia o que a página teria recusado. **O formulário propõe organizações, a membership dispõe** — é a inversão do webhook SEFAZ. Código reusado e refresh reusado são tratados como **roubo**, não engano: o primeiro revoga os tokens nascidos dele, o segundo derruba o consentimento inteiro. Login ganhou `?next=` com validação contra `//` e `/\`, que seriam endereço absoluto para o navegador. Tela `/configuracoes/conexoes` — sem ela, desconectar dependeria da boa vontade de quem se quer desconectar. Verificado: **56/56 contra um `next start` de verdade**, por HTTP, incluindo o efeito no banco |
| **Fase 10 — Dimensões (concluída)** | |
| 10.5 | Modelos de rateio. Um modelo guarda **proporção**, nunca valor — o mesmo serve ao aluguel de R$ 12.000 e à luz de R$ 340. Os pesos **não somam 100** de propósito: `60:40`, `6:4` e `7200:4800` são a mesma divisão, e é isso que deixa **"Salvar como modelo" partir de um rateio já feito em reais** sem arredondar; quem normaliza é só a exibição. Ao salvar do diálogo individual os centavos passam por `reduceWeights` (MDC) — `[720000, 480000] → [3, 2]`, a única simplificação que preserva a proporção exata e a única que deixa o editor legível. **Defeito achado escrevendo o teste:** `weight numeric(12,4)` comporta 8 dígitos inteiros, e um lançamento de R$ 1 milhão vira peso 100.000.000 — estourava; virou `(18,6)`. **O carimbo de origem conta a menos de propósito:** `allocation_template_id` só é gravado quando o rateio veio do modelo E não foi editado depois, porque a tela existe para decidir se dá para apagar o modelo e um número inflado mentiria justamente aí; contagem é `COUNT(DISTINCT transaction_id)`. `ON DELETE SET NULL` — apagar modelo nunca desfaz rateio nem mexe em DRE. `WeightRowsEditor` **extraído** do diálogo de lote e reusado pelo editor de modelos. Nova rota `/configuracoes/modelos-de-rateio`. Verificado: migration 19/19 com ROLLBACK, aritmética 19/19 incluindo **2.500 aplicações sobre 500 valores reais fechando o centavo exato** e o ciclo rateio→modelo→rateio devolvendo as mesmas partes nos 500 |
| 10.3 | As leituras passam a respeitar o rateio. Eram **nove**, não sete, e de duas naturezas. **Analíticas** (DRE, drill-down da DRE, fluxo mensal, drill-down do balanço, drill-down do dashboard, realizado do Orçado × Realizado, `collectActuals`) trocam `transactions` por `transaction_lines`. **Operacionais** (`/transacoes`, fila de revisão) **não** podem ler a view — listam um lançamento por linha e a view as multiplicaria; nelas o filtro vira `dimensionExistsFilter`, um EXISTS sobre a view. Isso conserta dois defeitos que a coluna direta criaria: filtrar "Comercial" **esconderia** o lançamento rateado para Comercial (coluna do pai é nula com rateio), e "Sem centro de custo" pegaria **todo** rateado, inclusive os 100% classificados. A cobertura de dimensão do orçamento também passou pela view, senão passaria a acusar como "sem CC" justamente quem rateou. Contagem virou `COUNT(DISTINCT transaction_id)` — o campo promete lançamentos. UI: linha rateada não oferece edição direta de dimensão (o banco recusaria) e sai da seleção em lote; no drill-down a chave do React e a seleção passam a ser da parte. Verificado: **297 células da DRE idênticas** entre a query velha e a nova, e com rateio 600/400 o total da categoria não muda. Custo medido: DRE 0%, filtro +8% |
| 10.2 | Schema do rateio. **Mudança de modelo:** o CLAUDE.md registrava rateio "independente por dimensão", com uma view cruzando as divisões — ao explicar o desenho para decidir o schema, dois defeitos apareceram: cruzar 60/40 de centro de custo com 70/30 de contato **inventa** a célula "Admin + Cliente B", que ninguém afirmou, e a multiplicação das proporções reintroduz fração de centavo mesmo com cada dimensão fechando exata. Virou **sub-lançamento**: cada parte tem valor próprio e carrega as quatro dimensões. Soma exata é regra do banco, num `CONSTRAINT TRIGGER` **deferido até o commit** — `CHECK` enxerga uma linha por vez e a soma é propriedade do conjunto; deferido, dá para inserir as três partes de 333 uma a uma. O mesmo gatilho cobre apagar parte, editar parte e editar o valor do pai. Com rateio as dimensões do pai ficam **vazias**, e o gatilho recusa o contrário: preenchidas, toda leitura ainda não migrada atribuiria o valor **integral** a uma das partes. Validado antes de aplicar rodando a migration numa transação com ROLLBACK (15/15) e conferido depois contra o banco (22/22). Decisão 16 em SCHEMA_DECISIONS |
| 10.1 | Contato vira a 4ª dimensão da classificação. **Backend:** lista de contatos no system prompt do Haiku com nome fantasia, documento e papel — o extrato traz o fantasia muito mais que a razão social; teto de 400 com o corte declarado ao modelo. Piso de confiança de 70 **só** no contato, a única dimensão que casa contra a descrição do extrato. **Papel desempata, não veta** — a primeira versão mandava recusar papel divergente, o Haiku ignorou e com razão (estorno e devolução a cliente são saídas). Dois defeitos que tornavam o resto inerte: `catConf === 0` **descartava o resultado inteiro**, jogando fora contato de 95%, e o `set` fixo do job **apagava com null** toda dimensão não reconhecida na passada — inclusive classificação manual, porque "Categorizar agora" reprocessa. **Telas:** coluna, filtro e ordenação em `/transacoes`; quinto campo no batch; filtro + coluna em `/transacoes/revisao` (a coluna entra porque o expert agora sugere contato); alvo de contato nas regras; drill-down recebe `contacts` só para o batch — a coluna exigiria mudar as 5 queries de leitura. Verificado: 7/7 casos de classificação contra o banco com Haiku real, `next build` de 24 rotas |
| 10.0 | Contatos viram cadastro. `contacts` existia desde a Fase 1 com FK em 5 tabelas e **nunca teve uma linha escrita** fora do orçamento — a sessão fechou a lacuna, não criou a dimensão. Migration 0025: `is_active`, `code`, `is_customer`/`is_supplier` (papel duplo — o mesmo CNPJ é cliente e fornecedor com frequência), **policy de DELETE que faltava** desde a 0002, e `ON DELETE SET NULL` nas duas FKs que ainda eram `no action`. `DimensionManager` **estendido** com `extraFields`/`roleFields` em vez de um segundo gerenciador. Import de CSV próprio (o `previewFlatImport` já é um `withCnpj ? … : …` em cada consulta; um terceiro ramo prejudicaria as duas dimensões existentes). **Conserto do `'__null__'::uuid`**: "Sem centro de custo" lançava erro de sintaxe no Postgres — agora vira `IS NULL`, e combinado com valores concretos vira disjunção. Verificado sobre 10.329 lançamentos reais |
| **Orçado dentro da DRE (concluído)** | |
| 9.8 | Drill-down do orçado com edição. `components/budget/budget-drilldown-dialog.tsx` extraído da `comparacao-tab`, com botão de edição por ocorrência; `series-dialog` e `scope-confirm-dialog` **movidos** de `app/(authenticated)/orcamento/` para `components/budget/` — importar de dentro da pasta de outra rota acoplaria as duas telas. `getBudgetSeries(seriesId)` carrega uma linha só. Edição é opcional no componente (sem a prop `edit`, é somente leitura); versão arquivada mostra o motivo em vez de botão morto. Verificado: **282 células conferidas somando as 470 ocorrências que as compõem**, nenhuma divergente |
| 9.7 | Orçado lado a lado. `lib/budget-read.ts` (`fetchBudgetRows`) extraída de `getBudgetVsActual` — não por economia de linhas, mas porque a conciliação da 9.2 só vale se as duas telas lerem pela MESMA query. `getBudgetForPeriod` roda uma query em vez de cinco. Botão Orçamento + seletor de versão; união realizado ∪ orçado (categoria orçada e não realizada aparece); um caminho de código só para os dois estados. Fidelidade medida rodando a query antiga (via `git show`) contra a nova: 282 células idênticas |
| 9.6 | Terceira coluna por mês + análise vertical. `verticalShare` em `lib/dre-calc.ts`, `tone="muted"` no `Num`, cabeçalho de duas linhas. Achado nos dados reais: um EBITDA **negativo** de −11,6% aparecia como "11,6%" — numa linha de conta a AV% é consumo (magnitude), num subtotal é margem (com sinal). Daí o parâmetro `signed` |
| **Fase 9 — Orçamento (concluída)** | |
| 9.5 | Aceleradores B. `lib/budget-import.ts` puro: `parseBudgetCsv` recebe o texto e os mapas de busca já carregados; `buildRecurrenceCandidates` e `recurrenceToDraft` convertem a detecção do `/fluxo`. **Planilha em grade de 12 meses** (categorias nas linhas, meses nas colunas) porque é o formato que já existe no mundo — uma linha por ocorrência explodiria 12× o que é um lançamento só. `categoria` casa por código **ou** nome, com homônimo recusado pedindo o código. Linha inválida não derruba o arquivo: aparece na prévia com o motivo e é a única de fora. **Mensalização das recorrências:** a detecção trabalha em dias (7 a 40) e o orçamento em meses — semanal de R$ 100 vira R$ 400/mês, não R$ 100. Categoria é obrigatória porque a detecção agrupa por descrição e não conhece plano de contas. `applyCopyToBudget` virou `applyDraftsToBudget(source)` e a substituição passou a apagar só o que veio da **mesma origem**. `normalizeAmount` movido de `parsers/excel-csv.ts` para `format.ts` como `parseAmount` |
| 9.4 | Aceleradores A. `lib/budget-copy.ts` concentra o miolo fora de `'use server'` (mesmo motivo da 9.3): `buildCopyDrafts` puro, `collectActuals`/`countCopiedSeries` recebendo o executor, `applyCopyToBudget` e `applyDuplicateVersion` recebendo o `tx`. Copiar do realizado tem dois eixos separados de propósito — **formato** (mês a mês preservando sazonalidade × média mensal) e **detalhamento** (categoria × categoria+dimensões) — em vez de um "granularidade" ambíguo. Mapeamento por número do mês (jan de origem → jan do exercício), daí o teto de 12 meses: com 13, dois janeiros disputariam o mesmo alvo. Direção entra na chave de agrupamento — compensar entrada com saída produziria mês de sinal trocado, e série tem uma direção só. Valores iguais viram `fixo` em vez de `sazonal` com N campos repetidos. Prévia+commit, e a gravação recalcula do zero. Duplicação num CTE único com `mapped AS MATERIALIZED` (sem isso `gen_random_uuid()` seria reavaliado na segunda referência e as ocorrências apontariam para o nada); `make_interval(years => delta)` desloca e já apara 29/02; o prazo de caixa é preservado em DIAS, não deslocado por ano |
| 9.3 | Três escopos de edição e exclusão. `lib/budget-scope.ts` concentra a decisão (`planSeriesUpdate`, pura) e a execução (`applySeriesUpdate` / `applySeriesDelete`, recebem o `tx`) — fora de `'use server'` para serem exercitáveis direto contra o banco. Confirmação two-phase: a própria action devolve `{ needsConfirm: preview }` listando os **meses** afetados, e o checkbox de sobrescrita nasce desmarcado. Mudança estrutural promove o escopo para 'todas' sozinha; 'daqui' a partir da primeira ocorrência vira 'todas'. Bug encontrado ao desenhar o teste: em escopo parcial os valores gravados vinham da regra antiga — separado em `writeDrafts` (o que o usuário pediu) vs `ruleDrafts` (baseline do `adjusted_fields`) |
| 9.2 | `getBudgetVsActual` (união por `categoryId:month`, filtros simétricos nos dois lados, 5 queries em paralelo) + `getBudgetDrillDown` + parâmetro `regime` em `getDreDrillDown`. Aba `comparacao-tab.tsx`: matriz 12 meses Tipo→Pai→Filho, toggle Competência/Caixa, seletor de modo de célula, colunas Orçado ano / Realizado YTD / Projeção ano / Var. proj., corte "Fechado até" recalculando a projeção sem refetch, drill-down duplo (orçado → ocorrências, realizado → `DrillDownDialog`). Três avisos de honestidade: realizado sem categoria, cobertura de dimensão <90%, cauda de caixa fora do exercício. Extrações movidas: `lib/dre-layout.ts` (`LAYOUT`, `buildBlocks` genérico), `financial/num-cell.tsx`, `transacoes-shared/dim-filter.tsx` (com `/dre` e `/fluxo` migrados no mesmo commit) |
| 9.1 | `src/server/budget.ts` com 13 actions (versões, séries, ocorrências) + `getContactOptions` em `dimensions.ts`. Rota `/orcamento` com abas Planejamento / Orçado×Realizado (placeholder) / Versões. `series-dialog.tsx`: 4 modos de valor com **preview ao vivo** das ocorrências via `expandSeries`, direção deduzida do tipo da categoria, aviso de cauda de caixa em âmbar. Tabela de séries no DATA_TABLE_PATTERN com expansão sob demanda das ocorrências e edição inline de valor que popula `adjusted_fields` (com auto-cura). `updateBudgetSeries` regenera tudo — limitação temporária até a 9.3. Antecipado `src/lib/format.ts` da 9.2 para não duplicar `monthLabel` |
| 9.0 | Migration 0024 (3 tabelas + 12 policies + 3 triggers `updated_at` — corrige a lacuna das 0022/0023), schema Drizzle `budget-versions`/`budget-series`/`budget-entries`, `lib/budget-types.ts` (constantes + Zod), `lib/budget-recurrence.ts` (`expandSeries` pura: fixo/reajuste/sazonal/parcelado, clamp de dia, cauda de caixa, validação de exercício — 20/20 casos verificados). Extrações movidas, não duplicadas: `lib/dre-calc.ts` (`computeSubtotals`, `generateMonthRange`), `lib/sql-dimensions.ts` (`dimensionFilters`, SQL conferido idêntico ao anterior), `lib/auth-context.ts`. `/dre` e `/fluxo` migrados no mesmo commit |
| **Hardening intercalado** | |
| UX /configuracoes/regras | Seleção em lote na listagem de regras (pedido de Julio, 25/ago): caixa por linha, selecionar todas **da página** e apagar selecionadas com confirmação — usando o `deleteRules` que já existia (teto de 500, recusa descritiva). Trocar página ou filtro descarta a seleção: o lote age só sobre o que está visível. Apagar uma regra pelo ícone da linha também a tira da seleção, senão o contador mentiria |
| Fix connect Pluggy (`602a6cd`) | Conectar conta dava 500 em produção. Erro real via `vercel logs`: `HTTPError 400` da API Pluggy (`clientId must be a UUID`) — credencial com caractere invisível (newline/BOM/zero-width) na Vercel. Reproduzido 1:1 contra `api.pluggy.ai/auth`. Fix: `sanitizeSecret()` (code points) em `getPluggyClient()`, último consumidor de credencial sem sanitização. Mesma classe do incidente Anthropic |
| Layer 0 categorização (`d587644`+`d72ec37`+`35400e6`) | Match determinístico do CSV antes do LLM. Parser detecta colunas autoritativas (`Categoria/Natureza Pai/Filho`, `Conta Contábil`, `Plano de Contas`, `Tipo Natureza`) por regex no header normalizado. `findCategoryByCsvMapping` em `categorizer.ts` faz lookup normalizado (sem acento, colapsa dash/barra/parênteses em espaço) com desempate cumulativo nome→tipo→pai. `TIPO_ALIASES` mapeia humano→código (`Receita`→`receita_operacional`, `CMV`/`CPV`→`cpv`, etc). `approveAndInsert` pré-classifica no INSERT, IDs casados não entram no evento Inngest. CSVs de ERP com plano alinhado importam zero-Haiku. Decisão 12 em SCHEMA_DECISIONS |
| Hardening categorização (`b040a23`+`37026ef`+`cec830a`+`2bd4cf1`) | 4 fixes encadeados: catch loud em `approveAndInsert` com flag `categorizationDispatched`, chunking interno do job em `step.run`s de 50 (sobrevive maxDuration=300), chunking de evento `batch-inserted` em 3000 IDs/event (limite Inngest 256KB) via novo `sendCategorizationEvents` em `lib/inngest.ts`, sanitização de BOM/zero-width nas envs Anthropic+Inngest no startup. Causa raiz do `TypeError: ByteString`: BOM em `ANTHROPIC_API_KEY` na Vercel — fallback heurístico silencioso do parser mascarou |
| UX /transacoes (`000ebc3`+`8948106`+`37b5c30`) | Seletor `?pageSize=100/500/1000` no rodapé, persistido em `localStorage` via `FILTER_KEYS`. Helper compartilhado em `lib/transactions-page-size.ts` (fora de `'use server'`). Delete em lote sobe de 500 → 1000 |
| UX upload review + hints (`895dd83`) | Banner "Marcar todas como Entrada/Saída" pra CSVs sem direção explícita (`setAllPendingDirection`). `__categoryHints` em `rawData` propagado pra `metadata.categoryHints`, injetado no prompt do Haiku como sinal forte |
| Parser CSV redesenho (`46b43cc`) | Substitui LLM-por-linha (65 chamadas Haiku) por `csv-parse` determinístico + LLM **uma vez** só pra mapping de colunas. Fallback heurístico por nome de coluna em PT-BR. Funções determinísticas: `normalizeDate` (DD/MM/YYYY, "02 jan.", serial Excel), `normalizeAmount` (BR vs US, R$, sinal por parênteses). Resultado: 1.3s vs 3-5min, 2k tokens vs 70k, sem warnings de ByteString |
| Upload pipeline (`178c0f8`) | Chunking do parser Haiku (120 linhas/call) + catch loud em `documents.ts` (apaga doc e devolve erro) + watchdog cron `*/10 * * * *` (marca pending>15min e processing>30min como failed) + `maxDuration=300` na rota `/api/inngest`. Diagnóstico: doc CSV 7k linhas travado por dessincronia do app Inngest Cloud — resolvido via resync manual + 3 defeitos de código que mantinham o problema invisível |
| **Fase 8 — Adquirentes (em andamento)** | |
| 8.1 | `stone-client.ts` (OAuth2 client_credentials, token cache, `fetchSales` paginado) + `StoneProvider` implementado + job `sync-acquirer-item` (ensure-data-source, insert em transactions, trigger categorização) + cron `sync-all-acquirer-items` |
| 8.0 | Schema `acquirer_connections` + migration 0023 + `acquirer-provider.ts` (stubs Stone/Cielo/Rede/PagBank) + server actions CRUD + aba Adquirentes em `/contas` |
| **Fase 7 — SEFAZ / NF-e (concluída)** | |
| 7.4 | Painel `/nfe` com cards AR/AP, tabela DATA_TABLE_PATTERN, sidebar badge pendentes, categorização camada 0.5 com `NfContext` |
| 7.3 | Job `reconcile-invoices` (score pg_trgm+valor+data, thresholds 0.85/0.50), server actions `listInvoices`/`getInvoiceStats`/`manualReconcile` |
| 7.2 | `sefaz-provider.ts` (AbstractSefazProvider + FocusNFeProvider), jobs `sync-sefaz-item` e `sync-all-sefaz-items`, webhook SEFAZ |
| 7.1 | Schema `sefaz_connections` e `invoices`, migration 0022, 6 server actions CRUD SEFAZ, tela `/configuracoes/sefaz` |
| **Fase 6 — Dashboard e Balanço (concluída)** | |
| date/effective_date | Separação competência vs caixa em todo o pipeline; `COALESCE(effective_date, date)` em 6 queries de FC; migration 0021 |
| Alertas dashboard | `AlertsSection` com 8 condições de risco, dismiss por mês em localStorage |
| Seletor de mês | `resolveMonthRange()`, `?month=YYYY-MM` na URL, Top 5 por categoria-filho, fix ORDER BY numérico no PostgreSQL |
| Popovers indicadores | `HelpCircle` + `Popover` com fórmula e interpretação em cada indicador financeiro |
| Indicadores financeiros | Liquidez Seca, Endividamento Geral, ROE anualizado, Ciclo Financeiro (null/fase futura) |
| Subtotais drill-down | Tira de subtotais por grupo e natureza pai no `DrillDownDialog` compartilhado |
| OPEX/CAPEX | Campo `opex_capex` em `categories`, migration 0020, seções separadas em `/fluxo` |
| Tabela fluxo mensal | `getFluxoMensalData`, tabela estilo DRE em `/fluxo` com drill-down e persistência |
| Drill-down /balanco | `getBalancoDrillDown` (filtra por document_id), `DrillDownDialog` extraído para `transacoes-shared/` |
| Regras /configuracoes/regras | `categorization-rules.ts` (5 server actions), `RulesManager`, `RuleEditDialog` |
| Fix 3 bugs motor de regras | `accountId` ausente no SELECT do job, formato antigo de conditions no review, `accountId` ausente no review SELECT |
| Drill-down DRE | Extração `transacoes-shared/` (ColHeader, filtros, CellCombobox, BatchClassifyDialog), DrillDownDialog completo |
| Regras description+accountId | Escopo composto, `applyRules` reescrita, migration 0019 reset, `upsertRule` unificado |
| Categorizador com conta | `AccountContext`, `buildAccountContextBlock`, connectionLabel/connectionBadge via data_sources |
| 6.0 BP imports | `balance-sheet.ts` (getBpData, getAvailableBpDates), `bp-types.ts`, campos `report_type`/`reference_date` em documents |
| Correções pré-Fase 6 | Janela expert arrastável via createPortal, títulos de aba, ChangeTypeDialog, expand/collapse categorias |
| **Fase 5 — DRE (concluída)** | |
| 5.F Fluxo projetado | `getFluxoData()`, projeção 90d, detecção de recorrências via CTE SQL, BarChart 4 séries |
| 5.E Expert chat | `expert.ts` (3 server actions), `expert-chat.tsx` com histórico, system prompt com KPIs do mês |
| 5.D Indicadores | `getFinancialIndicators()`: Margem EBITDA, Liquidez Corrente, Cobertura Serviço Dívida |
| 5.B Dashboard | `getDashboardKPIs()`, `getCashFlowChart()`, 4 KPI cards + gráfico semanal Recharts |
| Fixes pós-5.A | `<Toaster />` no layout, drill-down de Total, sentinels `__null__` e `__classified__` |
| 5.A DRE | Tabela 12 meses hierárquica, filtros por dimensão via `useTransition`, sticky header |
| 5.0 | `dre-types.ts` + `dre.ts` (getDreData, getDreDrillDown) |
| DATA_TABLE_PATTERN | `docs/DATA_TABLE_PATTERN.md` criado; redesign /transacoes e /upload/review para viewport-fill |
| Persistência+fixes | localStorage em /dre e /balanco, fix `generateMonthRange` UTC-3, redesign /balanco multi-coluna, isolamento bp/dre no categorizer |
| UX categorias+fixes | Criação inline de categorias, leaf node para BP Pai, ordenação numérica nos dropdowns |
| **Fase 4 — Pluggy (concluída)** | |
| UX Pluggy sync+edição | `awaitingFirstSync`, `EditConnectionDialog` (logo/nome/badge), customLogoUrl em `/contas` |
| UX tabelas diversas | Logo+badge em /transacoes, toggle autoCategorize, PAGE_SIZE 500 em /contas, botão "Categorizar agora" |
| Pós-4 UX polish | ExpertTrigger na sidebar via createPortal, filtros completos em /revisao, fix `lastTransactionFetchedAt` |
| 4.F hint IA | pluggyCategory no metadata Pluggy injetado no prompt Haiku |
| 4.E contas UX | Número de conta, filtros extrato pendente, sync com data de corte (date picker) |
| 4.D Reconciliação Pluggy | `reconcile-pluggy-transactions.ts` com pg_trgm similarity, lotes de 50 |
| 4.C Webhooks+cron | `/api/webhooks/pluggy`, `sync-all-pluggy-items` (cron `0 6 * * *`) |
| 4.B Job sync | `sync-pluggy-item.ts` (paginação cursor, lotes 100, dedup por externalId) |
| 4.A Widget Connect | `react-pluggy-connect`, `registerPluggyItem`, `getOrgConnections`, `/contas` refatorado |
| 4.0 Scaffolding | pluggy-sdk, `data_sources.externalItemId`, migration 0013 |
| **Fase 3 — Categorização + Dimensões (concluída)** | |
| 3F drag-and-drop | `@dnd-kit/core`, `moveCategory`, filtros multi-select no plano de contas |
| Fixes pós-3F | Label "Transitórios", deleteCategory com FK violations, fix ESLint build Vercel |
| 3D import CSV | csv-parser, 4 templates, 8 server actions preview+commit, `CsvImportDialog` |
| Split investimento | Migration 0011: `emprestimos_amortizacoes` + `investimentos_retiradas`, 15 tipos no total |
| Reset categorias | Migration 0012: wipe total + reseed via `seed_categories_for_org(uuid)` |
| 3E hierarquia | 15 tipos (10 DRE + 5 BP), migration 0009, Tipo→Pai→Filho |
| 3C classificação | Tabela /transacoes com CellCombobox, filtros multi-select, `upsertRule` |
| Melhorias /transacoes | Delete de lançamentos, fix label filtro por importação |
| 3B motor IA | Categorizer 4 camadas (regra→recorrência→stub→Haiku), job `categorize-transactions` |
| 3A gestão | `CategoryManager`, `DimensionManager`, server actions CRUD para 4 dimensões |
| Parser LLM | `excel-csv.ts` migrado para Haiku — elimina todas as heurísticas de detecção de colunas |
| 3.0 schema | `cost_centers`, `business_units`, `legal_entities` + FKs em transactions e categorization_rules |
| **Fase 2 — Pipeline Upload (concluída)** | |
| 2.5+2.6 | Parser PDF via Claude Haiku document API, totalizador financeiro na revisão |
| 2.4 | Tela `/upload/[id]/review`, edição inline, confirmação e import, lock pós-import |
| 2.1–2.3 | Página /upload, Inngest setup, `transactions_staging`, parser Excel/CSV |
| Delete uploads | `deleteDocument` com Storage cleanup e cascade staging |
| **Fases 0–1 (concluídas)** | |
| 1.8 RLS | Isolamento 18/18 tabelas, fix recursão infinita na policy SELECT de memberships |
| 1.7 Onboarding | `/onboarding`, org+membership atômico via `db.transaction()`, AppShell/Sidebar |
| 1.1–1.6 | Schema 18 tabelas, Drizzle ORM, extensões pg_trgm/pgcrypto/vector, seed 52 categorias DRE |
| 0.5 design | Design tokens HSL, 19 componentes, voz expert, padrões de estado, AppShell/Sidebar colapsável |
| 0 scaffolding | Next.js 14 + TypeScript + Tailwind + shadcn/ui, login, deploy Vercel |

---

## Infraestrutura de Produção (Vercel + Supabase)

### Região da Vercel — `gru1` (São Paulo), nunca a padrão

A **Function Region** do projeto tem de ser **São Paulo (`gru1`)**. O padrão da Vercel é
`iad1` (Washington), e o banco está em `sa-east-1` (São Paulo) — com a função nos EUA, **toda
consulta atravessa o Atlântico duas vezes**.

**Como conferir em 5 segundos:**
```
curl -s -D - -o /dev/null https://lure-expert.vercel.app/login | grep -i x-vercel-id
```
O formato é `X-Vercel-Id: <edge>::<função>::<id>`. Tem de sair `gru1::gru1`. Se sair
`gru1::iad1`, a requisição entra em São Paulo e é despachada para Washington para renderizar.

**Por que dói tanto:** toda página autenticada faz no mínimo **3 idas sequenciais** ao banco antes
de mostrar qualquer coisa — `auth.getUser()` (HTTPS ao Supabase), o membership (Postgres) e só
então os dados. De `iad1` cada ida custa ~110–125ms; três sequenciais são ~360ms de rede pura por
página, e fria o handshake TLS acrescenta mais 3 idas e voltas por conexão. De `gru1` para
`sa-east-1` é a mesma cidade, ~1–5ms.

**Medido na produção, antes e depois** (TTFB de `/login`, que quase não toca o banco):
`400–427ms morno / 850ms frio` → **`258–269ms morno / 457ms frio`**.

**Onde trocar:** Vercel → Settings → Functions → Function Region → São Paulo (`gru1`), e
**redeploy** (deployments existentes ficam na região antiga). Os jobs Inngest e os crons rodam na
mesma região da função, então ganham junto.

⚠️ **A escolha vive no painel, não no repositório.** Um projeto Vercel recriado do zero volta
silenciosamente para `iad1`. Versionar isso é um `vercel.json` com `{ "regions": ["gru1"] }` —
ainda não feito.

### DATABASE_URL — usar Transaction Pooler, nunca conexão direta

A variável `DATABASE_URL` no Vercel **deve** usar a URL do **Transaction Pooler** do Supabase:
```
postgresql://postgres.qwouuvgndiggoglfrmvr:[SENHA]@aws-1-sa-east-1.pooler.supabase.com:6543/postgres
```

**NÃO usar** a conexão direta:
```
postgresql://postgres:[SENHA]@db.qwouuvgndiggoglfrmvr.supabase.co:5432/postgres
```

O hostname `db.qwouuvgndiggoglfrmvr.supabase.co` falha com `ENOTFOUND` no ambiente serverless do Vercel (Node.js). O pooler (`aws-1-sa-east-1.pooler.supabase.com:6543`) é IPv4-compatível e funciona corretamente.

**Como obter a URL correta:** Supabase Dashboard → botão "Connect" (topo da página) → aba "Connection string" → "Transaction pooler".

**Após atualizar a variável no Vercel, é necessário fazer redeploy** — deployments existentes usam os valores da época em que foram criados.

**O reflexo de diagnóstico que a 4.A deixou:** "variável não configurada" em produção com a
variável VISÍVEL no painel → comparar a idade do deployment com a da variável
(`vercel ls` × `vercel env ls`). Em 25/ago o erro do convite era exatamente isso: chave criada
13 minutos antes, deployment no ar com 7 horas. `vercel redeploy <url do deployment>` resolve.

### Supabase Auth — e-mail e convites (configurado em 25/ago/2026)

⚠️ **Tudo nesta seção vive no PAINEL do Supabase, não no repositório** — um projeto recriado
perde isso em silêncio, e o fluxo de convite da Fase 4 morre sem aviso útil. O que está
configurado, e onde:

| Config | Valor | Onde |
|---|---|---|
| **SMTP próprio** | `smtp.resend.com:465`, usuário `resend`, senha = API key do Resend; sender no domínio verificado `lureconsultoria.com.br` | Auth → SMTP Settings |
| **Site URL** | `https://lure-expert.vercel.app` (sem barra final) | Auth → URL Configuration |
| **Redirect URLs** | inclui `https://lure-expert.vercel.app/**` | Auth → URL Configuration |
| **Template "Invite user"** | link = `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/convite/definir-senha` | Auth → Email Templates |
| **`SUPABASE_SERVICE_ROLE_KEY`** | no `.env.local` e na Vercel (Production, Sensitive) | Vercel → Env Variables |
| **`RESEND_API_KEY`** | a mesma API key do SMTP, agora também como env do app — o aviso de convite para usuário EXISTENTE sai pelo app (`lib/email.ts`), não pelo Supabase; remetente padrão `ti@lureconsultoria.com.br` (sobreponível por `EMAIL_REMETENTE`) | `.env.local` + Vercel → Env Variables |

**O template com `{{ .TokenHash }}` é pré-requisito, não estética:** o padrão do Supabase usa
`{{ .ConfirmationURL }}`, que devolve os tokens no FRAGMENTO da URL (`#access_token=...`) — e
fragmento nunca chega ao servidor, então `/auth/confirm` não teria como criar a sessão. Se um dia
os templates forem resetados, é o primeiro lugar a conferir quando "o link do convite cai no
login". Os demais templates (recuperação de senha etc.) seguem no padrão; quando a recuperação
de senha existir no app, migrá-los para o mesmo formato `token_hash` + `/auth/confirm`, que já
aceita todos os tipos.

**O e-mail do convite sempre aponta para a produção** (nasce do Site URL), mesmo disparado de um
app rodando localmente — comportamento desejado para o convidado.

**"O convite não chega" — o roteiro (15/out):** os e-mails do Supabase saem pelo SMTP do Resend, então
**todos** aparecem no `list-emails` do Resend com status. `delivered` → está na caixa (ou spam) do
destinatário; `delivery_delayed`/`bounced` → confira a digitação do endereço. Se não chegar mesmo,
**Copiar link** na linha do convite dispensa o e-mail.

---

## Decisões já tomadas que não revisitamos
- Produto: lure.expert / domínio lure.expert
- Agentes chamados: **expert**
- Cor primária: emerald-700
- Tipografia: Inter
- Voz do expert: especialista calmo, direto, sem firulas — definido em `docs/AI_VOICE.md`
- Layout: sidebar esquerda colapsável + expert flutuante canto inferior
  direito (drawer)
- Idioma: PT-BR only
- Moeda: BRL only
- Plano gratuito: não — só trial de 14 dias
- Open Finance via: **Pluggy** (travado em 2026-05-18 — cobertura BR, docs e suporte em PT)
- SEFAZ via: [provedor — definir antes da Fase 7 amplificadora]
- ~~Custo de IA: interno (Lure paga, embutido no pricing). Sem BYO API key.~~
  **REVOGADO na Fase 0 (23/ago/2026):** chave por organização, obrigatória.
  Ver princípio 14.
- Provedor de IA: Anthropic apenas. Multi-LLM diferido.
- Tipo C de mutações (autônomas): fora do escopo no MVP e MVP+1.
- Pricing final: decisão na Fase 10. Recomendação atual: tier por porte
  com uso justo implícito.
- Limites por plano: [definir antes da Fase 10]
