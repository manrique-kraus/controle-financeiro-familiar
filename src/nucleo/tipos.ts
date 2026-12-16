// Espelho das tabelas do banco. Dinheiro é sempre centavo inteiro; mês é sempre "AAAA-MM".
export type Centavos = number;
export type Mes = string;

interface Base { id: string; versao: number }

export interface Espaco extends Base { nome: string; tipo: 'principal' | 'financeiro' | 'contribuicoes'; ordem: number; custo_mensal_centavos: Centavos | null; arquivado: boolean }
export interface Grupo extends Base { espaco_id: string; nome: string; papel: 'comum' | 'cartoes'; icone: string; cor: string; ordem: number; arquivado: boolean }
export interface Categoria extends Base { grupo_id: string; nome: string; icone: string; ordem: number; arquivada: boolean }
export interface Cartao extends Base { espaco_id: string; grupo_id: string; nome: string; dia_vencimento: number | null; arquivado: boolean }
export interface Fatura extends Base { cartao_id: string; competencia: Mes; valor_centavos: Centavos | null; situacao: 'pendente' | 'paga'; pago_em: string | null }
export interface Recorrencia extends Base { espaco_id: string; tipo: 'despesa' | 'entrada'; nome: string; categoria_id: string | null; variavel: boolean; dia_vencimento: number | null; inicio: Mes; fim: Mes | null }
export interface Vigencia extends Base { recorrencia_id: string; a_partir: Mes; valor_centavos: Centavos | null; ativa: boolean }
export interface Compra extends Base { espaco_id: string; nome: string; categoria_id: string; cartao_id: string | null; qtd_parcelas: number; parcelas_anteriores: number; valor_anterior_centavos: Centavos; observacao: string | null }
export interface Parcela extends Base { compra_id: string; numero: number; competencia: Mes; valor_centavos: Centavos; situacao: 'pendente' | 'paga' | 'cancelada'; pago_em: string | null }
export interface Movimentacao extends Base {
  espaco_id: string; tipo: 'despesa' | 'entrada'; nome: string; categoria_id: string | null; competencia: Mes
  vencimento: string | null; valor_centavos: Centavos | null; estorno: boolean
  situacao: 'pendente' | 'paga' | 'ignorada'; pago_em: string | null
  recorrencia_id: string | null; cartao_id: string | null; observacao: string | null
}
export interface ReservaMovimento extends Base { espaco_id: string; tipo: 'deposito' | 'retirada'; valor_centavos: Centavos; data: string; observacao: string | null }
export interface Participante extends Base { espaco_id: string; nome: string; esperado_centavos: Centavos; ordem: number; arquivado: boolean }
export interface Contribuicao extends Base { participante_id: string; competencia: Mes; esperado_centavos: Centavos; recebido_centavos: Centavos | null }
export interface Importacao extends Base { espaco_id: string; arquivo: string; qtd_lancamentos: number; operacao_id: string; criado_em: string }
export interface Preferencia extends Base { nome: 'ultimo_backup'; valor: string }

export interface Tabelas {
  espacos: Espaco; grupos: Grupo; categorias: Categoria; cartoes: Cartao; faturas: Fatura
  recorrencias: Recorrencia; vigencias: Vigencia; compras: Compra; parcelas: Parcela
  movimentacoes: Movimentacao; reserva_movimentos: ReservaMovimento
  participantes: Participante; contribuicoes: Contribuicao
  importacoes: Importacao; preferencias: Preferencia
}
export type NomeTabela = keyof Tabelas;
export type Estado = { [T in NomeTabela]: Tabelas[T][] };

// Ordem de criação: quem é referenciado vem antes.
export const NOMES_TABELAS: NomeTabela[] = ['espacos', 'grupos', 'categorias', 'cartoes', 'faturas', 'recorrencias', 'vigencias',
  'compras', 'parcelas', 'movimentacoes', 'reserva_movimentos', 'participantes', 'contribuicoes', 'importacoes', 'preferencias'];

export interface Item {
  tabela: NomeTabela
  acao: 'inserir' | 'atualizar' | 'excluir'
  id: string
  dados?: Record<string, unknown>
  versao?: number
}

export const estadoVazio = (): Estado =>
  Object.fromEntries(NOMES_TABELAS.map((t) => [t, []])) as unknown as Estado;
