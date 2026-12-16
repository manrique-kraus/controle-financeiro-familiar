// Lê a planilha no formato usado pela família: uma linha por conta, uma coluna por mês,
// blocos separados por "Total 1" a "Total 4", depois "TOTAL GERAL", "entrada" e "reserva".
import { strFromU8, unzipSync } from 'fflate';
import { buscarSemelhante, normalizar, resumoDoMes } from './calculos';
import { lerValor, somar } from './dinheiro';
import { aplicarEmMemoria } from './memoria';
import { criarMes, distancia, mesCurtoAno, numeroDe, somarMeses } from './meses';
import { criarCompra, criarMovimentacao, inserir, novoId, salvarFatura } from './operacoes';
import type { Centavos, Estado, Item, Mes } from './tipos';

export type Celula = string | number | null;
export interface Aba { nome: string; linhas: Celula[][] }

// ---- Leitura dos arquivos ----

const colunaDe = (ref: string): number => {
  let n = 0;
  for (const c of ref) {
    if (c < 'A' || c > 'Z') break;
    n = n * 26 + c.charCodeAt(0) - 64;
  }
  return n - 1;
};

export function lerXlsx(bytes: Uint8Array): Aba[] {
  let arquivos: Record<string, Uint8Array>;
  try {
    // O limite evita que um arquivo malicioso se expanda sem controle.
    arquivos = unzipSync(bytes, { filter: (f) => /\.(xml|rels)$/.test(f.name) && f.originalSize < 40_000_000 });
  } catch {
    throw new Error('Este arquivo não é uma planilha XLSX válida.');
  }
  const xml = (nome: string): Document | null => {
    const a = arquivos[nome];
    return a ? new DOMParser().parseFromString(strFromU8(a), 'application/xml') : null;
  };
  const livro = xml('xl/workbook.xml');
  const relacoes = xml('xl/_rels/workbook.xml.rels');
  if (!livro || !relacoes) throw new Error('Este arquivo não é uma planilha XLSX válida.');
  const alvos = new Map([...relacoes.getElementsByTagName('Relationship')].map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']));
  const textoDe = (e: Element): string => [...e.getElementsByTagName('t')].map((t) => t.textContent).join('');
  const textos = [...(xml('xl/sharedStrings.xml')?.getElementsByTagName('si') ?? [])].map(textoDe);

  return [...livro.getElementsByTagName('sheet')].map((s) => {
    const alvo = (alvos.get(s.getAttribute('r:id')) ?? '').replace(/^\/?(xl\/)?/, 'xl/');
    const linhas: Celula[][] = [];
    for (const c of xml(alvo)?.getElementsByTagName('c') ?? []) {
      const ref = c.getAttribute('r') ?? '';
      const linha = Number(/\d+$/.exec(ref)?.[0] ?? 0) - 1;
      const coluna = colunaDe(ref);
      if (linha < 0 || linha > 5000 || coluna < 0 || coluna > 200) continue;
      const v = c.getElementsByTagName('v')[0]?.textContent ?? null;
      const tipo = c.getAttribute('t');
      const valor: Celula = tipo === 's' ? textos[Number(v)] ?? null : tipo === 'inlineStr' ? textoDe(c) : tipo === 'str' ? v : v === null || v === '' ? null : Number(v);
      while (linhas.length <= linha) linhas.push([]);
      linhas[linha][coluna] = valor;
    }
    return { nome: s.getAttribute('name') ?? '', linhas: linhas.map((l) => Array.from(l, (x) => x ?? null)) };
  });
}

export function lerCsv(texto: string, nome: string): Aba[] {
  const t = texto.replace(/^﻿/, '');
  const primeira = t.split('\n', 1)[0];
  const separador = primeira.split(';').length >= primeira.split(',').length ? ';' : ',';
  const linhas: string[][] = [[]];
  let atual = '';
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { atual += '"'; i++; } else if (c === '"') aspas = false; else atual += c;
    } else if (c === '"') aspas = true;
    else if (c === separador) { linhas[linhas.length - 1].push(atual); atual = ''; }
    else if (c === '\n') { linhas[linhas.length - 1].push(atual.replace(/\r$/, '')); atual = ''; linhas.push([]); }
    else atual += c;
  }
  linhas[linhas.length - 1].push(atual.replace(/\r$/, ''));
  return [{ nome, linhas: linhas.map((l) => l.map((x) => (x.trim() === '' ? null : x))) }];
}

