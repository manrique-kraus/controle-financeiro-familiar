import type { Estado, Item } from '../nucleo/tipos';
import { chaveAtual } from './acesso';

const URL_BASE = import.meta.env.VITE_SUPABASE_URL as string;
const PUBLICA = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export type CodigoErro = 'rede' | 'chave_invalida' | 'muitas_tentativas' | 'conflito' | 'recusado' | 'sem_permissao';
export class ErroApi extends Error {
  constructor(public codigo: CodigoErro, detalhe = '') { super(detalhe || codigo); }
}

async function chamar<T>(funcao: string, corpo: Record<string, unknown>, tentativas = 3): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      const resposta = await fetch(`${URL_BASE}/rest/v1/rpc/${funcao}`, {
        method: 'POST', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json', apikey: PUBLICA },
        body: JSON.stringify({ p_chave: chaveAtual(), ...corpo }),
      });
      if (resposta.status >= 500 || resposta.status === 429) throw new ErroApi('rede');
      const r = await resposta.json();
      if (!resposta.ok) throw new ErroApi(r.message === 'conflito' || r.code === '23505' ? 'conflito' : 'recusado', r.message);
      if (!r.ok) throw new ErroApi(r.erro);
      return r;
    } catch (e) {
      if (e instanceof ErroApi && e.codigo !== 'rede') throw e;
      if (n >= tentativas) throw new ErroApi('rede');
      await new Promise((ok) => setTimeout(ok, 600 * n));
    }
  }
}

interface Resposta { revisao: number; dados: Estado; igual?: boolean }
export const buscarEstado = (revisao: number | null) => chamar<Resposta>('estado', revisao === null ? {} : { p_revisao: revisao });
// Repetir com a mesma operação é seguro: o banco reconhece e não grava duas vezes.
export const aplicar = (operacao: string, descricao: string, itens: Item[]) => chamar<Resposta>('aplicar', { p_operacao: operacao, p_descricao: descricao, p_itens: itens });
export const desfazer = (alvo: string, operacao: string) => chamar<Resposta>('desfazer', { p_alvo: alvo, p_operacao: operacao });

export interface LinkAcesso { criada_em: string; ultimo_uso: string | null; revogada_em: string | null }
export const situacaoAcesso = () => chamar<{ links: LinkAcesso[] }>('situacao_acesso', {}, 1);
export const trocarLink = (resumo: string) => chamar<object>('trocar_link', { p_resumo_novo: resumo }, 1);
