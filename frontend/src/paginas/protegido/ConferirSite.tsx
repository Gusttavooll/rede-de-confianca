// "Conferir um site ou link": resposta na hora, sem IA e sem avisar ninguém.
// O servidor só lê o endereço (nunca abre o site), então a tela nunca diz "é seguro":
// diz se há sinais de perigo. Se a pessoa quiser, avisa a família com um toque.
import { useId, useState, type FormEvent } from 'react';
import { enviarMensagem, type Alerta } from '../../api/alertas';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import type { Sessao } from '../../api/conta';
import { verificarLinks, type Conferencia } from '../../api/links';
import { Moldura } from '../conta/partes';

type Props = {
  sessao: Sessao;
  aoAvisarFamilia: (alerta: Alerta) => void;
  aoVoltar: () => void;
  aoSair: () => void;
};

const podeColar = () => typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

export function ConferirSite({ sessao, aoAvisarFamilia, aoVoltar, aoSair }: Props) {
  const [texto, setTexto] = useState('');
  const [resultado, setResultado] = useState<Conferencia | null>(null);
  // O que a pessoa colou, inteiro: é isso que vai para a família, não só os links recortados.
  const [textoConferido, setTextoConferido] = useState('');
  const [erroCampo, setErroCampo] = useState('');
  const [erroGeral, setErroGeral] = useState('');
  const [conferindo, setConferindo] = useState(false);
  const [avisando, setAvisando] = useState(false);
  const idCampo = useId();
  const idDica = useId();
  const idErro = useId();

  const tratarErro = (erro: unknown) => {
    if (erro instanceof ErroApi && erro.status === 401) return aoSair();
    setErroGeral(erro instanceof ErroApi ? erro.message : SEM_CONEXAO);
  };

  async function colar() {
    try {
      const copiado = (await navigator.clipboard.readText()).trim();
      if (copiado) {
        setTexto(copiado);
        setErroCampo('');
      } else {
        setErroCampo('Não tem nada copiado. Copie o link primeiro.');
      }
    } catch {
      setErroCampo('Não deu para colar sozinho. Segure o dedo no campo abaixo e toque em "Colar".');
    }
  }

  async function conferir(e: FormEvent) {
    e.preventDefault();
    setErroGeral('');
    if (!texto.trim()) return setErroCampo('Cole o link ou escreva o endereço do site.');
    setErroCampo('');
    setConferindo(true);
    try {
      const conferido = texto.trim();
      setResultado(await verificarLinks(sessao.token, conferido));
      setTextoConferido(conferido);
    } catch (erro) {
      tratarErro(erro);
    } finally {
      setConferindo(false);
    }
  }

  async function avisarFamilia() {
    if (!resultado) return;
    setErroGeral('');
    setAvisando(true);
    try {
      aoAvisarFamilia(
        await enviarMensagem(sessao.token, { mensagem: `Recebi isto e quero saber se é confiável: ${textoConferido}` }),
      );
    } catch (erro) {
      tratarErro(erro);
      setAvisando(false);
    }
  }

  function outro() {
    setResultado(null);
    setTexto('');
    setErroGeral('');
  }

  return (
    <Moldura aoVoltarAoInicio={aoVoltar} aoSair={aoSair}>
      <button type="button" className="voltar" onClick={aoVoltar}>
        <span aria-hidden="true">←</span> Voltar
      </button>
      <h1>Conferir um site ou link</h1>

      {erroGeral && (
        <p className="aviso-erro" role="alert">
          {erroGeral}
        </p>
      )}

      {!resultado ? (
        <>
          <p className="apoio">Antes de abrir, cole aqui. A gente olha o endereço sem entrar no site.</p>
          <form onSubmit={conferir} noValidate>
            <div>
              <div className="rotulo-com-acao">
                <label className="rotulo" htmlFor={idCampo}>
                  O link ou o endereço
                </label>
                {podeColar() && (
                  <button type="button" className="botao-colar" onClick={colar} disabled={conferindo}>
                    Colar
                  </button>
                )}
              </div>
              <input
                id={idCampo}
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Ex.: bit.ly/premio ou www.loja.com.br"
                aria-invalid={erroCampo ? true : undefined}
                aria-describedby={[idDica, erroCampo ? idErro : ''].filter(Boolean).join(' ')}
              />
              <p className="dica" id={idDica}>
                Para copiar: segure o dedo no link e toque em Copiar link.
              </p>
              {erroCampo && (
                <p className="erro-campo" id={idErro}>
                  {erroCampo}
                </p>
              )}
            </div>
            <button type="submit" className="botao principal grande" disabled={conferindo}>
              {conferindo ? 'Conferindo…' : 'Conferir'}
            </button>
          </form>
        </>
      ) : (
        <Resposta resultado={resultado} avisando={avisando} aoAvisar={avisarFamilia} aoOutro={outro} />
      )}
    </Moldura>
  );
}

