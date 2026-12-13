import { useState } from 'react';
import { PaginaInicial } from './paginas/inicial/PaginaInicial';

type Tela = 'inicio' | 'entrar' | 'cadastro';

export function App() {
  const [tela, setTela] = useState<Tela>('inicio');

  if (tela === 'inicio') {
    return <PaginaInicial aoEntrar={() => setTela('entrar')} aoCriarConta={() => setTela('cadastro')} />;
  }

  // As telas de entrar e de cadastro chegam nos próximos commits desta branch.
  return (
    <main style={{ padding: 32, fontFamily: 'system-ui, sans-serif' }}>
      <h1>{tela === 'entrar' ? 'Entrar' : 'Criar conta'}</h1>
      <p>Esta tela está em construção.</p>
      <button type="button" onClick={() => setTela('inicio')}>
        Voltar ao início
      </button>
    </main>
  );
}
