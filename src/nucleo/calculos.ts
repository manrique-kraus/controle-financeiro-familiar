// Fonte única de todos os números exibidos. Nenhuma tela soma por conta própria.
import { percentual, somar } from './dinheiro';
import { sequencia, somarMeses, vencimentoNoMes } from './meses';
import type { Cartao, Centavos, Compra, Estado, Fatura, Grupo, Mes, Movimentacao, Parcela, Recorrencia, Vigencia } from './tipos';

export interface Lancamento {
  chave: string
  origem: 'movimentacao' | 'recorrencia' | 'parcela' | 'fatura'
  tipo: 'despesa' | 'entrada'
  forma: 'avista' | 'parcelado' | 'recorrente' | 'fatura'
  nome: string
  competencia: Mes
  vencimento: string | null
  /** Null = valor ainda não informado. Estorno vem negativo. */
  valor: Centavos | null
  paga: boolean
  grupoId: string | null
  categoriaId: string | null
  /** Falso para compras dentro de uma fatura: quem soma no mês é a fatura. */
  soma: boolean
  movimentacao?: Movimentacao
  recorrencia?: Recorrencia
  parcela?: Parcela
  compra?: Compra
  cartao?: Cartao
  fatura?: Fatura
  /** Fatura sem valor informado, calculada só pelas compras detalhadas. */
  parcial?: boolean
}

export function vigenciaEm(estado: Estado, recorrenciaId: string, mes: Mes): Vigencia | undefined {
  let atual: Vigencia | undefined;
  for (const v of estado.vigencias) {
    if (v.recorrencia_id === recorrenciaId && v.a_partir <= mes && (!atual || v.a_partir > atual.a_partir)) atual = v;
  }
  return atual;
}

export const recorrenciaValeEm = (estado: Estado, r: Recorrencia, mes: Mes): boolean =>
  mes >= r.inicio && (!r.fim || mes <= r.fim) && !!vigenciaEm(estado, r.id, mes)?.ativa;

const assinado = (m: Movimentacao): Centavos | null =>
  m.valor_centavos === null ? null : m.estorno ? -m.valor_centavos : m.valor_centavos;

function calcularLancamentos(estado: Estado, espacoId: string, mes: Mes): Lancamento[] {
  const grupoDe = new Map(estado.categorias.map((c) => [c.id, c.grupo_id]));
  const saida: Lancamento[] = [];
  const resolvidas = new Set<string>();

  for (const m of estado.movimentacoes) {
    if (m.espaco_id !== espacoId || m.competencia !== mes) continue;
    if (m.recorrencia_id) resolvidas.add(m.recorrencia_id);
    if (m.situacao === 'ignorada') continue;
    saida.push({
      chave: `m:${m.id}`, origem: 'movimentacao', tipo: m.tipo, forma: m.recorrencia_id ? 'recorrente' : 'avista',
      nome: m.nome, competencia: mes, vencimento: m.vencimento, valor: assinado(m), paga: m.situacao === 'paga',
      categoriaId: m.categoria_id, grupoId: m.categoria_id ? grupoDe.get(m.categoria_id) ?? null : null,
      soma: !m.cartao_id, movimentacao: m,
      recorrencia: m.recorrencia_id ? estado.recorrencias.find((r) => r.id === m.recorrencia_id) : undefined,
      cartao: m.cartao_id ? estado.cartoes.find((c) => c.id === m.cartao_id) : undefined,
    });
  }

  for (const r of estado.recorrencias) {
    if (r.espaco_id !== espacoId || resolvidas.has(r.id) || !recorrenciaValeEm(estado, r, mes)) continue;
    saida.push({
      chave: `r:${r.id}:${mes}`, origem: 'recorrencia', tipo: r.tipo, forma: 'recorrente', nome: r.nome, competencia: mes,
      vencimento: r.dia_vencimento ? vencimentoNoMes(mes, r.dia_vencimento) : null,
      valor: vigenciaEm(estado, r.id, mes)!.valor_centavos, paga: false,
      categoriaId: r.categoria_id, grupoId: r.categoria_id ? grupoDe.get(r.categoria_id) ?? null : null,
      soma: true, recorrencia: r,
    });
  }

  const compras = new Map(estado.compras.filter((c) => c.espaco_id === espacoId).map((c) => [c.id, c]));
  for (const p of estado.parcelas) {
    const compra = compras.get(p.compra_id);
    if (!compra || p.competencia !== mes || p.situacao === 'cancelada') continue;
    saida.push({
      chave: `p:${p.id}`, origem: 'parcela', tipo: 'despesa', forma: 'parcelado', nome: compra.nome, competencia: mes,
      vencimento: null, valor: p.valor_centavos, paga: p.situacao === 'paga',
      categoriaId: compra.categoria_id, grupoId: grupoDe.get(compra.categoria_id) ?? null,
      soma: !compra.cartao_id, parcela: p, compra,
      cartao: compra.cartao_id ? estado.cartoes.find((c) => c.id === compra.cartao_id) : undefined,
    });
  }

  for (const cartao of estado.cartoes) {
    if (cartao.espaco_id !== espacoId) continue;
    const itens = saida.filter((l) => l.cartao?.id === cartao.id);
    const fatura = estado.faturas.find((f) => f.cartao_id === cartao.id && f.competencia === mes);
    if (!fatura && itens.length === 0) continue;
    const informado = fatura?.valor_centavos != null;
    saida.push({
      chave: `f:${cartao.id}:${mes}`, origem: 'fatura', tipo: 'despesa', forma: 'fatura', nome: cartao.nome, competencia: mes,
      vencimento: cartao.dia_vencimento ? vencimentoNoMes(mes, cartao.dia_vencimento) : null,
      valor: informado ? fatura!.valor_centavos : itens.length ? somar(itens.map((i) => i.valor ?? 0)) : null,
      paga: fatura?.situacao === 'paga', categoriaId: null, grupoId: cartao.grupo_id,
      soma: true, cartao, fatura, parcial: !informado && itens.length > 0,
    });
  }
  return saida;
}

