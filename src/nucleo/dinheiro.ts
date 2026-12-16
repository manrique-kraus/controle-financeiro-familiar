import type { Centavos } from './tipos';

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatar = (c: Centavos): string => formato.format(c / 100).replace(/ /g, ' ');

/** Lê "1.250,90", "R$ 1250,9", "1250.90" ou "1250". Devolve null se não for um valor. */
export function lerValor(texto: string): Centavos | null {
  let t = texto.replace(/[R$\s ]/g, '');
  const negativo = t.startsWith('-');
  if (negativo) t = t.slice(1);
  if (!/^\d[\d.,]*$/.test(t)) return null;
  if (t.includes(',')) {
    t = t.replace(/\./g, '');
    if (t.split(',').length > 2) return null;
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, '');
  } else {
    if (t.split('.').length > 2) return null;
    t = t.replace('.', ',');
  }
  const [reais, centavos = ''] = t.split(',');
  // Trabalha com texto para não passar por ponto flutuante.
  const tres = (centavos + '000').slice(0, 3);
  const total = Number(reais) * 100 + Number(tres.slice(0, 2)) + (Number(tres[2]) >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(total)) return null;
  return negativo ? -total : total;
}

/** Divide sem perder centavos: a sobra vai para as primeiras parcelas. */
export function dividir(total: Centavos, partes: number): Centavos[] {
  if (!Number.isInteger(total) || total < 0) throw new Error('Valor inválido');
  if (!Number.isInteger(partes) || partes < 1) throw new Error('Quantidade de parcelas inválida');
  const base = Math.floor(total / partes);
  const sobra = total - base * partes;
  return Array.from({ length: partes }, (_, i) => base + (i < sobra ? 1 : 0));
}

export const somar = (valores: Iterable<Centavos>): Centavos => {
  let t = 0;
  for (const v of valores) t += v;
  return t;
};

/** Percentual inteiro, ou null quando não há renda para comparar. */
export const percentual = (parte: Centavos, todo: Centavos): number | null =>
  todo > 0 ? Math.round((parte * 100) / todo) : null;
