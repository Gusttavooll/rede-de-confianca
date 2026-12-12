# ADR 0002 — Acesso ao banco: Drizzle ORM, migrations em SQL e testes com PGlite

- **Status**: aceito
- **Data**: 12/12/2026

## Contexto

O backend guarda os dados no PostgreSQL do Neon (ADR 0001). Precisávamos decidir:

1. Como escrever as consultas sem perder a checagem de tipos do TypeScript.
2. Como criar e evoluir as tabelas de forma versionada (o banco local e o do deploy precisam ser iguais).
3. Como testar as regras do banco no CI **sem** depender do Neon nem de segredo.

## Decisão

| Necessidade | Escolha |
| --- | --- |
| Consultas e schema | **Drizzle ORM** (`drizzle-orm`), com o schema escrito em TypeScript em `backend/src/db/schema/` |
| Driver em produção | **node-postgres** (`pg`), com pool de conexões, usando o `DATABASE_URL` |
| Migrations | **drizzle-kit** gera arquivos **SQL legíveis** em `backend/drizzle/`; `npm run db:migrate` aplica os pendentes |
| Testes do banco | **PGlite** (`@electric-sql/pglite`): PostgreSQL que roda em memória dentro do Node; cada teste aplica as mesmas migrations em um banco novo |

## Por quê

- **Tipos de ponta a ponta**: o schema em TypeScript gera os tipos das linhas. Um nome de coluna errado vira erro no type check, não em produção.
- **SQL visível**: diferente de ORMs que escondem o SQL, a migration gerada é um `.sql` que dá para ler, revisar no PR e explicar.
- **Regras no banco, não só no código**: `unique`, `check`, `enum` e chaves estrangeiras fazem o próprio PostgreSQL recusar dados inválidos (ex.: segundo guardião para o mesmo protegido, nível de risco inventado). Os testes provam isso.
- **CI sem segredo e sem custo**: o PGlite roda no próprio processo de teste. Não precisa de container, de Neon nem de `DATABASE_URL` no GitHub.

## Consequências

- (+) Mudança de tabela = editar o schema + `npm run db:generate` + PR com o `.sql` gerado + `npm run db:migrate`.
- (+) Os testes do banco rodam em ~20 s, localmente e no CI, de forma idêntica.
- (−) O PGlite não é o mesmo binário do Neon (versões do PostgreSQL podem diferir). Para tabelas, constraints e consultas comuns não há diferença prática; recursos muito específicos de versão devem ser testados também no Neon.
- (−) Por enquanto existe **um único banco** no Neon (desenvolvimento e produção juntos). Antes do deploy, criar uma *branch* do Neon para desenvolvimento, para não misturar dados de teste com os da demo.

## Alternativas consideradas

- **Prisma**: popular, mas gera um cliente próprio, tem schema em linguagem própria (`.prisma`) e mais peças para entender em 7 dias.
- **SQL puro com `pg`**: máximo controle, mas sem tipos nas linhas e com migrations feitas à mão.
- **Postgres em container no CI**: mais fiel ao Neon, mas os testes locais exigiriam Docker no Windows.
