import type { Mes } from './tipos';

const FUSO = 'America/Sao_Paulo';
export const NOMES_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Data de hoje em São Paulo, "AAAA-MM-DD", seja qual for o fuso do aparelho. */
export const hoje = (agora = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
export const mesAtual = (agora?: Date): Mes => hoje(agora).slice(0, 7);

export const criarMes = (ano: number, mes: number): Mes => `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;
export const anoDe = (m: Mes): number => Number(m.slice(0, 4));
export const numeroDe = (m: Mes): number => Number(m.slice(5, 7));

export function somarMeses(m: Mes, n: number): Mes {
  const total = anoDe(m) * 12 + numeroDe(m) - 1 + n;
  return criarMes(Math.floor(total / 12), (total % 12) + 1);
}
export const distancia = (de: Mes, ate: Mes): number => (anoDe(ate) - anoDe(de)) * 12 + numeroDe(ate) - numeroDe(de);
export const sequencia = (inicio: Mes, n: number): Mes[] => Array.from({ length: n }, (_, i) => somarMeses(inicio, i));

export const nomeMes = (m: Mes): string => NOMES_MESES[numeroDe(m) - 1];
export const mesPorExtenso = (m: Mes): string => `${nomeMes(m)} de ${anoDe(m)}`;
export const mesCurto = (m: Mes): string => nomeMes(m).slice(0, 3);
export const mesCurtoAno = (m: Mes): string => `${mesCurto(m)}/${m.slice(2, 4)}`;

export const diasNoMes = (m: Mes): number => new Date(Date.UTC(anoDe(m), numeroDe(m), 0)).getUTCDate();
/** Dia 31 em fevereiro vira 28 ou 29. */
export const vencimentoNoMes = (m: Mes, dia: number): string => `${m}-${String(Math.min(dia, diasNoMes(m))).padStart(2, '0')}`;
export const dataCurta = (d: string): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const dataCompleta = (d: string): string => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
