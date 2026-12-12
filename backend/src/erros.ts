// Tratamento central de erros: nenhum erro derruba o servidor e toda resposta de erro tem o mesmo formato:
// { "erro": "mensagem para a pessoa", "detalhes"?: [...] }
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

// Erro "esperado", com status HTTP e mensagem que pode ser mostrada para quem usa.
export class ErroHttp extends Error {
  constructor(
    public readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroHttp';
  }
}

export const naoEncontrado = (o_que: string) => new ErroHttp(404, `${o_que} não encontrado.`);

export const tratarErros: ErrorRequestHandler = (erro: unknown, _req, res, _next) => {
  // Dados de entrada inválidos (validação com zod).
  if (erro instanceof ZodError) {
    res.status(400).json({
      erro: 'Dados inválidos.',
      detalhes: erro.issues.map((i) => ({ campo: i.path.join('.'), problema: i.message })),
    });
    return;
  }

  if (erro instanceof ErroHttp) {
    res.status(erro.status).json({ erro: erro.message });
    return;
  }

  // JSON malformado ou corpo grande demais (erros do express.json()).
  if (typeof erro === 'object' && erro !== null && 'type' in erro) {
    if (erro.type === 'entity.parse.failed') {
      res.status(400).json({ erro: 'O corpo da requisição não é um JSON válido.' });
      return;
    }
    if (erro.type === 'entity.too.large') {
      res.status(413).json({ erro: 'Conteúdo grande demais.' });
      return;
    }
  }

  // Erro inesperado: registra no log do servidor, mas não expõe detalhes internos.
  console.error('[erro inesperado]', erro);
  res.status(500).json({ erro: 'Erro interno. Tente de novo em instantes.' });
};
