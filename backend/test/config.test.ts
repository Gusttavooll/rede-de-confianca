import { describe, expect, it } from 'vitest';
import { lerConfig } from '../src/config.js';

const BASE = { DATABASE_URL: 'postgres://exemplo', JWT_SECRET: 'x'.repeat(32) };
const LLM = { LLM_PROVIDER: 'google', LLM_MODEL: 'gemini-x', LLM_API_KEY: 'chave-de-teste' };

describe('lerConfig', () => {
  it.each(['development', 'test'])('com NODE_ENV=%s, o LLM é opcional (usa a análise provisória)', (NODE_ENV) => {
    expect(lerConfig({ ...BASE, NODE_ENV }).LLM_API_KEY).toBeUndefined();
  });

  it.each([undefined, '', 'production', 'staging'])(
    'fecha por padrão: com NODE_ENV=%s, recusa subir sem o LLM',
    (NODE_ENV) => {
      expect(() => lerConfig({ ...BASE, NODE_ENV, LLM_API_KEY: '  ' })).toThrow(/LLM_API_KEY é obrigatória/);
    },
  );

  it('em produção, aceita com as três variáveis do LLM', () => {
    expect(lerConfig({ ...BASE, ...LLM, NODE_ENV: 'production' })).toMatchObject(LLM);
  });

  it('a mensagem de erro não mostra o valor das variáveis', () => {
    expect(() => lerConfig({ ...LLM, JWT_SECRET: 'curta-demais' })).toThrow(/JWT_SECRET/);
    expect(() => lerConfig({ ...LLM, JWT_SECRET: 'curta-demais' })).not.toThrow(/curta-demais|chave-de-teste/);
  });
});
