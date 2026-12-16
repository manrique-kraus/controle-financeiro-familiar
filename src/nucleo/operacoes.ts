// Cada função descreve uma ação da usuária como uma lista de gravações atômicas.
// Nenhuma delas altera o estado: quem grava é o banco.
import { situacaoCompra, vigenciaEm, type Lancamento } from './calculos';
import { dividir, somar } from './dinheiro';
import { hoje, somarMeses, vencimentoNoMes } from './meses';
import { NOMES_TABELAS, type Centavos, type Compra, type Estado, type Item, type Mes, type NomeTabela, type Parcela, type Recorrencia, type Tabelas } from './tipos';

export const novoId = (): string => crypto.randomUUID();

type Novo<T extends NomeTabela> = Partial<Omit<Tabelas[T], 'versao'>>;
type Registro = { id: string; versao: number };

export function inserir<T extends NomeTabela>(tabela: T, dados: Novo<T>): Item {
  const { id = novoId(), ...resto } = dados as Record<string, unknown>;
  return { tabela, acao: 'inserir', id: id as string, dados: resto };
}
export const atualizar = <T extends NomeTabela>(tabela: T, r: Registro, dados: Novo<T>): Item =>
  ({ tabela, acao: 'atualizar', id: r.id, versao: r.versao, dados: dados as Record<string, unknown> });
export const excluir = (tabela: NomeTabela, r: Registro): Item => ({ tabela, acao: 'excluir', id: r.id, versao: r.versao });

export interface NovaMovimentacao {
  espacoId: string; tipo: 'despesa' | 'entrada'; nome: string; valor: Centavos | null; categoriaId: string | null; mes: Mes
  vencimento?: string | null; paga?: boolean; estorno?: boolean; cartaoId?: string | null; observacao?: string | null
}
export const criarMovimentacao = (n: NovaMovimentacao): Item[] => [inserir('movimentacoes', {
  espaco_id: n.espacoId, tipo: n.tipo, nome: n.nome.trim(), categoria_id: n.categoriaId, competencia: n.mes,
  vencimento: n.vencimento ?? null, valor_centavos: n.valor, estorno: n.estorno ?? false,
  situacao: n.paga ? 'paga' : 'pendente', pago_em: n.paga ? hoje() : null, cartao_id: n.cartaoId ?? null, observacao: n.observacao ?? null,
})];

export interface NovaCompra {
  espacoId: string; nome: string; categoriaId: string; cartaoId?: string | null
  /** Valor de cada parcela, da primeira à última. */
  valores: Centavos[]
  /** Mês da próxima parcela a pagar, que é a de número anteriores + 1. */
  mesProxima: Mes
  anteriores?: number
  observacao?: string | null
}
export function criarCompra(n: NovaCompra): Item[] {
  const anteriores = n.anteriores ?? 0;
  if (anteriores >= n.valores.length) throw new Error('A compra já estaria toda paga.');
  const id = novoId();
  return [
    inserir('compras', {
      id, espaco_id: n.espacoId, nome: n.nome.trim(), categoria_id: n.categoriaId, cartao_id: n.cartaoId ?? null,
      qtd_parcelas: n.valores.length, parcelas_anteriores: anteriores,
      valor_anterior_centavos: somar(n.valores.slice(0, anteriores)), observacao: n.observacao ?? null,
    }),
    ...n.valores.slice(anteriores).map((valor, i) => inserir('parcelas', {
      compra_id: id, numero: anteriores + i + 1, competencia: somarMeses(n.mesProxima, i), valor_centavos: valor, situacao: 'pendente', pago_em: null,
    })),
  ];
}

export interface NovaRecorrencia {
  espacoId: string; tipo: 'despesa' | 'entrada'; nome: string; categoriaId: string | null; valor: Centavos | null
  variavel: boolean; dia: number | null; inicio: Mes; fim: Mes | null
}
export function criarRecorrencia(n: NovaRecorrencia): Item[] {
  const id = novoId();
  return [
    inserir('recorrencias', { id, espaco_id: n.espacoId, tipo: n.tipo, nome: n.nome.trim(), categoria_id: n.categoriaId, variavel: n.variavel, dia_vencimento: n.dia, inicio: n.inicio, fim: n.fim }),
    inserir('vigencias', { recorrencia_id: id, a_partir: n.inicio, valor_centavos: n.valor, ativa: true }),
  ];
}

/** Grava a ocorrência de um mês. O banco recusa uma segunda para o mesmo mês. */
export function fixarOcorrencia(estado: Estado, r: Recorrencia, mes: Mes, mudancas: Novo<'movimentacoes'> = {}): Item {
  const existente = estado.movimentacoes.find((m) => m.recorrencia_id === r.id && m.competencia === mes);
  if (existente) return atualizar('movimentacoes', existente, mudancas);
  return inserir('movimentacoes', {
    espaco_id: r.espaco_id, tipo: r.tipo, nome: r.nome, categoria_id: r.categoria_id, competencia: mes,
    vencimento: r.dia_vencimento ? vencimentoNoMes(mes, r.dia_vencimento) : null,
    valor_centavos: vigenciaEm(estado, r.id, mes)?.valor_centavos ?? null, estorno: false, situacao: 'pendente', pago_em: null,
    recorrencia_id: r.id, cartao_id: null, observacao: null, ...mudancas,
  });
}

