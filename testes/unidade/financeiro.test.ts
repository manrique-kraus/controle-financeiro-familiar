// Dados fictícios.
import { describe, expect, it } from 'vitest';
import { buscarSemelhante, detalheFatura, lancamentosDoMes, projecao, resumoDoMes, resumoParcelamentos, saldoReserva, simularCompra, situacaoCompra } from '../../src/nucleo/calculos';
import { dividir, formatar, lerValor, percentual, somar } from '../../src/nucleo/dinheiro';
import { estruturaEspaco } from '../../src/nucleo/inicial';
import { aplicarEmMemoria } from '../../src/nucleo/memoria';
import { diasNoMes, hoje, somarMeses, vencimentoNoMes } from '../../src/nucleo/meses';
import { alterarValor, anteciparParcelas, cancelarParcelasFuturas, corrigirLancamento, criarCompra, criarMovimentacao, criarRecorrencia, excluirLancamento, excluirRecorrencia, fixarOcorrencia, inserir, marcarPago, mudarDaquiEmDiante, quitarCompra, salvarFatura } from '../../src/nucleo/operacoes';
import { estadoVazio, type Estado, type Item } from '../../src/nucleo/tipos';

const base = estruturaEspaco('Casa', 'principal', 0);
const casa = base.espacoId;
const cat = base.categorias;
const JAN = '2030-01';
const com = (...listas: Item[][]): Estado => listas.reduce(aplicarEmMemoria, aplicarEmMemoria(estadoVazio(), base.itens));
const despesa = (nome: string, valor: number | null, categoria = 'Outras despesas', mes = JAN, extra = {}) =>
  criarMovimentacao({ espacoId: casa, tipo: 'despesa', nome, valor, categoriaId: cat[categoria], mes, ...extra });
const entrada = (valor: number, mes = JAN, paga = false) => criarMovimentacao({ espacoId: casa, tipo: 'entrada', nome: 'Salário', valor, categoriaId: null, mes, paga });
const compra = (valores: number[], mes = JAN, extra = {}) => criarCompra({ espacoId: casa, nome: 'Compra', categoriaId: cat['Compras parceladas'], valores, mesProxima: mes, ...extra });
const acha = (e: Estado, nome: string, mes = JAN) => lancamentosDoMes(e, casa, mes).find((l) => l.nome === nome)!;

