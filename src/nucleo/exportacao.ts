import { lancamentosDoMes, resumoDoAno, resumoDoMes, type Lancamento } from './calculos';
import { formatar } from './dinheiro';
import { dataCompleta, hoje, mesPorExtenso, nomeMes } from './meses';
import { NOMES_TABELAS, type Estado, type Mes, type NomeTabela } from './tipos';

export const situacaoTexto = (l: Lancamento): string =>
  l.paga ? (l.tipo === 'entrada' ? 'Recebida' : 'Paga') : l.valor === null ? 'Informar valor' : l.tipo === 'entrada' ? 'A receber' : 'Pendente';
export const formaTexto = (l: Lancamento): string =>
  ({ avista: 'À vista', parcelado: l.parcela && l.compra ? `Parcela ${l.parcela.numero} de ${l.compra.qtd_parcelas}` : 'Parcelado', recorrente: 'Todo mês', fatura: 'Fatura' })[l.forma];

// Texto começado por = + - @ viraria fórmula ao abrir no Excel.
const campo = (v: string): string => `"${(/^[=+\-@\t\r]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
const numero = (c: number | null): string => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','));

export function csvLancamentos(estado: Estado, espacoId: string, meses: Mes[]): string {
  const grupos = new Map(estado.grupos.map((g) => [g.id, g.nome]));
  const categorias = new Map(estado.categorias.map((c) => [c.id, c.nome]));
  const linhas = [['Mês', 'Tipo', 'Nome', 'Grupo', 'Categoria', 'Forma', 'Vencimento', 'Valor', 'Situação', 'Soma no total']];
  for (const m of meses) {
    for (const l of lancamentosDoMes(estado, espacoId, m)) {
      linhas.push([m, l.tipo === 'entrada' ? 'Entrada' : 'Despesa', l.nome, grupos.get(l.grupoId ?? '') ?? '', categorias.get(l.categoriaId ?? '') ?? '',
        formaTexto(l), l.vencimento ? dataCompleta(l.vencimento) : '', numero(l.valor), situacaoTexto(l), l.soma ? 'Sim' : 'Não, está na fatura']);
    }
  }
  return '﻿' + linhas.map((l) => l.map(campo).join(';')).join('\r\n');
}

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pagina = (titulo: string, corpo: string): string => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${esc(titulo)}</title><style>body{font:15px/1.5 system-ui,sans-serif;color:#0F172A;max-width:960px;margin:32px auto;padding:0 16px}h1{font-size:24px}h2{font-size:17px;margin-top:28px}
table{border-collapse:collapse;width:100%}th,td{padding:7px 8px;border-bottom:1px solid #E2E8F0;text-align:left}td.v,th.v{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
tfoot td{font-weight:600}.neg{color:#DC2626}small{color:#64748B}@media print{body{margin:0}}</style>
<h1>${esc(titulo)}</h1>${corpo}<p><small>Gerado em ${dataCompleta(hoje())} por Minhas Contas.</small></p></html>`;
const v = (c: number): string => `<td class="v${c < 0 ? ' neg' : ''}">${formatar(c)}</td>`;

