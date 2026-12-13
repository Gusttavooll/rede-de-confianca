// Resultado da análise e a resposta da família. Primeiro o que importa (o risco e o que fazer agora),
// depois o porquê. Enquanto a família não decide, a tela confere sozinha de tempos em tempos.
import { useEffect, useRef, useState } from 'react';
import { buscarAlerta, type Alerta } from '../../api/alertas';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import type { Sessao } from '../../api/conta';
import { formatarQuando, formatarReais, RISCO } from '../comum/textos';
import { Moldura } from '../conta/partes';

type Props = {
  sessao: Sessao;
  id: string;
  aoVoltar: () => void;
  aoSair: () => void;
};

export const INTERVALO_CONFERIR_MS = 15_000;

export function ResultadoAlerta({ sessao, id, aoVoltar, aoSair }: Props) {
  const { token } = sessao;
  const [alerta, setAlerta] = useState<Alerta | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const pendente = useRef(false);

  // Carrega ao abrir e a cada nova tentativa. Enquanto a família não decide, agenda a próxima conferência
  // 15 s DEPOIS que esta terminar: numa conexão lenta, uma consulta nunca derruba a outra.
  useEffect(() => {
    let ativo = true;
    let timer: number | undefined;
    const agendar = () => {
      if (pendente.current) timer = window.setTimeout(() => setTentativa((t) => t + 1), INTERVALO_CONFERIR_MS);
    };
    buscarAlerta(token, id)
      .then((a) => {
        if (!ativo) return;
        setAlerta(a);
        setErro('');
        pendente.current = a.status === 'pendente';
        agendar();
      })
      .catch((e: unknown) => {
        if (!ativo) return;
        if (e instanceof ErroApi && e.status === 401) return aoSair();
        setErro(e instanceof ErroApi ? e.message : SEM_CONEXAO);
        agendar();
      });
    return () => {
      ativo = false;
      window.clearTimeout(timer);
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
            <h1>Resultado</h1>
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
            <Conteudo alerta={alerta} aoVoltar={aoVoltar} />
        </>
      )}
    </Moldura>
  );
}

function Conteudo({ alerta, aoVoltar }: { alerta: Alerta; aoVoltar: () => void }) {
  const { classificacao: c, decisao } = alerta;
  const risco = RISCO[c.nivelRisco];

  return (
    <>
      <div className={`risco ${c.nivelRisco}`} role="status">
        <span className="selo">{risco.curto}</span>
        <h1>{risco.titulo}</h1>
        <p>{risco.texto}</p>
      </div>

      {decisao === null ? (
        <div className="caixa familia esperando">
          <span className="pulso" aria-hidden="true" />
          <div>
            <p className="titulo-caixa">Sua família foi avisada</p>
            <p>Espere a resposta antes de pagar ou responder. Esta tela atualiza sozinha.</p>
          </div>
        </div>
      ) : (
        <div className={`caixa familia ${decisao.decisao}`}>
          <div>
            <p className="titulo-caixa">
              {decisao.decisao === 'bloquear' ? 'Sua família decidiu: BLOQUEAR' : 'Sua família decidiu: LIBERAR'}
            </p>
            <p>
              {decisao.decisao === 'bloquear'
                ? 'Não pague e não responda. Pode apagar a mensagem e bloquear o contato.'
                : 'Sua família conferiu e disse que pode seguir.'}
            </p>
            {decisao.comentario && <p className="comentario">“{decisao.comentario}”</p>}
          </div>
        </div>
      )}

      {c.sinais.length > 0 && (
        <section className="secao" aria-labelledby="titulo-sinais">
          <h2 id="titulo-sinais">Por que achamos isso</h2>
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

      <details className="mensagem-original">
        <summary>Ver a mensagem que você enviou</summary>
        <p>{alerta.mensagem}</p>
        <p className="quando">Enviada {formatarQuando(alerta.criadoEm)}</p>
      </details>

      <button type="button" className="botao secundario" onClick={aoVoltar}>
        Voltar ao início
      </button>
    </>
  );
}
