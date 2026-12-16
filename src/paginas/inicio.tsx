import { ChevronDown, ChevronRight, Eye, EyeOff, Settings } from 'lucide-react';
import { useState } from 'react';
import { lancamentosDoMes, projecao, resumoDoMes, resumoParcelamentos, type Lancamento } from '../nucleo/calculos';
import { percentual } from '../nucleo/dinheiro';
import { hoje, mesAtual, mesPorExtenso, nomeMes, sequencia, somarMeses } from '../nucleo/meses';
import { Botao, BotaoIcone, IconeDe, Link, Painel, Secao, SeletorMes, Valor, Vazio } from '../ui/componentes';
import { irPara, useApp } from '../ui/contexto';
import { GraficoMeses } from '../ui/grafico';
import { FolhaLancamento, LinhaLancamento } from '../ui/lancamento';

export function Inicio({ aoAdicionar }: { aoAdicionar: () => void }) {
  const { estado, espaco, mes, ocultar, setOcultar } = useApp();
  const [aberto, setAberto] = useState<Lancamento | null>(null);
  const [todas, setTodas] = useState(false);
  const [grafico, setGrafico] = useState<'contas' | 'saldo' | 'parcelas'>('contas');
  const r = resumoDoMes(estado, espaco.id, mes);
  const p = resumoParcelamentos(estado, espaco.id, mes);
  const lancamentos = lancamentosDoMes(estado, espaco.id, mes);

  // Vencidas primeiro, depois por data, depois as sem data.
  const aPagar = lancamentos.filter((l) => l.soma && l.tipo === 'despesa' && !l.paga && l.valor !== null)
    .sort((a, b) => (a.vencimento ?? '9').localeCompare(b.vencimento ?? '9') || (b.valor ?? 0) - (a.valor ?? 0));
  const mostradas = todas ? aPagar : aPagar.slice(0, 5);
  const vencidas = aPagar.filter((l) => l.vencimento && l.vencimento < hoje()).length;
  const falta = r.saldoPrevisto < 0;
  const seis = projecao(estado, espaco.id, somarMeses(mes, -2), 6);
  const doze = projecao(estado, espaco.id, mes, 12);
  const pagoPct = percentual(r.pago, r.despesas) ?? 0;

  return (
    <>
      <header className="flex min-h-14 items-center justify-between pt-2">
        <h1 className="text-xl font-semibold tracking-tight">{espaco.tipo === 'principal' ? 'Minhas Contas' : espaco.nome}</h1>
        <div className="-mr-2 flex">
          <BotaoIcone rotulo={ocultar ? 'Mostrar valores' : 'Ocultar valores'} onClick={() => setOcultar(!ocultar)}>{ocultar ? <EyeOff size={21} /> : <Eye size={21} />}</BotaoIcone>
          <BotaoIcone rotulo="Configurações" className="lg:hidden" onClick={() => irPara('/mais')}><Settings size={21} /></BotaoIcone>
        </div>
      </header>
      <SeletorMes />

      <div className="mt-2 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        <div className="contents lg:block lg:space-y-8">
          <section aria-label="Resumo do mês" className="rounded-2xl bg-marca p-6 text-white">
            <p className="text-blue-100">{falta ? 'Previsto faltar' : 'Previsto sobrar'}</p>
            <p data-testid="saldo-previsto" className="mt-1 text-[clamp(2.3rem,12vw,3.25rem)] leading-tight font-semibold tracking-tight"><Valor c={Math.abs(r.saldoPrevisto)} /></p>
            <dl className="mt-6 grid grid-cols-2 gap-x-3 gap-y-4">
              {([['Entradas', r.entradas, 'total-entradas'], ['Despesas', r.despesas, 'total-despesas'], ['Já pago', r.pago, 'total-pago'], ['Falta pagar', r.pendente, 'total-pendente']] as const).map(([nome, valor, id]) => (
                <div key={id}><dt className="text-sm text-blue-100">{nome}</dt><dd data-testid={id} className="text-lg font-semibold"><Valor c={valor} /></dd></div>
              ))}
            </dl>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/25" aria-hidden><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.max(0, pagoPct))}%` }} /></div>
            <p className="mt-3 text-sm text-blue-100">Saldo até agora: <Valor c={r.saldoRealizado} /></p>
          </section>

          <div className="order-2"><Secao titulo="Suas parcelas" acao={<Link para="/parcelas">Ver todas</Link>}>
            <Painel className="p-5">
              <p className="text-3xl font-semibold tracking-tight" data-testid="parcelas-mes"><Valor c={p.previstoMes} /></p>
              <p className="text-suave">em {nomeMes(mes).toLowerCase()}{p.percentual !== null && `, ${p.percentual}% do que entra`}</p>
              {p.ativas.length > 0 && <p className="mt-4">Faltam <Valor c={p.totalRestante} className="font-semibold" /> em {p.ativas.length === 1 ? '1 compra' : `${p.ativas.length} compras`}.</p>}
              {p.terminamNoMes.length > 0 && <p className="mt-1">Em {nomeMes(somarMeses(mes, 1)).toLowerCase()} você paga <Valor c={p.alivioMesSeguinte} className="font-semibold" /> a menos.</p>}
              <Botao variante="leve" className="mt-5 w-full" onClick={() => irPara('/simular')}>Simular uma compra</Botao>
            </Painel>
          </Secao></div>
          <div className="order-4"><Secao titulo="Mês a mês">
        <Painel className="p-4 sm:p-5">
          <div className="mb-5 flex rounded-xl bg-slate-100 p-1">{([['contas', 'Entra e sai'], ['saldo', 'Saldo'], ['parcelas', 'Parcelas']] as const).map(([id, nome]) => (
            <button key={id} type="button" aria-pressed={grafico === id} className={`min-h-11 flex-1 rounded-lg px-1 text-[0.9375rem] font-medium ${grafico === id ? 'bg-white text-tinta shadow-sm' : 'text-suave'}`} onClick={() => setGrafico(id)}>{nome}</button>
          ))}</div>
          {grafico === 'contas' && <GraficoMeses key={mes} titulo="Entradas e despesas por mês" inicial={2} meses={seis.map((m) => m.mes)} series={[{ nome: 'Entra', cor: '#93C5FD', valores: seis.map((m) => m.entradas) }, { nome: 'Sai', cor: '#1D4ED8', valores: seis.map((m) => m.despesas) }]} />}
          {grafico === 'saldo' && <GraficoMeses key={mes} titulo="Saldo previsto por mês" sinais inicial={2} meses={seis.map((m) => m.mes)} series={[{ nome: 'Saldo', cor: '#2563EB', valores: seis.map((m) => m.saldoPrevisto) }]} />}
          {grafico === 'parcelas' && <GraficoMeses key={mes} titulo="Parcelas dos próximos 12 meses" meses={sequencia(mes, 12)} series={[{ nome: 'Parcelas', cor: '#2563EB', valores: doze.map((m) => m.parcelas) }]} />}
        </Painel>
      </Secao></div>
        </div>

        <div className="contents lg:block lg:space-y-8">
          <div className="order-1">
          <Secao titulo="Próximas contas" acao={<Link para="/contas">Ver todas</Link>}>
            {vencidas > 0 && <p className="mb-2 text-sm font-medium text-negativo">{vencidas === 1 ? '1 conta está vencida.' : `${vencidas} contas estão vencidas.`}</p>}
            {aPagar.length === 0
              ? <Vazio>{lancamentos.length === 0 ? <><p>Nenhuma conta em {mesPorExtenso(mes).toLowerCase()}.</p><Botao variante="leve" className="mt-3" onClick={aoAdicionar}>Adicionar despesa</Botao></> : 'Tudo pago neste mês.'}</Vazio>
              : <Painel className="overflow-hidden"><ul className="divide-y divide-linha">{mostradas.map((l) => <LinhaLancamento key={l.chave} l={l} aoAbrir={setAberto} />)}</ul>
                {aPagar.length > 5 && <button type="button" className="min-h-12 w-full border-t border-linha font-semibold text-marca-forte hover:bg-marca-clara" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Mostrar mais ${aPagar.length - 5}`}</button>}</Painel>}
          </Secao>
            {r.semValor.length > 0 && <Painel className="mt-3 overflow-hidden"><details>
              <summary className="flex min-h-14 items-center justify-between gap-3 px-4 font-medium">{r.semValor.length === 1 ? 'Falta informar 1 valor' : `Falta informar ${r.semValor.length} valores`}<ChevronDown size={18} className="text-slate-400" aria-hidden /></summary>
              <ul className="divide-y divide-linha border-t border-linha">{r.semValor.map((l) => <LinhaLancamento key={l.chave} l={l} aoAbrir={setAberto} />)}</ul>
            </details></Painel>}
          </div>
          <div className="order-3">
            <Secao titulo="Para onde vai o dinheiro">
            <Painel><ul className="divide-y divide-linha">{r.porGrupo.map(({ grupo, total }) => {
              const pct = percentual(Math.max(0, total), r.despesas) ?? 0;
              return (
                <li key={grupo.id}><button type="button" className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50" onClick={() => irPara(`/contas/${grupo.id}`)}>
                  <IconeDe nome={grupo.icone} cor={grupo.cor} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap justify-between gap-x-3"><span className="font-medium">{grupo.nome}</span><Valor c={total} className="font-semibold" /></span>
                    <span className="mt-1.5 flex items-center gap-3"><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: grupo.cor }} /></span><span className="num w-9 text-right text-sm text-suave">{pct}%</span></span>
                  </span>
                  <ChevronRight size={18} className="text-slate-400" aria-hidden />
                </button></li>
              );
            })}</ul></Painel>
          </Secao>
          </div>
        </div>
      </div>
      {mes < mesAtual() && <p className="mt-5 text-sm text-suave">Você está vendo um mês que já passou.</p>}
      {aberto && <FolhaLancamento l={aberto} aoFechar={() => setAberto(null)} />}
    </>
  );
}
