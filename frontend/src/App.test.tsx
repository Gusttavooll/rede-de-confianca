import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { apiFalsa, SESSAO_OK } from './testes/api-falsa';

// O painel da pessoa protegida pergunta o guardião e a lista de mensagens.
const PAINEL_VAZIO = [
  { status: 200, corpo: { guardiao: null } },
  { status: 200, corpo: { alertas: [] } },
];

describe('App: caminho de quem cria a conta', () => {
  it('início -> criar conta -> painel, e o login fica guardado no navegador', async () => {
    apiFalsa({ status: 201, corpo: SESSAO_OK }, ...PAINEL_VAZIO);
    const usuario = userEvent.setup();
    render(<App />);

    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByRole('heading', { name: 'Criar conta' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/criar-conta');

    await usuario.click(screen.getByRole('radio', { name: /Sou eu que recebo as mensagens/ }));
    await usuario.type(screen.getByLabelText('Seu nome'), 'Maria da Silva');
    await usuario.type(screen.getByLabelText('Seu e-mail'), 'maria@exemplo.com');
    await usuario.type(screen.getByLabelText('Crie uma senha'), 'senha-forte-1');
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('heading', { name: 'Olá, Maria!' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /quem vai te ajudar/ })).toBeInTheDocument();
    expect(localStorage.getItem('rede-de-confianca:sessao')).toContain('token-de-teste');
  });

  it('quem já está logado vai direto ao painel; "Sair" apaga o login', async () => {
    localStorage.setItem('rede-de-confianca:sessao', JSON.stringify(SESSAO_OK));
    window.location.hash = '#/entrar';
    apiFalsa(...PAINEL_VAZIO);
    const usuario = userEvent.setup();
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Olá, Maria!' })).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Sair' }));
    expect(localStorage.getItem('rede-de-confianca:sessao')).toBeNull();
  });

  it('login guardado corrompido é ignorado (pede para entrar de novo)', () => {
    localStorage.setItem('rede-de-confianca:sessao', '{isso não é json');
    window.location.hash = '#/painel';
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  });
});