// O estado é imutável: o cache vale enquanto o objeto for o mesmo.
const cache = new WeakMap<Estado, Map<string, Lancamento[]>>();
export function lancamentosDoMes(estado: Estado, espacoId: string, mes: Mes): Lancamento[] {
  let porMes = cache.get(estado);
  if (!porMes) cache.set(estado, (porMes = new Map()));
  const chave = `${espacoId}|${mes}`;
  let l = porMes.get(chave);
  if (!l) porMes.set(chave, (l = calcularLancamentos(estado, espacoId, mes)));
  return l;
}

export interface DetalheFatura {
  linha: Lancamento | undefined
  itens: Lancamento[]
  detalhado: Centavos
  /** Valor que entra no mês: o informado ou, na falta dele, o detalhado. */
  valor: Centavos | null
  informado: boolean
  /** Positivo: parte da fatura sem detalhe. Negativo: detalhes passam da fatura. */
  semDetalhe: Centavos
}

export function detalheFatura(estado: Estado, cartao: Cartao, mes: Mes): DetalheFatura {
  const todos = lancamentosDoMes(estado, cartao.espaco_id, mes).filter((l) => l.cartao?.id === cartao.id);
  const itens = todos.filter((l) => l.origem !== 'fatura');
  const linha = todos.find((l) => l.origem === 'fatura');
  const detalhado = somar(itens.map((i) => i.valor ?? 0));
  const informado = linha?.fatura?.valor_centavos != null;
  return { linha, itens, detalhado, valor: linha?.valor ?? null, informado, semDetalhe: informado ? linha!.valor! - detalhado : 0 };
}

export interface ResumoMes {
  mes: Mes
  entradas: Centavos
  recebido: Centavos
  despesas: Centavos
  pago: Centavos
  pendente: Centavos
  saldoPrevisto: Centavos
  saldoRealizado: Centavos
  /** Indicador à parte: já está contido em despesas. */
  parcelas: Centavos
  parcelasPagas: Centavos
  percentualParcelas: number | null
  porGrupo: { grupo: Grupo; total: Centavos }[]
  porCategoria: { categoriaId: string; total: Centavos }[]
  semValor: Lancamento[]
}

