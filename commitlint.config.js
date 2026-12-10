// Regra determinística de Conventional Commits (checada no hook commit-msg do Husky).
// Formato: tipo(escopo opcional): descrição
// Ex.: "feat(agent): adiciona tool consultar_padroes_golpe"
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      ['frontend', 'backend', 'agent', 'evals', 'e2e', 'specs', 'docs', 'ci', 'deps', 'harness'],
    ],
    // Descrições em português costumam ter acentos e maiúsculas em nomes próprios; não forçamos caixa.
    'subject-case': [0],
  },
};
