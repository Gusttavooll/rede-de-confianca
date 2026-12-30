# Testes e2e

Testes de ponta a ponta com o Playwright, num navegador com tamanho de celular. Cada teste cita no nome os IDs dos critérios de aceite que valida (ver [`specs/`](../specs/)).

```bash
npx playwright install chromium   # só na primeira vez
npm run e2e
```

- O Playwright sobe a API (`npm run dev:backend`) e as telas (`npm run dev:frontend`) sozinho. As portas 3000 e 5173 precisam estar livres.
- A API roda com a **análise provisória** (palavras-chave), sem chamar o LLM: o teste é rápido, de graça e previsível. O agente com LLM é testado pelas evals (`npm run evals`).
- Os testes **gravam** contas, alertas e decisões, então o banco é escolhido de propósito: `E2E_DATABASE_URL` no `.env`, apontando para um banco de testes ou de desenvolvimento, **nunca o de produção**. Sem ela, os testes nem começam. Cada execução cria contas novas, com e-mails `@exemplo.com`.
- **Banco novo, ainda sem tabelas?** Aplique as migrations nele antes, apontando `DATABASE_URL` para o banco de testes só nesse comando:
  - PowerShell: `$env:DATABASE_URL = "<endereço do banco de testes>"; npm run db:migrate; Remove-Item Env:DATABASE_URL`
  - bash: `DATABASE_URL="<endereço do banco de testes>" npm run db:migrate`
- No CI, o job `e2e` roda estes testes em todo PR com um **PostgreSQL temporário**, criado vazio e apagado no fim.

| Arquivo | O que cobre |
| --- | --- |
| `fluxo-central.spec.ts` | Maria cria a conta, escolhe Ana, envia um golpe, vê risco alto; Ana bloqueia; Maria vê a decisão. E o aviso quando o e-mail não é de um guardião. |
