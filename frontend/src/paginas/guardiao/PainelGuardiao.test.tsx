import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Sessao } from '../../api/conta';
import { alertaFalso, apiFalsa, semInternet } from '../../testes/api-falsa';
import { INTERVALO_ATUALIZAR_MS, PainelGuardiao } from './PainelGuardiao';

const SESSAO_ANA = {
  token: 'token-da-ana',
  usuario: { id: 'g1', nome: 'Ana Souza', email: 'ana@exemplo.com', perfil: 'guardiao' },
} as Sessao;

const MARIA = { id: 'u1', nome: 'Maria da Silva', email: 'maria@exemplo.com' };

function montar() {
  const aoAbrirAlerta = vi.fn();
  const aoSair = vi.fn();
  render(<PainelGuardiao sessao={SESSAO_ANA} aoSair={aoSair} aoAbrirAlerta={aoAbrirAlerta} />);
  return { aoAbrirAlerta, aoSair, usuario: userEvent.setup() };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Painel do familiar', () => {
  it('ninguém escolheu ainda: explica que é a pessoa protegida quem escolhe, pelo e-mail', async () => {
    apiFalsa(
      { status: 200, corpo: { protegidos: [] } },
      { status: 200, corpo: { alertas: [] } },
      { status: 200, corpo: { alertas: [] } },
    );
    montar();
    expect(await screen.findByRole('heading', { name: 'Ninguém escolheu você ainda' })).toBeInTheDocument();
    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument();
  });

  it('mostra os alertas esperando decisão, com o risco, e abre o alerta ao tocar', async () => {
    const fetchFalso = apiFalsa(
      { status: 200, corpo: { protegidos: [MARIA] } },
      { status: 200, corpo: { alertas: [alertaFalso()] } },
      { status: 200, corpo: { alertas: [] } },
    );
    const { aoAbrirAlerta, usuario } = montar();

    expect(await screen.findByRole('heading', { name: /Esperando a sua decisão/ })).toBeInTheDocument();
    expect(fetchFalso.mock.calls.map((c) => c[0])).toEqual([
      '/api/vinculos',
      '/api/alertas?status=pendente',
      '/api/alertas?status=decidido',
    ]);
    expect(screen.getByText('Você cuida de Maria. A IA só sugere: quem decide é você.')).toBeInTheDocument();
    expect(screen.getByText('Risco alto')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: /Maria recebeu/ }));
    expect(aoAbrirAlerta).toHaveBeenCalledWith(alertaFalso().id);
  });

  it('histórico mostra o que você decidiu', async () => {
    const decidido = alertaFalso({
      id: '22222222-2222-4222-8222-222222222222',
      status: 'liberado',
      decisao: { decisao: 'liberar', comentario: null, criadoEm: new Date().toISOString() },
    });
    apiFalsa(
      { status: 200, corpo: { protegidos: [MARIA] } },
      { status: 200, corpo: { alertas: [] } },
      { status: 200, corpo: { alertas: [decidido] } },
    );
    montar();
    expect(await screen.findByText('Você liberou')).toBeInTheDocument();
    expect(screen.getByText(/Nenhum alerta esperando/)).toBeInTheDocument();
  });

  it('confere sozinho de tempos em tempos e mostra o alerta novo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    apiFalsa(
      { status: 200, corpo: { protegidos: [MARIA] } },
      { status: 200, corpo: { alertas: [] } },
      { status: 200, corpo: { alertas: [] } },
      { status: 200, corpo: { protegidos: [MARIA] } },
      { status: 200, corpo: { alertas: [alertaFalso()] } },
      { status: 200, corpo: { alertas: [] } },
    );
    montar();
    await screen.findByText(/Nenhum alerta esperando/);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZAR_MS);
    });
    expect(await screen.findByText('Risco alto')).toBeInTheDocument();
  });

  it('sem internet: avisa e deixa tentar de novo', async () => {
    semInternet();
    montar();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('login vencido (401): sai da conta', async () => {
    apiFalsa(
      { status: 401, corpo: { erro: 'Faça login de novo.' } },
      { status: 401, corpo: { erro: 'Faça login de novo.' } },
      { status: 401, corpo: { erro: 'Faça login de novo.' } },
    );
    const { aoSair } = montar();
    await vi.waitFor(() => expect(aoSair).toHaveBeenCalled());
  });
});
