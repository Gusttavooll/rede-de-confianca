import { useCallback, useEffect, useState } from 'react';
import type { Sessao } from './api/conta';
import { CriarConta } from './paginas/conta/CriarConta';
import { Entrar } from './paginas/conta/Entrar';
import { Moldura } from './paginas/conta/partes';
import { primeiroNome } from './paginas/comum/textos';
import { PaginaInicial } from './paginas/inicial/PaginaInicial';
import { ConferirSite } from './paginas/protegido/ConferirSite';
import { NovaMensagem } from './paginas/protegido/NovaMensagem';
import { PainelProtegido } from './paginas/protegido/PainelProtegido';
import { ResultadoAlerta } from './paginas/protegido/ResultadoAlerta';
import { apagarSessao, carregarSessao, salvarSessao } from './sessao';

// Cada tela tem um endereço (#/entrar, #/alerta/<id>...), assim o botão Voltar do navegador funciona.
type Rota =
  | { tela: 'inicio' }
  | { tela: 'entrar' }
  | { tela: 'criar-conta' }
  | { tela: 'painel' }
  | { tela: 'nova-mensagem' }
  | { tela: 'conferir-site' }
  | { tela: 'alerta'; id: string };

function rotaDoEndereco(): Rota {
  const [nome = '', id] = window.location.hash.replace(/^#\/?/, '').split('/');
  if (nome === 'alerta' && id) return { tela: 'alerta', id: decodeURIComponent(id) };
  if (nome === 'entrar' || nome === 'criar-conta' || nome === 'painel' || nome === 'nova-mensagem' || nome === 'conferir-site') {
    return { tela: nome };
  }
  return { tela: 'inicio' };
}

function irPara(rota: Rota) {
  window.location.hash =
    rota.tela === 'inicio' ? '' : rota.tela === 'alerta' ? `/alerta/${encodeURIComponent(rota.id)}` : `/${rota.tela}`;
}

export function App() {
  const [rota, setRota] = useState<Rota>(rotaDoEndereco);
  const [sessao, setSessao] = useState<Sessao | null>(carregarSessao);

  useEffect(() => {
    const aoMudarEndereco = () => setRota(rotaDoEndereco());
    window.addEventListener('hashchange', aoMudarEndereco);
    return () => window.removeEventListener('hashchange', aoMudarEndereco);
  }, []);

  const chaveRota = rota.tela === 'alerta' ? `alerta/${rota.id}` : rota.tela;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [chaveRota]);

  const concluirLogin = (nova: Sessao) => {
    salvarSessao(nova);
    setSessao(nova);
    irPara({ tela: 'painel' });
  };

  // Estável: as telas usam aoSair dentro de efeitos (sessão expirada).
  const sair = useCallback(() => {
    apagarSessao();
    setSessao(null);
    irPara({ tela: 'inicio' });
  }, []);

  const painel = () => irPara({ tela: 'painel' });

  if (rota.tela === 'inicio') {
    const destino = (tela: 'entrar' | 'criar-conta') => () => irPara(sessao ? { tela: 'painel' } : { tela });
    return <PaginaInicial aoEntrar={destino('entrar')} aoCriarConta={destino('criar-conta')} />;
  }

  if (!sessao) {
    const inicio = () => irPara({ tela: 'inicio' });
    return rota.tela === 'criar-conta' ? (
      <CriarConta aoConcluir={concluirLogin} aoIrParaEntrar={() => irPara({ tela: 'entrar' })} aoVoltarAoInicio={inicio} />
    ) : (
      <Entrar
        aoConcluir={concluirLogin}
        aoIrParaCriarConta={() => irPara({ tela: 'criar-conta' })}
        aoVoltarAoInicio={inicio}
      />
    );
  }

  if (sessao.usuario.perfil === 'protegido') {
    if (rota.tela === 'nova-mensagem') {
      return (
        <NovaMensagem
          sessao={sessao}
          aoConcluir={(a) => irPara({ tela: 'alerta', id: a.id })}
          aoVoltar={painel}
          aoSair={sair}
        />
      );
    }
    if (rota.tela === 'conferir-site') {
      return (
        <ConferirSite
          sessao={sessao}
          aoAvisarFamilia={(a) => irPara({ tela: 'alerta', id: a.id })}
          aoVoltar={painel}
          aoSair={sair}
        />
      );
    }
    if (rota.tela === 'alerta') {
      return <ResultadoAlerta key={rota.id} sessao={sessao} id={rota.id} aoVoltar={painel} aoSair={sair} />;
    }
    return (
      <PainelProtegido
        sessao={sessao}
        aoSair={sair}
        aoNovaMensagem={() => irPara({ tela: 'nova-mensagem' })}
        aoConferirSite={() => irPara({ tela: 'conferir-site' })}
        aoAbrirAlerta={(id) => irPara({ tela: 'alerta', id })}
      />
    );
  }

  // Provisório: as telas do guardião chegam no próximo commit desta branch.
  return (
    <Moldura aoVoltarAoInicio={painel} aoSair={sair}>
      <h1>Olá, {primeiroNome(sessao.usuario.nome)}!</h1>
      <p className="apoio">Você entrou como familiar (guardião). As suas telas estão em construção.</p>
    </Moldura>
  );
}