describe('testes financeiros do pedido', () => {
  it('1: total de 6.700 e saldo de 1.300', () => {
    const e = com(entrada(800000), despesa('Casa', 350000), despesa('Ovos', 20000, 'Outros'), salvarFatura(com(), base.cartaoId, JAN, 200000), compra([100000]));
    const r = resumoDoMes(e, casa, JAN);
    expect(r.despesas).toBe(670000);
    expect(r.saldoPrevisto).toBe(130000);
    expect(r.porGrupo.map((g) => g.total)).toEqual([350000, 20000, 200000, 100000]);
  });
  it('2: saldo negativo de 500', () => {
    expect(resumoDoMes(com(entrada(500000), despesa('X', 550000)), casa, JAN).saldoPrevisto).toBe(-50000);
  });
  it('3: atualizar a luz de 172 para 300 soma só 128', () => {
    const e = com(despesa('Luz', 17200, 'Luz'));
    const existente = buscarSemelhante(e, casa, JAN, 'conta de LUZ')!;
    const depois = aplicarEmMemoria(e, alterarValor(e, existente, 30000));
    expect(resumoDoMes(depois, casa, JAN).despesas - resumoDoMes(e, casa, JAN).despesas).toBe(12800);
  });
  it('4: 1.200 em 6x dá 200 de janeiro a junho', () => {
    const e = com(compra(dividir(120000, 6)));
    const p = projecao(e, casa, JAN, 7).map((m) => m.parcelas);
    expect(p).toEqual([20000, 20000, 20000, 20000, 20000, 20000, 0]);
    expect(situacaoCompra(e, e.compras[0]).ultimoMes).toBe('2030-06');
  });
  it('5: 100 em 3x soma exatamente 100', () => {
    expect(dividir(10000, 3)).toEqual([3334, 3333, 3333]);
    for (let total = 0; total < 3000; total += 7) for (const n of [2, 3, 7, 13, 48]) expect(somar(dividir(total, n))).toBe(total);
  });
  it('6: 10x a partir de outubro atravessa o ano', () => {
    const e = com(compra(dividir(100000, 10), '2030-10'));
    expect(e.parcelas.map((p) => p.competencia)).toEqual(['2030-10', '2030-11', '2030-12', '2031-01', '2031-02', '2031-03', '2031-04', '2031-05', '2031-06', '2031-07']);
  });
  it('7: fatura detalhada não soma duas vezes', () => {
    const e = com(salvarFatura(com(), base.cartaoId, JAN, 200000), compra([150000], JAN, { cartaoId: base.cartaoId }), despesa('Mercado', 50000, 'Compras no cartão', JAN, { cartaoId: base.cartaoId }));
    const r = resumoDoMes(e, casa, JAN);
    expect(r.despesas).toBe(200000);
    expect(r.parcelas).toBe(150000);
    expect(detalheFatura(e, e.cartoes[0], JAN).semDetalhe).toBe(0);
  });
  it('8: 2.000 de parcelas sobre 8.000 são 25%', () => {
    expect(resumoDoMes(com(entrada(800000), compra([200000])), casa, JAN).percentualParcelas).toBe(25);
  });
  it('9: simular 500 leva o saldo a 1.500 sem tocar nos dados', () => {
    const e = com(entrada(800000), despesa('Tudo', 600000));
    const antes = JSON.stringify(e);
    const [m] = simularCompra(e, casa, [50000], JAN);
    expect(m.saldo).toBe(150000);
    expect(m.despesas).toBe(650000);
    expect(JSON.stringify(e)).toBe(antes);
  });
  it('10: recorrência processada duas vezes gera um lançamento', () => {
    const e = com(criarRecorrencia({ espacoId: casa, tipo: 'despesa', nome: 'Luz', categoriaId: cat.Luz, valor: 17200, variavel: true, dia: 10, inicio: JAN, fim: null }));
    const uma = aplicarEmMemoria(e, [fixarOcorrencia(e, e.recorrencias[0], JAN)]);
    const duas = aplicarEmMemoria(uma, [fixarOcorrencia(uma, uma.recorrencias[0], JAN)]);
    expect(lancamentosDoMes(duas, casa, JAN)).toHaveLength(1);
    expect(resumoDoMes(duas, casa, JAN).despesas).toBe(17200);
  });
  it('11: 10x de 250 com quatro pagas deixa seis e 1.500', () => {
    let e = com(compra(Array(10).fill(25000)));
    for (let i = 0; i < 4; i++) e = aplicarEmMemoria(e, marcarPago(e, lancamentosDoMes(e, casa, somarMeses(JAN, i))[0], true));
    const s = situacaoCompra(e, e.compras[0]);
    expect([s.pagas, s.restantes, s.valorRestante]).toEqual([4, 6, 150000]);
  });
});

describe('dinheiro e datas', () => {
  it('lê os formatos brasileiros', () => {
    for (const [t, v] of [['1.250,90', 125090], ['R$ 1.250,90', 125090], ['1250', 125000], ['1.250', 125000], ['1250.9', 125090], ['0,01', 1], ['0', 0], ['-5,00', -500], ['1.005', 100500]] as const) expect(lerValor(t)).toBe(v);
    for (const t of ['', 'abc', '1,2,3', '1.2.3.4x', ',']) expect(lerValor(t)).toBeNull();
    expect(lerValor('1.005,005')).toBe(100501);
  });
  it('escreve no formato brasileiro', () => expect(formatar(125090)).toBe('R$ 1.250,90'));
  it('não divide por zero quando não há renda', () => {
    expect(percentual(100, 0)).toBeNull();
    expect(resumoDoMes(com(compra([100])), casa, JAN).percentualParcelas).toBeNull();
  });
  it('vencimento cabe no mês, inclusive bissexto', () => {
    expect(diasNoMes('2028-02')).toBe(29);
    expect(vencimentoNoMes('2027-02', 31)).toBe('2027-02-28');
    expect(vencimentoNoMes('2028-02', 31)).toBe('2028-02-29');
    expect(vencimentoNoMes('2028-04', 31)).toBe('2028-04-30');
  });
  it('vira o mês no horário de São Paulo', () => {
    expect(hoje(new Date('2030-02-01T02:30:00Z'))).toBe('2030-01-31');
    expect(hoje(new Date('2030-02-01T03:30:00Z'))).toBe('2030-02-01');
  });
  it('soma meses nos dois sentidos', () => {
    expect(somarMeses('2030-01', -1)).toBe('2029-12');
    expect(somarMeses('2030-12', 1)).toBe('2031-01');
  });
});

