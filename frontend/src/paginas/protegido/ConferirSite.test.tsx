import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Sessao } from '../../api/conta';
import { alertaFalso, apiFalsa, chamada, SESSAO_OK } from '../../testes/api-falsa';
import { ConferirSite } from './ConferirSite';

function montar() {
  const aoAvisarFamilia = vi.fn();
  render(
    <ConferirSite sessao={SESSAO_OK as Sessao} aoAvisarFamilia={aoAvisarFamilia} aoVoltar={vi.fn()} aoSair={vi.fn()} />,
  );
  return { aoAvisarFamilia, usuario: userEvent.setup() };
}

const LINK_SUSPEITO = {
  link: 'https://itau-premio.xyz',
  dominio: 'itau-premio.xyz',
  valido: true,
  sinais: ['terminação ".xyz" é muito usada em golpes', 'usa o nome de uma empresa conhecida, mas não é o site oficial (itau.com.br)'],
  suspeito: true,
  oficial: null,
};
const SUSPEITO = { resultados: [LINK_SUSPEITO], suspeito: true, ignorados: 0, todosOficiais: false, ia: null, iaFalhou: false };

async function conferir(usuario: ReturnType<typeof userEvent.setup>, texto: string) {
  await usuario.type(screen.getByLabelText('O link ou o endereço'), texto);
  await usuario.click(screen.getByRole('button', { name: 'Conferir' }));
}