export function relatorioMensal(estado: Estado, espacoId: string, mes: Mes): string {
  const r = resumoDoMes(estado, espacoId, mes);
  const todos = lancamentosDoMes(estado, espacoId, mes).filter((l) => l.soma);
  const tabela = (titulo: string, itens: Lancamento[], total: number) => itens.length === 0 ? '' :
    `<h2>${esc(titulo)}</h2><table><tbody>${itens.map((l) => `<tr><td>${esc(l.nome)}<br><small>${formaTexto(l)}</small></td><td>${situacaoTexto(l)}</td>${l.valor === null ? '<td class="v">não informado</td>' : v(l.valor)}</tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td></td>${v(total)}</tr></tfoot></table>`;
  return pagina(`Contas de ${mesPorExtenso(mes)}`,
    `<table><tbody><tr><td>Entradas</td>${v(r.entradas)}</tr><tr><td>Despesas</td>${v(r.despesas)}</tr><tr><td><b>Saldo previsto</b></td>${v(r.saldoPrevisto)}</tr>
<tr><td>Saldo realizado (recebido menos pago)</td>${v(r.saldoRealizado)}</tr><tr><td>Parcelas do mês, já incluídas nas despesas</td>${v(r.parcelas)}</tr></tbody></table>`
    + tabela('Entradas', todos.filter((l) => l.tipo === 'entrada'), r.entradas)
    + r.porGrupo.map((g) => tabela(g.grupo.nome, todos.filter((l) => l.grupoId === g.grupo.id), g.total)).join(''));
}

export function relatorioAnual(estado: Estado, espacoId: string, ano: number): string {
  const meses = resumoDoAno(estado, espacoId, ano);
  const grupos = meses[0].porGrupo.map((g) => g.grupo).concat(meses.flatMap((m) => m.porGrupo.map((g) => g.grupo))).filter((g, i, l) => l.findIndex((x) => x.id === g.id) === i);
  const linha = (nome: string, f: (m: (typeof meses)[number]) => number) => `<tr><td>${esc(nome)}</td>${meses.map((m) => v(f(m))).join('')}${v(meses.reduce((t, m) => t + f(m), 0))}</tr>`;
  return pagina(`Contas de ${ano}`, `<div style="overflow-x:auto"><table style="font-size:12px"><thead><tr><th></th>${meses.map((m) => `<th class="v">${nomeMes(m.mes).slice(0, 3)}</th>`).join('')}<th class="v">Ano</th></tr></thead><tbody>
${linha('Entradas', (m) => m.entradas)}${grupos.map((g) => linha(g.nome, (m) => m.porGrupo.find((x) => x.grupo.id === g.id)?.total ?? 0)).join('')}
${linha('Total de despesas', (m) => m.despesas)}${linha('Saldo previsto', (m) => m.saldoPrevisto)}${linha('Saldo realizado', (m) => m.saldoRealizado)}${linha('Parcelas (já incluídas)', (m) => m.parcelas)}</tbody></table></div>`);
}

// ---- Backup ----

export interface Backup { aplicativo: 'minhas-contas'; formato: 1; criado_em: string; dados: Estado }
export const criarBackup = (estado: Estado): Backup => ({ aplicativo: 'minhas-contas', formato: 1, criado_em: new Date().toISOString(), dados: estado });

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const REFERENCIAS: Partial<Record<NomeTabela, Record<string, NomeTabela>>> = {
  grupos: { espaco_id: 'espacos' }, categorias: { grupo_id: 'grupos' }, cartoes: { espaco_id: 'espacos', grupo_id: 'grupos' }, faturas: { cartao_id: 'cartoes' },
  recorrencias: { espaco_id: 'espacos', categoria_id: 'categorias' }, vigencias: { recorrencia_id: 'recorrencias' },
  compras: { espaco_id: 'espacos', categoria_id: 'categorias', cartao_id: 'cartoes' }, parcelas: { compra_id: 'compras' },
  movimentacoes: { espaco_id: 'espacos', categoria_id: 'categorias', recorrencia_id: 'recorrencias', cartao_id: 'cartoes' },
  reserva_movimentos: { espaco_id: 'espacos' }, participantes: { espaco_id: 'espacos' }, contribuicoes: { participante_id: 'participantes' }, importacoes: { espaco_id: 'espacos' },
};

/** Confere o arquivo inteiro antes de oferecer a restauração. O banco confere de novo ao gravar. */
export function validarBackup(texto: string): Backup {
  let b: Backup;
  try { b = JSON.parse(texto); } catch { throw new Error('O arquivo não é um backup válido.'); }
  if (b?.aplicativo !== 'minhas-contas' || typeof b.dados !== 'object' || !b.dados) throw new Error('O arquivo não é um backup do Minhas Contas.');
  if (b.formato !== 1) throw new Error('Este backup é de uma versão diferente do sistema.');
  const ids = {} as Record<NomeTabela, Set<string>>;
  for (const t of NOMES_TABELAS) {
    const linhas = b.dados[t] as { id: string }[];
    if (!Array.isArray(linhas)) throw new Error(`O backup está incompleto: falta "${t}".`);
    ids[t] = new Set(linhas.map((l) => l?.id));
    if (ids[t].size !== linhas.length) throw new Error(`O backup tem registros repetidos em "${t}".`);
    for (const l of linhas as unknown as Record<string, unknown>[]) {
      if (!UUID.test(String(l?.id))) throw new Error(`O backup tem um registro inválido em "${t}".`);
      for (const [k, valor] of Object.entries(l)) {
        if (k.endsWith('_centavos') && valor !== null && !Number.isSafeInteger(valor)) throw new Error(`O backup tem um valor inválido em "${t}".`);
      }
    }
  }
  for (const [t, refs] of Object.entries(REFERENCIAS)) {
    for (const l of b.dados[t as NomeTabela] as unknown as Record<string, string | null>[]) {
      for (const [coluna, alvo] of Object.entries(refs)) {
        const ref = l[coluna];
        if (ref != null && !ids[alvo].has(ref)) throw new Error(`O backup está inconsistente: "${t}" aponta para algo que não existe.`);
      }
    }
  }
  if (b.dados.espacos.filter((e) => e.tipo === 'principal').length !== 1) throw new Error('O backup não tem o controle principal da casa.');
  return b;
}