function Resposta({
  resultado,
  avisando,
  aoAvisar,
  aoOutro,
}: {
  resultado: Conferencia;
  avisando: boolean;
  aoAvisar: () => void;
  aoOutro: () => void;
}) {
  const { resultados, suspeito, ignorados } = resultado;
  const varios = resultados.length > 1 || ignorados > 0;
  const nenhumValido = resultados.every((r) => !r.valido);
  // Verde só com UM link conferido e sem sinais. Com vários, pede para conferir um de cada vez.
  const perigo = suspeito && !nenhumValido;

  return (
    <>
      {perigo ? (
        <div className="risco alto" role="status">
          <span className="selo">Cuidado</span>
          <h2 className="titulo-risco">{varios ? 'Achamos sinais de golpe' : 'Este link tem sinais de golpe'}</h2>
          <p>Não abra. Se já abriu, não digite senha, código nem dados do cartão.</p>
        </div>
      ) : nenhumValido ? (
        <div className="risco medio" role="status">
          <span className="selo">Não deu para conferir</span>
          <h2 className="titulo-risco">Isso não parece um endereço de site</h2>
          <p>Confira se copiou o link inteiro. Na dúvida, não abra.</p>
        </div>
      ) : varios ? (
        <div className="risco medio" role="status">
          <span className="selo">Confira um de cada vez</span>
          <h2 className="titulo-risco">Achamos mais de um endereço</h2>
          <p>Nenhum tem sinal de perigo, mas para ter certeza cole só o link que você quer abrir.</p>
        </div>
      ) : (
        <div className="risco baixo" role="status">
          <span className="selo">Nenhum sinal de perigo</span>
          <h2 className="titulo-risco">Não achamos nada estranho no endereço</h2>
          <p>Isso não garante que o site é seguro. Nunca faça Pix nem digite senha por um link que chegou por mensagem.</p>
        </div>
      )}

      <ul className="links-conferidos">
        {resultados.map((r) => (
          <li key={r.link} className={`caixa ${r.suspeito ? 'suspeito' : ''}`}>
            <p className="rotulo-caixa">{r.valido && r.dominio ? 'O site de verdade é' : 'Endereço'}</p>
            <p className="dominio">{r.valido && r.dominio ? r.dominio : r.link}</p>
            {r.sinais.length > 0 ? (
              <ul className="sinais">
                {r.sinais.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            ) : (
              <p className="sem-sinais">Nenhum sinal de perigo neste endereço.</p>
            )}
          </li>
        ))}
      </ul>
      {ignorados > 0 && (
        <p className="dica">
          Mais {ignorados} {ignorados === 1 ? 'endereço não foi conferido' : 'endereços não foram conferidos'}. Cole um
          link de cada vez.
        </p>
      )}

      <div className="acoes">
        <button
          type="button"
          className={`botao ${perigo || nenhumValido ? 'principal' : 'secundario'}`}
          onClick={aoAvisar}
          disabled={avisando}
        >
          {avisando ? 'Avisando…' : perigo || nenhumValido ? 'Avisar minha família' : 'Avisar minha família mesmo assim'}
        </button>
        <button type="button" className="botao secundario" onClick={aoOutro}>
          Conferir outro link
        </button>
      </div>
    </>
  );
}