describe('situações do mês', () => {
  it('mês vazio é zero', () => expect(resumoDoMes(com(), casa, JAN)).toMatchObject({ entradas: 0, despesas: 0, saldoPrevisto: 0, percentualParcelas: null }));
  it('separa valor zerado de valor não informado', () => {
    const r = resumoDoMes(com(despesa('Zero', 0), despesa('Falta', null)), casa, JAN);
    expect(r.semValor.map((l) => l.nome)).toEqual(['Falta']);
    expect(r.despesas).toBe(0);
  });
  it('saldo realizado ignora o que não entrou nem saiu', () => {
    const e = com(entrada(800000), entrada(100000, JAN, true), despesa('A', 30000, undefined, JAN, { paga: true }), despesa('B', 5000));
    expect(resumoDoMes(e, casa, JAN)).toMatchObject({ saldoPrevisto: 865000, saldoRealizado: 70000, pago: 30000, pendente: 5000 });
  });
  it('estorno diminui a despesa', () => expect(resumoDoMes(com(despesa('A', 10000), despesa('B', 3000, undefined, JAN, { estorno: true })), casa, JAN).despesas).toBe(7000));
  it('reserva não é despesa', () => {
    const e = com(entrada(100000), [inserir('reserva_movimentos', { espaco_id: casa, tipo: 'deposito', valor_centavos: 40000, data: '2030-01-05' }), inserir('reserva_movimentos', { espaco_id: casa, tipo: 'retirada', valor_centavos: 15000, data: '2030-01-09' })]);
    expect(saldoReserva(e, casa)).toBe(25000);
    expect(resumoDoMes(e, casa, JAN).saldoPrevisto).toBe(100000);
  });
  it('espaços não se misturam', () => {
    const outro = estruturaEspaco('Outro', 'financeiro', 1);
    const e = com(outro.itens, criarMovimentacao({ espacoId: outro.espacoId, tipo: 'despesa', nome: 'X', valor: 999, categoriaId: outro.categorias.Luz, mes: JAN }));
    expect(resumoDoMes(e, casa, JAN).despesas).toBe(0);
    expect(resumoDoMes(e, outro.espacoId, JAN).despesas).toBe(999);
  });
});

describe('cartões', () => {
  const noCartao = { cartaoId: base.cartaoId };
  it('sem valor informado, usa as compras detalhadas', () => {
    const e = com(compra([10000, 10000], JAN, noCartao));
    expect(resumoDoMes(e, casa, JAN).despesas).toBe(10000);
    expect(acha(e, 'Cartão da família').parcial).toBe(true);
  });
  it('mostra quanto da fatura ficou sem detalhe', () => {
    const e = com(salvarFatura(com(), base.cartaoId, JAN, 50000), compra([10000], JAN, noCartao));
    expect(detalheFatura(e, e.cartoes[0], JAN)).toMatchObject({ detalhado: 10000, semDetalhe: 40000, valor: 50000 });
  });
  it('pagar a fatura paga as parcelas dela, e desfazer devolve', () => {
    let e = com(compra([10000, 10000], JAN, noCartao));
    e = aplicarEmMemoria(e, marcarPago(e, acha(e, 'Cartão da família'), true));
    expect(e.parcelas.map((p) => p.situacao)).toEqual(['paga', 'pendente']);
    expect(resumoDoMes(e, casa, JAN).pago).toBe(10000);
    e = aplicarEmMemoria(e, marcarPago(e, acha(e, 'Cartão da família'), false));
    expect(e.parcelas[0].situacao).toBe('pendente');
  });
});