// ---- Interpretação ----

const PREFIXOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const lerMes = (c: Celula): number | null => {
  if (typeof c !== 'string') return null;
  const n = normalizar(c);
  const i = PREFIXOS.indexOf(n.slice(0, 3));
  return i >= 0 && /^[a-z]+$/.test(n) && n.length <= 9 ? i + 1 : null;
};
const centavos = (c: Celula): Centavos | null =>
  c === null || c === undefined ? null : typeof c === 'number' ? lerValor(c.toFixed(2)) : lerValor(c);

export interface ColunaLida { indice: number; rotulo: string; mes: Mes | null; motivo: string | null }
type Bloco = 'gerais' | 'diversos' | 'fatura' | 'magazine' | 'entrada';
export interface LinhaLida { linha: number; nome: string; bloco: Bloco; valores: Map<number, Centavos> }
export interface Leitura {
  aba: string
  colunas: ColunaLida[]
  linhas: LinhaLida[]
  originais: { linha: number; tipo: 'gerais' | 'diversos' | 'magazine' | 'geral' | 'saldo'; valores: Map<number, Centavos> }[]
  zerados: number
}

export function interpretar(aba: Aba, anoPadrao: number): Leitura | null {
  const iCab = aba.linhas.slice(0, 15).findIndex((l) => l.filter((c) => lerMes(c) !== null).length >= 3);
  if (iCab < 0) return null;
  const ano = Number(/\b(20\d\d)\b/.exec(aba.nome)?.[1] ?? anoPadrao);
  const cab = aba.linhas[iCab];
  const temTotais = aba.linhas.some((l) => /^total 1\b/.test(normalizar(String(l[0] ?? ''))));
  if (!temTotais) return null;

  const total1 = aba.linhas.find((l) => /^total 1\b/.test(normalizar(String(l[0] ?? ''))))!;
  const colunas: ColunaLida[] = [];
  for (let i = 1; i < Math.max(cab.length, total1.length); i++) {
    const n = lerMes(cab[i] ?? null);
    const temTotal = centavos(total1[i] ?? null) !== null;
    if (!temTotal) continue;
    colunas.push({ indice: i, rotulo: String(cab[i] ?? '').trim() || '(sem nome)', mes: n ? criarMes(ano, n) : null, motivo: n ? null : 'Esta coluna não tem o nome do mês.' });
  }
  // Um salto na sequência põe em dúvida tudo o que veio antes dele.
  const comMes = colunas.filter((c) => c.mes);
  comMes.forEach((c, i) => {
    const seguinte = comMes[i + 1];
    if (seguinte && distancia(c.mes!, seguinte.mes!) !== 1) {
      for (const anterior of comMes.slice(0, i + 1)) {
        anterior.motivo = `Entre "${c.rotulo}" e "${seguinte.rotulo}" faltam meses. Confirme qual é este.`;
        anterior.mes = null;
      }
    }
  });

  const linhas: LinhaLida[] = [];
  const originais: Leitura['originais'] = [];
  let bloco: Bloco | 'fim' = 'gerais';
  let zerados = 0;
  for (let i = iCab + 1; i < aba.linhas.length; i++) {
    const l = aba.linhas[i];
    const nome = String(l[0] ?? '').trim();
    const n = normalizar(nome);
    const valores = new Map<number, Centavos>();
    for (const c of colunas) {
      const v = centavos(l[c.indice] ?? null);
      if (v !== null) valores.set(c.indice, v);
    }
    if (/^total 1\b/.test(n)) { originais.push({ linha: i + 1, tipo: 'gerais', valores }); bloco = 'diversos'; continue; }
    if (/^total 2\b/.test(n)) { originais.push({ linha: i + 1, tipo: 'diversos', valores }); bloco = 'magazine'; continue; }
    if (/^total 4\b/.test(n)) { originais.push({ linha: i + 1, tipo: 'magazine', valores }); bloco = 'fim'; continue; }
    if (/^total geral\b/.test(n)) { originais.push({ linha: i + 1, tipo: 'geral', valores }); continue; }
    if (/^reserva\b/.test(n)) { originais.push({ linha: i + 1, tipo: 'saldo', valores }); continue; }
    let b: Bloco;
    if (/^total 3\b/.test(n)) b = 'fatura';
    else if (/^entrada/.test(n)) b = 'entrada';
    else if (bloco === 'fim') continue;
    else b = bloco;
    for (const [k, v] of valores) if (v === 0) { valores.delete(k); zerados++; }
    if (valores.size) linhas.push({ linha: i + 1, nome: nome || `Sem nome (linha ${i + 1})`, bloco: b, valores });
  }
  return { aba: aba.nome, colunas, linhas, originais, zerados };
}

