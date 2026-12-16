// Família fictícia usada nos testes e nas capturas de tela.
import { mesAtual, somarMeses } from '../src/nucleo/meses';
import { estruturaEspaco } from '../src/nucleo/inicial';
import { criarCompra, criarMovimentacao, criarRecorrencia, inserir, novoId, salvarFatura } from '../src/nucleo/operacoes';
import { estadoVazio, type Item, type Mes } from '../src/nucleo/tipos';

export function dadosFicticios(mes: Mes = mesAtual()): Item[] {
  const c = estruturaEspaco('Casa', 'principal', 0);
  const de = (n: number) => somarMeses(mes, n);
  const itens = [...c.itens];
  const conta = (nome: string, valor: number | null, dia: number | null, variavel = false) => itens.push(...criarRecorrencia({ espacoId: c.espacoId, tipo: 'despesa', nome, categoriaId: c.categorias[nome] ?? c.categorias['Outras despesas'], valor, variavel, dia, inicio: de(-6), fim: null }));
  conta('Casa', 120000, 10); conta('Condomínio', 31000, 10); conta('Água', 9540, 18, true); conta('Internet', 10990, 20); conta('Telefone', 6000, null); conta('Impostos', null, null);
  itens.push(...criarRecorrencia({ espacoId: c.espacoId, tipo: 'entrada', nome: 'Salários', categoriaId: null, valor: 720000, variavel: false, dia: 5, inicio: de(-6), fim: null }));
  const compra = (nome: string, valor: number, total: number, pagas: number, cartaoId?: string) => itens.push(...criarCompra({ espacoId: c.espacoId, nome, categoriaId: c.categorias['Compras parceladas'], valores: Array(total).fill(valor), mesProxima: mes, anteriores: pagas, cartaoId }));
  compra('Geladeira', 25000, 10, 4); compra('Sofá', 31990, 12, 11); compra('Notebook', 28750, 18, 2, c.cartaoId);
  for (const [n, v] of [[-2, 162000], [-1, 187550], [0, 174320], [1, 98000]]) itens.push(...salvarFatura(estadoVazio(), c.cartaoId, de(n), v));
  itens.push(...criarMovimentacao({ espacoId: c.espacoId, tipo: 'despesa', nome: 'Presente de aniversário', valor: 15000, categoriaId: c.categorias.Outros, mes, paga: true }));
  itens.push(inserir('reserva_movimentos', { espaco_id: c.espacoId, tipo: 'deposito', valor_centavos: 50000, data: `${de(-2)}-12` }), inserir('reserva_movimentos', { espaco_id: c.espacoId, tipo: 'deposito', valor_centavos: 30000, data: `${de(-1)}-12` }));
  const g = novoId();
  itens.push(inserir('espacos', { id: g, nome: 'Passeio em grupo', tipo: 'contribuicoes', ordem: 1, custo_mensal_centavos: 25000, arquivado: false }));
  ['Ana', 'Bruno', 'Carla'].forEach((nome, i) => { const id = novoId(); itens.push(inserir('participantes', { id, espaco_id: g, nome, esperado_centavos: 10000, ordem: i, arquivado: false }), inserir('contribuicoes', { participante_id: id, competencia: mes, esperado_centavos: 10000, recebido_centavos: i < 2 ? 10000 : null })); });
  return itens;
}
