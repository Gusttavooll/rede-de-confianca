import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Sessao } from '../../api/conta';
import { alertaFalso, apiFalsa } from '../../testes/api-falsa';
import { SESSAO_OK } from '../../testes/api-falsa';
import { INTERVALO_CONFERIR_MS, ResultadoAlerta } from './ResultadoAlerta';

const ID = '11111111-1111-4111-8111-111111111111';

function montar() {
  render(<ResultadoAlerta sessao={SESSAO_OK as Sessao} id={ID} aoVoltar={vi.fn()} aoSair={vi.fn()} />);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Resultado da análise', () => {
  it('risco alto esperando a família: o que fazer agora, os sinais e o valor', async () => {
    const fetchFalso = apiFalsa({ status: 200, corpo: { alerta: alertaFalso() } });
    montar();

    expect(await screen.findByRole('heading', { name: 'Muito provável que seja golpe' })).toBeInTheDocument();
    expect(fetchFalso.mock.calls[0]?.[0]).toBe(`/api/alertas/${ID}`);
    expect(screen.getByText('Não faça nenhum pagamento e não clique em links.')).toBeInTheDocument();
    expect(screen.getByText('Sua família foi avisada')).toBeInTheDocument();
    expect(screen.getByText('pede Pix com urgência')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s1\.250,00/)).toBeInTheDocument();
  });

  it('risco baixo nunca diz para pagar: manda esperar a família', async () => {
    apiFalsa({
      status: 200,
      corpo: { alerta: alertaFalso({ classificacao: { ...alertaFalso().classificacao, nivelRisco: 'baixo' } }) },
    });
    montar();
    expect(await screen.findByText(/espere a resposta da sua família/)).toBeInTheDocument();
  });

  it('família bloqueou: mostra a decisão e o recado', async () => {
    apiFalsa({
      status: 200,
      corpo: {
        alerta: alertaFalso({
          status: 'bloqueado',
          decisao: { decisao: 'bloquear', comentario: 'É golpe, mãe. Me liga.', criadoEm: new Date().toISOString() },
        }),
      },
    });
    montar();
    expect(await screen.findByText('Sua família decidiu: BLOQUEAR')).toBeInTheDocument();
    expect(screen.getByText('“É golpe, mãe. Me liga.”')).toBeInTheDocument();
    expect(screen.queryByText('Sua família foi avisada')).not.toBeInTheDocument();
  });

  it('enquanto espera, confere sozinha e mostra a decisão quando chega', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    apiFalsa(
      { status: 200, corpo: { alerta: alertaFalso() } },
      {
        status: 200,
        corpo: {
          alerta: alertaFalso({
            status: 'liberado',
            decisao: { decisao: 'liberar', comentario: null, criadoEm: new Date().toISOString() },
          }),
        },
      },
    );
    montar();
    expect(await screen.findByText('Sua família foi avisada')).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(INTERVALO_CONFERIR_MS));
    expect(await screen.findByText('Sua família decidiu: LIBERAR')).toBeInTheDocument();
  });

  it('alerta que não é seu (404): mostra o erro', async () => {
    apiFalsa({ status: 404, corpo: { erro: 'Alerta não encontrado.' } });
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Alerta não encontrado.');
  });
});
