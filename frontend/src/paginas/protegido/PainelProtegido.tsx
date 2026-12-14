// Tela inicial da pessoa protegida. Uma ação principal: "Recebi uma mensagem estranha".
// Sem guardião ainda, o primeiro passo é escolher quem vai ajudar.
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { listarAlertas, type Alerta } from '../../api/alertas';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import type { Sessao } from '../../api/conta';
import { buscarMeuGuardiao, escolherGuardiao, removerGuardiao, type Guardiao } from '../../api/vinculos';
import { formatarQuando, primeiroNome, resumo, STATUS } from '../comum/textos';
import { Campo, Moldura, errosPorCampo } from '../conta/partes';

type Props = {
  sessao: Sessao;
  aoSair: () => void;
  aoNovaMensagem: () => void;
  aoConferirSite: () => void;
  aoAbrirAlerta: (id: string) => void;
};

const mensagemDoErro = (erro: unknown) => (erro instanceof ErroApi ? erro.message : SEM_CONEXAO);

export function PainelProtegido({ sessao, aoSair, aoNovaMensagem, aoConferirSite, aoAbrirAlerta }: Props) {
  const { token } = sessao;
  // undefined = carregando; null = ainda não escolheu.
  const [guardiao, setGuardiao] = useState<Guardiao | null | undefined>(undefined);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [erroCarregar, setErroCarregar] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const [trocando, setTrocando] = useState(false);
  // Muda a cada escolha ou remoção do familiar: uma leitura que começou antes não sobrescreve o que a
  // pessoa acabou de confirmar.
  const versaoVinculo = useRef(0);

  useEffect(() => {
    let ativo = true;
    const versao = versaoVinculo.current;
    Promise.all([buscarMeuGuardiao(token), listarAlertas(token)])
      .then(([g, a]) => {
        if (!ativo) return;
        if (versao === versaoVinculo.current) setGuardiao(g);
        setAlertas(a);
        setErroCarregar('');
      })
      .catch((erro: unknown) => {
        if (!ativo) return;
        if (erro instanceof ErroApi && erro.status === 401) return aoSair();
        setErroCarregar(mensagemDoErro(erro));
      });
    return () => {
      ativo = false;
    };
  }, [token, aoSair, tentativa]);

  return (
    <Moldura aoVoltarAoInicio={() => setTentativa((t) => t + 1)} aoSair={aoSair}>
      <h1>Olá, {primeiroNome(sessao.usuario.nome)}!</h1>

      {erroCarregar ? (
        <div className="bloco">
          <p className="aviso-erro" role="alert">
            {erroCarregar}
          </p>
          <button type="button" className="botao secundario" onClick={() => setTentativa((t) => t + 1)}>
            Tentar de novo
          </button>
        </div>
      ) : guardiao === undefined ? (
        <p className="carregando" role="status">
          Carregando…
        </p>
      ) : guardiao === null || trocando ? (
        <EscolherGuardiao
          token={token}
          trocando={trocando}
          aoEscolher={(g) => {
            versaoVinculo.current += 1;
            setGuardiao(g);
            setTrocando(false);
          }}
          aoSair={aoSair}
        />
      ) : (
        <>
          <p className="apoio">Recebeu algo pedindo dinheiro, código ou para clicar num link? Mostre aqui antes.</p>
          <button type="button" className="botao principal grande" onClick={aoNovaMensagem}>
            <span aria-hidden="true" className="icone">
              ✉
            </span>
            Recebi uma mensagem estranha
          </button>
          <button type="button" className="botao secundario grande" onClick={aoConferirSite}>
            <span aria-hidden="true" className="icone">
              🔗
            </span>
            Conferir um site ou link
          </button>
          <MeuGuardiao
            guardiao={guardiao}
            token={token}
            aoRemover={() => {
              versaoVinculo.current += 1;
              setGuardiao(null);
              setTrocando(true);
            }}
            aoSair={aoSair}
          />
        </>
      )}

      {guardiao !== undefined && !erroCarregar && alertas.length > 0 && (
        <section className="secao" aria-labelledby="titulo-mensagens">
          <h2 id="titulo-mensagens">Suas mensagens</h2>
          <ul className="lista-alertas">
            {alertas.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => aoAbrirAlerta(a.id)}>
                  <span className="resumo">{resumo(a.mensagem)}</span>
                  <span className="rodape">
                    <span className={`chip ${a.status}`}>{STATUS[a.status]}</span>
                    <span className="quando">{formatarQuando(a.criadoEm)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Moldura>
  );
}

function MeuGuardiao({
  guardiao,
  token,
  aoRemover,
  aoSair,
}: {
  guardiao: Guardiao;
  token: string;
  aoRemover: () => void;
  aoSair: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function remover() {
    setEnviando(true);
    setErro('');
    try {
      await removerGuardiao(token);
      aoRemover();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoSair();
      // Já não tinha guardião (removido em outro aparelho): segue para escolher outro.
      if (e instanceof ErroApi && e.status === 404) return aoRemover();
      setErro(mensagemDoErro(e));
      setEnviando(false);
    }
  }

  return (
    <div className="caixa guardiao">
      <p className="rotulo-caixa">Quem decide com você</p>
      <p className="nome">{guardiao.nome}</p>
      <p className="email">{guardiao.email}</p>
      {erro && (
        <p className="aviso-erro" role="alert">
          {erro}
        </p>
      )}
      {confirmando ? (
        <div className="confirmar">
          <p>{primeiroNome(guardiao.nome)} não vai mais receber os seus alertas. Quer mesmo trocar?</p>
          <div className="lado-a-lado">
            <button type="button" className="botao secundario" onClick={() => setConfirmando(false)}>
              Cancelar
            </button>
            <button type="button" className="botao perigo" onClick={remover} disabled={enviando}>
              {enviando ? 'Trocando…' : 'Sim, trocar'}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link" onClick={() => setConfirmando(true)}>
          Trocar de pessoa
        </button>
      )}
    </div>
  );
}

function EscolherGuardiao({
  token,
  trocando,
  aoEscolher,
  aoSair,
}: {
  token: string;
  trocando: boolean;
  aoEscolher: (g: Guardiao) => void;
  aoSair: () => void;
}) {
  const [email, setEmail] = useState('');
  const [erroCampo, setErroCampo] = useState('');
  const [erroGeral, setErroGeral] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErroGeral('');
    if (!email.trim()) return setErroCampo('Escreva o e-mail da pessoa.');
    setErroCampo('');
    setEnviando(true);
    try {
      aoEscolher(await escolherGuardiao(token, email.trim()));
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 401) return aoSair();
      if (erro instanceof ErroApi && erro.detalhes.length > 0) {
        setErroCampo(errosPorCampo(erro.detalhes).emailGuardiao ?? '');
      }
      setErroGeral(mensagemDoErro(erro));
      setEnviando(false);
    }
  }

  return (
    <div className="caixa destaque">
      <h2>{trocando ? 'Escolha outra pessoa' : 'Primeiro passo: quem vai te ajudar?'}</h2>
      <p>
        Escolha um familiar de confiança. Quando chegar uma mensagem estranha, essa pessoa é avisada e decide com
        você.
      </p>
      <form onSubmit={enviar} noValidate>
        {erroGeral && (
          <p className="aviso-erro" role="alert">
            {erroGeral}
          </p>
        )}
        <Campo
          obrigatorio
          rotulo="E-mail do familiar"
          tipo="email"
          valor={email}
          aoMudar={setEmail}
          erro={erroCampo}
          dica="Ele precisa ter criado a conta como familiar."
          autoComplete="off"
        />
        <button type="submit" className="botao principal" disabled={enviando}>
          {enviando ? 'Procurando…' : 'Escolher esta pessoa'}
        </button>
      </form>
    </div>
  );
}
