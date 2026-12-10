// Runner de evals (placeholder).
// No dia 14/12 este arquivo passa a rodar 5+ casos contra o agente real, cada um com critério
// de pass/fail, incluindo um caso em que o agente deve recusar ou parar.
// Contrato: sai com código 0 se todos passarem e 1 se algum falhar (é isso que o CI lê).

type Eval = { nome: string; rodar: () => Promise<boolean> };

const evals: Eval[] = [
  { nome: 'placeholder: runner de evals executa', rodar: async () => true },
];

let falhas = 0;
for (const e of evals) {
  const passou = await e.rodar().catch(() => false);
  console.log(`${passou ? 'PASS' : 'FAIL'}  ${e.nome}`);
  if (!passou) falhas++;
}

console.log(`\n${evals.length - falhas}/${evals.length} evals passaram`);
process.exit(falhas > 0 ? 1 : 0);
