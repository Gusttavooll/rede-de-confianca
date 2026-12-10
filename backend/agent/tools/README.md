# Tools do agente

Um arquivo por tool. Tools previstas:

- `buscar_contato_suspeito.ts`: procura o remetente na base de contatos suspeitos.
- `consultar_padroes_golpe.ts`: compara a mensagem com padrões conhecidos (falso parente, falsa central do banco).
- `criar_alerta.ts`: registra um alerta para o guardião decidir (BLOQUEAR ou LIBERAR).

Como criar uma tool nova: veja a skill `.agents/skills/criar-tool-do-agente/SKILL.md`.
