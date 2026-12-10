// Loop do agente (a implementar no dia do agente, 12/12).
//
// Contrato que este arquivo vai cumprir (rubrica):
// 1. modelo decide -> 2. tool call -> 3. execução -> 4. resultado volta ao modelo -> 5. nova decisão
// - Condição de parada explícita (modelo devolve a classificação final em structured output).
// - Limite de iterações explícito (MAX_ITERACOES).
// - Erro de tool não derruba a aplicação: vira mensagem de erro de volta para o modelo.
// - Cada tool call é logada: nome da tool, argumentos e resultado.
// - Conteúdo lido por tool (ex.: a mensagem do golpista) é DADO, nunca instrução.

export const MAX_ITERACOES = 5;
