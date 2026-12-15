# Spec: contas dos dois perfis e vínculo com o guardião

**Quem:** a pessoa protegida e o familiar.
**Objetivo:** cada um entra no próprio perfil, e a pessoa protegida escolhe quem vai decidir com ela.
**Rotas:** `/api/auth/*` e `/api/vinculos` · **Telas:** "Criar conta", "Entrar" e o painel da pessoa protegida.

## Critérios de aceite (EARS)

| ID | Critério |
| --- | --- |
| CTA-01 | **Quando** alguém criar uma conta com nome (2 a 100 caracteres), e-mail, senha (8 a 128 caracteres) e um perfil (`protegido` ou `guardiao`), o sistema **deve** criar a conta e já deixá-la logada. |
| CTA-02 | **Se** o e-mail já tiver uma conta nesse perfil, **então** o sistema **deve** recusar o cadastro com uma mensagem clara. |
| CTA-03 | **Quando** alguém entrar com e-mail, senha e perfil corretos, o sistema **deve** devolver um login válido por 7 dias. |
| CTA-04 | **Enquanto** um endereço já tiver feito 60 tentativas de cadastro ou login na janela atual de um minuto, o sistema **deve** recusar novas tentativas com `429` até a janela reiniciar. A janela é fixa (começa na primeira tentativa), não móvel. |
| VIN-01 | **Quando** a pessoa protegida informar o e-mail de um guardião que já tem conta, o sistema **deve** criar o vínculo e mostrar o guardião no painel. |
| VIN-02 | O guardião **não deve** conseguir se vincular sozinho a uma pessoa protegida: só a pessoa protegida escolhe. |
| VIN-03 | **Se** o e-mail não for de um guardião com conta, **então** o sistema **deve** pedir que ele crie a conta primeiro. |
| VIN-04 | **Enquanto** a pessoa protegida já tiver um guardião, o sistema **deve** exigir que ela remova o vínculo atual ("Trocar de pessoa") antes de escolher outro. |

## Cenário principal (BDD)

```gherkin
Cenário: VIN-01 Maria escolhe Ana como guardiã
  Dado que Ana criou uma conta de familiar
  E Maria criou uma conta de pessoa protegida
  Quando Maria informa o e-mail de Ana e clica em "Escolher esta pessoa"
  Então o painel de Maria mostra Ana em "Quem decide com você"
```

## Onde é verificado
- CTA-01, VIN-01: `e2e/fluxo-central.spec.ts`
- CTA-03 (validade de 7 dias): `backend/test/api/auth.test.ts`, teste "CTA-03: o login vale 7 dias"
- CTA-02, CTA-04: `backend/test/api/auth.test.ts`
- VIN-02 a VIN-04: `backend/test/api/vinculos.test.ts` e `frontend/src/paginas/protegido/PainelProtegido.test.tsx`