const valores = (l: Lancamento[]): Centavos => somar(l.map((x) => x.valor ?? 0));

export function resumoDoMes(estado: Estado, espacoId: string, mes: Mes): ResumoMes {
  const todos = lancamentosDoMes(estado, espacoId, mes);
  const contam = todos.filter((l) => l.soma);
  const entradasL = contam.filter((l) => l.tipo === 'entrada');
  const despesasL = contam.filter((l) => l.tipo === 'despesa');
  const entradas = valores(entradasL);
  const recebido = valores(entradasL.filter((l) => l.paga));
  const despesas = valores(despesasL);
  const pago = valores(despesasL.filter((l) => l.paga));
  const parcelasL = todos.filter((l) => l.forma === 'parcelado');
  const parcelas = valores(parcelasL);

  const porGrupo = estado.grupos
    .filter((g) => g.espaco_id === espacoId)
    .map((grupo) => ({ grupo, total: valores(despesasL.filter((l) => l.grupoId === grupo.id)) }))
    .filter((g) => !g.grupo.arquivado || g.total !== 0)
    .sort((a, b) => a.grupo.ordem - b.grupo.ordem);
  const cat = new Map<string, Centavos>();
  for (const l of despesasL) if (l.categoriaId) cat.set(l.categoriaId, (cat.get(l.categoriaId) ?? 0) + (l.valor ?? 0));

  return {
    mes, entradas, recebido, despesas, pago, pendente: despesas - pago,
    saldoPrevisto: entradas - despesas, saldoRealizado: recebido - pago,
    parcelas, parcelasPagas: valores(parcelasL.filter((l) => l.paga)),
    percentualParcelas: percentual(parcelas, entradas),
    porGrupo, porCategoria: [...cat].map(([categoriaId, total]) => ({ categoriaId, total })),
    semValor: contam.filter((l) => l.valor === null),
  };
}

export interface SituacaoCompra {
  compra: Compra
  parcelas: Parcela[]
  total: Centavos
  pagas: number
  restantes: number
  valorPago: Centavos
  valorRestante: Centavos
  valorParcela: Centavos
  proxima: Parcela | null
  ultimoMes: Mes | null
  ativa: boolean
}

export function situacaoCompra(estado: Estado, compra: Compra): SituacaoCompra {
  const parcelas = estado.parcelas.filter((p) => p.compra_id === compra.id).sort((a, b) => a.numero - b.numero);
  const validas = parcelas.filter((p) => p.situacao !== 'cancelada');
  const pagas = validas.filter((p) => p.situacao === 'paga');
  const pendentes = validas.filter((p) => p.situacao === 'pendente');
  const valorPago = compra.valor_anterior_centavos + somar(pagas.map((p) => p.valor_centavos));
  const valorRestante = somar(pendentes.map((p) => p.valor_centavos));
  const proxima = pendentes[0] ?? null;
  return {
    compra, parcelas, total: valorPago + valorRestante,
    pagas: compra.parcelas_anteriores + pagas.length, restantes: pendentes.length, valorPago, valorRestante,
    valorParcela: (proxima ?? validas[validas.length - 1])?.valor_centavos ?? 0, proxima,
    ultimoMes: validas.reduce<Mes | null>((m, p) => (!m || p.competencia > m ? p.competencia : m), null),
    ativa: pendentes.length > 0,
  };
}

export interface ResumoParcelamentos {
  previstoMes: Centavos
  pagoMes: Centavos
  ativas: SituacaoCompra[]
  finalizadas: SituacaoCompra[]
  totalPago: Centavos
  totalRestante: Centavos
  parcelasRestantes: number
  percentual: number | null
  terminamNoMes: SituacaoCompra[]
  /** Quanto a menos será pago no mês seguinte por causa do que termina agora. */
  alivioMesSeguinte: Centavos
}

