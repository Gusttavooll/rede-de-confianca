// Testes de ponta a ponta (Playwright): sobem a API e as telas e usam o app como uma pessoa usaria.
// A API roda em modo desenvolvimento com a análise PROVISÓRIA (palavras-chave), sem chamar o LLM:
// o teste fica rápido, de graça e previsível. O agente com LLM é coberto pelas evals (npm run evals).
// Usa o banco do DATABASE_URL do .env (o de desenvolvimento) e cria contas novas a cada execução.
import { defineConfig, devices } from '@playwright/test';

const semLlm = { NODE_ENV: 'development', LLM_PROVIDER: '', LLM_MODEL: '', LLM_API_KEY: '' };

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
      env: { ...process.env, ...semLlm } as Record<string, string>,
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
