// O familiar vê o que chegou e decide: BLOQUEAR ou LIBERAR. A IA só sugere; a decisão é dele.
// A decisão não pode ser desfeita, então cada botão pede uma confirmação antes de enviar.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { buscarAlerta, decidirAlerta, type Alerta } from '../../api/alertas';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import type { Sessao } from '../../api/conta';
import { formatarQuando, formatarReais, primeiroNome, RISCO } from '../comum/textos';
import { Moldura } from '../conta/partes';

type Props = {
  sessao: Sessao;
  id: string;
  aoVoltar: () => void;
  aoSair: () => void;
};

type Escolha = 'bloquear' | 'liberar';

export const MAX_COMENTARIO = 500;

export function DecidirAlerta({ sessao, id, aoVoltar, aoSair }: Props) {
  const { token } = sessao;
  const [alerta, setAlerta] = useState<Alerta | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    buscarAlerta(token, id)
      .then((a) => {
        if (!ativo) return;
        setAlerta(a);
        setErro('');
      })
      .catch((e: unknown) => {
        if (!ativo) return;
        if (e instanceof ErroApi && e.status === 401) return aoSair();
        setErro(e instanceof ErroApi ? e.message : SEM_CONEXAO);
      });
    return () => {
      ativo = false;
    };
  }, [token, id, aoSair, tentativa]);

  return (
    <Moldura aoVoltarAoInicio={aoVoltar} aoSair={aoSair}>
      <button type="button" className="voltar" onClick={aoVoltar}>
        <span aria-hidden="true">←</span> Voltar
      </button>

      {!alerta ? (
        erro ? (
          <div className="bloco">
            <h1>Alerta</h1>
            <p className="aviso-erro" role="alert">
              {erro}
            </p>
            <button type="button" className="botao secundario" onClick={() => setTentativa((t) => t + 1)}>
              Tentar de novo
            </button>
          </div>
        ) : (
          <p className="carregando" role="status">
            Carregando…
          </p>
        )
      ) : (
        <>
        {/* Já tem dados na tela, mas a última atualização falhou: mantém o que tinha e avisa. */}
        {alerta && erro && (
          <div className="caixa aguarde aviso-atualizar" role="alert">
            <p>Não deu para atualizar agora. {erro}</p>
            <button type="button" className="link" onClick={() => setTentativa((t) => t + 1)}>
              Tentar de novo
            </button>
          </div>
        )}
            <Conteudo
          alerta={alerta}
          token={token}
          aoDecidir={setAlerta}
          aoSair={aoSair}
          aoVoltar={aoVoltar}
          aoRecarregar={() => setTentativa((t) => t + 1)}
          />
        </>
      )}
    </Moldura>
  );
}

type PropsConteudo = {
  alerta: Alerta;
  token: string;
  aoDecidir: (a: Alerta) => void;
  aoSair: () => void;
  aoVoltar: () => void;
  aoRecarregar: () => void;
};