export function resumoParcelamentos(estado: Estado, espacoId: string, mes: Mes): ResumoParcelamentos {
  const todas = estado.compras.filter((c) => c.espaco_id === espacoId).map((c) => situacaoCompra(estado, c));
  const ativas = todas.filter((s) => s.ativa).sort((a, b) => b.valorParcela - a.valorParcela);
  const r = resumoDoMes(estado, espacoId, mes);
  const terminamNoMes = todas.filter((s) => s.ultimoMes === mes);
  return {
    previstoMes: r.parcelas, pagoMes: r.parcelasPagas, ativas, finalizadas: todas.filter((s) => !s.ativa),
    totalPago: somar(todas.map((s) => s.valorPago)), totalRestante: somar(ativas.map((s) => s.valorRestante)),
    parcelasRestantes: ativas.reduce((n, s) => n + s.restantes, 0), percentual: r.percentualParcelas, terminamNoMes,
    alivioMesSeguinte: somar(terminamNoMes.map((s) =>
      somar(s.parcelas.filter((p) => p.competencia === mes && p.situacao !== 'cancelada').map((p) => p.valor_centavos)))),
  };
}

export interface ProjecaoMes extends ResumoMes { terminam: SituacaoCompra[] }

export function projecao(estado: Estado, espacoId: string, inicio: Mes, n: number): ProjecaoMes[] {
  const compras = estado.compras.filter((c) => c.espaco_id === espacoId).map((c) => situacaoCompra(estado, c));
  return sequencia(inicio, n).map((mes) => ({ ...resumoDoMes(estado, espacoId, mes), terminam: compras.filter((c) => c.ultimoMes === mes) }));
}

export const resumoDoAno = (estado: Estado, espacoId: string, ano: number): ResumoMes[] =>
  sequencia(`${ano}-01`, 12).map((m) => resumoDoMes(estado, espacoId, m));

export interface MesSimulado { mes: Mes; parcela: Centavos; antes: ResumoMes; despesas: Centavos; saldo: Centavos; percentual: number | null }

/** Cenário com a compra nova. Só lê o estado; nada é gravado. */
export function simularCompra(estado: Estado, espacoId: string, parcelas: Centavos[], inicio: Mes): MesSimulado[] {
  return parcelas.map((parcela, i) => {
    const mes = somarMeses(inicio, i);
    const antes = resumoDoMes(estado, espacoId, mes);
    return { mes, parcela, antes, despesas: antes.despesas + parcela, saldo: antes.saldoPrevisto - parcela, percentual: percentual(antes.parcelas + parcela, antes.entradas) };
  });
}

export function saldoReserva(estado: Estado, espacoId: string): Centavos {
  return somar(estado.reserva_movimentos.filter((m) => m.espaco_id === espacoId).map((m) => (m.tipo === 'deposito' ? m.valor_centavos : -m.valor_centavos)));
}

export interface ResumoContribuicoes { esperado: Centavos; recebido: Centavos; falta: Centavos; custo: Centavos; sobra: Centavos }

export function resumoContribuicoes(estado: Estado, espacoId: string, mes: Mes): ResumoContribuicoes {
  const ids = new Set(estado.participantes.filter((p) => p.espaco_id === espacoId).map((p) => p.id));
  const linhas = estado.contribuicoes.filter((c) => ids.has(c.participante_id) && c.competencia === mes);
  const esperado = somar(linhas.map((c) => c.esperado_centavos));
  const recebido = somar(linhas.map((c) => c.recebido_centavos ?? 0));
  const custo = estado.espacos.find((e) => e.id === espacoId)?.custo_mensal_centavos ?? 0;
  return { esperado, recebido, custo, sobra: recebido - custo, falta: somar(linhas.map((c) => Math.max(0, c.esperado_centavos - (c.recebido_centavos ?? 0)))) };
}

export const normalizar = (t: string): string =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^conta d[aeo]s? /, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Procura um lançamento com o mesmo nome no mês, para evitar cadastro em dobro. */
export function buscarSemelhante(estado: Estado, espacoId: string, mes: Mes, nome: string, tipo: 'despesa' | 'entrada' = 'despesa'): Lancamento | undefined {
  const alvo = normalizar(nome);
  return alvo ? lancamentosDoMes(estado, espacoId, mes).find((l) => l.tipo === tipo && normalizar(l.nome) === alvo) : undefined;
}
