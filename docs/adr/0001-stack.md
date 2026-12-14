# ADR 0001 — Stack do projeto

- **Status**: aceito
- **Data**: 10/12/2026

## Contexto

Projeto final da Especialização em Desenvolvimento com IA, feito por uma pessoa só em 7 dias (entrega em 17/12/2026). O produto precisa de frontend, backend com API própria que chama o LLM, dados persistidos e um agente com tools próprias, tudo no ar com URL pública. O critério principal da escolha é **entregar no prazo com pouco atrito**: poucas linguagens, ferramentas conhecidas e hospedagem gratuita.

## Decisão

| Camada | Escolha |
| --- | --- |
| Linguagem | TypeScript em tudo (front, back, evals, e2e) |
| Repositório | Monorepo com npm workspaces (`frontend`, `backend`) |
| Frontend | React + Vite |
| Backend | Node.js + Express |
| Banco | PostgreSQL no **Neon** (plano gratuito) |
| Deploy | Vercel (frontend e API, ver atualização no fim) + Neon |
| Testes | Vitest (unidade/integração), Playwright (e2e, a configurar) |
| Qualidade | ESLint + typescript-eslint, `tsc --noEmit`, Husky, commitlint (Conventional Commits) |
| LLM | Provedor e modelo por variável de ambiente (`LLM_PROVIDER`, `LLM_MODEL`); Google Gemini, ver [ADR 0003](0003-provedor-llm.md) |

## Por quê

- **Uma linguagem só** reduz troca de contexto e permite compartilhar tipos (ex.: o schema da classificação) entre front, back e evals.
- **React + Vite**: setup rápido e o protótipo de telas já pensa em componentes.
- **Express**: mínimo e conhecido; o agente é o diferencial, não o framework web.
- **Neon** em vez de Supabase: só precisamos de Postgres. Neon entrega uma `DATABASE_URL` e mais nada. No plano gratuito ele só desliga o processamento quando ocioso e religa na primeira consulta, em segundos; o Supabase gratuito pausa o projeto inteiro após 7 dias sem uso, o que arriscaria a demo.
- **Vercel + Render**: deploy a partir do GitHub, gratuito, com variáveis de ambiente no painel (segredos fora do repositório).
- **Monorepo**: um único CI, um único `npm install`, Husky e ESLint configurados uma vez.

## Provedor de LLM

> Decidido em 13/12/2026 no [ADR 0003](0003-provedor-llm.md): Google Gemini via AI SDK.

O provedor ainda não foi escolhido. Para não travar o resto, o código do agente lê `LLM_PROVIDER`, `LLM_MODEL` e `LLM_API_KEY` do ambiente, e a escolha será registrada em um ADR próprio (o próximo número livre em `docs/adr/`) antes do dia do agente. Critérios: suporte a tool use e structured output, custo para ~1 semana de desenvolvimento + evals no CI, e camada gratuita.

## Consequências

- (+) Um desenvolvedor consegue manter tudo; mesmo tooling em todo o repo.
- (+) Trocar de provedor de LLM é mudar variável de ambiente e um adaptador.
- (−) Render no plano gratuito "dorme" após inatividade: a primeira requisição da demo pode levar ~1 min. Mitigação: abrir a URL antes da apresentação.
- (−) Express não valida entrada sozinho: precisamos validar com schema (zod) em toda rota.

## Alternativas consideradas

- **Next.js full-stack**: um deploy só, mas mistura front e back e aumenta o risco de a chave do LLM vazar para o cliente; a rubrica pede backend com API própria bem separado.
- **Python (FastAPI) no backend**: bom ecossistema de IA, mas duas linguagens em 7 dias é mais atrito.
- **Supabase**: Postgres + extras que não vamos usar; pausa no plano gratuito.

## Atualização (14/12/2026): API também na Vercel

Na hora do deploy, o Render passou a exigir cartão de crédito até para o plano gratuito. Para não depender de cartão, a API passou a rodar **também na Vercel**, como uma função (`api/index.js`) que usa o mesmo backend compilado. Fica um projeto só na Vercel: as telas e `/api/*` saem do mesmo endereço, sem CORS.

- O backend continua separado do frontend, com a sua própria pasta, testes e build. Só a hospedagem mudou.
- `backend/src/server.ts` (com `listen`) continua sendo o jeito de rodar no computador ou numa hospedagem com processo contínuo.
- (+) Sem cartão, um endereço só e um deploy só. A função não "dorme" como o Render grátis, embora a primeira chamada depois de um tempo parado leve alguns segundos.
- (−) Cada análise precisa terminar dentro do tempo máximo da função (`maxDuration`: 60 s). O agente já tem limite de voltas (`MAX_ITERACOES`).
- (−) Os limites de uso ficam na memória de cada instância da função. Para a demo isso basta; em escala, teriam de ir para um armazenamento compartilhado.- (−) As migrations **não** rodam no build da Vercel: o banco de produção (branch `producao` do Neon) foi criado só com a estrutura ("schema only"), já com todas as tabelas, mas sem o registro de migrations aplicadas. Quando houver uma migration nova, ela é aplicada à mão, com `DATABASE_URL` apontando para a produção, depois de conferida no banco de desenvolvimento.