function Conteudo({ alerta, token, aoDecidir, aoSair, aoVoltar, aoRecarregar }: PropsConteudo) {
  const { classificacao: c, decisao, rede } = alerta;
  const risco = RISCO[c.nivelRisco];
  const nome = primeiroNome(alerta.protegido.nome);

  return (
    <>
      <p className="apoio">
        {nome} recebeu esta mensagem {formatarQuando(alerta.criadoEm)} e pediu a sua ajuda.
      </p>

      <div className={`risco ${c.nivelRisco}`} role="status">
        <span className="selo">Sugestão da IA: {risco.curto}</span>
        <h1>{risco.titulo}</h1>
      </div>

      <section className="secao primeira" aria-labelledby="titulo-mensagem">
        <h2 id="titulo-mensagem">A mensagem</h2>
        <blockquote className="mensagem-recebida">{alerta.mensagem}</blockquote>
      </section>

      {/* Só antes de decidir: depois, a contagem já inclui o bloqueio desta própria família. */}
      {decisao === null && rede && rede.totalBloqueios > 0 && (
        <p className="caixa alerta-rede">
          O contato <strong>{rede.contato}</strong> já foi bloqueado por{' '}
          {rede.totalBloqueios === 1 ? 'outra família' : `${rede.totalBloqueios} famílias`} da rede.
        </p>
      )}

      {c.sinais.length > 0 && (
        <section className="secao" aria-labelledby="titulo-sinais">
          <h2 id="titulo-sinais">Por que a IA desconfiou</h2>
          <ul className="sinais">
            {c.sinais.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      {(c.valorPedido !== null || c.desculpa) && (
        <dl className="detalhes">
          {c.valorPedido !== null && (
            <div>
              <dt>Valor pedido</dt>
              <dd>{formatarReais(c.valorPedido)}</dd>
            </div>
          )}
          {c.desculpa && (
            <div>
              <dt>Desculpa usada</dt>
              <dd>{c.desculpa}</dd>
            </div>
          )}
        </dl>
      )}

      {decisao === null ? (
        <Decisao alerta={alerta} token={token} aoDecidir={aoDecidir} aoSair={aoSair} aoRecarregar={aoRecarregar} />
      ) : (
        <>
          <div className={`caixa familia ${decisao.decisao}`}>
            <div>
              <p className="titulo-caixa">
                {decisao.decisao === 'bloquear' ? 'Você decidiu: BLOQUEAR' : 'Você decidiu: LIBERAR'}
              </p>
              <p>
                {nome} já recebeu a sua resposta. Decidido {formatarQuando(decisao.criadoEm)}.
              </p>
              {decisao.comentario && <p className="comentario">“{decisao.comentario}”</p>}
            </div>
          </div>
          <button type="button" className="botao secundario" onClick={aoVoltar}>
            Voltar aos alertas
          </button>
        </>
      )}
    </>
  );
}

type PropsDecisao = {
  alerta: Alerta;
  token: string;
  aoDecidir: (a: Alerta) => void;
  aoSair: () => void;
  aoRecarregar: () => void;
};

function Decisao({ alerta, token, aoDecidir, aoSair, aoRecarregar }: PropsDecisao) {
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const nome = primeiroNome(alerta.protegido.nome);
  const caixaConfirmar = useRef<HTMLFormElement>(null);

  // No celular a confirmação abre abaixo da dobra: rola até ela.
  useEffect(() => {
    if (escolha) caixaConfirmar.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, [escolha]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!escolha || enviando) return;
    setEnviando(true);
    setErro('');
    try {
      aoDecidir(await decidirAlerta(token, alerta.id, escolha, comentario.trim() || undefined));
    } catch (falha: unknown) {
      if (falha instanceof ErroApi && falha.status === 401) return aoSair();
      // 409: alguém (ou outra aba) já decidiu. Recarrega para mostrar a decisão que valeu.
      // Se a recarga falhar, o aviso "Não deu para atualizar" aparece em cima, com "Tentar de novo".
      if (falha instanceof ErroApi && falha.status === 409) {
        setEnviando(false);
        return aoRecarregar();
      }
      setErro(falha instanceof ErroApi ? falha.message : SEM_CONEXAO);
      setEnviando(false);
    }
  }

  if (!escolha) {
    return (
      <section className="secao decisao" aria-labelledby="titulo-decisao">
        <h2 id="titulo-decisao">O que {nome} deve fazer?</h2>
        <div className="botoes-decisao">
          <button type="button" className="botao bloquear" onClick={() => setEscolha('bloquear')}>
            Bloquear
            <span>Não pagar nem responder</span>
          </button>
          <button type="button" className="botao liberar" onClick={() => setEscolha('liberar')}>
            Liberar
            <span>Conferi e pode seguir</span>
          </button>
        </div>
        <p className="dica">Na dúvida, bloqueie e ligue para {nome}.</p>
      </section>
    );
  }

  const bloquear = escolha === 'bloquear';
  return (
    <form ref={caixaConfirmar} className={`caixa confirmar ${escolha}`} onSubmit={enviar} aria-labelledby="titulo-confirmar">
      <h2 id="titulo-confirmar">{bloquear ? 'Confirmar: BLOQUEAR?' : 'Confirmar: LIBERAR?'}</h2>
      <p>
        {bloquear
          ? `${nome} vai ver que não deve pagar nem responder.`
          : `${nome} vai ver que pode seguir. Só libere se você conferiu (por exemplo, ligando para quem pediu).`}{' '}
        Não dá para mudar depois.
      </p>
      <label className="rotulo" htmlFor="comentario">
        Recado para {nome} (opcional)
      </label>
      <textarea
        id="comentario"
        rows={3}
        maxLength={MAX_COMENTARIO}
        value={comentario}
        onChange={(e) => setComentario(e.target.value)}
        placeholder={bloquear ? 'Ex.: É golpe, mãe. Me liga.' : 'Ex.: Falei com ele, pode pagar.'}
      />
      {erro && (
        <p className="aviso-erro" role="alert">
          {erro}
        </p>
      )}
      <button type="submit" className={`botao ${escolha}`} disabled={enviando}>
        {enviando ? 'Enviando…' : bloquear ? 'Sim, bloquear' : 'Sim, liberar'}
      </button>
      <button type="button" className="botao secundario" onClick={() => setEscolha(null)} disabled={enviando}>
        Voltar e pensar melhor
      </button>
    </form>
  );
}
