// "Recebi uma mensagem estranha": a pessoa cola a mensagem (e, se souber, quem mandou) e pede a análise.
import { useId, useState, type FormEvent } from 'react';
import { enviarMensagem, type Alerta } from '../../api/alertas';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import type { Sessao } from '../../api/conta';
import { Campo, Moldura } from '../conta/partes';

type Props = {
  sessao: Sessao;
  aoConcluir: (alerta: Alerta) => void;
  aoVoltar: () => void;
  aoSair: () => void;
};

const LIMITE = 5000;

// Botão "Colar" só aparece onde o navegador deixa ler a área de transferência.
const podeColar = () => typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

export function NovaMensagem({ sessao, aoConcluir, aoVoltar, aoSair }: Props) {
  const [mensagem, setMensagem] = useState('');
  const [contato, setContato] = useState('');
  const [erroMensagem, setErroMensagem] = useState('');
  const [erroGeral, setErroGeral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const idMensagem = useId();
  const idDica = useId();
  const idErro = useId();

  async function colar() {
    try {
      const copiado = await navigator.clipboard.readText();
      if (copiado.trim()) {
        setMensagem(copiado.slice(0, LIMITE));
        setErroMensagem('');
      } else {
        setErroMensagem('Não tem nada copiado. Copie a mensagem primeiro.');
      }
    } catch {
      setErroMensagem('Não deu para colar sozinho. Segure o dedo na caixa abaixo e toque em "Colar".');
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErroGeral('');
    if (!mensagem.trim()) return setErroMensagem('Cole ou escreva a mensagem que você recebeu.');
    setErroMensagem('');
    setEnviando(true);
    try {
      const contatoLimpo = contato.trim();
      aoConcluir(await enviarMensagem(sessao.token, { mensagem, ...(contatoLimpo ? { contato: contatoLimpo } : {}) }));
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 401) return aoSair();
      setErroGeral(erro instanceof ErroApi ? erro.message : SEM_CONEXAO);
      setEnviando(false);
    }
  }

  return (
    <Moldura aoVoltarAoInicio={aoVoltar} aoSair={aoSair}>
      <button type="button" className="voltar" onClick={aoVoltar}>
        <span aria-hidden="true">←</span> Voltar
      </button>
      <h1>Recebi uma mensagem estranha</h1>
      <p className="apoio">Mostre aqui antes de pagar ou responder. Ninguém é avisado sem você enviar.</p>

      <form onSubmit={enviar} noValidate>
        {erroGeral && (
          <p className="aviso-erro" role="alert">
            {erroGeral}
          </p>
        )}

        <div>
          <div className="rotulo-com-acao">
            <label className="rotulo" htmlFor={idMensagem}>
              A mensagem
            </label>
            {podeColar() && (
              <button type="button" className="botao-colar" onClick={colar} disabled={enviando}>
                Colar
              </button>
            )}
          </div>
          <textarea
            id={idMensagem}
            value={mensagem}
            onChange={(e) => setMensagem(e.target.value)}
            rows={6}
            maxLength={LIMITE}
            placeholder="Ex.: Oi mãe, troquei de número. Pode me fazer um Pix?"
            aria-invalid={erroMensagem ? true : undefined}
            aria-describedby={[idDica, erroMensagem ? idErro : ''].filter(Boolean).join(' ')}
          />
          <p className="dica" id={idDica}>
            No WhatsApp: segure o dedo na mensagem, toque em Copiar e depois em Colar aqui.
          </p>
          {erroMensagem && (
            <p className="erro-campo" id={idErro}>
              {erroMensagem}
            </p>
          )}
        </div>

        <Campo
          rotulo="Quem mandou? (se souber)"
          tipo="text"
          valor={contato}
          aoMudar={setContato}
          dica="O número ou o nome que aparece. Assim vemos se outras famílias já bloquearam."
          autoComplete="off"
        />

        {enviando && (
          <p className="caixa aguarde" role="status">
            Analisando… leva alguns segundos. <strong>Enquanto isso, não pague nada.</strong>
          </p>
        )}

        <button type="submit" className="botao principal grande" disabled={enviando}>
          {enviando ? 'Analisando…' : 'Analisar a mensagem'}
        </button>
      </form>
    </Moldura>
  );
}
