// Peças comuns às telas de entrar e criar conta.
import { useId, type ReactNode } from 'react';
import type { Perfil } from '../../api/conta';
import '../../estilo/app.css';

export function Moldura({
  aoVoltarAoInicio,
  aoSair,
  children,
}: {
  aoVoltarAoInicio: () => void;
  aoSair?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="app">
      <header className="topo">
        <button type="button" className="marca" onClick={aoVoltarAoInicio}>
          <i aria-hidden="true" />
          Rede de Confiança
        </button>
        {aoSair && (
          <button type="button" className="sair" onClick={aoSair}>
            Sair
          </button>
        )}
      </header>
      <main>
        <div className="cartao">{children}</div>
      </main>
    </div>
  );
}

const OPCOES: { valor: Perfil; titulo: string; texto: string }[] = [
  { valor: 'protegido', titulo: 'Sou eu que recebo as mensagens', texto: 'Quero conferir antes de pagar.' },
  { valor: 'guardiao', titulo: 'Sou o familiar', texto: 'Vou receber os alertas e decidir.' },
];

export function EscolhaPerfil({
  valor,
  aoMudar,
  erro,
}: {
  valor: Perfil | null;
  aoMudar: (p: Perfil) => void;
  erro?: string;
}) {
  const nome = useId();
  const idErro = useId();
  return (
    <fieldset aria-describedby={erro ? idErro : undefined}>
      <legend>Quem é você?</legend>
      <div className="perfis" role="radiogroup" aria-required="true" aria-label="Quem é você?">
        {OPCOES.map((o) => (
          <label key={o.valor} className="perfil">
            <input
              type="radio"
              name={nome}
              value={o.valor}
              checked={valor === o.valor}
              onChange={() => aoMudar(o.valor)}
            />
            <span>
              <strong>{o.titulo}</strong>
              <span>{o.texto}</span>
            </span>
          </label>
        ))}
      </div>
      {erro && (
        <p className="erro-campo" id={idErro}>
          {erro}
        </p>
      )}
    </fieldset>
  );
}

export function Campo({
  rotulo,
  tipo,
  valor,
  aoMudar,
  erro,
  dica,
  autoComplete,
  depois,
  obrigatorio,
}: {
  rotulo: string;
  tipo: 'text' | 'email' | 'password';
  valor: string;
  aoMudar: (v: string) => void;
  erro?: string;
  dica?: string;
  autoComplete: string;
  depois?: ReactNode;
  // Avisa o leitor de tela que o campo é obrigatório (a conferência continua sendo a nossa, com mensagem clara).
  obrigatorio?: boolean;
}) {
  const id = useId();
  const idDica = useId();
  const idErro = useId();
  const descricao = [dica ? idDica : '', erro ? idErro : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label className="rotulo" htmlFor={id}>
        {rotulo}
      </label>
      <input
        id={id}
        type={tipo}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        autoComplete={autoComplete}
        aria-required={obrigatorio || undefined}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao}
      />
      {dica && (
        <p className="dica" id={idDica}>
          {dica}
        </p>
      )}
      {erro && (
        <p className="erro-campo" id={idErro}>
          {erro}
        </p>
      )}
      {depois}
    </div>
  );
}

// Junta os problemas que a API apontou em cada campo ({ campo, problema } -> { campo: problema }).
export function errosPorCampo(detalhes: { campo: string; problema: string }[]) {
  const erros: Record<string, string> = {};
  for (const d of detalhes) erros[d.campo] ??= d.problema;
  return erros;
}
