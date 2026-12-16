// @vitest-environment node
// Roda contra Postgres de verdade, com as mesmas migrations da produção. Dados fictícios.
import { beforeEach, describe, expect, it } from 'vitest';
import { CHAVE_ADMIN, CHAVE_USO, criarBanco, resumo } from '../../scripts/banco-local.mjs';
import { lancamentosDoMes, resumoDoMes, situacaoCompra } from '../../src/nucleo/calculos';
import { criarBackup, validarBackup } from '../../src/nucleo/exportacao';
import { estruturaEspaco } from '../../src/nucleo/inicial';
import { criarCompra, criarMovimentacao, criarRecorrencia, excluirCompra, fixarOcorrencia, marcarPago, novoId, restaurar } from '../../src/nucleo/operacoes';
import type { Estado, Item } from '../../src/nucleo/tipos';

type Banco = Awaited<ReturnType<typeof criarBanco>>;
let b: Banco;
let casa: ReturnType<typeof estruturaEspaco>;
const M = '2030-01';
const aplicar = (itens: Item[], op = novoId(), chave = CHAVE_USO) => b.rpc('aplicar', { p_chave: chave, p_operacao: op, p_descricao: 'teste', p_itens: itens });
const ler = async (): Promise<Estado> => (await b.rpc('estado', { p_chave: CHAVE_USO })).corpo.dados;
const luz = (valor = 17200) => criarMovimentacao({ espacoId: casa.espacoId, tipo: 'despesa', nome: 'Luz', valor, categoriaId: casa.categorias.Luz, mes: M });

beforeEach(async () => {
  b = await criarBanco();
  casa = estruturaEspaco('Casa', 'principal', 0);
  expect((await aplicar(casa.itens)).status).toBe(200);
});

describe('acesso', () => {
  it('aceita o link válido e recusa chave errada, vazia ou ausente', async () => {
    expect((await b.rpc('estado', { p_chave: CHAVE_USO })).corpo.ok).toBe(true);
    for (const p_chave of ['x'.repeat(43), '', null]) expect((await b.rpc('estado', { p_chave })).corpo).toEqual({ ok: false, erro: 'chave_invalida' });
    expect((await aplicar(luz(), novoId(), 'y'.repeat(43))).corpo).toEqual({ ok: false, erro: 'chave_invalida' });
    expect((await ler()).movimentacoes).toHaveLength(0);
  });
  it('guarda só o resumo da chave', async () => {
    const r = await b.db.query<{ t: string }>("select string_agg(to_jsonb(c)::text, '') t from privado.chaves_acesso c");
    expect(r.rows[0].t).not.toContain(CHAVE_USO);
  });
  it('o papel anônimo não lê tabela nenhuma nem chama funções internas', async () => {
    const { rows } = await b.db.query<{ tablename: string; rowsecurity: boolean }>("select tablename, rowsecurity from pg_tables where schemaname = 'privado'");
    expect(rows.length).toBeGreaterThan(15);
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
    for (const { tablename } of rows) {
      await expect(b.db.transaction(async (t) => { await t.exec('set local role anon'); await t.query(`select * from privado.${tablename}`); })).rejects.toThrow(/permission denied/);
    }
    await expect(b.db.transaction(async (t) => { await t.exec('set local role anon'); await t.query("select privado.criar_familia('x', 'a', 'b')"); })).rejects.toThrow(/permission denied/);
  });
  it('bloqueia depois de 20 erros, só para a origem que errou', async () => {
    for (let i = 0; i < 20; i++) await b.rpc('estado', { p_chave: 'z'.repeat(43) }, '10.0.0.9');
    expect((await b.rpc('estado', { p_chave: CHAVE_USO }, '10.0.0.9')).corpo.erro).toBe('muitas_tentativas');
    expect((await b.rpc('estado', { p_chave: CHAVE_USO }, '10.0.0.8')).corpo.ok).toBe(true);
  });
  it('troca o link: o novo vale, o antigo não, e só o administrador pode', async () => {
    const nova = 'N'.repeat(43);
    expect((await b.rpc('trocar_link', { p_chave: CHAVE_USO, p_resumo_novo: resumo(nova) })).corpo.erro).toBe('sem_permissao');
    expect((await b.rpc('situacao_acesso', { p_chave: CHAVE_USO })).corpo.erro).toBe('sem_permissao');
    expect((await b.rpc('trocar_link', { p_chave: CHAVE_ADMIN, p_resumo_novo: resumo(nova) })).corpo.ok).toBe(true);
    expect((await b.rpc('estado', { p_chave: CHAVE_USO })).corpo.erro).toBe('chave_invalida');
    expect((await b.rpc('estado', { p_chave: nova })).corpo.ok).toBe(true);
    expect((await b.rpc('estado', { p_chave: CHAVE_ADMIN })).corpo.ok).toBe(true);
  });
  it('uma família não alcança a outra', async () => {
    const outra = 'O'.repeat(43);
    await b.db.query('select privado.criar_familia($1, $2, $3)', ['Outra', resumo(outra), resumo('P'.repeat(43))]);
    const [item] = luz();
    await aplicar([item]);
    expect((await b.rpc('estado', { p_chave: outra })).corpo.dados.movimentacoes).toHaveLength(0);
    expect((await aplicar([{ tabela: 'movimentacoes', acao: 'excluir', id: item.id }], novoId(), outra)).corpo.message).toBe('conflito');
    // Nem apontar para um espaço alheio.
    expect((await aplicar(luz(), novoId(), outra)).status).toBe(400);
    expect((await ler()).movimentacoes).toHaveLength(1);
  });
  it('não grava em tabelas internas nem troca a família de um registro', async () => {
    for (const tabela of ['chaves_acesso', 'familias', 'historico', 'grupos; drop table privado.grupos']) expect((await aplicar([{ tabela, acao: 'inserir', id: novoId(), dados: { nome: 'x' } } as unknown as Item])).corpo.message).toBe('tabela_nao_permitida');
    const [item] = luz();
    item.dados!.familia_id = novoId();
    expect((await aplicar([item])).status).toBe(200);
    expect((await ler()).movimentacoes).toHaveLength(1);
  });
});

