# Arquitetura

```
src/nucleo      regras financeiras puras, sem tela nem rede
src/ui          acesso, sincronização, componentes e formulários
src/paginas     telas
supabase/       estrutura do banco e funções públicas
scripts/        banco local e criação de links
testes/         unidade, integração (Postgres) e ponta a ponta
```

## Leitura e gravação

O site lê o estado completo da família (`estado`) e calcula tudo no núcleo. Cada ação vira uma lista de itens (inserir, atualizar, excluir) enviada de uma vez para `aplicar`, que grava tudo ou nada.

- **Clique repetido**: cada ação tem um identificador. Repetir devolve a resposta sem gravar de novo.
- **Dois aparelhos**: cada registro tem `versao`. Alterar uma versão antiga é recusado e a tela recarrega.
- **Sincronização**: a família tem uma `revisao`. Os aparelhos a consultam a cada 20 segundos e ao voltar para a tela.
- **Desfazer**: o servidor guarda o antes e o depois de cada ação. Só desfaz se nada mudou desde então.

## Tabelas (schema `privado`)

| Grupo | Tabelas |
| --- | --- |
| Acesso | `familias`, `chaves_acesso`, `tentativas_acesso` |
| Organização | `espacos`, `grupos`, `categorias`, `preferencias` |
| Contas | `movimentacoes`, `recorrencias`, `vigencias` |
| Parcelas | `compras`, `parcelas` |
| Cartão | `cartoes`, `faturas` |
| Reserva e grupos | `reserva_movimentos`, `participantes`, `contribuicoes` |
| Controle | `importacoes`, `operacoes`, `historico` |

Toda chave estrangeira inclui `familia_id`, então um registro não consegue apontar para outra família.
