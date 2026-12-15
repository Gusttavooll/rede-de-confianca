// Fluxo central do produto: a pessoa protegida pede ajuda, a análise aponta o risco e a guardiã decide.
// Cada teste cita no nome os IDs dos critérios de aceite que valida (ver specs/).
import { expect, test, type Browser, type Page } from '@playwright/test';

const SENHA = 'senha-de-teste-e2e';

function emailUnico(quem: string): string {
  return `${quem}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@exemplo.com`;
}

async function criarConta(browser: Browser, perfil: 'protegido' | 'guardiao', nome: string, email: string): Promise<Page> {
  const pagina = await (await browser.newContext()).newPage();
  await pagina.goto('/#/criar-conta');
  await pagina
    .getByRole('radio', { name: perfil === 'protegido' ? /Sou eu que recebo as mensagens/ : /Sou o familiar/ })
    .click();
  await pagina.getByLabel('Seu nome').fill(nome);
  await pagina.getByLabel('Seu e-mail').fill(email);
  await pagina.getByLabel('Crie uma senha').fill(SENHA);
  await pagina.getByRole('button', { name: 'Criar conta' }).click();
  return pagina;
}

test('CTA-01, VIN-01, ANL-01, ANL-02, DEC-01, DEC-03, ANL-09: Maria pede ajuda, a análise dá risco alto e Ana bloqueia', async ({
  browser,
}) => {
  const emailAna = emailUnico('ana');

  // CTA-01: as duas contas são criadas e já entram logadas.
  const ana = await criarConta(browser, 'guardiao', 'Ana Teste', emailAna);
  await expect(ana.getByRole('heading', { name: 'Ninguém escolheu você ainda' })).toBeVisible();

  const maria = await criarConta(browser, 'protegido', 'Maria Teste', emailUnico('maria'));

  // VIN-01: Maria escolhe Ana pelo e-mail e vê quem decide com ela.
  await expect(maria.getByRole('heading', { name: /quem vai te ajudar/ })).toBeVisible();
  await maria.getByLabel('E-mail do familiar').fill(emailAna);
  await maria.getByRole('button', { name: 'Escolher esta pessoa' }).click();
  await expect(maria.getByText('Ana Teste')).toBeVisible();

  // ANL-01: golpe do "troquei de número" com pedido de Pix vira risco alto.
  await maria.getByRole('button', { name: /Recebi uma mensagem estranha/ }).click();
  await maria
    .getByLabel('A mensagem')
    .fill('Oi mãe, troquei de número. Me faz um Pix de R$ 1.800 urgente? Amanhã te devolvo.');
  await maria.getByRole('button', { name: 'Analisar a mensagem' }).click();
  await expect(maria.getByText('Risco alto')).toBeVisible();
  await expect(maria.getByText('Sua família foi avisada')).toBeVisible();

  // ANL-02: o alerta chega para Ana como esperando decisão.
  await ana.reload();
  await expect(ana.getByRole('heading', { name: /Esperando a sua decisão/ })).toBeVisible();
  await ana.getByRole('button', { name: /recebeu/ }).click();
  await expect(ana.getByText('Sugestão da IA: Risco alto')).toBeVisible();

  // DEC-03 e DEC-01: Ana escolhe bloquear, confirma, e a decisão fica gravada.
  await ana.getByRole('button', { name: /Bloquear/ }).click();
  await ana.getByRole('button', { name: 'Sim, bloquear' }).click();
  await expect(ana.getByText('Você decidiu: BLOQUEAR')).toBeVisible();

  // ANL-09: Maria vê a decisão da família (a tela se atualiza sozinha).
  await expect(maria.getByText('Sua família decidiu: BLOQUEAR')).toBeVisible({ timeout: 30_000 });
});

test('VIN-03: e-mail que não é de um guardião pede para criar a conta primeiro', async ({ browser }) => {
  const maria = await criarConta(browser, 'protegido', 'Maria Sozinha', emailUnico('maria'));
  await maria.getByLabel('E-mail do familiar').fill(emailUnico('ninguem'));
  await maria.getByRole('button', { name: 'Escolher esta pessoa' }).click();
  await expect(maria.getByRole('alert')).toContainText('Peça para ele criar a conta primeiro');
});
