// Testes de ponta a ponta (Playwright): sobem a API e as telas e usam o app como uma pessoa usaria.
// A API roda em modo desenvolvimento com a análise PROVISÓRIA (palavras-chave), sem chamar o LLM:
// o teste fica rápido, de graça e previsível. O agente com LLM é coberto pelas evals (npm run evals).
//
// Os testes CRIAM contas, vínculos, alertas e decisões. Por isso o banco precisa ser escolhido de
// propósito: E2E_DATABASE_URL (no .env ou no ambiente) aponta para um banco só de testes ou de
// desenvolvimento, nunca o de produção. Sem ela, os testes nem começam.
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

if (existsSync('.env')) process.loadEnvFile('.env');

const bancoDeTeste = process.env.E2E_DATABASE_URL?.trim();
if (!bancoDeTeste) {
  throw new Error(
    'Defina E2E_DATABASE_URL (no .env) com um banco de TESTES ou de desenvolvimento. Os e2e gravam dados nele; nunca use o de produção.',
  );
}

const ambienteDaApi = {
  ...process.env,
  NODE_ENV: 'development',
  DATABASE_URL: bancoDeTeste,
  LLM_PROVIDER: '',
  LLM_MODEL: '',
  LLM_API_KEY: '',
} as Record<string, string>;

export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  fullyParallel: false,
  reporter: [['list']],
  outputDir: '../test-results',
  use: {
    baseURL: 'http://localhost:5173',
    ...devices['Pixel 7'],
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev:backend',
      cwd: '..',
      url: 'http://localhost:3000/health',
      env: ambienteDaApi,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run dev:frontend',
      cwd: '..',
      url: 'http://localhost:5173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
