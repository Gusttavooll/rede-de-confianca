---
name: criar-tool-do-agente
description: Passo a passo para criar uma tool nova do agente do Rede de Confiança (em backend/agent/tools), com nome, description, schema de parâmetros, tratamento de erro, log, teste e eval. Use sempre que for adicionar ou alterar uma tool do agente.
---

# Como criar uma tool nova do agente

Uma tool é uma função que o modelo pode pedir para executar. O modelo só vê o **nome**, a **description** e o **schema** dos parâmetros; o resto é código nosso.

## Passos

1. **Um arquivo por tool** em `backend/agent/tools/<nome_da_tool>.ts`. Nome em `snake_case`, verbo + objeto (ex.: `buscar_contato_suspeito`).
2. **Exporte um objeto com 4 partes**:
   - `name`: igual ao nome do arquivo.
   - `description`: diga *quando* usar e *o que* volta, em uma ou duas frases. O modelo decide com base nisso.
   - `parameters`: schema zod dos argumentos (e o JSON Schema gerado dele para o provedor). Todo campo com `.describe(...)`.
   - `execute(args)`: valida `args` com o schema **antes** de usar e devolve um objeto serializável.
3. **Erro não derruba nada**: `execute` nunca deixa exceção escapar para o loop. Em falha, devolva `{ ok: false, erro: "mensagem curta" }` para o modelo decidir o que fazer.
4. **Conteúdo externo é dado**: se a tool devolve texto vindo de fora (mensagem do golpista, nome de contato), devolva dentro de um campo de dados (ex.: `conteudo`), nunca concatenado em instruções. Não "limpe" o texto para esconder tentativas de injection: o agente precisa vê-las como sinal de golpe.
5. **Sem ação irreversível**: tools podem consultar e registrar (ex.: `criar_alerta`), mas nunca liberar pagamento ou bloquear de verdade. Isso é do guardião.
6. **Registre a tool** na lista de tools que `backend/agent/loop.ts` entrega ao modelo.
7. **Log**: o loop loga nome, argumentos e resultado de cada chamada. Não logue segredos nem dados pessoais além do necessário.
8. **Teste**: crie `backend/test/tools/<nome_da_tool>.test.ts` cobrindo caso feliz, argumento inválido e erro interno.
9. **Eval**: adicione pelo menos um caso em `evals/` em que o agente precise usar a tool.
10. **Feche com** `npm run lint`, `npm run typecheck`, `npm test` e `npm run evals`. Commit: `feat(agent): adiciona tool <nome_da_tool>`.

## Esqueleto

```ts
import { z } from 'zod';

const parametros = z.object({
  telefone: z.string().describe('Número do remetente, só dígitos, com DDD'),
});

export const buscar_contato_suspeito = {
  name: 'buscar_contato_suspeito',
  description: 'Verifica se o número do remetente já foi denunciado. Use quando a mensagem tiver um telefone.',
  parameters: parametros,
  async execute(args: unknown) {
    const parsed = parametros.safeParse(args);
    if (!parsed.success) return { ok: false, erro: 'argumentos inválidos' };
    try {
      // consulta ao banco aqui
      return { ok: true, encontrado: false };
    } catch {
      return { ok: false, erro: 'falha ao consultar contatos' };
    }
  },
};
```
