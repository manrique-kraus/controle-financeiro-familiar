-- Única porta de entrada do navegador. Toda função recebe a chave e a valida.

create function privado.origem_requisicao() returns bytea
language sql stable set search_path = '' as $$
  select sha256(convert_to(coalesce(
    h ->> 'cf-connecting-ip',
    split_part(h ->> 'x-forwarded-for', ',', 1),
    'desconhecida'), 'UTF8'))
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb as h) x
$$;

-- Devolve a família da chave ou um erro. Não usa RAISE porque a exceção
-- desfaria a contagem de tentativas.
create function privado.validar(p_chave text, p_admin boolean, out familia uuid, out erro text)
language plpgsql volatile set search_path = '' as $$
declare
  v_origem bytea := privado.origem_requisicao();
  v_falhas int;
  v_id uuid;
  v_papel text;
begin
  select falhas into v_falhas from privado.tentativas_acesso
   where origem = v_origem and inicio > now() - interval '15 minutes';
  if v_falhas >= 20 then
    erro := 'muitas_tentativas';
    return;
  end if;

  if length(p_chave) between 40 and 100 then
    select c.id, c.familia_id, c.papel into v_id, familia, v_papel from privado.chaves_acesso c
     where c.resumo = sha256(convert_to(p_chave, 'UTF8'))
       and c.revogada_em is null;
  end if;

  if familia is null then
    delete from privado.tentativas_acesso where inicio < now() - interval '1 day';
    insert into privado.tentativas_acesso as t (origem, falhas) values (v_origem, 1)
    on conflict (origem) do update set
      falhas = case when t.inicio > now() - interval '15 minutes' then t.falhas + 1 else 1 end,
      inicio = case when t.inicio > now() - interval '15 minutes' then t.inicio else now() end;
    erro := 'chave_invalida';
    return;
  end if;

  if p_admin and v_papel <> 'admin' then
    familia := null;
    erro := 'sem_permissao';
    return;
  end if;

  update privado.chaves_acesso set ultimo_uso = now()
   where id = v_id and (ultimo_uso is null or ultimo_uso < now() - interval '1 hour');
end $$;

-- Tabelas que o cliente pode gravar.
create function privado.tabelas() returns text[]
language sql immutable set search_path = '' as $$
  select array['espacos','grupos','categorias','cartoes','faturas','recorrencias','vigencias',
    'compras','parcelas','movimentacoes','reserva_movimentos','participantes','contribuicoes',
    'importacoes','preferencias']
$$;

create function privado.montar_estado(p_familia uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v jsonb := '{}';
  t text;
  linhas jsonb;
begin
  foreach t in array privado.tabelas() loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''familia_id''), ''[]'') from privado.%I x where familia_id = $1', t)
      into linhas using p_familia;
    v := v || jsonb_build_object(t, linhas);
  end loop;
  return v;
end $$;

