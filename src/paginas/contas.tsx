import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { lancamentosDoMes, normalizar, projecao, resumoDoAno, type Lancamento } from '../nucleo/calculos';
import { somar } from '../nucleo/dinheiro';
import { anoDe, mesAtual, mesPorExtenso, nomeMes, numeroDe, sequencia } from '../nucleo/meses';
import { Botao, BotaoIcone, Campo, Dado, Folha, Pagina, Painel, SeletorMes, Valor, Vazio } from '../ui/componentes';
import { irPara, useApp } from '../ui/contexto';
import { FolhaLancamento, LinhaLancamento } from '../ui/lancamento';

const PERIODOS = { mes: 'Este mês', ano: 'Ano inteiro' } as const;

export function Contas({ grupoInicial }: { grupoInicial?: string }) {
  const { estado, espaco, mes } = useApp();
  const [busca, setBusca] = useState('');
  const [periodo, setPeriodo] = useState<keyof typeof PERIODOS>('mes');
  const [tipo, setTipo] = useState('');
  const [grupo, setGrupo] = useState(grupoInicial ?? '');
  const [categoria, setCategoria] = useState('');
  const [situacao, setSituacao] = useState('');
  const [forma, setForma] = useState('');
  const [filtros, setFiltros] = useState(false);
  const [aberto, setAberto] = useState<Lancamento | null>(null);

  const grupos = estado.grupos.filter((g) => g.espaco_id === espaco.id).sort((a, b) => a.ordem - b.ordem);
  const meses = periodo === 'mes' ? [mes] : sequencia(`${anoDe(mes)}-01`, 12);
  const alvo = normalizar(busca);
  const achados = meses.flatMap((m) => lancamentosDoMes(estado, espaco.id, m)).filter((l) =>
    (!alvo || normalizar(l.nome).includes(alvo)) && (!tipo || l.tipo === tipo) && (!grupo || l.grupoId === grupo) && (!categoria || l.categoriaId === categoria) && (!forma || l.forma === forma)
    && (!situacao || (situacao === 'paga' ? l.paga : situacao === 'sem_valor' ? l.valor === null : !l.paga)));
  const ativos = [tipo, grupo, categoria, situacao, forma].filter(Boolean).length + (periodo === 'ano' ? 1 : 0);
  const limpar = () => { setTipo(''); setGrupo(''); setCategoria(''); setSituacao(''); setForma(''); setPeriodo('mes'); };

  // Compras dentro da fatura aparecem à parte, porque não entram na soma.
  const blocos: { titulo: string; itens: Lancamento[]; somam: boolean; chave: string }[] = [];
  for (const m of meses) {
    const doMes = achados.filter((l) => l.competencia === m).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const partes = periodo === 'mes'
      ? [{ titulo: 'Entradas', itens: doMes.filter((l) => l.soma && l.tipo === 'entrada') }, ...grupos.map((g) => ({ titulo: g.nome, itens: doMes.filter((l) => l.soma && l.grupoId === g.id) }))]
      : [{ titulo: mesPorExtenso(m), itens: doMes.filter((l) => l.soma) }];
    for (const p of partes) if (p.itens.length) blocos.push({ ...p, somam: true, chave: `${m}${p.titulo}` });
    const dentro = doMes.filter((l) => !l.soma);
    if (dentro.length) blocos.push({ titulo: `Dentro da fatura${periodo === 'ano' ? `, ${nomeMes(m).toLowerCase()}` : ''}`, itens: dentro, somam: false, chave: `${m}fatura` });
  }
  const saldoBloco = (i: Lancamento[]) => somar(i.map((l) => (periodo === 'ano' && l.tipo === 'despesa' ? -(l.valor ?? 0) : l.valor ?? 0)));

  return (
    <Pagina titulo="Contas">
      <SeletorMes />
      <div className="mt-0! flex gap-2">
        <label className="relative min-w-0 flex-1"><span className="sr-only">Pesquisar pelo nome</span><Search size={18} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-suave" /><input type="search" className="campo pl-10" placeholder="Pesquisar" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
        <Botao variante={ativos ? 'forte' : 'leve'} onClick={() => setFiltros(true)}><SlidersHorizontal size={18} />Filtrar{ativos > 0 && ` (${ativos})`}</Botao>
      </div>
      {blocos.length === 0 ? <Vazio>{busca || ativos ? 'Nada encontrado com esses filtros.' : 'Nenhuma conta neste mês.'}{ativos > 0 && <Botao variante="leve" className="mx-auto mt-3 flex" onClick={limpar}>Limpar filtros</Botao>}</Vazio> : (
        <div className="space-y-6">{blocos.map((b) => (
          <section key={b.chave}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1 pb-2"><h2 className="font-semibold">{b.titulo}</h2>{b.somam ? <Valor c={saldoBloco(b.itens)} className="font-semibold" /> : <span className="text-sm text-suave">já somadas na fatura</span>}</div>
            <Painel className="overflow-hidden"><ul className="divide-y divide-linha">{b.itens.map((l) => <LinhaLancamento key={l.chave} l={l} aoAbrir={setAberto} />)}</ul></Painel>
          </section>
        ))}</div>
      )}
      {filtros && (
        <Folha titulo="Filtrar contas" aoFechar={() => setFiltros(false)} rodape={<><Botao variante="leve" onClick={limpar}>Limpar</Botao><Botao onClick={() => setFiltros(false)}>Ver resultado</Botao></>}>
          <div className="space-y-4">
            <Campo rotulo="Período"><select className="campo" value={periodo} onChange={(e) => setPeriodo(e.target.value as 'mes')}><option value="mes">{mesPorExtenso(mes)}</option><option value="ano">Todo o ano de {anoDe(mes)}</option></select></Campo>
            <Campo rotulo="Entradas ou saídas"><select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todas</option><option value="entrada">Só entradas</option><option value="despesa">Só despesas</option></select></Campo>
            <Campo rotulo="Situação"><select className="campo" value={situacao} onChange={(e) => setSituacao(e.target.value)}><option value="">Todas</option><option value="pendente">Pendentes</option><option value="paga">Pagas ou recebidas</option><option value="sem_valor">Sem valor informado</option></select></Campo>
            <Campo rotulo="Forma de pagamento"><select className="campo" value={forma} onChange={(e) => setForma(e.target.value)}><option value="">Todas</option><option value="avista">À vista</option><option value="parcelado">Parceladas</option><option value="recorrente">Todo mês</option><option value="fatura">Faturas</option></select></Campo>
            <Campo rotulo="Grupo"><select className="campo" value={grupo} onChange={(e) => { setGrupo(e.target.value); setCategoria(''); }}><option value="">Todos</option>{grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</select></Campo>
            <Campo rotulo="Categoria"><select className="campo" value={categoria} onChange={(e) => setCategoria(e.target.value)}><option value="">Todas</option>{estado.categorias.filter((c) => (grupo ? c.grupo_id === grupo : grupos.some((g) => g.id === c.grupo_id))).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
          </div>
        </Folha>
      )}
      {aberto && <FolhaLancamento l={aberto} aoFechar={() => setAberto(null)} />}
    </Pagina>
  );
}

export function Planejamento() {
  const { estado, espaco, mes, setMes } = useApp();
  const [ano, setAno] = useState(anoDe(mes));
  const [visao, setVisao] = useState<'ano' | 'proximos'>('ano');
  const meses = visao === 'ano' ? resumoDoAno(estado, espaco.id, ano) : projecao(estado, espaco.id, mesAtual(), 12);
  const grupos = estado.grupos.filter((g) => g.espaco_id === espaco.id && meses.some((m) => m.porGrupo.some((x) => x.grupo.id === g.id))).sort((a, b) => a.ordem - b.ordem);
  const doGrupo = (m: (typeof meses)[number], id: string) => m.porGrupo.find((g) => g.grupo.id === id)?.total ?? 0;
  const abrir = (m: string) => { setMes(m); irPara('/contas'); };
  const linhas: { nome: string; valor: (m: (typeof meses)[number]) => number; forte?: boolean; saldo?: boolean; apoio?: boolean }[] = [
    { nome: 'Entradas', valor: (m) => m.entradas, forte: true },
    ...grupos.map((g) => ({ nome: g.nome, valor: (m: (typeof meses)[number]) => doGrupo(m, g.id) })),
    { nome: 'Total de despesas', valor: (m) => m.despesas, forte: true },
    { nome: 'Saldo previsto', valor: (m) => m.saldoPrevisto, forte: true, saldo: true },
    { nome: 'Saldo realizado', valor: (m) => m.saldoRealizado, saldo: true },
    { nome: 'Parcelas (já incluídas)', valor: (m) => m.parcelas, apoio: true },
  ];
  const total = (f: (m: (typeof meses)[number]) => number) => somar(meses.map(f));
  return (
    <Pagina titulo="Planejamento" voltar="/mais">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2"><Botao variante={visao === 'ano' ? 'forte' : 'leve'} aria-pressed={visao === 'ano'} onClick={() => setVisao('ano')}>Por ano</Botao><Botao variante={visao === 'proximos' ? 'forte' : 'leve'} aria-pressed={visao === 'proximos'} onClick={() => setVisao('proximos')}>Próximos 12 meses</Botao></div>
        {visao === 'ano' && <div className="flex items-center gap-1"><BotaoIcone rotulo="Ano anterior" onClick={() => setAno(ano - 1)}><ChevronLeft /></BotaoIcone><strong className="num text-lg" data-testid="ano">{ano}</strong><BotaoIcone rotulo="Próximo ano" onClick={() => setAno(ano + 1)}><ChevronRight /></BotaoIcone></div>}
      </div>
      <Painel className="p-5"><dl className="grid grid-cols-2 gap-4 sm:grid-cols-3"><Dado rotulo="Entradas"><Valor c={total((m) => m.entradas)} /></Dado><Dado rotulo="Despesas"><Valor c={total((m) => m.despesas)} /></Dado><Dado rotulo="Saldo previsto"><Valor c={total((m) => m.saldoPrevisto)} className={total((m) => m.saldoPrevisto) < 0 ? 'text-negativo' : 'text-positivo'} /></Dado></dl></Painel>

      <ul className="space-y-3 lg:hidden">{meses.map((m) => (
        <li key={m.mes}><Painel className={m.saldoPrevisto < 0 ? 'border-red-300' : ''}><details>
          <summary className="flex min-h-16 items-center justify-between gap-3 px-4"><span><strong className="block font-semibold">{visao === 'ano' ? nomeMes(m.mes) : mesPorExtenso(m.mes)}</strong><span className="text-sm text-suave">Gastos <Valor c={m.despesas} /></span></span>
            <span className="text-right"><span className="block text-sm text-suave">{m.saldoPrevisto < 0 ? 'Falta' : 'Sobra'}</span><Valor c={Math.abs(m.saldoPrevisto)} className={`font-semibold ${m.saldoPrevisto < 0 ? 'text-negativo' : 'text-positivo'}`} /></span></summary>
          <dl className="space-y-1.5 border-t border-linha px-4 py-3 text-[0.9375rem]">{linhas.map((l) => <div key={l.nome} className={`flex justify-between gap-3 ${l.forte ? 'font-semibold' : 'text-suave'}`}><dt>{l.nome}</dt><dd><Valor c={l.valor(m)} className={l.saldo && l.valor(m) < 0 ? 'text-negativo' : ''} /></dd></div>)}</dl>
          <div className="px-4 pb-4"><Botao variante="leve" className="w-full" onClick={() => abrir(m.mes)}>Ver contas do mês</Botao></div>
        </details></Painel></li>
      ))}</ul>

      <Painel className="hidden overflow-x-auto lg:block">
        <table className="w-full text-[0.8125rem]">
          <thead><tr className="border-b border-linha"><th className="sticky left-0 bg-white px-4 py-3 text-left font-medium text-suave">Valores em R$</th>{meses.map((m) => <th key={m.mes} className={`px-0.5 ${numeroDe(m.mes) === numeroDe(mesAtual()) && m.mes === mesAtual() ? 'bg-marca-clara' : ''}`}><button type="button" className="min-h-11 w-full rounded-md px-2 text-right font-semibold text-marca-forte hover:underline" onClick={() => abrir(m.mes)}>{nomeMes(m.mes).slice(0, 3)}{visao === 'proximos' && `/${m.mes.slice(2, 4)}`}</button></th>)}<th className="px-4 text-right font-semibold">Total</th></tr></thead>
          <tbody>{linhas.map((l) => (
            <tr key={l.nome} className={`border-b border-linha last:border-0 ${l.forte ? 'font-semibold' : ''} ${l.apoio ? 'text-suave' : ''}`}>
              <th scope="row" className="sticky left-0 bg-white px-4 py-3 text-left font-[inherit] whitespace-nowrap">{l.nome}</th>
              {meses.map((m) => { const v = l.valor(m); return <td key={m.mes} className={`px-2 text-right ${m.mes === mesAtual() ? 'bg-marca-clara' : ''} ${l.saldo ? (v < 0 ? 'bg-red-50 text-negativo' : l.forte ? 'text-positivo' : '') : ''}`}><Valor c={v} curto /></td>; })}
              <td className="px-4 text-right"><Valor c={total(l.valor)} curto /></td>
            </tr>))}</tbody>
        </table>
      </Painel>
      <p className="text-sm text-suave">As parcelas já fazem parte das despesas. A linha só mostra quanto delas é parcelado.</p>
    </Pagina>
  );
}