describe('recorrências', () => {
  const regra = (extra = {}) => criarRecorrencia({ espacoId: casa, tipo: 'despesa', nome: 'Internet', categoriaId: cat.Luz, valor: 9990, variavel: false, dia: 31, inicio: JAN, fim: null, ...extra });
  const valor = (e: Estado, m: string) => resumoDoMes(e, casa, m).despesas;
  it('aparece sozinha nos meses, com vencimento ajustado', () => {
    const e = com(regra());
    expect(valor(e, '2029-12')).toBe(0);
    expect(valor(e, '2035-07')).toBe(9990);
    expect(acha(e, 'Internet', '2030-02').vencimento).toBe('2030-02-28');
  });
  it('muda só um mês', () => {
    let e = com(regra());
    e = aplicarEmMemoria(e, alterarValor(e, acha(e, 'Internet', '2030-03'), 12000, 'mes'));
    expect(['2030-02', '2030-03', '2030-04'].map((m) => valor(e, m))).toEqual([9990, 12000, 9990]);
  });
  it('muda daqui em diante e preserva o que foi pago', () => {
    let e = com(regra());
    e = aplicarEmMemoria(e, marcarPago(e, acha(e, 'Internet', '2030-05'), true));
    e = aplicarEmMemoria(e, alterarValor(e, acha(e, 'Internet', '2030-03'), 12000, 'proximos'));
    expect(['2030-02', '2030-03', '2030-04', '2030-05', '2030-06'].map((m) => valor(e, m))).toEqual([9990, 12000, 12000, 9990, 12000]);
  });
  it('pausa, reativa e respeita o fim', () => {
    let e = com(regra({ fim: '2030-08' }));
    e = aplicarEmMemoria(e, mudarDaquiEmDiante(e, e.recorrencias[0], '2030-03', 9990, false));
    e = aplicarEmMemoria(e, mudarDaquiEmDiante(e, e.recorrencias[0], '2030-05', 9990, true));
    expect(['2030-02', '2030-03', '2030-04', '2030-05', '2030-08', '2030-09'].map((m) => valor(e, m))).toEqual([9990, 0, 0, 9990, 9990, 0]);
  });
  it('excluir um mês não apaga os outros; excluir a regra guarda os pagos', () => {
    let e = com(regra());
    e = aplicarEmMemoria(e, excluirLancamento(e, acha(e, 'Internet', '2030-02')));
    expect(valor(e, '2030-02')).toBe(0);
    e = aplicarEmMemoria(e, marcarPago(e, acha(e, 'Internet', JAN), true));
    e = aplicarEmMemoria(e, excluirRecorrencia(e, e.recorrencias[0]));
    expect([valor(e, JAN), valor(e, '2030-03')]).toEqual([9990, 0]);
  });
});

