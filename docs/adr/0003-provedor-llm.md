# ADR 0003 — Provedor de LLM: Google Gemini (via AI SDK)

- **Status**: aceito
- **Data**: 13/12/2026
- **Substitui**: a seção "Provedor de LLM (pendente)" do ADR 0001

## Contexto

O agente classifica mensagens suspeitas usando tools próprias e devolve a classificação em structured output (ver `backend/agent/classificacao.ts`). Critérios do ADR 0001: tool use, structured output, custo baixo para uma semana de desenvolvimento mais as evals no CI, e camada gratuita. Uma pessoa idosa espera a resposta na tela, então a **latência** também importa.

## Decisão

- **Provedor**: Google Gemini, pela API do Google AI Studio (plano gratuito).
- **Modelo**: `gemini-3.5-flash-lite`, configurado em `LLM_MODEL`.
- **Biblioteca**: AI SDK (`ai` + `@ai-sdk/google`), usada **um passo por vez**: o loop continua escrito por nós em `backend/agent/loop.ts` (as tools não têm `execute` na biblioteca; quem executa e loga é o nosso loop).

## Por quê

- O plano gratuito do Gemini cobre desenvolvimento, evals e demo sem cartão de crédito.
- Tool calling e structured output (JSON validado por schema) funcionam juntos na mesma chamada.
- **Modelo escolhido por medição**, em 13/12, com a mesma pergunta:

  | Modelo | Tempo de resposta |
  | --- | --- |
  | `gemini-3.5-flash` | 33 a 60 s (servidor congestionado) |
  | `gemini-3.6-flash` | 23 s |
  | `gemini-3.5-flash-lite` | 1,5 s |
  | `gemini-3.1-flash-lite` | 1,0 s |

  Com `gemini-3.5-flash-lite`, uma análise completa (2 chamadas ao modelo e 3 tools) leva cerca de 2 s, e as evals (6 casos na época, hoje 7) passaram em 3 rodadas seguidas.
- Fixamos uma versão com nome (`gemini-3.5-flash-lite`) em vez de um apelido como `gemini-flash-latest`, que troca de modelo sozinho e mudaria o resultado das evals sem nenhum commit.
- O AI SDK fala com vários provedores do mesmo jeito, então trocar de provedor não exige reescrever o loop.

## Como trocar de provedor ou de modelo

1. Instalar o pacote do provedor no AI SDK (ex.: `@ai-sdk/anthropic`) e adicionar um `case` em `backend/agent/modelo.ts`.
2. Mudar `LLM_PROVIDER`, `LLM_MODEL` e `LLM_API_KEY` no `.env` e nas variáveis do GitHub e do deploy.
3. Rodar `npm run evals`. Só trocar se todas passarem: cada modelo "pensa" diferente com o mesmo prompt.

## Consequências

- (+) Custo zero até a entrega; troca de modelo é configuração.
- (−) **Privacidade**: no plano gratuito, o Google pode usar o conteúdo enviado para melhorar os produtos dele. Por isso, em desenvolvimento, nas evals e na demo usamos **só mensagens de exemplo**. Antes de uso real com dados de pessoas, migrar para o plano pago (que não usa os dados para treino) ou para outro provedor.
- (−) O plano gratuito tem limite de pedidos por minuto. As evals rodam em sequência, com pausa de 3 s entre os casos (7 casos, cerca de 14 chamadas); se o provedor recusar por cota, esperam 60 s e tentam o caso de novo uma vez. Rodar as evals muitas vezes seguidas estoura o limite por minuto (aconteceu em 13/12).
- (−) O modelo pode ficar lento ou indisponível. A análise inteira tem limite de 45 s (todas as voltas do loop juntas); se a análise falhar, a API responde 503 orientando a não pagar e não grava nada (regra do produto).

- (−) **Cota compartilhada (limitação conhecida)**: a cota do plano gratuito é uma só para todas as famílias. O limite de 10 análises por minuto é por conta, e o cadastro é aberto; várias contas falsas juntas ainda conseguiriam esgotar a cota, e aí todas as análises respondem 503 até ela voltar. A defesa completa exige verificar a identidade no cadastro (e-mail confirmado), fora do prazo do MVP. Para uso real: plano pago, verificação de e-mail e limite global de gasto.

## Alternativas consideradas

- **`gemini-3.5-flash`** (o primeiro escolhido): mesma qualidade nas classificações de teste, mas latência de 30 s ou mais no plano gratuito na hora da medição.
- **Anthropic (Claude) ou OpenAI**: boa qualidade em tool use, mas sem camada gratuita equivalente para o CI rodar as evals a cada PR.
- **SDK oficial do Google (`@google/genai`) direto**: menos uma camada, mas prende o código ao Google; com o AI SDK a troca é um `case`.
