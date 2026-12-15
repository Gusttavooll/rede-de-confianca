# Specs

Uma spec por funcionalidade central, com critérios de aceite em EARS e o cenário principal em BDD (Dado/Quando/Então).
Cada critério tem um ID. Os testes de ponta a ponta (`e2e/`) citam os IDs no nome; alguns testes do backend também. Para os demais, a ligação é a seção "Onde é verificado" de cada spec.

| Spec | IDs |
| --- | --- |
| [Análise da mensagem suspeita](analise-mensagem.md) | `ANL-01` a `ANL-09` |
| [Decisão do guardião](decisao-guardiao.md) | `DEC-01` a `DEC-07` |
| [Contas e vínculo com o guardião](conta-e-vinculo.md) | `CTA-01` a `CTA-04`, `VIN-01` a `VIN-04` |

Cada spec termina com a seção "Onde é verificado", que aponta o teste de cada critério ou diz quando não há teste automático.