// ---- Prévia ----

export type Escolha1 = 'nao_informado' | 'valor' | 'ignorar';
export interface Escolhas {
  /** Mês de cada coluna; null deixa a coluna de fora. */
  meses: Map<number, Mes | null>
  umReal: Escolha1
  /** Até este mês, tudo entra como pago. */
  pagoAte: Mes | null
}
export interface Previsto {
  id: string
  tipo: 'despesa' | 'entrada' | 'fatura' | 'compra'
  nome: string
  grupo: string
  mes: Mes
  valores: (Centavos | null)[]
  umReal: boolean
  duplicado: boolean
  aviso: string | null
  linha: number
}
export interface Divergencia { mes: Mes; qual: string; linha: number; planilha: Centavos; recalculado: Centavos }
export interface Previa { previstos: Previsto[]; divergencias: Divergencia[]; totais: { mes: Mes; despesas: Centavos; entradas: Centavos; saldo: Centavos }[] }

const NOME_GRUPO = { gerais: 'Despesas gerais', diversos: 'Diversos', magazine: 'Magazine' } as const;

/** "geladeira 10x", "livros -4" e "wind 1-10" dizem quantas parcelas a compra tem. */
export function parcelasNoNome(nome: string): number | null {
  const m = /(\d{1,3})\s*x\b/i.exec(nome) ?? /\b1\s*-\s*(\d{1,3})\b/.exec(nome) ?? /\s-\s?(\d{1,3})\s*$/.exec(nome);
  return m ? Number(m[1]) : null;
}

