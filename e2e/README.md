# Testes e2e

Testes de ponta a ponta com o Playwright, num navegador com tamanho de celular. Cada teste cita no nome os IDs dos critérios de aceite que valida (ver [`specs/`](../specs/)).

```bash
npx playwright install chromium   # só na primeira vez
npm run e2e
```

- O Playwright sobe a API (`npm run dev:backend`) e as telas (`npm run dev:frontend`) sozinho. As portas 3000 e 5173 precisam estar livres.
- A API roda com a **análise provisória** (palavras-chave), sem chamar o LLM: o teste é rápido, de graça e previsível. O agente com LLM é testado pelas evals (`npm run evals`).
- Usa o banco do `DATABASE_URL` do `.env` (o de desenvolvimento) e cria contas novas a cada execução, com e-mails `@exemplo.com`.

| Arquivo | O que cobre |
| --- | --- |
| `fluxo-central.spec.ts` | Maria cria a conta, escolhe Ana, envia um golpe, vê risco alto; Ana bloqueia; Maria vê a decisão. E o aviso quando o e-mail não é de um guardião. |
