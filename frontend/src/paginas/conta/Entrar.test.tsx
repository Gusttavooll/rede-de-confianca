import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { apiFalsa, chamada, SESSAO_OK } from '../../testes/api-falsa';
import { Entrar } from './Entrar';

function montar() {
  const aoConcluir = vi.fn();
  render(<Entrar aoConcluir={aoConcluir} aoIrParaCriarConta={vi.fn()} aoVoltarAoInicio={vi.fn()} />);
  return { aoConcluir, usuario: userEvent.setup() };
}

async function preencher(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getByRole('radio', { name: /Sou o familiar/ }));
  await usuario.type(screen.getByLabelText('Seu e-mail'), 'joao@exemplo.com');
  await usuario.type(screen.getByLabelText('Sua senha'), 'senha-forte-1');
}

describe('Entrar', () => {
  it('envia perfil, e-mail e senha e entrega a sessão', async () => {
    const fetchFalso = apiFalsa({ status: 200, corpo: SESSAO_OK });
    const { aoConcluir, usuario } = montar();
    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(chamada(fetchFalso)).toMatchObject({
      url: '/api/auth/login',
      metodo: 'POST',
      corpo: { perfil: 'guardiao', email: 'joao@exemplo.com', senha: 'senha-forte-1' },
    });
    expect(aoConcluir).toHaveBeenCalledWith(SESSAO_OK);
  });

  it('senha errada: mostra o erro e lembra de conferir o perfil', async () => {
    apiFalsa({ status: 401, corpo: { erro: 'E-mail ou senha inválidos.' } });
    const { aoConcluir, usuario } = montar();
    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('E-mail ou senha inválidos.');
    expect(aviso).toHaveTextContent('Quem é você?');
    expect(aoConcluir).not.toHaveBeenCalled();
  });

  it('resposta estranha do servidor não vira login', async () => {
    apiFalsa({ status: 200, corpo: { token: '', usuario: null } });
    const { aoConcluir, usuario } = montar();
    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Resposta inesperada');
    expect(aoConcluir).not.toHaveBeenCalled();
  });

  it('campos vazios: avisa e não chama o servidor', async () => {
    const fetchFalso = apiFalsa();
    const { usuario } = montar();
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(screen.getByText('Escreva a sua senha.')).toBeInTheDocument();
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});
