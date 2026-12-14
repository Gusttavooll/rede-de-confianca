import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SEM_CONEXAO } from '../../api/cliente';
import { apiFalsa, chamada, semInternet, SESSAO_OK } from '../../testes/api-falsa';
import { CriarConta } from './CriarConta';

function montar() {
  const aoConcluir = vi.fn();
  render(<CriarConta aoConcluir={aoConcluir} aoIrParaEntrar={vi.fn()} aoVoltarAoInicio={vi.fn()} />);
  return { aoConcluir, usuario: userEvent.setup() };
}

async function preencher(usuario: ReturnType<typeof userEvent.setup>, senha = 'senha-forte-1') {
  await usuario.click(screen.getByRole('radio', { name: /Sou eu que recebo as mensagens/ }));
  await usuario.type(screen.getByLabelText('Seu nome'), '  Maria da Silva ');
  await usuario.type(screen.getByLabelText('Seu e-mail'), 'maria@exemplo.com');
  await usuario.type(screen.getByLabelText('Crie uma senha'), senha);
}

describe('Criar conta', () => {
  it('envia perfil, nome (sem espaços sobrando), e-mail e senha, e entrega a sessão', async () => {
    const fetchFalso = apiFalsa({ status: 201, corpo: SESSAO_OK });
    const { aoConcluir, usuario } = montar();
    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(chamada(fetchFalso)).toMatchObject({
      url: '/api/auth/cadastro',
      metodo: 'POST',
      corpo: { perfil: 'protegido', nome: 'Maria da Silva', email: 'maria@exemplo.com', senha: 'senha-forte-1' },
    });
    expect(aoConcluir).toHaveBeenCalledWith(SESSAO_OK);
  });

  it('campos vazios: avisa em cada campo e nem chama o servidor', async () => {
    const fetchFalso = apiFalsa();
    const { usuario } = montar();
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByText('Escolha uma das duas opções.')).toBeInTheDocument();
    expect(screen.getByText('Escreva o seu nome.')).toBeInTheDocument();
    expect(screen.getByLabelText('Seu e-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('senha curta é barrada antes de enviar', async () => {
    const fetchFalso = apiFalsa();
    const { usuario } = montar();
    await preencher(usuario, '1234');
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByText('A senha precisa ter pelo menos 8 letras ou números.')).toBeInTheDocument();
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('e-mail já usado: mostra a mensagem da API e não entra', async () => {
    apiFalsa({ status: 409, corpo: { erro: 'Já existe uma conta com este e-mail.' } });
    const { aoConcluir, usuario } = montar();
    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Já existe uma conta com este e-mail.');
    expect(aoConcluir).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeEnabled();
  });

  it('problema apontado pela API num campo aparece junto do campo', async () => {
    apiFalsa({
      status: 400,
      corpo: { erro: 'Dados inválidos.', detalhes: [{ campo: 'email', problema: 'E-mail inválido.' }] },
    });
    const { usuario } = montar();
    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByText('E-mail inválido.')).toBeInTheDocument();
    expect(screen.getByLabelText('Seu e-mail')).toHaveAttribute('aria-invalid', 'true');
  });

  it('sem internet: explica o que fazer', async () => {
    semInternet();
    const { usuario } = montar();
    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(SEM_CONEXAO);
  });

  it('"Mostrar a senha" deixa a senha visível', async () => {
    const { usuario } = montar();
    const campo = screen.getByLabelText('Crie uma senha');
    expect(campo).toHaveAttribute('type', 'password');
    await usuario.click(screen.getByLabelText('Mostrar a senha'));
    expect(campo).toHaveAttribute('type', 'text');
  });
});