create function privado.resposta(p_familia uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('ok', true, 'revisao', f.revisao, 'dados', privado.montar_estado(f.id))
  from privado.familias f where f.id = p_familia
$$;

create function public.estado(p_chave text, p_revisao bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  a record;
  v_revisao bigint;
begin
  select * into a from privado.validar(p_chave, false);
  if a.erro is not null then return jsonb_build_object('ok', false, 'erro', a.erro); end if;
  select revisao into v_revisao from privado.familias where id = a.familia;
  if v_revisao = p_revisao then
    return jsonb_build_object('ok', true, 'revisao', v_revisao, 'igual', true);
  end if;
  return privado.resposta(a.familia);
end $$;

-- Grava um registro e anota o antes e o depois no histórico.
create function privado.gravar(
  p_familia uuid, p_operacao uuid, p_tabela text, p_acao text, p_id uuid, p_dados jsonb, p_versao int
) returns void
language plpgsql volatile set search_path = '' as $$
declare
  v_antes jsonb;
  v_depois jsonb;
  v_colunas text;
begin
  if not (p_tabela = any (privado.tabelas())) then
    raise exception 'tabela_nao_permitida';
  end if;

  select string_agg(quote_ident(c.column_name), ', ') into v_colunas
    from information_schema.columns c
   where c.table_schema = 'privado' and c.table_name = p_tabela
     and c.column_name not in ('id', 'familia_id', 'versao', 'criado_em')
     and p_dados ? c.column_name;

  if p_acao <> 'inserir' then
    execute format('select to_jsonb(x) from privado.%I x where id = $1 and familia_id = $2 for update', p_tabela)
      into v_antes using p_id, p_familia;
    if v_antes is null then raise exception 'conflito' using hint = 'O registro não existe mais.'; end if;
    if p_versao is not null and (v_antes ->> 'versao')::int <> p_versao then
      raise exception 'conflito' using hint = 'O registro foi alterado em outro aparelho.';
    end if;
  end if;

  if p_acao = 'inserir' then
    execute format(
      'insert into privado.%1$I as x (id, familia_id, %2$s) select $1, $2, %2$s from jsonb_populate_record(null::privado.%1$I, $3) returning to_jsonb(x)',
      p_tabela, v_colunas) into v_depois using p_id, p_familia, p_dados;
  elsif p_acao = 'atualizar' then
    execute format(
      'update privado.%1$I x set (versao, %2$s) = (select x.versao + 1, %2$s from jsonb_populate_record(null::privado.%1$I, $3)) where id = $1 and familia_id = $2 returning to_jsonb(x)',
      p_tabela, v_colunas) into v_depois using p_id, p_familia, p_dados;
  elsif p_acao = 'excluir' then
    execute format('delete from privado.%I where id = $1 and familia_id = $2', p_tabela) using p_id, p_familia;
  else
    raise exception 'acao_invalida';
  end if;

  insert into privado.historico (familia_id, operacao_id, tabela, registro_id, antes, depois)
  values (p_familia, p_operacao, p_tabela, p_id, v_antes, v_depois);
end $$;

-- Aplica uma lista de gravações: ou todas valem, ou nenhuma.
-- Repetir a mesma p_operacao não grava de novo.
create function public.aplicar(p_chave text, p_operacao uuid, p_descricao text, p_itens jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  a record;
  i jsonb;
begin
  select * into a from privado.validar(p_chave, false);
  if a.erro is not null then return jsonb_build_object('ok', false, 'erro', a.erro); end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) not between 1 and 20000 then
    raise exception 'itens_invalidos';
  end if;

  -- Uma gravação por vez em cada família.
  perform 1 from privado.familias where id = a.familia for update;

  insert into privado.operacoes (id, familia_id, descricao)
  values (p_operacao, a.familia, left(p_descricao, 200)) on conflict (id) do nothing;
  if not found then
    if not exists (select 1 from privado.operacoes where id = p_operacao and familia_id = a.familia) then
      raise exception 'operacao_invalida';
    end if;
    return privado.resposta(a.familia);
  end if;

  for i in select * from jsonb_array_elements(p_itens) loop
    perform privado.gravar(a.familia, p_operacao, i ->> 'tabela', i ->> 'acao',
      (i ->> 'id')::uuid, coalesce(i -> 'dados', '{}'), (i ->> 'versao')::int);
  end loop;
  set constraints all immediate;

  update privado.familias set revisao = revisao + 1 where id = a.familia;
  return privado.resposta(a.familia);
end $$;

-- Desfaz uma operação anterior, desde que nada nela tenha mudado depois.
create function public.desfazer(p_chave text, p_alvo uuid, p_operacao uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  a record;
  h record;
  v_vistos uuid[] := '{}';
  v_versao int;
begin
  select * into a from privado.validar(p_chave, false);
  if a.erro is not null then return jsonb_build_object('ok', false, 'erro', a.erro); end if;
  perform 1 from privado.familias where id = a.familia for update;

  if exists (select 1 from privado.operacoes where id = p_alvo and familia_id = a.familia and desfeita_por is not null) then
    return privado.resposta(a.familia);
  end if;
  insert into privado.operacoes (id, familia_id, descricao)
  select p_operacao, a.familia, left('Desfazer: ' || descricao, 200)
    from privado.operacoes where id = p_alvo and familia_id = a.familia;
  if not found then raise exception 'operacao_inexistente'; end if;

  for h in select * from privado.historico where operacao_id = p_alvo order by id desc loop
    -- Só a mudança mais recente de cada registro precisa bater com a versão atual.
    v_versao := case when h.registro_id = any (v_vistos) then null else (h.depois ->> 'versao')::int end;
    v_vistos := v_vistos || h.registro_id;
    if h.antes is null then
      perform privado.gravar(a.familia, p_operacao, h.tabela, 'excluir', h.registro_id, '{}', v_versao);
    elsif h.depois is null then
      perform privado.gravar(a.familia, p_operacao, h.tabela, 'inserir', h.registro_id, h.antes, null);
    else
      perform privado.gravar(a.familia, p_operacao, h.tabela, 'atualizar', h.registro_id, h.antes, v_versao);
    end if;
  end loop;
  set constraints all immediate;

  update privado.operacoes set desfeita_por = p_operacao where id = p_alvo;
  update privado.familias set revisao = revisao + 1 where id = a.familia;
  return privado.resposta(a.familia);
end $$;

-- Administração: só com a chave de administrador.
create function public.situacao_acesso(p_chave text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare a record;
begin
  select * into a from privado.validar(p_chave, true);
  if a.erro is not null then return jsonb_build_object('ok', false, 'erro', a.erro); end if;
  return jsonb_build_object('ok', true, 'links', (
    select coalesce(jsonb_agg(jsonb_build_object('criada_em', criada_em, 'ultimo_uso', ultimo_uso, 'revogada_em', revogada_em) order by criada_em desc), '[]')
    from privado.chaves_acesso where familia_id = a.familia and papel = 'uso'));
end $$;

-- O navegador sorteia a chave nova e envia só o resumo. Os links de uso anteriores param de valer.
create function public.trocar_link(p_chave text, p_resumo_novo text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare a record;
begin
  select * into a from privado.validar(p_chave, true);
  if a.erro is not null then return jsonb_build_object('ok', false, 'erro', a.erro); end if;
  if p_resumo_novo !~ '^[0-9a-f]{64}$' then raise exception 'resumo_invalido'; end if;
  update privado.chaves_acesso set revogada_em = now()
   where familia_id = a.familia and papel = 'uso' and revogada_em is null;
  insert into privado.chaves_acesso (familia_id, resumo, papel) values (a.familia, decode(p_resumo_novo, 'hex'), 'uso');
  return jsonb_build_object('ok', true);
end $$;

-- Cria a família e as duas chaves. Só o dono do banco executa.
create function privado.criar_familia(p_nome text, p_resumo_uso text, p_resumo_admin text) returns uuid
language plpgsql volatile set search_path = '' as $$
declare v uuid;
begin
  insert into privado.familias (nome) values (p_nome) returning id into v;
  insert into privado.chaves_acesso (familia_id, resumo, papel) values
    (v, decode(p_resumo_uso, 'hex'), 'uso'), (v, decode(p_resumo_admin, 'hex'), 'admin');
  return v;
end $$;

revoke execute on all functions in schema privado from public;
revoke execute on function public.estado(text, bigint), public.aplicar(text, uuid, text, jsonb),
  public.desfazer(text, uuid, uuid), public.situacao_acesso(text), public.trocar_link(text, text) from public;
grant execute on function public.estado(text, bigint), public.aplicar(text, uuid, text, jsonb),
  public.desfazer(text, uuid, uuid), public.situacao_acesso(text), public.trocar_link(text, text) to anon;
