// Postgres de verdade, em memória, com as mesmas migrations da produção.
// Usado pelos testes e pelo desenvolvimento local. Só dados fictícios.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

export const CHAVE_USO = 'chave-ficticia-de-uso-somente-para-testes-0001';
export const CHAVE_ADMIN = 'chave-ficticia-de-admin-somente-para-testes-01';
export const resumo = (c) => createHash('sha256').update(c).digest('hex');

const ARGS = {
  estado: ['p_chave', 'p_revisao'],
  aplicar: ['p_chave', 'p_operacao', 'p_descricao', 'p_itens'],
  desfazer: ['p_chave', 'p_alvo', 'p_operacao'],
  situacao_acesso: ['p_chave'],
  trocar_link: ['p_chave', 'p_resumo_novo'],
};

export async function criarBanco({ familia = true } = {}) {
  const db = new PGlite();
  await db.exec('create role anon nologin; grant usage on schema public to anon;');
  const pasta = new URL('../supabase/migrations/', import.meta.url);
  for (const f of readdirSync(pasta).sort()) await db.exec(readFileSync(new URL(f, pasta), 'utf8'));
  if (familia) {
    await db.query('select privado.criar_familia($1, $2, $3)', ['Família Teste', resumo(CHAVE_USO), resumo(CHAVE_ADMIN)]);
  }

  // Imita o PostgREST: transação própria, papel anon e cabeçalhos da requisição.
  async function rpc(nome, corpo, ip = '127.0.0.1') {
    if (!ARGS[nome]) return { status: 404, corpo: { message: 'função inexistente' } };
    const usados = ARGS[nome].filter((a) => corpo[a] !== undefined);
    const valores = usados.map((a) => (a === 'p_itens' ? JSON.stringify(corpo[a]) : corpo[a]));
    try {
      const r = await db.transaction(async (tx) => {
        await tx.query("select set_config('request.headers', $1, true)", [JSON.stringify({ 'x-forwarded-for': ip })]);
        await tx.exec('set local role anon');
        return tx.query(`select public.${nome}(${usados.map((a, i) => `${a} => $${i + 1}`).join(', ')}) as r`, valores);
      });
      return { status: 200, corpo: r.rows[0].r };
    } catch (e) {
      return { status: 400, corpo: { message: e.message, hint: e.hint, code: e.code } };
    }
  }
  return { db, rpc };
}
