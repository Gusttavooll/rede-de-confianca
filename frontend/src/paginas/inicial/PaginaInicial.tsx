import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import './inicial.css';

// Página de apresentação: 5 telas que trocam com a roda do mouse, as setas, o toque ou as bolinhas.
// Veio do protótipo visual do projeto; o CSS (inicial.css) fica todo sob .inicio.

const TOTAL = 5;
const TRAVA_MS = 1100; // tempo da transição: ignora novos pedidos até ela terminar
const PUXAR_MS = 260; // 1 -> 2: o zoom começa enquanto o braço ainda está subindo
const TEXTO_IA =
  'Cuidado: tem sinais do golpe do falso parente. Não faça o Pix. Ligue para o seu filho no número antigo. A Ana, sua guardiã, já foi avisada.';

type Props = {
  aoEntrar: () => void;
  aoCriarConta: () => void;
};

// Variáveis CSS (--i, --z, --n) usadas pelas animações.
const vars = (v: Record<string, string | number>) => v as CSSProperties;

// Lido na hora do uso: a pessoa pode mudar a opção do sistema com a página aberta.
const querMenosMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// A tela da IA (tela 4) nasce exatamente no retângulo da tela do celular (tela 3) e se expande.
function medirTelaDoCelular(ai: HTMLElement, tela: HTMLElement, painel: HTMLElement) {
  const r = tela.getBoundingClientRect();
  const p = painel.getBoundingClientRect();
  ai.style.setProperty('--st', `${r.top - p.top}px`);
  ai.style.setProperty('--sr', `${p.right - r.right}px`);
  ai.style.setProperty('--sb', `${p.bottom - r.bottom}px`);
  ai.style.setProperty('--sl', `${r.left - p.left}px`);
  void getComputedStyle(ai).clipPath; // aplica já, para a transição partir daqui
}

const ALTURA_DESENHO = 620;
const FOLGA = 16; // entre o texto, o desenho e o aviso "Role para continuar"
const ESCALA_MINIMA = 0.27; // menor que isso não dá para entender o desenho

// Ajusta a ilustração à janela. No celular ela fica abaixo do texto, no espaço que sobrar; se sobrar pouco,
// some, para nunca atrapalhar a leitura.
function ajustarDesenho(visual: HTMLElement, painel: HTMLElement, passo: number) {
  if (innerWidth > 900) {
    const s = Math.min(1, (innerHeight - 140) / ALTURA_DESENHO, (innerWidth * 0.4) / 480);
    visual.style.setProperty('--s', s.toFixed(3));
    visual.style.removeProperty('--y');
    delete visual.dataset.semEspaco;
    return;
  }
  const texto = painel.querySelector<HTMLElement>(`.copy[data-for="${passo}"]`);
  const aviso = painel.querySelector<HTMLElement>('.hint');
  if (passo > 3 || !texto || !aviso) return; // nas telas 4 e 5 a ilustração não aparece

  // Na tela 1, as pessoas ocupam só o meio do desenho; nas telas 2 e 3, o celular ocupa tudo.
  const [topo, altura] = passo === 1 ? [190, 360] : [0, ALTURA_DESENHO];
  const inicio = texto.offsetTop + texto.offsetHeight + FOLGA;
  const fim = (aviso.offsetHeight > 0 ? aviso.offsetTop : painel.clientHeight) - FOLGA;
  const s = Math.min(0.55, (fim - inicio) / altura);
  visual.toggleAttribute('data-sem-espaco', s < ESCALA_MINIMA);
  if (s < ESCALA_MINIMA) return;
  const centro = (inicio + fim) / 2 + (ALTURA_DESENHO / 2 - (topo + altura / 2)) * s;
  visual.style.setProperty('--s', s.toFixed(3));
  visual.style.setProperty('--y', `${Math.round(centro)}px`);
}

