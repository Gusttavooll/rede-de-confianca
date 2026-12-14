import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import { entrar, type Perfil, type Sessao } from '../../api/conta';
import { Campo, EscolhaPerfil, Moldura, errosPorCampo } from './partes';

type Props = {
  aoConcluir: (sessao: Sessao) => void;
  aoIrParaCriarConta: () => void;
  aoVoltarAoInicio: () => void;
};

export function Entrar({ aoConcluir, aoIrParaCriarConta, aoVoltarAoInicio }: Props) {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Resposta que chega depois de a pessoa sair desta tela é ignorada (não pode trocar a sessão atual).
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const faltando: Record<string, string> = {};
    if (!perfil) faltando.perfil = 'Escolha uma das duas opções.';
    if (!email.trim()) faltando.email = 'Escreva o seu e-mail.';
    if (!senha) faltando.senha = 'Escreva a sua senha.';
    setErros(faltando);
    setErroGeral('');
    if (Object.keys(faltando).length > 0 || !perfil) return;

    setEnviando(true);
    try {
      const nova = await entrar({ perfil, email: email.trim(), senha });
      if (montado.current) aoConcluir(nova);
    } catch (erro) {
      if (erro instanceof ErroApi && erro.detalhes.length > 0) setErros(errosPorCampo(erro.detalhes));
      // 401: a API usa a mesma mensagem para e-mail inexistente e senha errada (não revela quem tem conta).
      // Aqui só lembra que o perfil também precisa ser o mesmo da conta.
      const mensagem =
        erro instanceof ErroApi
          ? erro.status === 401
            ? `${erro.message} Confira também se escolheu a opção certa em "Quem é você?".`
            : erro.message
          : SEM_CONEXAO;
      setErroGeral(mensagem);
      setEnviando(false);
    }
  }

  return (
    <Moldura aoVoltarAoInicio={aoVoltarAoInicio}>
      <h1>Entrar</h1>
      <p className="apoio">Que bom ter você de volta.</p>
      <form onSubmit={enviar} noValidate>
        {erroGeral && (
          <p className="aviso-erro" role="alert">
            {erroGeral}
          </p>
        )}
        <EscolhaPerfil valor={perfil} aoMudar={setPerfil} erro={erros.perfil} />
        <Campo
          obrigatorio
          rotulo="Seu e-mail"
          tipo="email"
          valor={email}
          aoMudar={setEmail}
          erro={erros.email}
          autoComplete="email"
        />
        <Campo
          obrigatorio
          rotulo="Sua senha"
          tipo={mostrarSenha ? 'text' : 'password'}
          valor={senha}
          aoMudar={setSenha}
          erro={erros.senha}
          autoComplete="current-password"
          depois={
            <label className="mostrar">
              <input type="checkbox" checked={mostrarSenha} onChange={(e) => setMostrarSenha(e.target.checked)} />
              Mostrar a senha
            </label>
          }
        />
        <button type="submit" className="botao principal" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="troca">
        Ainda não tem conta?{' '}
        <button type="button" className="link" onClick={aoIrParaCriarConta}>
          Criar conta
        </button>
      </p>
    </Moldura>
  );
}