export function montarPrevia(estado: Estado, espacoId: string, leitura: Leitura, escolhas: Escolhas): Previa {
  const previstos: Previsto[] = [];
  const valorDe = (v: Centavos): Centavos | null => (v === 100 && escolhas.umReal === 'nao_informado' ? null : v);
  const ignora = (v: Centavos) => v === 100 && escolhas.umReal === 'ignorar';
  const colunas = leitura.colunas.filter((c) => escolhas.meses.get(c.indice)).map((c) => ({ ...c, mes: escolhas.meses.get(c.indice)! })).sort((a, b) => (a.mes < b.mes ? -1 : 1));

  for (const l of leitura.linhas) {
    const celulas = colunas.filter((c) => l.valores.has(c.indice) && !ignora(l.valores.get(c.indice)!)).map((c) => ({ mes: c.mes, valor: l.valores.get(c.indice)! }));
    if (l.bloco === 'magazine') {
      const jaExiste = estado.compras.some((c) => c.espaco_id === espacoId && normalizar(c.nome) === normalizar(l.nome));
      const trechos: (typeof celulas)[] = [];
      for (const c of celulas) {
        const t = trechos[trechos.length - 1];
        const ultima = t?.[t.length - 1];
        if (ultima && ultima.valor === c.valor && distancia(ultima.mes, c.mes) === 1) t.push(c); else trechos.push([c]);
      }
      for (const t of trechos) {
        const indicado = parcelasNoNome(l.nome);
        previstos.push({
          id: `${l.linha}:${t[0].mes}`, tipo: 'compra', nome: l.nome, grupo: NOME_GRUPO.magazine, mes: t[0].mes, linha: l.linha,
          valores: t.map((c) => valorDe(c.valor)), umReal: t.some((c) => c.valor === 100), duplicado: jaExiste,
          aviso: indicado && indicado !== t.length && trechos.length === 1 ? `O nome indica ${indicado} parcelas, mas a planilha tem ${t.length}.` : null,
        });
      }
      continue;
    }
    for (const c of celulas) {
      const tipo = l.bloco === 'entrada' ? 'entrada' : l.bloco === 'fatura' ? 'fatura' : 'despesa';
      const nome = tipo === 'entrada' ? 'Entradas do mês' : tipo === 'fatura' ? 'Cartão' : l.nome;
      const existente = tipo === 'fatura'
        ? estado.faturas.some((f) => f.competencia === c.mes && estado.cartoes.some((k) => k.id === f.cartao_id && k.espaco_id === espacoId))
        : !!buscarSemelhante(estado, espacoId, c.mes, nome, tipo);
      previstos.push({
        id: `${l.linha}:${c.mes}`, tipo, nome, mes: c.mes, linha: l.linha, valores: [valorDe(c.valor)], umReal: c.valor === 100, duplicado: existente, aviso: null,
        grupo: l.bloco === 'gerais' || l.bloco === 'diversos' ? NOME_GRUPO[l.bloco] : l.bloco === 'fatura' ? 'Cartão' : 'Entradas',
      });
    }
  }

  // Confere as somas com os valores crus, inclusive os de R$ 1,00.
  const divergencias: Divergencia[] = [];
  const totais: Previa['totais'] = [];
  for (const c of colunas) {
    const soma = (...b: Bloco[]) => somar(leitura.linhas.filter((l) => b.includes(l.bloco)).map((l) => l.valores.get(c.indice) ?? 0));
    const geral = soma('gerais', 'diversos', 'fatura', 'magazine');
    const certo = { gerais: soma('gerais'), diversos: soma('diversos'), magazine: soma('magazine'), geral, saldo: soma('entrada') - geral };
    const nomes = { gerais: 'Total 1', diversos: 'Total 2', magazine: 'Total 4', geral: 'Total geral', saldo: 'Saldo' };
    for (const o of leitura.originais) {
      const v = o.valores.get(c.indice);
      if (v !== undefined && v !== certo[o.tipo]) divergencias.push({ mes: c.mes, qual: nomes[o.tipo], linha: o.linha, planilha: v, recalculado: certo[o.tipo] });
    }
    totais.push({ mes: c.mes, despesas: geral, entradas: soma('entrada'), saldo: certo.saldo });
  }
  return { previstos, divergencias, totais };
}

// ---- Gravação ----