const Check = () => (
  <b>
    <svg viewBox="0 0 24 24" fill="none" stroke="#137A43" strokeWidth="3.5" strokeLinecap="round">
      <path d="M5 12l5 5L20 7" />
    </svg>
  </b>
);
const Alerta = () => (
  <i>
    <svg viewBox="0 0 24 24" fill="none" stroke="#137A43" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4L2.5 20h19z" />
      <path d="M12 10v4M12 17.2v.1" />
    </svg>
  </i>
);
const Seta = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export function PaginaInicial({ aoEntrar, aoCriarConta }: Props) {
  const [passo, setPasso] = useState(1);
  const [origem, setOrigem] = useState<number | null>(null);
  const [puxando, setPuxando] = useState(false);

  const passoRef = useRef(1);
  const travadoRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const painelRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const telaCelularRef = useRef<HTMLDivElement>(null);
  const aiRef = useRef<HTMLDivElement>(null);
  const digitadoRef = useRef<HTMLSpanElement>(null);

  const agendar = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  // Efeito de digitação da resposta da IA (só ao chegar na tela 4 vindo da 3).
  // Com menos movimento pedido no sistema, o texto aparece inteiro.
  const digitarIA = useCallback(() => {
    const el = digitadoRef.current;
    if (!el || querMenosMovimento()) return;
    el.textContent = '';
    let i = 0;
    agendar(() => {
      const id = window.setInterval(() => {
        el.textContent = TEXTO_IA.slice(0, ++i);
        if (i >= TEXTO_IA.length) window.clearInterval(id);
      }, 22);
      timersRef.current.push(id);
    }, 1500);
  }, [agendar]);

  const irPara = useCallback(
    (alvo: number) => {
      const destino = Math.min(TOTAL, Math.max(1, alvo));
      const atual = passoRef.current;
      if (destino === atual || travadoRef.current) return;
      travadoRef.current = true;

      const concluir = () => {
        if (atual === 3 && aiRef.current && telaCelularRef.current && painelRef.current) {
          medirTelaDoCelular(aiRef.current, telaCelularRef.current, painelRef.current);
        }
        passoRef.current = destino;
        if (visualRef.current && painelRef.current) ajustarDesenho(visualRef.current, painelRef.current, destino);
        setOrigem(atual);
        setPasso(destino);
        if (destino === 1) setPuxando(false);
        if (destino === 4 && atual === 3) digitarIA();
        agendar(() => {
          travadoRef.current = false;
        }, TRAVA_MS);
      };

      if (atual === 1 && destino > 1) {
        setPuxando(true);
        agendar(concluir, PUXAR_MS);
      } else {
        concluir();
      }
    },
    [agendar, digitarIA],
  );

  useEffect(() => {
    const visual = visualRef.current;
    const aoRedimensionar = () => {
      if (visual && painelRef.current) ajustarDesenho(visual, painelRef.current, passoRef.current);
      if (passoRef.current === 3 && aiRef.current && telaCelularRef.current && painelRef.current) {
        medirTelaDoCelular(aiRef.current, telaCelularRef.current, painelRef.current);
      }
    };
    const aoRolar = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > 18) irPara(passoRef.current + Math.sign(e.deltaY));
    };
    const aoTeclar = (e: KeyboardEvent) => {
      // Espaço num botão focado deve apertar o botão, não trocar de tela.
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) return;
      const proxima = ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key);
      const anterior = ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key);
      if (!proxima && !anterior) return;
      // Sem isto, a tecla também rola a moldura por dentro e o topo da página some.
      e.preventDefault();
      irPara(passoRef.current + (proxima ? 1 : -1));
    };
    let toqueY: number | null = null;
    const aoTocar = (e: TouchEvent) => {
      toqueY = e.touches[0]?.clientY ?? null;
    };
    const aoSoltar = (e: TouchEvent) => {
      const fim = e.changedTouches[0]?.clientY;
      if (toqueY === null || fim === undefined) return;
      const d = toqueY - fim;
      if (Math.abs(d) > 40) irPara(passoRef.current + Math.sign(d));
      toqueY = null;
    };

    aoRedimensionar();
    // A fonte chega depois e muda a altura do texto: mede de novo.
    void document.fonts?.ready.then(aoRedimensionar);
    window.addEventListener('resize', aoRedimensionar);
    window.addEventListener('wheel', aoRolar, { passive: true });
    window.addEventListener('keydown', aoTeclar);
    window.addEventListener('touchstart', aoTocar, { passive: true });
    window.addEventListener('touchend', aoSoltar);
    const timers = timersRef.current;
    return () => {
      window.removeEventListener('resize', aoRedimensionar);
      window.removeEventListener('wheel', aoRolar);
      window.removeEventListener('keydown', aoTeclar);
      window.removeEventListener('touchstart', aoTocar);
      window.removeEventListener('touchend', aoSoltar);
      timers.forEach((id) => {
        window.clearTimeout(id);
        window.clearInterval(id);
      });
    };
  }, [irPara]);

  const copia = (n: number) => `copy${n === passo ? ' on' : ''}${n < passo ? ' past' : ''}`;

  return (
    <div
      className="inicio"
      data-step={passo}
      data-from={origem ?? undefined}
      data-phase={puxando ? 'pull' : undefined}
    >
      <div
        className="panel"
        ref={painelRef}
        onScroll={(e) => {
          // A moldura nunca rola: o foco de um botão escondido também tentaria rolar até ele.
          e.currentTarget.scrollTop = 0;
          e.currentTarget.scrollLeft = 0;
        }}
      >
        <div className="blob a" />
        <div className="blob b" />

        <header className="top">
          <a
            className="brand"
            href="#inicio"
            aria-label="Rede de Confiança, início"
            onClick={(e) => {
              e.preventDefault();
              irPara(1);
            }}
          >
            <span className="orb" />
            Rede de Confiança
          </a>
          <nav className="auth" aria-label="Conta">
            <button type="button" className="btn ghost sm" onClick={aoEntrar}>
              Entrar
            </button>
            <button type="button" className="btn primary sm" onClick={aoCriarConta}>
              Criar conta
            </button>
          </nav>
        </header>

        {/* Tela 1 */}
        <section className={copia(1)} data-for="1" aria-hidden={passo !== 1} inert={passo !== 1}>
          <h1 className="line" style={vars({ '--i': 1 })}>
            Antes de pagar, <em>chame a família.</em>
          </h1>
          <p className="line lead" style={vars({ '--i': 2 })}>
            Recebeu uma mensagem estranha pedindo dinheiro? Cole aqui. A inteligência artificial avalia o risco e um
            familiar de confiança decide junto com você.
          </p>
          <div className="line btns" style={vars({ '--i': 3 })}>
            <button type="button" className="btn primary" onClick={() => irPara(2)}>
              Ver como funciona
            </button>
            <button type="button" className="btn ghost" onClick={aoCriarConta}>
              Criar minha conta
            </button>
          </div>
        </section>

        {/* Tela 2 */}
        <section className={copia(2)} data-for="2" aria-hidden={passo !== 2} inert={passo !== 2}>
          <div className="group">
            <h2 className="line" style={vars({ '--i': 0 })}>
              O golpe começa numa <em>conversa.</em>
            </h2>
            <p className="line" style={vars({ '--i': 1 })}>
              O golpista finge ser um filho, o banco ou uma loja, e pede dinheiro com pressa.
            </p>
          </div>
          <div className="group">
            <h3 className="line" style={vars({ '--i': 2 })}>
              Na dúvida, não pague: mostre
            </h3>
            <p className="line" style={vars({ '--i': 3 })}>
              Copie a mensagem e cole no Rede de Confiança antes de fazer qualquer Pix.
            </p>
          </div>
          <ul className="group checks">
            {['Falso parente com número novo', 'Falsa central do banco', 'Links e prêmios falsos', 'Pedido de código do WhatsApp'].map(
              (texto, i) => (
                <li key={texto} className="line" style={vars({ '--i': i + 4 })}>
                  <Check />
                  {texto}
                </li>
              ),
            )}
          </ul>
        </section>

        {/* Tela 3 */}
        <section className={copia(3)} data-for="3" aria-hidden={passo !== 3} inert={passo !== 3}>
          <div className="group">
            <h2 className="line" style={vars({ '--i': 0 })}>
              A IA avalia o <em>risco.</em>
            </h2>
            <p className="line" style={vars({ '--i': 1 })}>
              Em segundos, ela compara com os golpes mais comuns, confere os links e vê se o número já foi bloqueado por
              outra família.
            </p>
            <p className="line" style={vars({ '--i': 2 })}>
              E explica tudo em palavras simples.
            </p>
          </div>
          <div className="group stats">
            <div className="stat line" style={vars({ '--i': 3 })}>
              <strong>3</strong>
              <span>verificações em cada mensagem</span>
            </div>
            <div className="stat line" style={vars({ '--i': 4 })}>
              <strong>8</strong>
              <span>tipos de golpe conhecidos</span>
            </div>
          </div>
          <div className="group">
            <p className="line" style={vars({ '--i': 5, marginBottom: '16px' })}>
              Grátis, para a família toda.
            </p>
            <div className="line btns" style={vars({ '--i': 6 })}>
              <button type="button" className="btn primary" onClick={aoCriarConta}>
                Criar minha conta
              </button>
              <button type="button" className="btn ghost" onClick={() => irPara(1)}>
                Voltar ao início
              </button>
            </div>
          </div>
        </section>

        {/* Ilustração compartilhada pelas telas 1 a 3 */}
        <div className="visual" aria-hidden="true" ref={visualRef}>
          <svg className="arc" viewBox="0 0 360 120">
            <path d="M20 110 C 90 0, 270 0, 340 110" />
          </svg>
          <div className="person a">
            <div className="body" />
            <div className="head">
              <span className="mouth" />
            </div>
            <div className="arm">
              <span className="hand" />
              <span className="mini">
                <i />
              </span>
            </div>
          </div>
          <div className="person b">
            <div className="body" />
            <div className="head">
              <span className="mouth" />
            </div>
            <div className="arm">
              <span className="hand" />
            </div>
          </div>

          {/* camada 3D: celular, conteúdo e mão giram juntos */}
          <div className="device">
            <div className="holder back">
              <span className="sleeve" />
              <span className="palm" />
            </div>
            <div className="phone-edge" />
            <div className="phone">
              <div className="screen" ref={telaCelularRef}>
                <div className="notch" />
              </div>
            </div>

            <div className="ph-head chat">
              <span className="av" />
              <span className="t">
                Número novo<small>● diz ser o seu filho</small>
              </span>
            </div>
            <div className="ph-head prof">
              <span className="t" style={{ fontSize: '16px' }}>
                Resultado da análise<small>Rede de Confiança</small>
              </span>
            </div>

            <div className="bubble in b1">Oi, mãe! Troquei de número.</div>
            <div className="bubble out b2">Filho? Já salvei aqui.</div>
            <div className="bubble in b3">Me faz um Pix hoje? É urgente.</div>
            <div className="bubble out b4">Quanto, filho?</div>
            <div className="typing">
              <i />
              <i />
              <i />
            </div>
            <div className="ph-input">
              Escreva uma mensagem…
              <b>
                <Seta />
              </b>
            </div>

            <div className="holder front">
              <span className="thumb" />
              <span className="f f1" />
              <span className="f f2" />
              <span className="f f3" />
              <span className="f f4" />
            </div>

            <div className="card">
              <div className="av" />
              <div>
                <strong>Não faça o Pix</strong>
                <span>Pedido de R$ 1.250</span>
                <div className="chips">
                  <em>Pix</em>
                  <em>Falso parente</em>
                </div>
              </div>
            </div>
            <div className="score">
              <div className="ring">
                <svg viewBox="0 0 100 100">
                  <circle className="track" cx="50" cy="50" r="42" fill="none" strokeWidth="9" />
                  <circle className="val" cx="50" cy="50" r="42" fill="none" strokeWidth="9" />
                </svg>
                <b style={{ fontSize: '22px' }}>Alto</b>
              </div>
              <div className="lbl">
                <strong>Risco</strong>Sinais fortes de golpe
              </div>
            </div>
            <div className="rows">
              <div>
                <Alerta />
                Pede dinheiro com urgência
              </div>
              <div>
                <i>
                  <svg viewBox="0 0 24 24" fill="none" stroke="#137A43" strokeWidth="2.6" strokeLinecap="round">
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3 20c0-3 3-5 6-5s6 2 6 5M17 11l2 2 3-4" />
                  </svg>
                </i>
                Seu familiar já foi avisado
              </div>
              <div>
                <Alerta />
                Diz que trocou de número
              </div>
            </div>
            <div className="glare" />
          </div>
        </div>

        {/* Tela 4: dentro do celular, a IA */}
        <div className="ai" ref={aiRef} aria-hidden={passo !== 4}>
          <div className="glow" />
          <div className="ai-app">
            <div className="ai-head">
              <span className="orb" />
              <div>
                <strong>Análise da IA</strong>
                <span>conferindo a mensagem</span>
              </div>
            </div>
            <div className="msg user">Recebi isto: “Mãe, troquei de número. Me faz um Pix de R$ 1.250?”</div>
            <div className="msg bot">
              <span className="typed" ref={digitadoRef}>
                {TEXTO_IA}
              </span>
            </div>
            <div className="pro">
              <span className="av" />
              <div>
                <strong>Ana · sua guardiã</strong>
                <small>Avisada agora · vai decidir: bloquear ou liberar</small>
              </div>
              <b>Alto</b>
            </div>
            <div className="ai-input">
              Cole a mensagem estranha…
              <span className="chips">
                <em>Colar</em>
                <em>Número</em>
              </span>
              <b>
                <Seta />
              </b>
            </div>
          </div>
        </div>

        <section className={copia(4)} data-for="4" aria-hidden={passo !== 4} inert={passo !== 4}>
          <h2 className="line" style={vars({ '--i': 1 })}>
            A IA sugere. A <em>família decide.</em>
          </h2>
          <p className="line lead" style={vars({ '--i': 2 })}>
            O familiar recebe o alerta com o risco e os sinais, e escolhe bloquear ou liberar. A IA nunca libera um
            pagamento sozinha.
          </p>
          <ul className="group checks">
            {['Explica o risco em palavras simples', 'Nunca abre os links da mensagem', 'Número bloqueado protege todas as famílias'].map(
              (texto, i) => (
                <li key={texto} className="line" style={vars({ '--i': i + 3 })}>
                  <Check />
                  {texto}
                </li>
              ),
            )}
          </ul>
          <div className="line btns" style={vars({ '--i': 6 })}>
            <button type="button" className="btn primary" onClick={aoCriarConta}>
              Experimentar agora
            </button>
            <button type="button" className="btn ghost" onClick={() => irPara(1)}>
              Voltar ao início
            </button>
          </div>
        </section>

        {/* Tela 5: criar conta */}
        {/* inert: o que não está na tela também sai da ordem do Tab (nada de botão invisível). */}
        <div className="final" aria-hidden={passo !== 5} inert={passo !== 5}>
          <div className="rings">
            <i />
            <i />
            <i />
          </div>
          {[
            { tipo: '', left: '14%', top: '22%', z: '58px', chk: true },
            { tipo: 'alt', left: '80%', top: '18%', z: '48px', chk: false },
            { tipo: 'dark', left: '8%', top: '64%', z: '46px', chk: true },
            { tipo: '', left: '86%', top: '62%', z: '62px', chk: false },
            { tipo: 'alt', left: '24%', top: '84%', z: '40px', chk: true },
            { tipo: 'dark', left: '72%', top: '86%', z: '44px', chk: false },
            { tipo: 'dark', left: '30%', top: '10%', z: '36px', chk: true },
            { tipo: 'alt', left: '66%', top: '8%', z: '40px', chk: false },
          ].map((no, n) => (
            <span
              key={n}
              className={`node ${no.tipo}`}
              style={vars({ left: no.left, top: no.top, '--z': no.z, '--n': n })}
            >
              <b />
              {no.chk && <span className="chk" />}
            </span>
          ))}
          <div className="final-content">
            <span className="orb" />
            <h2 className="titulo-final">
              Sua família protegida
              <br />
              <em>começa aqui.</em>
            </h2>
            <p>
              Crie sua conta em menos de um minuto. A pessoa protegida escolhe um familiar de confiança para ser o
              guardião.
            </p>
            <div className="cta-wrap">
              <button type="button" className="btn primary cta" onClick={aoCriarConta}>
                Criar conta grátis <Seta />
              </button>
            </div>
            <span className="login">
              Já tem uma conta?{' '}
              <button type="button" onClick={aoEntrar}>
                <b>Entrar</b>
              </button>
            </span>
          </div>
        </div>

        <nav className="dots" aria-label="Partes da apresentação">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Ir para a parte ${n} de ${TOTAL}`}
              aria-current={n === passo ? 'step' : undefined}
              onClick={() => irPara(n)}
            />
          ))}
        </nav>
        <div className="hint">
          <span className="mouse" />
          Role para continuar
        </div>
      </div>
    </div>
  );
}
