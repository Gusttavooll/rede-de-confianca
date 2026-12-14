import { useCallback, useEffect, useState } from 'react';
import type { Sessao } from './api/conta';
import { CriarConta } from './paginas/conta/CriarConta';
import { Entrar } from './paginas/conta/Entrar';
import { DecidirAlerta } from './paginas/guardiao/DecidirAlerta';
import { PainelGuardiao } from './paginas/guardiao/PainelGuardiao';
import { PaginaInicial } from './paginas/inicial/PaginaInicial';
import { ConferirSite } from './paginas/protegido/ConferirSite';
import { NovaMensagem } from './paginas/protegido/NovaMensagem';
import { PainelProtegido } from './paginas/protegido/PainelProtegido';
import { ResultadoAlerta } from './paginas/protegido/ResultadoAlerta';
import { apagarSessao, carregarSessao, CHAVE_SESSAO, salvarSessao } from './sessao';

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
  if (nome === 'alerta' && id) {
    // Endereço com código inválido ("#/alerta/%") não pode derrubar o app: volta ao painel.
    try {
      return { tela: 'alerta', id: decodeURIComponent(id) };
    } catch {
      return { tela: 'painel' };
    }
  }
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

  // Saiu (ou entrou com outra conta) em outra aba: esta aba acompanha.
  useEffect(() => {
    const aoMudarArmazenamento = (e: StorageEvent) => {
      if (e.key === CHAVE_SESSAO || e.key === null) setSessao(carregarSessao());
    };
    window.addEventListener('storage', aoMudarArmazenamento);
    return () => window.removeEventListener('storage', aoMudarArmazenamento);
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

  // Familiar (guardião): painel com os alertas e a tela de decidir.
  if (rota.tela === 'alerta') {
    return <DecidirAlerta key={rota.id} sessao={sessao} id={rota.id} aoVoltar={painel} aoSair={sair} />;
  }
  return <PainelGuardiao sessao={sessao} aoSair={sair} aoAbrirAlerta={(id) => irPara({ tela: 'alerta', id })} />;
}
