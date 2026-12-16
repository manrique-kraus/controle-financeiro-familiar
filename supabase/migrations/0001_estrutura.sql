-- Minhas Contas: estrutura do banco.
-- Todas as tabelas ficam no schema "privado", que a API do Supabase não expõe.
-- O navegador só alcança as funções públicas de 0002_api.sql, que validam a chave.

create schema if not exists privado;
revoke all on schema privado from public;

create table privado.familias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  revisao bigint not null default 1,
  criado_em timestamptz not null default now()
);

-- Só o SHA-256 da chave é guardado. A chave em si existe apenas no link.
create table privado.chaves_acesso (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references privado.familias(id) on delete cascade,
  resumo bytea not null unique check (length(resumo) = 32),
  papel text not null check (papel in ('uso', 'admin')),
  criada_em timestamptz not null default now(),
  ultimo_uso timestamptz,
  revogada_em timestamptz
);
create index on privado.chaves_acesso (familia_id);

create table privado.tentativas_acesso (
  origem bytea primary key,
  inicio timestamptz not null default now(),
  falhas int not null default 0
);

create table privado.espacos (
  id uuid primary key,
  familia_id uuid not null references privado.familias(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  tipo text not null check (tipo in ('principal', 'financeiro', 'contribuicoes')),
  ordem int not null default 0,
  custo_mensal_centavos bigint check (custo_mensal_centavos >= 0),
  arquivado boolean not null default false,
  versao int not null default 1,
  unique (familia_id, id)
);
create unique index espaco_principal_unico on privado.espacos (familia_id) where tipo = 'principal';

create table privado.grupos (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  nome text not null check (length(trim(nome)) between 1 and 60),
  papel text not null default 'comum' check (papel in ('comum', 'cartoes')),
  icone text not null default 'carteira',
  cor text not null default '#2563EB' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  ordem int not null default 0,
  arquivado boolean not null default false,
  versao int not null default 1,
  unique (familia_id, id),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred
);

create table privado.categorias (
  id uuid primary key,
  familia_id uuid not null,
  grupo_id uuid not null,
  nome text not null check (length(trim(nome)) between 1 and 60),
  icone text not null default 'etiqueta',
  ordem int not null default 0,
  arquivada boolean not null default false,
  versao int not null default 1,
  unique (familia_id, id),
  foreign key (familia_id, grupo_id) references privado.grupos (familia_id, id) deferrable initially deferred
);

create table privado.cartoes (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  grupo_id uuid not null,
  nome text not null check (length(trim(nome)) between 1 and 60),
  dia_vencimento int check (dia_vencimento between 1 and 31),
  arquivado boolean not null default false,
  versao int not null default 1,
  unique (familia_id, id),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred,
  foreign key (familia_id, grupo_id) references privado.grupos (familia_id, id) deferrable initially deferred
);

-- Fatura consolidada. valor nulo = ainda não informado.
create table privado.faturas (
  id uuid primary key,
  familia_id uuid not null,
  cartao_id uuid not null,
  competencia text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  valor_centavos bigint check (valor_centavos >= 0),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'paga')),
  pago_em date,
  versao int not null default 1,
  unique (familia_id, id),
  unique (cartao_id, competencia),
  foreign key (familia_id, cartao_id) references privado.cartoes (familia_id, id) deferrable initially deferred
);

create table privado.recorrencias (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  tipo text not null check (tipo in ('despesa', 'entrada')),
  nome text not null check (length(trim(nome)) between 1 and 80),
  categoria_id uuid,
  variavel boolean not null default false,
  dia_vencimento int check (dia_vencimento between 1 and 31),
  inicio text not null check (inicio ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  fim text check (fim ~ '^\d{4}-(0[1-9]|1[0-2])$' and fim >= inicio),
  versao int not null default 1,
  unique (familia_id, id),
  check (tipo = 'entrada' or categoria_id is not null),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred,
  foreign key (familia_id, categoria_id) references privado.categorias (familia_id, id) deferrable initially deferred
);

-- Valor da recorrência a partir de um mês. ativa = false representa pausa.
create table privado.vigencias (
  id uuid primary key,
  familia_id uuid not null,
  recorrencia_id uuid not null,
  a_partir text not null check (a_partir ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  valor_centavos bigint check (valor_centavos >= 0),
  ativa boolean not null default true,
  versao int not null default 1,
  unique (familia_id, id),
  unique (recorrencia_id, a_partir),
  foreign key (familia_id, recorrencia_id) references privado.recorrencias (familia_id, id) deferrable initially deferred
);

create table privado.compras (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  nome text not null check (length(trim(nome)) between 1 and 80),
  categoria_id uuid not null,
  cartao_id uuid,
  qtd_parcelas int not null check (qtd_parcelas between 1 and 480),
  -- Parcelas pagas antes de a compra ser cadastrada aqui.
  parcelas_anteriores int not null default 0 check (parcelas_anteriores >= 0),
  valor_anterior_centavos bigint not null default 0 check (valor_anterior_centavos >= 0),
  observacao text,
  versao int not null default 1,
  unique (familia_id, id),
  check (parcelas_anteriores < qtd_parcelas),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred,
  foreign key (familia_id, categoria_id) references privado.categorias (familia_id, id) deferrable initially deferred,
  foreign key (familia_id, cartao_id) references privado.cartoes (familia_id, id) deferrable initially deferred
);

create table privado.parcelas (
  id uuid primary key,
  familia_id uuid not null,
  compra_id uuid not null,
  numero int not null check (numero >= 1),
  competencia text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  valor_centavos bigint not null check (valor_centavos >= 0),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'paga', 'cancelada')),
  pago_em date,
  versao int not null default 1,
  unique (familia_id, id),
  unique (compra_id, numero),
  foreign key (familia_id, compra_id) references privado.compras (familia_id, id) deferrable initially deferred
);
create index on privado.parcelas (familia_id, competencia);