/** Monta a importação como uma única operação, que pode ser desfeita depois. */
export function montarImportacao(estado: Estado, espacoId: string, previstos: Previsto[], escolhas: Escolhas, arquivo: string): { operacaoId: string; itens: Item[] } {
  const operacaoId = novoId();
  const itens: Item[] = [];
  let e = estado;
  const gravar = (novos: Item[]) => { itens.push(...novos); e = aplicarEmMemoria(e, novos); };

  const grupoId = (nome: string): string => {
    const g = e.grupos.find((x) => x.espaco_id === espacoId && normalizar(x.nome) === normalizar(nome));
    if (g) return g.id;
    const id = novoId();
    gravar([inserir('grupos', { id, espaco_id: espacoId, nome, papel: nome === 'Cartão' ? 'cartoes' : 'comum', icone: 'carteira', cor: '#2563EB', ordem: e.grupos.length, arquivado: false })]);
    return id;
  };
  const categoriaId = (grupo: string, nome: string): string => {
    const g = grupoId(grupo);
    const c = e.categorias.find((x) => x.grupo_id === g && normalizar(x.nome) === normalizar(nome));
    if (c) return c.id;
    const id = novoId();
    gravar([inserir('categorias', { id, grupo_id: g, nome, icone: 'etiqueta', ordem: e.categorias.length, arquivada: false })]);
    return id;
  };
  const cartaoId = (): string => {
    const c = e.cartoes.find((x) => x.espaco_id === espacoId && !x.arquivado);
    if (c) return c.id;
    const id = novoId();
    gravar([inserir('cartoes', { id, espaco_id: espacoId, grupo_id: grupoId('Cartão'), nome: 'Cartão', dia_vencimento: null, arquivado: false })]);
    return id;
  };
  const foiPago = (mes: Mes) => !!escolhas.pagoAte && mes <= escolhas.pagoAte;
  const fimDoMes = (mes: Mes) => `${mes}-28`;

  for (const p of previstos) {
    if (p.tipo === 'compra') {
      const novos = criarCompra({ espacoId, nome: p.nome.slice(0, 80), categoriaId: categoriaId(p.grupo, 'Compras parceladas'), valores: p.valores.map((v) => v ?? 0), mesProxima: p.mes, observacao: p.aviso });
      for (const i of novos) if (i.tabela === 'parcelas' && foiPago(i.dados!.competencia as Mes)) Object.assign(i.dados!, { situacao: 'paga', pago_em: fimDoMes(i.dados!.competencia as Mes) });
      gravar(novos);
    } else if (p.tipo === 'fatura') {
      const novos = salvarFatura(e, cartaoId(), p.mes, p.valores[0]);
      if (foiPago(p.mes)) Object.assign(novos[0].dados!, { situacao: 'paga', pago_em: fimDoMes(p.mes) });
      gravar(novos);
    } else {
      const novos = criarMovimentacao({ espacoId, tipo: p.tipo, nome: p.nome.slice(0, 80), valor: p.valores[0], mes: p.mes, categoriaId: p.tipo === 'entrada' ? null : categoriaId(p.grupo, p.nome.slice(0, 60)) });
      if (foiPago(p.mes)) Object.assign(novos[0].dados!, { situacao: 'paga', pago_em: fimDoMes(p.mes) });
      gravar(novos);
    }
  }
  itens.push(inserir('importacoes', { espaco_id: espacoId, arquivo: arquivo.slice(0, 200), qtd_lancamentos: previstos.length, operacao_id: operacaoId }));
  return { operacaoId, itens };
}

/** Saldo de cada mês depois da importação, para comparar com a planilha. */
export const saldosDepois = (estado: Estado, espacoId: string, itens: Item[], meses: Mes[]) => {
  const e = aplicarEmMemoria(estado, itens);
  return meses.map((m) => resumoDoMes(e, espacoId, m));
};

export const rotuloPeriodo = (p: Previsto): string =>
  p.valores.length === 1 ? mesCurtoAno(p.mes) : `${mesCurtoAno(p.mes)} a ${mesCurtoAno(somarMeses(p.mes, p.valores.length - 1))}`;
export const opcoesDeMes = (ano: number): Mes[] => [...Array(12)].map((_, i) => criarMes(ano, i + 1)).concat(criarMes(ano + 1, 1)).sort((a, b) => numeroDe(a) - numeroDe(b) || (a < b ? -1 : 1)).sort();