describe('gravação', () => {
  it('clique repetido com a mesma operação grava uma vez', async () => {
    const op = novoId();
    const itens = luz();
    const r = await Promise.all([aplicar(itens, op), aplicar(itens, op), aplicar(itens, op)]);
    expect(r.every((x) => x.status === 200)).toBe(true);
    expect((await ler()).movimentacoes).toHaveLength(1);
  });
  it('um erro no meio desfaz tudo', async () => {
    const ruim = luz();
    ruim[0].dados!.valor_centavos = -1;
    expect((await aplicar([...luz(), ...ruim])).status).toBe(400);
    expect((await ler()).movimentacoes).toHaveLength(0);
  });
  it('a mesma recorrência não entra duas vezes no mês', async () => {
    await aplicar(criarRecorrencia({ espacoId: casa.espacoId, tipo: 'despesa', nome: 'Luz', categoriaId: casa.categorias.Luz, valor: 100, variavel: false, dia: null, inicio: M, fim: null }));
    const e = await ler();
    const r = await Promise.all([aplicar([fixarOcorrencia(e, e.recorrencias[0], M)]), aplicar([fixarOcorrencia(e, e.recorrencias[0], M)])]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 400]);
    expect(lancamentosDoMes(await ler(), casa.espacoId, M)).toHaveLength(1);
  });
  it('dois aparelhos mudando a mesma conta: o segundo é avisado', async () => {
    const [item] = luz();
    await aplicar([item]);
    const muda = (v: number): Item => ({ tabela: 'movimentacoes', acao: 'atualizar', id: item.id, versao: 1, dados: { valor_centavos: v } });
    expect((await aplicar([muda(1)])).status).toBe(200);
    expect((await aplicar([muda(2)])).corpo.message).toBe('conflito');
    expect((await ler()).movimentacoes[0].valor_centavos).toBe(1);
  });
  it('outro aparelho percebe a mudança pela revisão', async () => {
    const { revisao } = (await b.rpc('estado', { p_chave: CHAVE_USO })).corpo;
    expect((await b.rpc('estado', { p_chave: CHAVE_USO, p_revisao: revisao })).corpo.igual).toBe(true);
    await aplicar(luz());
    expect((await b.rpc('estado', { p_chave: CHAVE_USO, p_revisao: revisao })).corpo.dados.movimentacoes).toHaveLength(1);
  });
});

describe('desfazer', () => {
  const desfazer = (alvo: string) => b.rpc('desfazer', { p_chave: CHAVE_USO, p_alvo: alvo, p_operacao: novoId() });
  const tirarVersao = (e: Estado) => JSON.stringify(e, (k, v) => (k === 'versao' ? undefined : v));
  it('devolve uma compra excluída com todas as parcelas', async () => {
    await aplicar(criarCompra({ espacoId: casa.espacoId, nome: 'TV', categoriaId: casa.categorias['Compras parceladas'], valores: [100, 100, 100], mesProxima: M }));
    const antes = await ler();
    const op = novoId();
    await aplicar(excluirCompra(antes, antes.compras[0]), op);
    expect((await ler()).parcelas).toHaveLength(0);
    expect((await desfazer(op)).status).toBe(200);
    const depois = await ler();
    expect(situacaoCompra(depois, depois.compras[0]).valorRestante).toBe(300);
    expect((await desfazer(op)).status).toBe(200);
    expect((await ler()).parcelas).toHaveLength(3);
  });
  it('recusa quando o registro mudou depois', async () => {
    const op = novoId();
    const [item] = luz();
    await aplicar([item], op);
    await aplicar([{ tabela: 'movimentacoes', acao: 'atualizar', id: item.id, versao: 1, dados: { valor_centavos: 5 } }]);
    expect((await desfazer(op)).corpo.message).toBe('conflito');
    expect((await ler()).movimentacoes).toHaveLength(1);
  });
  it('restaura um backup sem duplicar, e a restauração pode ser desfeita', async () => {
    await aplicar([...luz(), ...criarCompra({ espacoId: casa.espacoId, nome: 'TV', categoriaId: casa.categorias['Compras parceladas'], valores: [100, 100], mesProxima: M })]);
    const backup = validarBackup(JSON.stringify(criarBackup(await ler())));
    let e = await ler();
    await aplicar(marcarPago(e, lancamentosDoMes(e, casa.espacoId, M)[0], true));
    await aplicar(luz(999));
    const mexido = await ler();
    const op = novoId();
    for (const id of [novoId(), op]) expect((await aplicar(restaurar(await ler(), backup.dados), id)).status).toBe(200);
    e = await ler();
    expect(resumoDoMes(e, casa.espacoId, M)).toMatchObject({ despesas: 17300, pago: 0 });
    expect(e.movimentacoes).toHaveLength(1);
    const anterior = await ler();
    expect((await desfazer(op)).status).toBe(200);
    expect(JSON.parse(tirarVersao(await ler())).movimentacoes).toEqual(JSON.parse(tirarVersao(anterior)).movimentacoes);
    expect(mexido.movimentacoes).toHaveLength(2);
  });
});
