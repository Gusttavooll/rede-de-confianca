import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Sessao } from '../../api/conta';
import { alertaFalso, apiFalsa, chamada, GUARDIAO_OK, SESSAO_OK } from '../../testes/api-falsa';
import { PainelProtegido } from './PainelProtegido';

const sessao = SESSAO_OK as Sessao;

function montar() {
  const props = { aoSair: vi.fn(), aoNovaMensagem: vi.fn(), aoConferirSite: vi.fn(), aoAbrirAlerta: vi.fn() };
  render(<PainelProtegido sessao={sessao} {...props} />);
  return { ...props, usuario: userEvent.setup() };
}

describe('Painel da pessoa protegida', () => {
  it('sem guardião: o primeiro passo é escolher quem ajuda, pelo e-mail', async () => {
    const fetchFalso = apiFalsa(
      { status: 200, corpo: { guardiao: null } },
      { status: 200, corpo: { alertas: [] } },
      { status: 201, corpo: { guardiao: GUARDIAO_OK } },
    );
    const { usuario } = montar();

    expect(await screen.findByRole('heading', { name: /quem vai te ajudar/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Recebi uma mensagem estranha/ })).not.toBeInTheDocument();

    await usuario.type(screen.getByLabelText('E-mail do familiar'), 'ana@exemplo.com');
    await usuario.click(screen.getByRole('button', { name: 'Escolher esta pessoa' }));

    expect(chamada(fetchFalso, 2)).toMatchObject({
      url: '/api/vinculos',
      metodo: 'POST',
      corpo: { emailGuardiao: 'ana@exemplo.com' },
    });
    expect(chamada(fetchFalso, 2).init?.headers).toMatchObject({ Authorization: 'Bearer token-de-teste' });
    expect(await screen.findByText('Ana Souza')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recebi uma mensagem estranha/ })).toBeInTheDocument();
  });

  it('e-mail sem conta de familiar: mostra o que fazer', async () => {
    apiFalsa(
      { status: 200, corpo: { guardiao: null } },
      { status: 200, corpo: { alertas: [] } },
      {
        status: 404,
        corpo: { erro: 'Não encontramos um guardião com este e-mail. Peça para ele criar a conta primeiro.' },
      },
    );
    const { usuario } = montar();
    await usuario.type(await screen.findByLabelText('E-mail do familiar'), 'ninguem@exemplo.com');
    await usuario.click(screen.getByRole('button', { name: 'Escolher esta pessoa' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Peça para ele criar a conta primeiro');
  });

  it('com guardião: botão principal, quem decide e a lista de mensagens com a situação', async () => {
    apiFalsa(
      { status: 200, corpo: { guardiao: GUARDIAO_OK } },
      { status: 200, corpo: { alertas: [alertaFalso(), alertaFalso({ id: 'a2', status: 'bloqueado' })] } },
    );
    const { usuario, aoNovaMensagem, aoConferirSite, aoAbrirAlerta } = montar();

    await usuario.click(await screen.findByRole('button', { name: /Recebi uma mensagem estranha/ }));
    expect(aoNovaMensagem).toHaveBeenCalled();
    await usuario.click(screen.getByRole('button', { name: /Conferir um site ou link/ }));
    expect(aoConferirSite).toHaveBeenCalled();
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
    expect(screen.getByText('Esperando a família')).toBeInTheDocument();
    expect(screen.getByText('Família bloqueou')).toBeInTheDocument();

    await usuario.click(screen.getByText('Família bloqueou'));
    expect(aoAbrirAlerta).toHaveBeenCalledWith('a2');
  });

  it('trocar de pessoa pede confirmação antes de remover', async () => {
    const fetchFalso = apiFalsa(
      { status: 200, corpo: { guardiao: GUARDIAO_OK } },
      { status: 200, corpo: { alertas: [] } },
      { status: 204, corpo: null },
    );
    const { usuario } = montar();

    await usuario.click(await screen.findByRole('button', { name: 'Trocar de pessoa' }));
    expect(screen.getByText(/Ana não vai mais receber os seus alertas/)).toBeInTheDocument();
    expect(fetchFalso).toHaveBeenCalledTimes(2);

    await usuario.click(screen.getByRole('button', { name: 'Sim, trocar' }));
    expect(chamada(fetchFalso, 2)).toMatchObject({ url: '/api/vinculos', metodo: 'DELETE' });
    expect(await screen.findByRole('heading', { name: 'Escolha outra pessoa' })).toBeInTheDocument();
  });

  it('login vencido (401): sai da conta', async () => {
    apiFalsa({ status: 401, corpo: { erro: 'Faça login.' } }, { status: 401, corpo: { erro: 'Faça login.' } });
    const { aoSair } = montar();
    await vi.waitFor(() => expect(aoSair).toHaveBeenCalled());
  });
});
