# Spec: Compartilhar mensagem do WhatsApp para o app (PWA, Android)

- **Status**: aprovada para o MVP (10/12/2026)
- **Implementação prevista**: 13/12 (frontend)
- **Prefixo dos critérios**: `CMP`

## Problema

A pessoa idosa pode não lembrar de abrir o app na hora do golpe, e copiar e colar a mensagem dá trabalho. Compartilhar é um gesto que ela já conhece: no Android, ela escolhe a mensagem no WhatsApp, toca em **Compartilhar** e escolhe **Rede de Confiança**. O app abre com o texto já preenchido.

## Como funciona (técnico, em resumo)

- O frontend vira uma **PWA** (Progressive Web App): um site que pode ser "instalado" e ganha ícone na tela inicial.
- O `manifest` da PWA declara um **share target**: o Android passa a listar o app no menu Compartilhar e, ao escolhê-lo, abre a rota `/compartilhar` com o texto nos parâmetros (`title`, `text`, `url`).
- Requisitos: `manifest.webmanifest` com `share_target`, service worker registrado e site servido em HTTPS (a Vercel já serve).

## Limitações conhecidas

- **Só Android.** O iPhone (Safari) não suporta share target para PWA. No iPhone vale o fluxo normal: copiar e colar.
- **Só com o app instalado.** Sem instalar a PWA, o app não aparece no menu Compartilhar. Por isso quem instala é o guardião, junto com o idoso.
- **A confirmar em celular real no início do dia 13/12:** em qual menu do WhatsApp para Android aparece "Compartilhar" para mensagens de texto. Se o WhatsApp não oferecer a opção, o plano B é copiar e colar, que continua funcionando.

## Critérios de aceite (EARS)

- **CMP-01**: O frontend **deve** ser instalável como PWA, com nome, ícone e `manifest.webmanifest` válidos.
- **CMP-02**: **Enquanto** a PWA estiver instalada no Android, o sistema **deve** aparecer como destino no menu Compartilhar do sistema para conteúdo de texto.
- **CMP-03**: **Quando** a pessoa protegida compartilhar um texto para o app, o sistema **deve** abrir a tela de análise com o campo da mensagem já preenchido com o texto recebido.
- **CMP-04**: **Quando** o texto compartilhado chegar, o sistema **deve** esperar a confirmação da pessoa (botão "Analisar") antes de enviar para análise, para ela poder conferir ou completar.
- **CMP-05**: **Se** a pessoa não estiver logada ao compartilhar, **então** o sistema **deve** pedir login e, depois dele, voltar à tela de análise com o texto preservado.
- **CMP-06**: **Se** o compartilhamento chegar sem texto (vazio ou só com link), **então** o sistema **deve** abrir a tela de análise com o que chegou e um aviso para a pessoa colar ou descrever a mensagem.
- **CMP-07**: O texto recebido por compartilhamento **deve** ser tratado como **dado** em todo o fluxo (o mesmo cuidado contra prompt injection da análise normal).

## Fora do escopo

- iPhone (sem suporte da plataforma).
- Bot no próprio WhatsApp (API oficial): fica em "próximos passos".
- Compartilhar imagem, print ou áudio: no MVP, só texto.
