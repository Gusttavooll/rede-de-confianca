import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Sessao } from '../../api/conta';
import { alertaFalso, apiFalsa, chamada } from '../../testes/api-falsa';
import { DecidirAlerta } from './DecidirAlerta';

const ID = '11111111-1111-4111-8111-111111111111';
const SESSAO_ANA = {
  token: 'token-da-ana',
  usuario: { id: 'g1', nome: 'Ana Souza', email: 'ana@exemplo.com', perfil: 'guardiao' },
} as Sessao;

function montar() {
  const aoSair = vi.fn();
  const aoVoltar = vi.fn();
  render(<DecidirAlerta sessao={SESSAO_ANA} id={ID} aoVoltar={aoVoltar} aoSair={aoSair} />);
  return { aoSair, aoVoltar, usuario: userEvent.setup() };
}

const agora = () => new Date().toISOString();

describe('Familiar decide o alerta', () => {
  it('mostra a mensagem, a sugestão da IA e os sinais', async () => {
    apiFalsa({ status: 200, corpo: { alerta: alertaFalso() } });
    montar();
    expect(await screen.findByText('Sugestão da IA: Risco alto')).toBeInTheDocument();
    expect(screen.getByText(/troquei de número\. Me faz um Pix/)).toBeInTheDocument();
    expect(screen.getByText('pede Pix com urgência')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s1\.250,00/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bloquear/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Liberar/ })).toBeInTheDocument();
  });

  it('contato já bloqueado por outras famílias aparece em destaque', async () => {
    apiFalsa({ status: 200, corpo: { alerta: alertaFalso({ rede: { contato: '11999990000', totalBloqueios: 3 } }) } });
    montar();
    expect(await screen.findByText(/já foi bloqueado por/)).toHaveTextContent('3 famílias');
  });

  it('depois de decidido, não mostra o aviso da rede (a contagem inclui o bloqueio desta família)', async () => {
    apiFalsa({
      status: 200,
      corpo: {
        alerta: alertaFalso({
          rede: { contato: '11999990000', totalBloqueios: 1 },
          status: 'bloqueado',
          decisao: { decisao: 'bloquear', comentario: null, criadoEm: agora() },
        }),
      },
    });
    montar();
    await screen.findByText('Você decidiu: BLOQUEAR');
    expect(screen.queryByText(/já foi bloqueado por/)).not.toBeInTheDocument();
  });

  it('BLOQUEAR pede confirmação e envia com o recado', async () => {
    const fetchFalso = apiFalsa(
      { status: 200, corpo: { alerta: alertaFalso() } },
      {
        status: 201,
        corpo: {
          alerta: alertaFalso({
            status: 'bloqueado',
            decisao: { decisao: 'bloquear', comentario: 'É golpe, mãe. Me liga.', criadoEm: agora() },
          }),
        },
      },
    );
    const { usuario } = montar();
    await usuario.click(await screen.findByRole('button', { name: /Bloquear/ }));

    // Ainda não enviou: só pediu confirmação.
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Confirmar: BLOQUEAR?' })).toBeInTheDocument();

    await usuario.type(screen.getByLabelText(/Recado para Maria/), 'É golpe, mãe. Me liga.');
    await usuario.click(screen.getByRole('button', { name: 'Sim, bloquear' }));

    expect(await screen.findByText('Você decidiu: BLOQUEAR')).toBeInTheDocument();
    expect(screen.getByText('“É golpe, mãe. Me liga.”')).toBeInTheDocument();
    expect(chamada(fetchFalso, 1)).toMatchObject({
      url: `/api/alertas/${ID}/decisao`,
      metodo: 'POST',
      corpo: { decisao: 'bloquear', comentario: 'É golpe, mãe. Me liga.' },
    });
  });

  it('"Voltar e pensar melhor" cancela sem enviar nada', async () => {
    const fetchFalso = apiFalsa({ status: 200, corpo: { alerta: alertaFalso() } });
    const { usuario } = montar();
    await usuario.click(await screen.findByRole('button', { name: /Liberar/ }));
    expect(screen.getByRole('heading', { name: 'Confirmar: LIBERAR?' })).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Voltar e pensar melhor' }));
    expect(screen.getByRole('button', { name: /Bloquear/ })).toBeInTheDocument();
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it('LIBERAR sem recado não manda comentário', async () => {
    const fetchFalso = apiFalsa(
      { status: 200, corpo: { alerta: alertaFalso() } },
      {
        status: 201,
        corpo: {
          alerta: alertaFalso({ status: 'liberado', decisao: { decisao: 'liberar', comentario: null, criadoEm: agora() } }),
        },
      },
    );
    const { usuario } = montar();
    await usuario.click(await screen.findByRole('button', { name: /Liberar/ }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, liberar' }));
    expect(await screen.findByText('Você decidiu: LIBERAR')).toBeInTheDocument();
    expect(chamada(fetchFalso, 1).corpo).toEqual({ decisao: 'liberar' });
  });

  it('já decidido (409): recarrega e mostra a decisão que valeu', async () => {
    apiFalsa(
      { status: 200, corpo: { alerta: alertaFalso() } },
      { status: 409, corpo: { erro: 'Este alerta já foi decidido.' } },
      {
        status: 200,
        corpo: {
          alerta: alertaFalso({ status: 'bloqueado', decisao: { decisao: 'bloquear', comentario: null, criadoEm: agora() } }),
        },
      },
    );
    const { usuario } = montar();
    await usuario.click(await screen.findByRole('button', { name: /Liberar/ }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, liberar' }));
    expect(await screen.findByText('Você decidiu: BLOQUEAR')).toBeInTheDocument();
  });

  it('erro ao enviar: mostra o erro e deixa tentar de novo', async () => {
    apiFalsa(
      { status: 200, corpo: { alerta: alertaFalso() } },
      { status: 403, corpo: { erro: 'Só o familiar escolhido pode decidir.' } },
    );
    const { usuario } = montar();
    await usuario.click(await screen.findByRole('button', { name: /Bloquear/ }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, bloquear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Só o familiar escolhido pode decidir.');
    expect(screen.getByRole('button', { name: 'Sim, bloquear' })).toBeEnabled();
  });
});
