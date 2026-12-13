import { useEffect, useState } from 'react';
import type { Sessao } from './api/conta';
import { CriarConta } from './paginas/conta/CriarConta';
import { Entrar } from './paginas/conta/Entrar';
import { Moldura } from './paginas/conta/partes';
import { PaginaInicial } from './paginas/inicial/PaginaInicial';
import { apagarSessao, carregarSessao, salvarSessao } from './sessao';

// Cada tela tem um endereço (#/entrar...), assim o botão Voltar do navegador funciona.
type Tela = 'inicio' | 'entrar' | 'criar-conta' | 'painel';
const TELAS: Tela[] = ['inicio', 'entrar', 'criar-conta', 'painel'];

function telaDoEndereco(): Tela {
  const nome = window.location.hash.replace(/^#\/?/, '');
  return TELAS.find((t) => t === nome) ?? 'inicio';
}

function irPara(tela: Tela) {
  window.location.hash = tela === 'inicio' ? '' : `/${tela}`;
}

export function App() {
  const [tela, setTela] = useState<Tela>(telaDoEndereco);
  const [sessao, setSessao] = useState<Sessao | null>(carregarSessao);

  useEffect(() => {
    const aoMudarEndereco = () => setTela(telaDoEndereco());
    window.addEventListener('hashchange', aoMudarEndereco);
    return () => window.removeEventListener('hashchange', aoMudarEndereco);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tela]);

  const concluirLogin = (nova: Sessao) => {
    salvarSessao(nova);
    setSessao(nova);
    irPara('painel');
  };

  const sair = () => {
    apagarSessao();
    setSessao(null);
    irPara('inicio');
  };

  // Quem já está logado não precisa ver as telas de entrar e criar conta.
  const comLogin = (destino: Tela) => () => irPara(sessao ? 'painel' : destino);

  if (tela === 'inicio') {
    return <PaginaInicial aoEntrar={comLogin('entrar')} aoCriarConta={comLogin('criar-conta')} />;
  }

  // Logado, qualquer tela que não seja a inicial leva ao painel.
  if (sessao) {
    // Provisório: as telas do protegido e do guardião chegam nos próximos commits desta branch.
    return (
      <Moldura aoVoltarAoInicio={() => irPara('inicio')}>
        <h1>Olá, {sessao.usuario.nome.split(' ')[0]}!</h1>
        <p className="apoio">
          Você entrou como {sessao.usuario.perfil === 'protegido' ? 'pessoa protegida' : 'familiar (guardião)'}. As
          próximas telas estão em construção.
        </p>
        <button type="button" className="botao secundario" onClick={sair}>
          Sair
        </button>
      </Moldura>
    );
  }

  if (tela === 'criar-conta') {
    return (
      <CriarConta
        aoConcluir={concluirLogin}
        aoIrParaEntrar={() => irPara('entrar')}
        aoVoltarAoInicio={() => irPara('inicio')}
      />
    );
  }

  return (
    <Entrar
      aoConcluir={concluirLogin}
      aoIrParaCriarConta={() => irPara('criar-conta')}
      aoVoltarAoInicio={() => irPara('inicio')}
    />
  );
}
