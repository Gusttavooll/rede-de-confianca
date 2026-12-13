import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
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
