import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Sessao } from '../../api/conta';
import { alertaFalso, apiFalsa, chamada, SESSAO_OK } from '../../testes/api-falsa';
import { NovaMensagem } from './NovaMensagem';

function montar() {
  const aoConcluir = vi.fn();
  // Antes do render: o userEvent instala a área de transferência, e o botão "Colar" só aparece se ela existir.
  const usuario = userEvent.setup();
  render(<NovaMensagem sessao={SESSAO_OK as Sessao} aoConcluir={aoConcluir} aoVoltar={vi.fn()} aoSair={vi.fn()} />);
  return { aoConcluir, usuario };
}

describe('Recebi uma mensagem estranha', () => {
  it('envia a mensagem e quem mandou, e entrega o alerta criado', async () => {
    const alerta = alertaFalso();
    const fetchFalso = apiFalsa({ status: 201, corpo: { alerta } });
    const { aoConcluir, usuario } = montar();

    await usuario.type(screen.getByLabelText('A mensagem'), 'Oi mãe, troquei de número');
    await usuario.type(screen.getByLabelText('Quem mandou? (se souber)'), ' (11) 99999-0000 ');
    await usuario.click(screen.getByRole('button', { name: 'Analisar a mensagem' }));

    expect(chamada(fetchFalso)).toMatchObject({
      url: '/api/alertas',
      metodo: 'POST',
      corpo: { mensagem: 'Oi mãe, troquei de número', contato: '(11) 99999-0000' },
    });
    expect(aoConcluir).toHaveBeenCalledWith(expect.objectContaining({ id: alerta.id }));
  });

  it('sem "quem mandou": não envia o campo contato', async () => {
    const fetchFalso = apiFalsa({ status: 201, corpo: { alerta: alertaFalso() } });
    const { usuario } = montar();
    await usuario.type(screen.getByLabelText('A mensagem'), 'Clique no link para ganhar um prêmio');
    await usuario.click(screen.getByRole('button', { name: 'Analisar a mensagem' }));

    expect(chamada(fetchFalso).corpo).toEqual({ mensagem: 'Clique no link para ganhar um prêmio' });
  });

  it('mensagem vazia: avisa e não chama o servidor', async () => {
    const fetchFalso = apiFalsa();
    const { usuario } = montar();
    await usuario.click(screen.getByRole('button', { name: 'Analisar a mensagem' }));

    expect(screen.getByText('Cole ou escreva a mensagem que você recebeu.')).toBeInTheDocument();
    expect(screen.getByLabelText('A mensagem')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('análise fora do ar (503): repete o aviso de não pagar', async () => {
    apiFalsa({
      status: 503,
      corpo: {
        erro: 'Não conseguimos analisar a mensagem agora. Por segurança, não faça nenhum pagamento e tente de novo em instantes.',
      },
    });
    const { aoConcluir, usuario } = montar();
    await usuario.type(screen.getByLabelText('A mensagem'), 'Pix urgente');
    await usuario.click(screen.getByRole('button', { name: 'Analisar a mensagem' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('não faça nenhum pagamento');
    expect(aoConcluir).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Analisar a mensagem' })).toBeEnabled();
  });

  it('botão "Colar" preenche com o que foi copiado', async () => {
    const { usuario } = montar();
    // O userEvent instala uma área de transferência falsa no navegador simulado.
    await navigator.clipboard.writeText('Seu cartão foi bloqueado, ligue já');
    await usuario.click(screen.getByRole('button', { name: 'Colar' }));
    expect(await screen.findByDisplayValue('Seu cartão foi bloqueado, ligue já')).toBeInTheDocument();
  });
});
