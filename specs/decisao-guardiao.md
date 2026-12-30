# Spec: decisão do guardião (BLOQUEAR ou LIBERAR)

**Quem:** o familiar (perfil `guardiao`).
**Objetivo:** decidir o que a pessoa protegida deve fazer com a mensagem. A IA só sugere; quem decide é uma pessoa.
**Rota:** `POST /api/alertas/:id/decisao` · **Tela:** alerta do guardião.

## Critérios de aceite (EARS)

| ID | Critério |
| --- | --- |
| DEC-01 | **Quando** o guardião do vínculo vigente escolher **BLOQUEAR** e confirmar, o sistema **deve** gravar a decisão e mostrá-la ao guardião e à pessoa protegida. |
| DEC-02 | **Quando** o guardião escolher **LIBERAR** e confirmar, o sistema **deve** gravar a decisão e mostrá-la aos dois. |
| DEC-03 | O sistema **deve** pedir uma confirmação antes de gravar a decisão. |
| DEC-04 | **Se** quem tentar decidir não for o guardião do vínculo vigente, **então** o sistema **deve** recusar e não gravar nada. |
| DEC-05 | **Se** o alerta já tiver sido decidido, **então** o sistema **deve** recusar uma segunda decisão com `409`. |
| DEC-06 | **Quando** um alerta com contato for **bloqueado**, o sistema **deve** somar um bloqueio a esse contato na rede de famílias, contando no máximo um bloqueio por guardião. |
| DEC-07 | O sistema **não deve** liberar pagamento nem tomar ação irreversível em nome de ninguém: a decisão é só um aviso para a pessoa protegida. |

## Cenário principal (BDD)

```gherkin
Cenário: DEC-01 a guardiã bloqueia um alerta de golpe
  Dado que Maria enviou uma mensagem de golpe e Ana é a guardiã dela
  Quando Ana abre o alerta, escolhe "Bloquear" e confirma "Sim, bloquear"
  Então Ana vê "Você decidiu: BLOQUEAR"
  E Maria vê "Sua família decidiu: BLOQUEAR"
```

## Onde é verificado
- DEC-01, DEC-03: `e2e/fluxo-central.spec.ts`
- DEC-02 a DEC-06: `backend/test/api/alertas.test.ts` e `frontend/src/paginas/guardiao/DecidirAlerta.test.tsx`
- DEC-07: **sem teste automático**. É garantido pelo desenho: nenhuma rota da API faz pagamento ou transferência, e as tools do agente só consultam (ver `AGENTS.md`). Revisado pelo subagent `revisor-seguranca`.
