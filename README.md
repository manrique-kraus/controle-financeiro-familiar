# Minhas Contas

Controle financeiro familiar para celular e computador: contas do mês, parcelas, cartões, planejamento do ano e reserva. Abre por um link privado, sem login.

| Celular | Parcelas | Nova compra |
| --- | --- | --- |
| ![Início](docs/imagens/celular-contas.png) | ![Simulador](docs/imagens/celular-simular.png) | ![Nova compra](docs/imagens/celular-nova-compra.png) |

![Planejamento no computador](docs/imagens/computador-planejamento.png)

Todas as imagens e todos os testes usam dados fictícios. **Nenhum dado real, link de acesso ou backup deve entrar neste repositório.**

## Como funciona

- **Site**: React, TypeScript, Vite e Tailwind, publicado no GitHub Pages como PWA.
- **Banco**: Supabase (Postgres). As tabelas ficam num schema fechado; o site só chama cinco funções, e todas conferem a chave do link.
- **Dinheiro** em centavos inteiros, sem ponto flutuante.

As funções ficam no próprio Postgres, e não em Edge Functions: validação e gravação acontecem na mesma transação, não há espera de partida a frio e os testes rodam contra as mesmas migrations.

Detalhes: [arquitetura](docs/arquitetura.md), [segurança](docs/seguranca.md), [regras financeiras](docs/regras-financeiras.md), [guia de uso](docs/uso.md).

## Rodar no computador

Precisa do Node 22 ou mais novo. Não precisa de conta em lugar nenhum.

```sh
npm ci
npm run dev:banco   # banco local em memória; mostra o link fictício
npm run dev         # em outro terminal
```

## Testes

```sh
npm test            # cálculos e banco (Postgres em memória)
npx playwright install chromium webkit
npm run test:e2e    # uso completo, 9 larguras de tela, segurança, importação e backup
```

`CAPTURAS=1 npx playwright test -g capturas` refaz as imagens.

## Publicar do zero

1. Crie um projeto gratuito no [Supabase](https://supabase.com) e execute, no SQL Editor, os arquivos de `supabase/migrations` em ordem.
2. Rode `npm run criar-acesso -- https://SEU-USUARIO.github.io/controle-financeiro-familiar/` e execute o SQL mostrado. Os links ficam em `privado/links.txt`, fora do Git.
3. No GitHub, em *Settings > Pages*, escolha *GitHub Actions*.
4. Em *Settings > Secrets and variables > Actions > Variables*, crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (a chave pública, nunca a `service_role`).
5. Envie para `main`. O deploy só acontece se todos os testes passarem.