/** Novo valor (ou pausa) deste mês em diante. Meses pagos ficam como estão. */
export function mudarDaquiEmDiante(estado: Estado, r: Recorrencia, mes: Mes, valor: Centavos | null, ativa = true): Item[] {
  const itens: Item[] = [];
  const noMes = estado.vigencias.find((v) => v.recorrencia_id === r.id && v.a_partir === mes);
  itens.push(noMes ? atualizar('vigencias', noMes, { valor_centavos: valor, ativa }) : inserir('vigencias', { recorrencia_id: r.id, a_partir: mes, valor_centavos: valor, ativa }));
  for (const v of estado.vigencias) if (v.recorrencia_id === r.id && v.a_partir > mes) itens.push(excluir('vigencias', v));
  for (const m of estado.movimentacoes) {
    if (m.recorrencia_id !== r.id || m.competencia < mes || m.situacao !== 'pendente') continue;
    itens.push(ativa ? atualizar('movimentacoes', m, { valor_centavos: valor }) : excluir('movimentacoes', m));
  }
  return itens;
}

/** Exclui a regra. Os meses pagos continuam no histórico como lançamentos avulsos. */
export function excluirRecorrencia(estado: Estado, r: Recorrencia): Item[] {
  return [
    ...estado.movimentacoes.filter((m) => m.recorrencia_id === r.id).map((m) =>
      m.situacao === 'paga' ? atualizar('movimentacoes', m, { recorrencia_id: null }) : excluir('movimentacoes', m)),
    ...estado.vigencias.filter((v) => v.recorrencia_id === r.id).map((v) => excluir('vigencias', v)),
    excluir('recorrencias', r),
  ];
}

export function salvarFatura(estado: Estado, cartaoId: string, mes: Mes, valor: Centavos | null): Item[] {
  const f = estado.faturas.find((x) => x.cartao_id === cartaoId && x.competencia === mes);
  return [f ? atualizar('faturas', f, { valor_centavos: valor })
    : inserir('faturas', { cartao_id: cartaoId, competencia: mes, valor_centavos: valor, situacao: 'pendente', pago_em: null })];
}

export function marcarPago(estado: Estado, l: Lancamento, paga: boolean): Item[] {
  const s = { situacao: paga ? 'paga' as const : 'pendente' as const, pago_em: paga ? hoje() : null };
  if (l.origem === 'movimentacao') return [atualizar('movimentacoes', l.movimentacao!, s)];
  if (l.origem === 'recorrencia') return [fixarOcorrencia(estado, l.recorrencia!, l.competencia, s)];
  if (l.origem === 'parcela') return [atualizar('parcelas', l.parcela!, s)];
  // Pagar a fatura paga o que está dentro dela.
  const cartaoId = l.cartao!.id;
  const de = paga ? 'pendente' : 'paga';
  const compras = new Set(estado.compras.filter((c) => c.cartao_id === cartaoId).map((c) => c.id));
  return [
    l.fatura ? atualizar('faturas', l.fatura, s) : inserir('faturas', { cartao_id: cartaoId, competencia: l.competencia, valor_centavos: null, ...s }),
    ...estado.parcelas.filter((p) => compras.has(p.compra_id) && p.competencia === l.competencia && p.situacao === de).map((p) => atualizar('parcelas', p, s)),
    ...estado.movimentacoes.filter((m) => m.cartao_id === cartaoId && m.competencia === l.competencia && m.situacao === de).map((m) => atualizar('movimentacoes', m, s)),
  ];
}

export function alterarValor(estado: Estado, l: Lancamento, valor: Centavos, alcance: 'mes' | 'proximos' = 'mes'): Item[] {
  if (l.origem === 'fatura') return salvarFatura(estado, l.cartao!.id, l.competencia, valor);
  if (l.origem === 'parcela') return [atualizar('parcelas', l.parcela!, { valor_centavos: valor })];
  if (l.recorrencia && alcance === 'proximos') {
    const itens = mudarDaquiEmDiante(estado, l.recorrencia, l.competencia, valor);
    // A regra preserva meses pagos, mas aqui a usuária pediu "este mês" também.
    if (l.movimentacao?.situacao === 'paga') itens.push(atualizar('movimentacoes', l.movimentacao, { valor_centavos: valor }));
    return itens;
  }
  if (l.origem === 'recorrencia') return [fixarOcorrencia(estado, l.recorrencia!, l.competencia, { valor_centavos: valor })];
  return [atualizar('movimentacoes', l.movimentacao!, { valor_centavos: valor })];
}

