// Tela inicial do familiar (guardião): o que precisa da decisão dele primeiro, depois o histórico.
// O guardião nunca se vincula sozinho: sem ninguém, a tela explica que a pessoa protegida é quem escolhe.
import { useEffect, useState } from 'react';
import { listarAlertas, type Alerta } from '../../api/alertas';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import type { Sessao } from '../../api/conta';
import { listarProtegidos, type Protegido } from '../../api/vinculos';
import { formatarQuando, primeiroNome, resumo, RISCO } from '../comum/textos';
import { Moldura } from '../conta/partes';

type Props = {
  sessao: Sessao;
  aoSair: () => void;
  aoAbrirAlerta: (id: string) => void;
};

// Alertas novos chegam sem a pessoa precisar recarregar a tela.
export const INTERVALO_ATUALIZAR_MS = 30_000;

type Dados = {
  protegidos: Protegido[];
  pendentes: Alerta[];
  decididos: Alerta[];
};

export function PainelGuardiao({ sessao, aoSair, aoAbrirAlerta }: Props) {
  const { token } = sessao;
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);

  // Atualiza 30 s DEPOIS que a consulta anterior termina: uma consulta lenta nunca derruba a outra.
  useEffect(() => {
    let ativo = true;
    let timer: number | undefined;
    const agendar = () => {
      timer = window.setTimeout(() => setTentativa((t) => t + 1), INTERVALO_ATUALIZAR_MS);
    };
    Promise.all([listarProtegidos(token), listarAlertas(token, 'pendente'), listarAlertas(token, 'decidido')])
      .then(([protegidos, pendentes, decididos]) => {
        if (!ativo) return;
        setDados({ protegidos, pendentes, decididos });
        setErro('');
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
  }, [token, aoSair, tentativa]);

  return (
    <Moldura aoVoltarAoInicio={() => setTentativa((t) => t + 1)} aoSair={aoSair}>
      <h1>Olá, {primeiroNome(sessao.usuario.nome)}!</h1>
      {/* Já tem dados na tela, mas a última atualização falhou: mantém o que tinha e avisa. */}
      {dados && erro && (
        <div className="caixa aguarde aviso-atualizar" role="alert">
          <p>Não deu para atualizar agora. {erro}</p>
          <button type="button" className="link" onClick={() => setTentativa((t) => t + 1)}>
            Tentar de novo
          </button>
        </div>
      )}

      {erro && !dados ? (
        <div className="bloco">
          <p className="aviso-erro" role="alert">
            {erro}
          </p>
          <button type="button" className="botao secundario" onClick={() => setTentativa((t) => t + 1)}>
            Tentar de novo
          </button>
        </div>
      ) : !dados ? (
        <p className="carregando" role="status">
          Carregando…
        </p>
      ) : dados.protegidos.length === 0 ? (
        <div className="caixa destaque">
          <h2>Ninguém escolheu você ainda</h2>
          <p>
            Por segurança, quem escolhe o familiar é a própria pessoa protegida. Peça para ela entrar no Rede de
            Confiança e escolher você por este e-mail:
          </p>
          <p className="dominio">{sessao.usuario.email}</p>
        </div>
      ) : (
        <>
          <p className="apoio">
            Você cuida de {dados.protegidos.map((p) => primeiroNome(p.nome)).join(', ')}. A IA só sugere: quem decide é
            você.
          </p>

          <section className="secao primeira" aria-labelledby="titulo-pendentes">
            <h2 id="titulo-pendentes">
              Esperando a sua decisão{' '}
              {dados.pendentes.length > 0 && <span className="contador">{dados.pendentes.length}</span>}
            </h2>
            {dados.pendentes.length === 0 ? (
              <p className="caixa vazio">Nenhum alerta esperando. Quando chegar um, ele aparece aqui.</p>
            ) : (
              <ListaAlertas alertas={dados.pendentes} aoAbrir={aoAbrirAlerta} />
            )}
          </section>

          {dados.decididos.length > 0 && (
            <section className="secao" aria-labelledby="titulo-decididos">
              <h2 id="titulo-decididos">Já decididos</h2>
              <ListaAlertas alertas={dados.decididos} aoAbrir={aoAbrirAlerta} />
            </section>
          )}
        </>
      )}
    </Moldura>
  );
}

const SITUACAO: Record<Alerta['status'], string> = {
  pendente: '',
  bloqueado: 'Você bloqueou',
  liberado: 'Você liberou',
};

function ListaAlertas({ alertas, aoAbrir }: { alertas: Alerta[]; aoAbrir: (id: string) => void }) {
  return (
    <ul className="lista-alertas">
      {alertas.map((a) => (
        <li key={a.id}>
          <button type="button" onClick={() => aoAbrir(a.id)}>
            <span className="quem">{primeiroNome(a.protegido.nome)} recebeu:</span>
            <span className="resumo">{resumo(a.mensagem)}</span>
            <span className="rodape">
              {a.status === 'pendente' ? (
                <span className={`chip risco-${a.classificacao.nivelRisco}`}>
                  {RISCO[a.classificacao.nivelRisco].curto}
                </span>
              ) : (
                <span className={`chip ${a.status}`}>{SITUACAO[a.status]}</span>
              )}
              <span className="quando">{formatarQuando(a.criadoEm)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