describe('corrigir nome e valor', () => {
  const regra = () => com(criarRecorrencia({ espacoId: casa, tipo: 'despesa', nome: 'Luz', categoriaId: cat['Outras despesas'], valor: 10000, variavel: false, dia: null, inicio: JAN, fim: null }));
  const unicos = (itens: Item[]) => new Set(itens.map((i) => i.tabela + i.id)).size === itens.length;
  it('o nome de uma conta de todo mês muda também nos meses já gravados e pagos', () => {
    let e = regra();
    for (const m of [JAN, '2030-02']) e = aplicarEmMemoria(e, marcarPago(e, acha(e, 'Luz', m), true));
    for (const alcance of ['mes', 'proximos'] as const) {
      const itens = corrigirLancamento(e, acha(e, 'Luz', '2030-02'), { nome: 'Energia', valor: 12000 }, alcance);
      expect(unicos(itens)).toBe(true);
      const d = aplicarEmMemoria(e, itens);
      expect([JAN, '2030-02', '2030-03'].map((m) => acha(d, 'Energia', m).valor)).toEqual([10000, 12000, alcance === 'mes' ? 10000 : 12000]);
      expect(acha(d, 'Energia').paga).toBe(true);
    }
  });
  it('um mês gravado pela primeira vez já nasce com o nome novo', () => {
    const e = regra();
    const d = aplicarEmMemoria(e, corrigirLancamento(e, acha(e, 'Luz'), { nome: 'Energia', valor: 9000 }));
    expect([acha(d, 'Energia').valor, acha(d, 'Energia', '2030-02').valor]).toEqual([9000, 10000]);
    expect(acha(d, 'Luz')).toBeUndefined();
  });
  it('compra, cartão e conta avulsa', () => {
    const e = com(compra([5000, 5000]), salvarFatura(com(), base.cartaoId, JAN, 200000), despesa('Ovos', 2000));
    const d = aplicarEmMemoria(aplicarEmMemoria(aplicarEmMemoria(e, corrigirLancamento(e, acha(e, 'Compra'), { nome: 'Fogão', valor: 6000 })),
      corrigirLancamento(e, acha(e, 'Cartão da família'), { nome: 'Cartão azul' })), corrigirLancamento(e, acha(e, 'Ovos'), { nome: 'Feira', valor: 3000 }));
    expect([acha(d, 'Fogão').valor, acha(d, 'Fogão', '2030-02').valor, acha(d, 'Cartão azul').valor, acha(d, 'Feira').valor]).toEqual([6000, 5000, 200000, 3000]);
    const itens = corrigirLancamento(e, acha(e, 'Ovos'), { nome: 'Feira', valor: 3000 });
    expect(itens).toHaveLength(1);
  });
});

describe('gestão de parcelas', () => {
  it('compra em andamento começa pela próxima parcela e não mexe no passado', () => {
    const e = com(compra(Array(10).fill(25000), JAN, { anteriores: 4 }));
    expect(situacaoCompra(e, e.compras[0])).toMatchObject({ pagas: 4, restantes: 6, valorPago: 100000, valorRestante: 150000, ultimoMes: '2030-06', total: 250000 });
    expect(e.parcelas[0].numero).toBe(5);
    expect(resumoDoMes(e, casa, '2029-12').despesas).toBe(0);
  });
  it('mês passado não vira parcela paga sozinha', () => expect(situacaoCompra(com(compra([100, 100], '2020-01')), com(compra([100, 100], '2020-01')).compras[0]).pagas).toBe(0));
  it('antecipar leva o valor para o mês escolhido', () => {
    let e = com(compra([100, 100, 100]));
    e = aplicarEmMemoria(e, anteciparParcelas([e.parcelas[2]], JAN));
    expect(projecao(e, casa, JAN, 3).map((m) => m.parcelas)).toEqual([200, 100, 0]);
  });
  it('quitar com desconto encerra a compra', () => {
    let e = com(compra([10000, 10000, 10000]));
    e = aplicarEmMemoria(e, quitarCompra(e, e.compras[0], JAN, 25000));
    expect(situacaoCompra(e, e.compras[0])).toMatchObject({ ativa: false, valorPago: 25000, valorRestante: 0 });
  });
  it('cancelar tira as futuras do total', () => {
    let e = com(compra([100, 100, 100]));
    e = aplicarEmMemoria(e, cancelarParcelasFuturas(e, e.compras[0], '2030-02'));
    expect(situacaoCompra(e, e.compras[0])).toMatchObject({ restantes: 1, valorRestante: 100, ultimoMes: JAN });
  });
  it('mostra o que termina no mês e o alívio', () => {
    const r = resumoParcelamentos(com(compra([100, 100]), compra([300, 300, 300])), casa, '2030-02');
    expect(r.terminamNoMes).toHaveLength(1);
    expect(r.alivioMesSeguinte).toBe(100);
    expect(r.totalRestante).toBe(1100);
  });
});
