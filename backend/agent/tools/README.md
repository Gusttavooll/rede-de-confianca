# Tools do agente

Um arquivo por tool, registrada em `index.ts`. Formato comum em `tipos.ts`.

| Tool | O que faz |
| --- | --- |
| `buscar_contato_suspeito` | Procura o contato na rede de famílias (tabela `contato_suspeito`) e diz quantas já bloquearam. |
| `consultar_padroes_golpe` | Compara o texto com a base de golpes comuns no Brasil e diz como confirmar com segurança. |
| `verificar_links` | Analisa os links da mensagem **sem acessá-los** (encurtador, imitação de banco, IP, sem https). |

Nenhuma tool grava, paga ou bloqueia: quem grava o alerta é a rota, só depois que a análise termina; quem decide é o guardião.

Como criar uma tool nova: veja a skill `.agents/skills/criar-tool-do-agente/SKILL.md`.
