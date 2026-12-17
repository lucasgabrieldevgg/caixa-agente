# Caixa de Entrada do Agente (Agent Inbox) — agent notes

Single-file web app (`index.html`) + Firebase RTDB: message your AI agent
while it runs, it reads at checkpoints and marks blocks seen. UI is
English-first (house i18n standard): EN source strings, pt-BR dictionary,
first-open picker (English pre-selected, closing = English), header
language button in normal flow, choice persisted in `caixa-agente-lang`,
`<html lang>`/title/aria follow. Saved-data keys are never renamed:
`caixa_minhas`, `caixa_tema`, the Firebase fields (`blocos`, `visto`,
`criado`, `ttlHoras`, `cfg`, `coment`, `progresso`, `nome`, `permanente`)
and the stored level values (`simples`/`medio`/`completo`/`desativado`).
README.md is English-first ("Agent Inbox") and README.pt-BR.md mirrors it.

## Design rules
1. Identity: teletype station — telegraph paper `#ece6d6`, phosphor green
   `#186b3d`, amber signal; VT323 display + IBM Plex Mono body. Logo is
   `logo.svg` (inbox tray), never an emoji. Solid colors only: no
   purple/blue gradients, no glassmorphism (CI greps for slop tokens).
2. Motion: short fade-up, staggered home cards, hard-shadow press feedback;
   `prefers-reduced-motion` disables animation/transition.
3. Dark theme is the CRT phosphor variant; keep contrast real in both.

## Security invariants (do not regress)
- No box code, token or secret in any tracked file. The permanent box is
  recognized by `permanente: true` in the database; cleanup reads
  `CAIXA_CODIGO` from the environment and fails closed without it.
- The Firebase web config in `index.html` is public client config by design.

## Verify before calling it done
- `npm test` (129 checks, incl. i18n, isolated delete/TTL proof with a
  disposable box + fake clock, anti-slop/anti-secret guards) must pass.