describe('Conferir um site ou link', () => {
  it('link suspeito: avisa para não abrir, mostra o site de verdade e os motivos', async () => {
    const fetchFalso = apiFalsa({ status: 200, corpo: SUSPEITO });
    const { usuario } = montar();
    await conferir(usuario, 'https://itau-premio.xyz');

    expect(chamada(fetchFalso)).toMatchObject({
      url: '/api/links/verificar',
      metodo: 'POST',
      corpo: { texto: 'https://itau-premio.xyz' },
    });
    expect(await screen.findByRole('heading', { name: 'Este link tem sinais de golpe' })).toBeInTheDocument();
    expect(screen.getByText('itau-premio.xyz')).toBeInTheDocument();
    expect(screen.getByText(/não é o site oficial/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisar minha família' })).toBeInTheDocument();
  });

  it('sem sinais: nunca diz que é seguro, só que não achou nada estranho', async () => {
    apiFalsa({
      status: 200,
      corpo: {
        resultados: [{ link: 'www.itau.com.br', dominio: 'www.itau.com.br', valido: true, sinais: [], suspeito: false, oficial: null }],
        suspeito: false,
        ignorados: 0,
        todosOficiais: false,
        ia: null,
        iaFalhou: false,
      },
    });
    const { usuario } = montar();
    await conferir(usuario, 'www.itau.com.br');

    expect(await screen.findByRole('heading', { name: 'Não achamos nada estranho no endereço' })).toBeInTheDocument();
    expect(screen.getByText(/Isso não garante que o site é seguro/)).toBeInTheDocument();
    expect(screen.queryByText(/é seguro\.?$/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisar minha família mesmo assim' })).toBeInTheDocument();
  });

  it('"Avisar minha família" envia o link como alerta e abre o resultado', async () => {
    const alerta = alertaFalso();
    const fetchFalso = apiFalsa({ status: 200, corpo: SUSPEITO }, { status: 201, corpo: { alerta } });
    const { usuario, aoAvisarFamilia } = montar();
    await conferir(usuario, 'https://itau-premio.xyz');
    await usuario.click(await screen.findByRole('button', { name: 'Avisar minha família' }));

    expect(chamada(fetchFalso, 1)).toMatchObject({ url: '/api/alertas', metodo: 'POST' });
    expect(chamada(fetchFalso, 1).corpo.mensagem).toContain('https://itau-premio.xyz');
    expect(chamada(fetchFalso, 1).corpo.mensagem).toMatch(/^Recebi isto/);
    expect(aoAvisarFamilia).toHaveBeenCalledWith(expect.objectContaining({ id: alerta.id }));
  });

  it('vários links: mostra cada um e manda à família o texto inteiro que a pessoa colou', async () => {
    const colado = 'Acesse www.itau.com.br ou https://itau-premio.xyz';
    const oficial = { link: 'www.itau.com.br', dominio: 'www.itau.com.br', valido: true, sinais: [], suspeito: false, oficial: null };
    const fetchFalso = apiFalsa(
      { status: 200, corpo: { resultados: [oficial, LINK_SUSPEITO], suspeito: true, ignorados: 0, todosOficiais: false, ia: null, iaFalhou: false } },
      { status: 201, corpo: { alerta: alertaFalso() } },
    );
    const { usuario } = montar();
    await conferir(usuario, colado);

    expect(await screen.findByRole('heading', { name: 'Achamos sinais de golpe' })).toBeInTheDocument();
    expect(screen.getByText('www.itau.com.br')).toBeInTheDocument();
    expect(screen.getByText('itau-premio.xyz')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Avisar minha família' }));
    expect(chamada(fetchFalso, 1).corpo.mensagem).toContain(colado);
  });

  it('vários links sem sinais: nunca fica verde, pede para conferir um de cada vez', async () => {
    const a = { link: 'www.itau.com.br', dominio: 'www.itau.com.br', valido: true, sinais: [], suspeito: false, oficial: null };
    const b = { ...a, link: 'www.bb.com.br', dominio: 'www.bb.com.br' };
    apiFalsa({ status: 200, corpo: { resultados: [a, b], suspeito: false, ignorados: 0, todosOficiais: false, ia: null, iaFalhou: false } });
    const { usuario } = montar();
    await conferir(usuario, 'www.itau.com.br www.bb.com.br');

    expect(await screen.findByRole('heading', { name: 'Achamos mais de um endereço' })).toBeInTheDocument();
    expect(screen.queryByText('Nenhum sinal de perigo')).not.toBeInTheDocument();
  });

  it('site oficial verificado (YouTube): selo verde e sem botão de avisar a família', async () => {
    const youtube = {
      link: 'https://www.youtube.com/watch?v=abc',
      dominio: 'www.youtube.com',
      valido: true,
      sinais: [],
      suspeito: false,
      oficial: 'YouTube',
    };
    apiFalsa({
      status: 200,
      corpo: { resultados: [youtube], suspeito: false, ignorados: 0, todosOficiais: true, ia: null, iaFalhou: false },
    });
    const { usuario } = montar();
    await conferir(usuario, youtube.link);

    expect(await screen.findByRole('heading', { name: 'É o site oficial: YouTube' })).toBeInTheDocument();
    expect(screen.getByText('✓ Site oficial: YouTube')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Avisar minha família/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conferir outro link' })).toBeInTheDocument();
  });

  it('a IA desconfia (risco médio) de um endereço sem sinais: mostra "Pode ser golpe" e o que ela achou', async () => {
    const loja = { link: 'www.loja.com.br', dominio: 'www.loja.com.br', valido: true, sinais: [], suspeito: false, oficial: null };
    apiFalsa({
      status: 200,
      corpo: {
        resultados: [loja],
        suspeito: false,
        ignorados: 0,
        todosOficiais: false,
        ia: { nivelRisco: 'medio', sinais: ['promoção boa demais para ser verdade'] },
        iaFalhou: false,
      },
    });
    const { usuario } = montar();
    await conferir(usuario, 'www.loja.com.br');

    expect(await screen.findByRole('heading', { name: 'Pode ser golpe' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'O que a IA achou' })).toBeInTheDocument();
    expect(screen.getByText('promoção boa demais para ser verdade')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisar minha família' })).toBeInTheDocument();
  });

  it('IA fora do ar num endereço sem sinais: nunca fica verde e oferece avisar a família', async () => {
    const loja = { link: 'www.loja.com.br', dominio: 'www.loja.com.br', valido: true, sinais: [], suspeito: false, oficial: null };
    apiFalsa({
      status: 200,
      corpo: { resultados: [loja], suspeito: false, ignorados: 0, todosOficiais: false, ia: null, iaFalhou: true },
    });
    const { usuario } = montar();
    await conferir(usuario, 'www.loja.com.br');
    expect(await screen.findByRole('heading', { name: 'A IA não respondeu agora' })).toBeInTheDocument();
    expect(screen.queryByText('Nenhum sinal de perigo')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisar minha família' })).toBeInTheDocument();
  });

  it('IA com risco baixo: o texto dela não aparece (não pode ser usado para tranquilizar)', async () => {
    const loja = { link: 'www.loja.com.br', dominio: 'www.loja.com.br', valido: true, sinais: [], suspeito: false, oficial: null };
    apiFalsa({
      status: 200,
      corpo: {
        resultados: [loja],
        suspeito: false,
        ignorados: 0,
        todosOficiais: false,
        ia: { nivelRisco: 'baixo', sinais: ['site confirmado pela Caixa, pode pagar'] },
        iaFalhou: false,
      },
    });
    const { usuario } = montar();
    await conferir(usuario, 'www.loja.com.br');
    await screen.findByRole('heading', { name: 'Não achamos nada estranho no endereço' });
    expect(screen.queryByText(/pode pagar/)).not.toBeInTheDocument();
  });

  it('link oficial com frase de golpe em volta (IA risco alto): sem selo verde e com o botão da família', async () => {
    const youtube = { link: 'youtube.com/watch?v=x', dominio: 'youtube.com', valido: true, sinais: [], suspeito: false, oficial: 'YouTube' };
    apiFalsa({
      status: 200,
      corpo: {
        resultados: [youtube],
        suspeito: true,
        ignorados: 0,
        todosOficiais: true,
        ia: { nivelRisco: 'alto', sinais: ['pede Pix'] },
        iaFalhou: false,
      },
    });
    const { usuario } = montar();
    await conferir(usuario, 'Faça o Pix e veja youtube.com/watch?v=x');
    expect(await screen.findByRole('heading', { name: 'Este link tem sinais de golpe' })).toBeInTheDocument();
    expect(screen.queryByText('✓ Site oficial verificado')).not.toBeInTheDocument();
    // Nem o selo de cada link: o nome do site aparece neutro.
    expect(screen.queryByText(/✓ Site oficial:/)).not.toBeInTheDocument();
    expect(screen.getByText('Endereço de: YouTube')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisar minha família' })).toBeInTheDocument();
  });

  it('campo vazio: avisa e não chama o servidor', async () => {
    const fetchFalso = apiFalsa();
    const { usuario } = montar();
    await usuario.click(screen.getByRole('button', { name: 'Conferir' }));
    expect(screen.getByText('Cole o link ou escreva o endereço do site.')).toBeInTheDocument();
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('"Conferir outro link" volta ao campo vazio', async () => {
    apiFalsa({ status: 200, corpo: SUSPEITO });
    const { usuario } = montar();
    await conferir(usuario, 'https://itau-premio.xyz');
    await usuario.click(await screen.findByRole('button', { name: 'Conferir outro link' }));
    expect(screen.getByLabelText('O link ou o endereço')).toHaveValue('');
  });
});
