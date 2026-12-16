// Estrutura com que um espaço nasce: os quatro grupos da planilha, sem nenhum valor.
import { inserir, novoId } from './operacoes';
import type { Item } from './tipos';

export interface GrupoInicial { nome: string; icone: string; cor: string; categorias: string[]; cartao?: boolean }

export const GRUPOS_PADRAO: GrupoInicial[] = [
  { nome: 'Despesas gerais', icone: 'casa', cor: '#2563EB', categorias: ['Casa', 'Condomínio', 'Luz', 'Água', 'Internet', 'Telefone', 'Previdência', 'Impostos', 'Outras despesas'] },
  { nome: 'Diversos', icone: 'sacola', cor: '#0891B2', categorias: ['Mercado', 'Roupas e sapatos', 'Outros'] },
  { nome: 'Cartão da família', icone: 'cartao', cor: '#4F46E5', categorias: ['Compras no cartão'], cartao: true },
  { nome: 'Magazine', icone: 'loja', cor: '#B45309', categorias: ['Compras parceladas'] },
];

export interface EspacoInicial { itens: Item[]; espacoId: string; cartaoId: string; categorias: Record<string, string> }

export function estruturaEspaco(nome: string, tipo: 'principal' | 'financeiro', ordem: number, grupos = GRUPOS_PADRAO): EspacoInicial {
  const espacoId = novoId();
  const cartaoId = novoId();
  const categorias: Record<string, string> = {};
  const itens: Item[] = [inserir('espacos', { id: espacoId, nome, tipo, ordem, custo_mensal_centavos: null, arquivado: false })];
  grupos.forEach((g, i) => {
    const id = novoId();
    itens.push(inserir('grupos', { id, espaco_id: espacoId, nome: g.nome, papel: g.cartao ? 'cartoes' : 'comum', icone: g.icone, cor: g.cor, ordem: i, arquivado: false }));
    g.categorias.forEach((c, j) => {
      categorias[c] = novoId();
      itens.push(inserir('categorias', { id: categorias[c], grupo_id: id, nome: c, icone: g.icone, ordem: j, arquivada: false }));
    });
    if (g.cartao) itens.push(inserir('cartoes', { id: cartaoId, espaco_id: espacoId, grupo_id: id, nome: g.nome, dia_vencimento: null, arquivado: false }));
  });
  return { itens, espacoId, cartaoId, categorias };
}