create table privado.movimentacoes (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  tipo text not null check (tipo in ('despesa', 'entrada')),
  nome text not null check (length(trim(nome)) between 1 and 80),
  categoria_id uuid,
  competencia text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  vencimento date,
  -- Nulo = valor ainda não informado. Zero é um valor válido.
  valor_centavos bigint check (valor_centavos >= 0),
  estorno boolean not null default false,
  -- ignorada = a recorrência não vale neste mês.
  situacao text not null default 'pendente' check (situacao in ('pendente', 'paga', 'ignorada')),
  pago_em date,
  recorrencia_id uuid,
  cartao_id uuid,
  observacao text,
  versao int not null default 1,
  unique (familia_id, id),
  -- Impede dois lançamentos da mesma recorrência no mesmo mês.
  unique (recorrencia_id, competencia),
  check (tipo = 'entrada' or categoria_id is not null),
  check (situacao <> 'ignorada' or recorrencia_id is not null),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred,
  foreign key (familia_id, categoria_id) references privado.categorias (familia_id, id) deferrable initially deferred,
  foreign key (familia_id, recorrencia_id) references privado.recorrencias (familia_id, id) deferrable initially deferred,
  foreign key (familia_id, cartao_id) references privado.cartoes (familia_id, id) deferrable initially deferred
);
create index on privado.movimentacoes (familia_id, competencia);

create table privado.reserva_movimentos (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  tipo text not null check (tipo in ('deposito', 'retirada')),
  valor_centavos bigint not null check (valor_centavos > 0),
  data date not null,
  observacao text,
  versao int not null default 1,
  unique (familia_id, id),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred
);

create table privado.participantes (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  nome text not null check (length(trim(nome)) between 1 and 60),
  esperado_centavos bigint not null default 0 check (esperado_centavos >= 0),
  ordem int not null default 0,
  arquivado boolean not null default false,
  versao int not null default 1,
  unique (familia_id, id),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred
);

create table privado.contribuicoes (
  id uuid primary key,
  familia_id uuid not null,
  participante_id uuid not null,
  competencia text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  esperado_centavos bigint not null check (esperado_centavos >= 0),
  recebido_centavos bigint check (recebido_centavos >= 0),
  versao int not null default 1,
  unique (familia_id, id),
  unique (participante_id, competencia),
  foreign key (familia_id, participante_id) references privado.participantes (familia_id, id) deferrable initially deferred
);

create table privado.importacoes (
  id uuid primary key,
  familia_id uuid not null,
  espaco_id uuid not null,
  arquivo text not null,
  qtd_lancamentos int not null,
  -- Operação que gravou os lançamentos; usada para desfazer a importação.
  operacao_id uuid not null,
  versao int not null default 1,
  criado_em timestamptz not null default now(),
  unique (familia_id, id),
  foreign key (familia_id, espaco_id) references privado.espacos (familia_id, id) deferrable initially deferred
);

create table privado.preferencias (
  id uuid primary key,
  familia_id uuid not null references privado.familias(id) on delete cascade,
  nome text not null check (nome in ('ultimo_backup')),
  valor text not null check (length(valor) <= 500),
  versao int not null default 1,
  unique (familia_id, nome)
);

-- Uma linha por gravação. A chave primária torna a repetição inofensiva.
create table privado.operacoes (
  id uuid primary key,
  familia_id uuid not null references privado.familias(id) on delete cascade,
  descricao text not null,
  feita_em timestamptz not null default now(),
  desfeita_por uuid
);
create index on privado.operacoes (familia_id, feita_em desc);

create table privado.historico (
  id bigint generated always as identity primary key,
  familia_id uuid not null references privado.familias(id) on delete cascade,
  operacao_id uuid not null references privado.operacoes(id) on delete cascade,
  tabela text not null,
  registro_id uuid not null,
  antes jsonb,
  depois jsonb
);
create index on privado.historico (operacao_id, id);

-- Segunda barreira: mesmo que o schema fosse exposto, nenhuma linha seria lida.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'privado' loop
    execute format('alter table privado.%I enable row level security', t.tablename);
    execute format('revoke all on privado.%I from public', t.tablename);
  end loop;
end $$;
