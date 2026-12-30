import { act, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PaginaInicial } from './PaginaInicial';

const html = renderToStaticMarkup(<PaginaInicial aoEntrar={() => {}} aoCriarConta={() => {}} />);

describe('PaginaInicial', () => {
  it('fala do produto: golpe, IA que avalia e família que decide', () => {
    expect(html).toContain('Antes de pagar, <em>chame a família.</em>');
    expect(html).toContain('A IA sugere. A <em>família decide.</em>');
    expect(html).toContain('A IA nunca libera um pagamento sozinha.');
  });

  it('tem um único título principal (h1)', () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it('não tem números inventados nem as partes que foram tiradas do protótipo', () => {
    expect(html).not.toMatch(/12 mil|4,9|kicker|Feito para idosos/);
  });

  it('começa na tela 1 e oferece entrar e criar conta', () => {
    expect(html).toContain('data-step="1"');
    expect(html).toMatch(/<button[^>]*>Entrar<\/button>/);
    expect(html).toMatch(/<button[^>]*>Criar conta<\/button>/);
  });
});

describe('menos movimento pedido no sistema', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // Vai da tela 1 até a 4 com o teclado e devolve o texto da IA logo ao chegar.
  function textoDaIaAoChegar(menosMovimento: boolean): string {
    vi.stubGlobal('matchMedia', () => ({ matches: menosMovimento }));
    const { container } = render(<PaginaInicial aoEntrar={() => {}} aoCriarConta={() => {}} />);
    for (let i = 0; i < 3; i++) {
      fireEvent.keyDown(window, { key: 'ArrowDown' });
      act(() => {
        vi.advanceTimersByTime(i === 2 ? 0 : 2000);
      });
    }
    expect(container.querySelector('.inicio')?.getAttribute('data-step')).toBe('4');
    return container.querySelector('.typed')?.textContent ?? '';
  }

  it('o texto da IA aparece inteiro, sem o efeito de digitação', () => {
    expect(textoDaIaAoChegar(true)).toContain('Não faça o Pix');
  });

  it('sem o pedido, o texto começa vazio e é digitado', () => {
    expect(textoDaIaAoChegar(false)).toBe('');
  });
});