/** Nome novo em todos os meses, inclusive nos que já foram gravados ou pagos. */
export const editarRecorrencia = (estado: Estado, r: Recorrencia, dados: Novo<'recorrencias'> & { nome: string }): Item[] => [
  atualizar('recorrencias', r, dados),
  ...estado.movimentacoes.filter((m) => m.recorrencia_id === r.id && m.nome !== dados.nome).map((m) => atualizar('movimentacoes', m, { nome: dados.nome })),
];

export function renomear(estado: Estado, l: Lancamento, nome: string): Item[] {
  if (l.origem === 'fatura') return [atualizar('cartoes', l.cartao!, { nome })];
  if (l.origem === 'parcela') return [atualizar('compras', l.compra!, { nome })];
  if (l.recorrencia) return editarRecorrencia(estado, l.recorrencia, { nome });
  return [atualizar('movimentacoes', l.movimentacao!, { nome })];
}

/** Muda nome, valor ou os dois de uma vez, sem tocar duas vezes no mesmo registro. */
export function corrigirLancamento(estado: Estado, l: Lancamento, novo: { nome?: string; valor?: Centavos }, alcance: 'mes' | 'proximos' = 'mes'): Item[] {
  const itens = novo.valor === undefined ? [] : alterarValor(estado, l, novo.valor, alcance);
  if (novo.nome === undefined) return itens;
  // O mês gravado agora pela primeira vez também nasce com o nome novo.
  for (const i of itens) if (i.tabela === 'movimentacoes' && i.acao === 'inserir') i.dados = { ...i.dados, nome: novo.nome };
  for (const r of renomear(estado, l, novo.nome)) {
    const mesmo = itens.find((i) => i.tabela === r.tabela && i.id === r.id);
    if (mesmo) mesmo.dados = { ...mesmo.dados, ...r.dados };
    else itens.push(r);
  }
  return itens;
}

export const excluirCompra = (estado: Estado, c: Compra): Item[] => [
  ...estado.parcelas.filter((p) => p.compra_id === c.id).map((p) => excluir('parcelas', p)), excluir('compras', c)];

export function excluirLancamento(estado: Estado, l: Lancamento): Item[] {
  if (l.recorrencia) return [fixarOcorrencia(estado, l.recorrencia, l.competencia, { situacao: 'ignorada', pago_em: null })];
  if (l.origem === 'movimentacao') return [excluir('movimentacoes', l.movimentacao!)];
  if (l.origem === 'fatura') return l.fatura ? [excluir('faturas', l.fatura)] : [];
  return excluirCompra(estado, l.compra!);
}

export const duplicarLancamento = (l: Lancamento, espacoId: string, mes: Mes): Item[] => criarMovimentacao({
  espacoId, tipo: l.tipo, nome: l.nome, valor: l.valor === null ? null : Math.abs(l.valor), estorno: (l.valor ?? 0) < 0,
  categoriaId: l.categoriaId, mes, cartaoId: l.cartao?.id,
});

/** Traz parcelas para um mês. Com valorPago, rateia o valor negociado entre elas. */
export function anteciparParcelas(parcelas: Parcela[], mes: Mes, opcoes: { valorPago?: Centavos; pagar?: boolean } = {}): Item[] {
  if (parcelas.length === 0) return [];
  const valores = opcoes.valorPago === undefined ? parcelas.map((p) => p.valor_centavos) : dividir(opcoes.valorPago, parcelas.length);
  return parcelas.map((p, i) => atualizar('parcelas', p, {
    competencia: mes, valor_centavos: valores[i], ...(opcoes.pagar ? { situacao: 'paga' as const, pago_em: hoje() } : {}),
  }));
}

export const quitarCompra = (estado: Estado, c: Compra, mes: Mes, valorPago: Centavos): Item[] =>
  anteciparParcelas(situacaoCompra(estado, c).parcelas.filter((p) => p.situacao === 'pendente'), mes, { valorPago, pagar: true });

export const cancelarParcelasFuturas = (estado: Estado, c: Compra, aPartir: Mes): Item[] =>
  estado.parcelas.filter((p) => p.compra_id === c.id && p.situacao === 'pendente' && p.competencia >= aPartir)
    .map((p) => atualizar('parcelas', p, { situacao: 'cancelada' }));

/** Troca todo o conteúdo pelo do backup, numa operação só. */
export function restaurar(atual: Estado, backup: Estado): Item[] {
  return [
    ...[...NOMES_TABELAS].reverse().flatMap((t) => (atual[t] as Registro[]).map((r) => excluir(t, r))),
    ...NOMES_TABELAS.flatMap((t) => (backup[t] as unknown as Record<string, unknown>[]).map((r) => {
      const { versao: _v, criado_em: _c, ...dados } = r;
      return inserir(t, dados as Novo<typeof t>);
    })),
  ];
}
