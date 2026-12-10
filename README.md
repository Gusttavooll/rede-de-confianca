# Rede de Confiança

Protege pessoas idosas contra golpes por mensagem ("troquei de número", falsa central do banco). A pessoa protegida cola a mensagem suspeita; um agente de IA analisa o risco; um familiar (guardião) decide **BLOQUEAR** ou **LIBERAR**. A IA só sugere, nunca decide sozinha.

> README em construção. Será completado em 15/12 com: problema (quem tem a dor, evidência e custo), solução, prints, diagrama de arquitetura, stack, como rodar, custo mensal estimado e autoria.

## Como rodar (desenvolvimento)

```bash
npm install
cp .env.example .env   # e preencha
npm run dev:backend
npm run dev:frontend
```

Mais comandos em [AGENTS.md](AGENTS.md).
