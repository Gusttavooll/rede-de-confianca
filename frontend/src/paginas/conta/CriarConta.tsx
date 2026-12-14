import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ErroApi, SEM_CONEXAO } from '../../api/cliente';
import { criarConta, type Perfil, type Sessao } from '../../api/conta';
import { Campo, EscolhaPerfil, Moldura, errosPorCampo } from './partes';

type Props = {
  aoConcluir: (sessao: Sessao) => void;
  aoIrParaEntrar: () => void;
  aoVoltarAoInicio: () => void;
};

export function CriarConta({ aoConcluir, aoIrParaEntrar, aoVoltarAoInicio }: Props) {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [nome, setNome] = useState('');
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
    // Confere o básico aqui, para a pessoa não esperar o servidor por um campo vazio.
    const faltando: Record<string, string> = {};
    if (!perfil) faltando.perfil = 'Escolha uma das duas opções.';
    if (nome.trim().length < 2) faltando.nome = 'Escreva o seu nome.';
    if (!email.trim()) faltando.email = 'Escreva o seu e-mail.';
    if (senha.length < 8) faltando.senha = 'A senha precisa ter pelo menos 8 letras ou números.';
    setErros(faltando);
    setErroGeral('');
    if (Object.keys(faltando).length > 0 || !perfil) return;

    setEnviando(true);
    try {
      const nova = await criarConta({ perfil, nome: nome.trim(), email: email.trim(), senha });
      if (montado.current) aoConcluir(nova);
    } catch (erro) {
      if (erro instanceof ErroApi && erro.detalhes.length > 0) setErros(errosPorCampo(erro.detalhes));
      setErroGeral(erro instanceof ErroApi ? erro.message : SEM_CONEXAO);
      setEnviando(false);
    }
  }

  return (
    <Moldura aoVoltarAoInicio={aoVoltarAoInicio}>
      <h1>Criar conta</h1>
      <p className="apoio">Leva menos de um minuto.</p>
      <form onSubmit={enviar} noValidate>
        {erroGeral && (
          <p className="aviso-erro" role="alert">
            {erroGeral}
          </p>
        )}
        <EscolhaPerfil valor={perfil} aoMudar={setPerfil} erro={erros.perfil} />
        <Campo obrigatorio rotulo="Seu nome" tipo="text" valor={nome} aoMudar={setNome} erro={erros.nome} autoComplete="name" />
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
          rotulo="Crie uma senha"
          tipo={mostrarSenha ? 'text' : 'password'}
          valor={senha}
          aoMudar={setSenha}
          erro={erros.senha}
          dica="Pelo menos 8 letras ou números."
          autoComplete="new-password"
          depois={
            <label className="mostrar">
              <input type="checkbox" checked={mostrarSenha} onChange={(e) => setMostrarSenha(e.target.checked)} />
              Mostrar a senha
            </label>
          }
        />
        <button type="submit" className="botao principal" disabled={enviando}>
          {enviando ? 'Criando a conta…' : 'Criar conta'}
        </button>
      </form>
      <p className="troca">
        Já tem conta?{' '}
        <button type="button" className="link" onClick={aoIrParaEntrar}>
          Entrar
        </button>
      </p>
    </Moldura>
  );
}
