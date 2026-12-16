# Segurança

O link privado é a credencial: **quem tem o link vê e altera tudo**. Trate-o como uma senha.

- A chave tem 256 bits aleatórios e fica depois do `#`, parte que o navegador não envia ao servidor do site.
- O banco guarda só o resumo SHA-256 da chave.
- As tabelas ficam num schema não exposto, com RLS ligado e nenhuma política. O papel anônimo só executa as cinco funções públicas.
- Vinte chaves erradas em 15 minutos bloqueiam a origem por esse período.
- O link de administrador cria um link novo em *Mais > Link de acesso* e cancela o antigo na hora.
- O aplicativo guarda em cache só o programa. Sem internet ele avisa, e não mostra valores antigos como atuais.
- A chave fica salva no navegador do aparelho. Em aparelho emprestado, use uma janela anônima.
- No iPhone a chave permanece no endereço, porque o atalho da tela de início não compartilha dados com o Safari. Não envie capturas com a barra de endereço aberta.

`VITE_SUPABASE_URL` e a chave pública aparecem no site por natureza e não dão acesso a dados. A `service_role` e a senha do banco não são usadas em lugar nenhum do projeto.

## Se algo vazar

Troque o link pelo acesso de administrador. Se o de administrador vazar, revogue as chaves no SQL Editor (`update privado.chaves_acesso set revogada_em = now()`) e insira os resumos de novas.
