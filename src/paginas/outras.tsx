import { CalendarRange, ChevronRight, Copy, CreditCard, Download, KeyRound, Pencil, PiggyBank, Plus, Repeat, Share, Smartphone, Tags, Upload, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { detalheFatura, recorrenciaValeEm, resumoContribuicoes, saldoReserva, situacaoCompra, vigenciaEm, type Lancamento } from '../nucleo/calculos';
import { formatar } from '../nucleo/dinheiro';
import { estruturaEspaco } from '../nucleo/inicial';
import { dataCompleta, mesAtual, mesCurtoAno, mesPorExtenso, sequencia, somarMeses } from '../nucleo/meses';
import { atualizar, editarRecorrencia, excluir, excluirRecorrencia, inserir, mudarDaquiEmDiante } from '../nucleo/operacoes';
import type { Cartao, Categoria, Centavos, Grupo, Item, Participante, Recorrencia, ReservaMovimento } from '../nucleo/tipos';
import { montarLink, resumoDaChave, sortearChave } from '../ui/acesso';
import { situacaoAcesso, trocarLink, type LinkAcesso } from '../ui/api';
import { Botao, BotaoIcone, Campo, CampoMes, CampoValor, Confirmar, CORES, Dado, Folha, IconeDe, ICONES, LinhaCompra, Opcoes, Pagina, Painel, Secao, SeletorCategoria, SeletorMes, Valor, Vazio } from '../ui/componentes';
import { irPara, useApp } from '../ui/contexto';
import { FormDespesa, FormFatura, FormReserva } from '../ui/formularios';
import { GraficoMeses } from '../ui/grafico';
import { FolhaLancamento, LinhaLancamento } from '../ui/lancamento';

const ItemMenu = ({ Icone, titulo, texto, aoTocar }: { Icone: LucideIcon; titulo: string; texto?: string; aoTocar: () => void }) => (
  <li><button type="button" className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left hover:bg-slate-50" onClick={aoTocar}>
    <Icone size={22} className="shrink-0 text-marca" /><span className="min-w-0 flex-1"><span className="block font-medium">{titulo}</span>{texto && <span className="block text-sm text-suave">{texto}</span>}</span><ChevronRight size={18} className="text-slate-400" />
  </button></li>
);

export function useAdmin(): LinkAcesso[] | null {
  const [links, setLinks] = useState<LinkAcesso[] | null>(null);
  useEffect(() => { situacaoAcesso().then((r) => setLinks(r.links)).catch(() => { /* link de uso comum: a seção fica escondida */ }); }, []);
  return links;
}

export function Mais() {
  const { estado, espaco, trocarEspaco } = useApp();
  const admin = useAdmin();
  const outros = estado.espacos.filter((e) => e.id !== espaco.id && !e.arquivado).sort((a, b) => a.ordem - b.ordem);
  return (
    <Pagina titulo="Mais">
      <Painel><ul className="divide-y divide-linha">
        <ItemMenu Icone={CalendarRange} titulo="Planejamento" texto="O ano inteiro, mês a mês" aoTocar={() => irPara('/planejamento')} />
        <ItemMenu Icone={CreditCard} titulo="Cartões" texto="Faturas e compras no cartão" aoTocar={() => irPara('/cartoes')} />
        <ItemMenu Icone={Repeat} titulo="Contas de todo mês" texto="Luz, água, internet, salário" aoTocar={() => irPara('/recorrentes')} />
        <ItemMenu Icone={PiggyBank} titulo="Reserva" texto="Dinheiro guardado" aoTocar={() => irPara('/reservas')} />
      </ul></Painel>
      <Secao titulo="Outros controles"><Painel><ul className="divide-y divide-linha">
        {outros.map((e) => <ItemMenu key={e.id} Icone={Users} titulo={e.nome} texto={e.tipo === 'contribuicoes' ? 'Contribuições do grupo' : 'Contas separadas das da casa'} aoTocar={() => { if (e.tipo === 'contribuicoes') irPara(`/grupo/${e.id}`); else { trocarEspaco(e.id); irPara('/inicio'); } }} />)}
        <ItemMenu Icone={Plus} titulo="Novo controle separado" aoTocar={() => irPara('/espacos')} />
      </ul></Painel></Secao>
      <Secao titulo="Configurações"><Painel><ul className="divide-y divide-linha">
        <ItemMenu Icone={Tags} titulo="Grupos e categorias" aoTocar={() => irPara('/categorias')} />
        <ItemMenu Icone={Download} titulo="Backup e relatórios" aoTocar={() => irPara('/backup')} />
        <ItemMenu Icone={Upload} titulo="Importar planilha" aoTocar={() => irPara('/importar')} />
        <ItemMenu Icone={Smartphone} titulo="Colocar na tela do celular" aoTocar={() => irPara('/instalar')} />
        {admin && <ItemMenu Icone={KeyRound} titulo="Link de acesso" texto="Só o administrador vê" aoTocar={() => irPara('/acesso')} />}
      </ul></Painel></Secao>
    </Pagina>
  );
}

// ---- Cartões ----

export function Cartoes() {
  const { estado, espaco, mes, executar, ocupado } = useApp();
  const cartoes = estado.cartoes.filter((c) => c.espaco_id === espaco.id && !c.arquivado);
  const [escolhido, setEscolhido] = useState(cartoes[0]?.id ?? '');
  const [folha, setFolha] = useState<null | 'fatura' | 'compra' | 'novo' | 'editar'>(null);
  const [aberto, setAberto] = useState<Lancamento | null>(null);
  const [nome, setNome] = useState('');
  const [dia, setDia] = useState('');
  const cartao = cartoes.find((c) => c.id === escolhido) ?? cartoes[0];
  const salvarCartao = async () => {
    const grupo = estado.grupos.find((g) => g.espaco_id === espaco.id && g.papel === 'cartoes');
    const dados = { nome: nome.trim(), dia_vencimento: dia ? Number(dia) : null };
    const itens: Item[] = [];
    if (folha === 'editar') itens.push(atualizar('cartoes', cartao, dados));
    else {
      const g = grupo ? null : inserir('grupos', { espaco_id: espaco.id, nome: 'Cartões', papel: 'cartoes', icone: 'cartao', cor: '#4F46E5', ordem: estado.grupos.length, arquivado: false });
      if (g) itens.push(g);
      itens.push(inserir('cartoes', { espaco_id: espaco.id, grupo_id: grupo?.id ?? g!.id, arquivado: false, ...dados }));
    }
    if (await executar(`${dados.nome} salvo`, itens)) setFolha(null);
  };
  const editar = (c: Cartao | null) => { setNome(c?.nome ?? ''); setDia(c?.dia_vencimento ? String(c.dia_vencimento) : ''); setFolha(c ? 'editar' : 'novo'); };
  const d = cartao && detalheFatura(estado, cartao, mes);
  const linha = (inicio: string, n: number) => sequencia(inicio, n).map((m) => ({ m, f: detalheFatura(estado, cartao, m) })).filter((x) => x.f.linha);
  const compras = cartao ? estado.compras.filter((c) => c.cartao_id === cartao.id).map((c) => situacaoCompra(estado, c)).filter((s) => s.ativa) : [];
  return (
    <Pagina titulo="Cartões" voltar="/mais" acao={<Botao variante="texto" onClick={() => editar(null)}><Plus size={18} />Cartão</Botao>}>
      {cartoes.length > 1 && <Opcoes rotulo="Cartão" valor={cartao.id} aoMudar={setEscolhido} opcoes={cartoes.map((c) => [c.id, c.nome])} />}
      {!cartao || !d ? <Vazio>Nenhum cartão cadastrado.</Vazio> : <>
        <SeletorMes />
        <Painel className="mt-0! p-5">
          <div className="flex items-start justify-between"><p className="text-sm text-suave">{cartao.nome}{cartao.dia_vencimento && `, vence dia ${cartao.dia_vencimento}`}</p><BotaoIcone rotulo={`Editar ${cartao.nome}`} className="-mt-2 -mr-2" onClick={() => editar(cartao)}><Pencil size={18} /></BotaoIcone></div>
          <p className="text-3xl font-semibold"><Valor c={d.valor} /></p>
          <p className="mt-1 text-[0.9375rem] text-suave">{d.linha?.paga ? 'Fatura paga' : d.informado ? 'Fatura pendente' : d.itens.length ? 'Soma só das compras detalhadas. O total da fatura ainda não foi informado.' : 'Fatura ainda não informada'}</p>
          <div className="mt-4 grid grid-cols-2 gap-3"><Botao onClick={() => setFolha('fatura')}>{d.informado ? 'Mudar valor' : 'Informar valor'}</Botao><Botao variante="leve" onClick={() => setFolha('compra')}>Detalhar</Botao></div>
          {d.linha && d.valor !== null && <Botao variante="texto" className="mt-2 w-full" onClick={() => setAberto(d.linha!)}>{d.linha.paga ? 'Ver fatura' : 'Pagar fatura'}</Botao>}
        </Painel>
        <Secao titulo="O que tem nesta fatura">
          {d.itens.length === 0 ? <Vazio>Nenhuma compra detalhada. Se quiser, informe só o total.</Vazio> : <Painel className="overflow-hidden"><ul className="divide-y divide-linha">{d.itens.map((l) => <LinhaLancamento key={l.chave} l={l} aoAbrir={setAberto} />)}</ul></Painel>}
          {d.informado && d.itens.length > 0 && <dl className="mt-3 space-y-1 px-1 text-[0.9375rem]" data-testid="conciliacao">
            <div className="flex justify-between"><dt>Compras detalhadas</dt><dd><Valor c={d.detalhado} /></dd></div>
            {d.semDetalhe > 0 && <div className="flex justify-between font-medium text-pendente"><dt>Parte sem detalhe</dt><dd><Valor c={d.semDetalhe} /></dd></div>}
            {d.semDetalhe < 0 && <div className="flex justify-between font-medium text-negativo"><dt>As compras passam da fatura em</dt><dd><Valor c={-d.semDetalhe} /></dd></div>}
            {d.semDetalhe === 0 && <div className="text-positivo">As compras batem com a fatura.</div>}
          </dl>}
        </Secao>
        {compras.length > 0 && <Secao titulo="Compras parceladas no cartão"><Painel className="divide-y divide-linha overflow-hidden">{compras.map((s) => <LinhaCompra key={s.compra.id} s={s} />)}</Painel></Secao>}
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-2">{[['Próximas faturas', linha(somarMeses(mes, 1), 12)], ['Faturas anteriores', linha(somarMeses(mes, -24), 24).reverse()]].map(([titulo, itens]) => {
          const l = itens as ReturnType<typeof linha>;
          return <Secao key={titulo as string} titulo={titulo as string}>{l.length === 0 ? <Vazio>Nenhuma fatura.</Vazio> : <Painel><ul className="divide-y divide-linha">{l.map(({ m, f }) => <li key={m}><button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left hover:bg-slate-50" onClick={() => setAberto(f.linha!)}><span>{mesPorExtenso(m)}<span className="block text-sm text-suave">{f.linha!.paga ? 'Paga' : f.linha!.parcial ? 'Só compras detalhadas' : 'Pendente'}</span></span><Valor c={f.valor} className="font-semibold" /></button></li>)}</ul></Painel>}</Secao>;
        })}</div>
      </>}
      {folha === 'fatura' && <FormFatura cartaoId={cartao.id} aoFechar={() => setFolha(null)} />}
      {folha === 'compra' && <FormDespesa inicio={{ cartaoId: cartao.id }} aoFechar={() => setFolha(null)} />}
      {(folha === 'novo' || folha === 'editar') && (
        <Folha titulo={folha === 'novo' ? 'Novo cartão' : 'Editar cartão'} aoFechar={() => setFolha(null)} rodape={<>{folha === 'editar' && <Botao variante="perigo" disabled={ocupado} onClick={async () => { if (await executar(`${cartao.nome} arquivado`, [atualizar('cartoes', cartao, { arquivado: true })])) setFolha(null); }}>Arquivar</Botao>}<Botao disabled={ocupado || !nome.trim()} onClick={() => void salvarCartao()}>Salvar</Botao></>}>
          <div className="space-y-4"><Campo rotulo="Nome do cartão"><input className="campo" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
            <Campo rotulo="Dia do vencimento (opcional)"><select className="campo" value={dia} onChange={(e) => setDia(e.target.value)}><option value="">Não informado</option>{Array.from({ length: 31 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></Campo></div>
        </Folha>
      )}
      {aberto && <FolhaLancamento l={aberto} aoFechar={() => setAberto(null)} />}
    </Pagina>
  );
}

// ---- Contas de todo mês ----

export function Recorrentes() {
  const { estado, espaco, mes, executar, ocupado } = useApp();
  const [nova, setNova] = useState(false);
  const [r, setR] = useState<Recorrencia | null>(null);
  const [modo, setModo] = useState<'ver' | 'dados' | 'valor' | 'encerrar' | 'excluir'>('ver');
  const [valor, setValor] = useState<Centavos | null>(null);
  const [nome, setNome] = useState('');
  const [dia, setDia] = useState('');
  const [variavel, setVariavel] = useState<'fixo' | 'variavel'>('fixo');
  const [categoria, setCategoria] = useState('');
  const [quando, setQuando] = useState(mes);
  const todas = estado.recorrencias.filter((x) => x.espaco_id === espaco.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const abrir = (x: Recorrencia) => { setR(x); setModo('ver'); setValor(null); setNome(x.nome); setDia(x.dia_vencimento ? String(x.dia_vencimento) : ''); setVariavel(x.variavel ? 'variavel' : 'fixo'); setCategoria(x.categoria_id ?? ''); setQuando(mesAtual()); };
  const fazer = async (t: string, itens: Item[]) => { if (await executar(t, itens)) setR(null); };
  const situacao = (x: Recorrencia) => (x.fim && x.fim < mes ? 'Encerrada' : x.inicio > mes ? `Começa em ${mesPorExtenso(x.inicio).toLowerCase()}` : !recorrenciaValeEm(estado, x, mes) ? 'Pausada' : null);
  const blocos: [string, Recorrencia[]][] = [['Contas', todas.filter((x) => x.tipo === 'despesa' && !situacao(x))], ['Entradas', todas.filter((x) => x.tipo === 'entrada' && !situacao(x))], ['Fora deste mês', todas.filter((x) => situacao(x))]];
  const atual = r && vigenciaEm(estado, r.id, mes);
  const ativa = r && recorrenciaValeEm(estado, r, mes);
  return (
    <Pagina titulo="Contas de todo mês" voltar="/mais">
      <p className="mt-0! text-suave">Elas aparecem sozinhas em cada mês. Valores de {mesPorExtenso(mes).toLowerCase()}.</p>
      <Botao className="w-full lg:w-auto" onClick={() => setNova(true)}><Plus size={18} />Nova conta de todo mês</Botao>
      {todas.length === 0 && <Vazio>Nenhuma conta de todo mês ainda.</Vazio>}
      {blocos.filter(([, l]) => l.length).map(([titulo, l]) => (
        <Secao key={titulo} titulo={titulo}><Painel><ul className="divide-y divide-linha">{l.map((x) => {
          const v = vigenciaEm(estado, x.id, mes);
          const c = estado.categorias.find((k) => k.id === x.categoria_id);
          const g = estado.grupos.find((k) => k.id === c?.grupo_id);
          return <li key={x.id}><button type="button" className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50" onClick={() => abrir(x)}><IconeDe nome={x.tipo === 'entrada' ? 'dinheiro' : c?.icone ?? 'etiqueta'} cor={x.tipo === 'entrada' ? '#15803D' : g?.cor} /><span className="min-w-0 flex-1"><span className="block font-medium">{x.nome}</span><span className="block text-sm text-suave">{situacao(x) ?? [x.dia_vencimento && `Vence dia ${x.dia_vencimento}`, x.variavel ? 'Valor muda' : 'Valor fixo'].filter(Boolean).join(' · ')}</span></span><Valor c={v?.valor_centavos ?? null} className="font-semibold" /></button></li>;
        })}</ul></Painel></Secao>
      ))}
      {nova && <FormDespesa inicio={{ forma: 'recorrente' }} aoFechar={() => setNova(false)} />}
      {r && modo === 'ver' && (
        <Folha titulo={r.nome} aoFechar={() => setR(null)}>
          <Valor c={atual?.valor_centavos ?? null} className="text-3xl font-semibold" />
          <p className="mt-1 mb-4 text-suave">Desde {mesPorExtenso(r.inicio).toLowerCase()}{r.fim && `, até ${mesPorExtenso(r.fim).toLowerCase()}`}</p>
          <div className="grid gap-3">
            <Botao onClick={() => setModo('valor')}>Mudar o valor</Botao><Botao variante="leve" onClick={() => setModo('dados')}>Editar nome, vencimento e categoria</Botao>
            {ativa && <Botao variante="leve" disabled={ocupado} onClick={() => void fazer(`${r.nome} pausada`, mudarDaquiEmDiante(estado, r, mes, atual?.valor_centavos ?? null, false))}>Pausar a partir de {mesPorExtenso(mes).toLowerCase()}</Botao>}
            {!ativa && mes >= r.inicio && <Botao variante="leve" disabled={ocupado} onClick={() => void fazer(`${r.nome} reativada`, [...(r.fim && r.fim < mes ? [atualizar('recorrencias', r, { fim: null }), mudarDaquiEmDiante(estado, r, somarMeses(r.fim, 1), atual?.valor_centavos ?? null, false)[0]] : []), ...mudarDaquiEmDiante(estado, r, mes, atual?.valor_centavos ?? null, true)].filter((i, n, l) => l.findIndex((o) => o.id === i.id) === n))}>Reativar em {mesPorExtenso(mes).toLowerCase()}</Botao>}
            {!r.fim && <Botao variante="leve" onClick={() => setModo('encerrar')}>Encerrar</Botao>}
            <Botao variante="perigo" onClick={() => setModo('excluir')}>Excluir</Botao>
          </div>
        </Folha>
      )}
      {r && modo === 'valor' && <Folha titulo={`Novo valor de ${r.nome}`} aoFechar={() => setModo('ver')} rodape={<Botao disabled={ocupado || valor === null} onClick={() => void fazer(`${r.nome}: ${formatar(valor!)}`, mudarDaquiEmDiante(estado, r, quando < r.inicio ? r.inicio : quando, valor))}>Salvar</Botao>}>
        <div className="space-y-4"><CampoValor rotulo="Valor por mês" valor={valor} aoMudar={setValor} destaque foco /><CampoMes rotulo="A partir de" valor={quando} aoMudar={setQuando} dica="Os meses anteriores e os já pagos não mudam." /></div></Folha>}
      {r && modo === 'dados' && <Folha titulo="Editar conta" aoFechar={() => setModo('ver')} rodape={<Botao disabled={ocupado || !nome.trim()} onClick={() => void fazer(`${nome.trim()} alterada`, editarRecorrencia(estado, r, { nome: nome.trim(), dia_vencimento: dia ? Number(dia) : null, variavel: variavel === 'variavel', categoria_id: categoria || null }))}>Salvar</Botao>}>
        <div className="space-y-4"><Campo rotulo="Nome"><input className="campo" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
          <Campo rotulo="Dia do vencimento"><select className="campo" value={dia} onChange={(e) => setDia(e.target.value)}><option value="">Sem dia certo</option>{Array.from({ length: 31 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></Campo>
          <Opcoes rotulo="O valor" valor={variavel} aoMudar={setVariavel} opcoes={[['fixo', 'É sempre igual'], ['variavel', 'Muda todo mês']]} />
          {r.tipo === 'despesa' && <SeletorCategoria estado={estado} espacoId={espaco.id} valor={categoria} aoMudar={setCategoria} />}</div></Folha>}
      {r && modo === 'encerrar' && <Folha titulo={`Encerrar ${r.nome}`} aoFechar={() => setModo('ver')} rodape={<Botao disabled={ocupado || quando < r.inicio} onClick={() => void fazer(`${r.nome} encerrada`, [atualizar('recorrencias', r, { fim: quando }), ...estado.movimentacoes.filter((m) => m.recorrencia_id === r.id && m.competencia > quando && m.situacao === 'pendente').map((m) => excluir('movimentacoes', m))])}>Encerrar</Botao>}><CampoMes rotulo="Último mês em que ela aparece" valor={quando} aoMudar={setQuando} /></Folha>}
      {r && modo === 'excluir' && <Confirmar titulo={`Excluir ${r.nome}?`} acao="Excluir" aoFechar={() => setModo('ver')} texto="Ela some de todos os meses que não foram pagos. Os pagamentos já feitos continuam no histórico. Para parar daqui em diante, use Encerrar." aoConfirmar={() => void fazer(`${r.nome} excluída`, excluirRecorrencia(estado, r))} />}
    </Pagina>
  );
}

// ---- Reserva ----

export function Reservas() {
  const { estado, espaco, executar } = useApp();
  const [folha, setFolha] = useState<null | 'deposito' | 'retirada'>(null);
  const [apagar, setApagar] = useState<ReservaMovimento | null>(null);
  const saldo = saldoReserva(estado, espaco.id);
  const historico = estado.reserva_movimentos.filter((m) => m.espaco_id === espaco.id).sort((a, b) => b.data.localeCompare(a.data));
  const meses = sequencia(somarMeses(mesAtual(), -5), 6);
  const evolucao = meses.map((m) => historico.filter((h) => h.data.slice(0, 7) <= m).reduce((t, h) => t + (h.tipo === 'deposito' ? h.valor_centavos : -h.valor_centavos), 0));
  return (
    <Pagina titulo="Reserva" voltar="/mais">
      <Painel className="p-5"><p className="text-sm text-suave">Total guardado</p><p className="text-4xl font-semibold tracking-tight" data-testid="saldo-reserva"><Valor c={saldo} /></p>
        <p className="mt-2 text-[0.9375rem] text-suave">Aqui entra só o que você guardou de verdade. O que sobra no mês não vem para cá sozinho.</p>
        <div className="mt-4 grid grid-cols-2 gap-3"><Botao onClick={() => setFolha('deposito')}>Guardar</Botao><Botao variante="leve" disabled={saldo <= 0} onClick={() => setFolha('retirada')}>Retirar</Botao></div></Painel>
      {historico.length > 0 && <Secao titulo="Evolução"><Painel className="p-4"><GraficoMeses titulo="Total guardado no fim de cada mês" inicial={5} meses={meses} series={[{ nome: 'Guardado', cor: '#2563EB', valores: evolucao }]} /></Painel></Secao>}
      <Secao titulo="Histórico">{historico.length === 0 ? <Vazio>Nada registrado ainda.</Vazio> : <Painel><ul className="divide-y divide-linha">{historico.map((h) => (
        <li key={h.id}><button type="button" className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-slate-50" onClick={() => setApagar(h)}><span><span className="block font-medium">{h.tipo === 'deposito' ? 'Guardado' : 'Retirado'}</span><span className="text-sm text-suave">{dataCompleta(h.data)}{h.observacao && ` · ${h.observacao}`}</span></span><Valor c={h.tipo === 'deposito' ? h.valor_centavos : -h.valor_centavos} sinal className={`font-semibold ${h.tipo === 'deposito' ? 'text-positivo' : ''}`} /></button></li>
      ))}</ul></Painel>}</Secao>
      {folha && <FormReserva tipo={folha} saldo={saldo} aoFechar={() => setFolha(null)} />}
      {apagar && <Confirmar titulo="Excluir este registro?" acao="Excluir" aoFechar={() => setApagar(null)} texto={`${apagar.tipo === 'deposito' ? 'Depósito' : 'Retirada'} de ${formatar(apagar.valor_centavos)} em ${dataCompleta(apagar.data)}.`} aoConfirmar={async () => { if (await executar('Registro excluído', [excluir('reserva_movimentos', apagar)])) setApagar(null); }} />}
    </Pagina>
  );
}

// ---- Grupos e categorias ----

export function Categorias() {
  const { estado, espaco, executar, ocupado } = useApp();
  const [alvo, setAlvo] = useState<{ tipo: 'grupo'; g: Grupo | null } | { tipo: 'categoria'; c: Categoria | null; grupo: string } | null>(null);
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('etiqueta');
  const [cor, setCor] = useState(CORES[0]);
  const [grupo, setGrupo] = useState('');
  const grupos = estado.grupos.filter((g) => g.espaco_id === espaco.id).sort((a, b) => Number(a.arquivado) - Number(b.arquivado) || a.ordem - b.ordem);
  const abrir = (a: NonNullable<typeof alvo>) => {
    const o = a.tipo === 'grupo' ? a.g : a.c;
    setNome(o?.nome ?? ''); setIcone(o?.icone ?? 'etiqueta'); setCor(a.tipo === 'grupo' ? a.g?.cor ?? CORES[0] : CORES[0]); setGrupo(a.tipo === 'categoria' ? a.grupo : ''); setAlvo(a);
  };
  const salvar = async () => {
    const n = nome.trim();
    const item = alvo!.tipo === 'grupo'
      ? alvo!.g ? atualizar('grupos', alvo!.g, { nome: n, icone, cor }) : inserir('grupos', { espaco_id: espaco.id, nome: n, icone, cor, papel: 'comum', ordem: estado.grupos.length, arquivado: false })
      : alvo!.c ? atualizar('categorias', alvo!.c, { nome: n, icone, grupo_id: grupo }) : inserir('categorias', { grupo_id: grupo, nome: n, icone, ordem: estado.categorias.length, arquivada: false });
    if (await executar(`${n} salva`, [item])) setAlvo(null);
  };
  const arquivar = async () => {
    const a = alvo!;
    const item = a.tipo === 'grupo' ? atualizar('grupos', a.g!, { arquivado: !a.g!.arquivado }) : atualizar('categorias', a.c!, { arquivada: !a.c!.arquivada });
    if (await executar(`${nome} atualizada`, [item])) setAlvo(null);
  };
  const existente = alvo && (alvo.tipo === 'grupo' ? alvo.g : alvo.c);
  const arquivado = alvo && (alvo.tipo === 'grupo' ? alvo.g?.arquivado : alvo.c?.arquivada);
  return (
    <Pagina titulo="Grupos e categorias" voltar="/mais">
      <p className="mt-0! text-suave">Arquivar esconde dos formulários. Nenhum lançamento antigo é apagado.</p>
      {grupos.map((g) => (
        <Secao key={g.id} titulo={g.nome + (g.arquivado ? ' (arquivado)' : '')} acao={<Botao variante="texto" className="-mr-2" onClick={() => abrir({ tipo: 'grupo', g })}>Editar</Botao>}>
          <Painel><ul className="divide-y divide-linha">
            {estado.categorias.filter((c) => c.grupo_id === g.id).sort((a, b) => Number(a.arquivada) - Number(b.arquivada) || a.ordem - b.ordem).map((c) => <li key={c.id}><button type="button" className={`flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-left hover:bg-slate-50 ${c.arquivada ? 'opacity-60' : ''}`} onClick={() => abrir({ tipo: 'categoria', c, grupo: g.id })}><IconeDe nome={c.icone} cor={g.cor} /><span className="flex-1">{c.nome}</span>{c.arquivada && <span className="text-sm text-suave">Arquivada</span>}</button></li>)}
            <li><button type="button" className="min-h-12 w-full px-4 text-left font-semibold text-marca-forte hover:bg-marca-clara" onClick={() => abrir({ tipo: 'categoria', c: null, grupo: g.id })}>Nova categoria</button></li>
          </ul></Painel>
        </Secao>
      ))}
      <Botao variante="leve" className="w-full" onClick={() => abrir({ tipo: 'grupo', g: null })}><Plus size={18} />Novo grupo</Botao>
      {alvo && (
        <Folha titulo={`${existente ? 'Editar' : 'Novo'} ${alvo.tipo}`.replace('Novo categoria', 'Nova categoria')} aoFechar={() => setAlvo(null)} rodape={<>{existente && <Botao variante="leve" disabled={ocupado} onClick={() => void arquivar()}>{arquivado ? 'Reativar' : 'Arquivar'}</Botao>}<Botao disabled={ocupado || !nome.trim()} onClick={() => void salvar()}>Salvar</Botao></>}>
          <div className="space-y-4">
            <Campo rotulo="Nome"><input className="campo" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
            {alvo.tipo === 'categoria' && <Campo rotulo="Grupo"><select className="campo" value={grupo} onChange={(e) => setGrupo(e.target.value)}>{grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</select></Campo>}
            {alvo.tipo === 'grupo' && <fieldset><legend className="mb-1.5 text-sm font-medium">Cor</legend><div className="flex flex-wrap gap-2">{CORES.map((c, i) => <button key={c} type="button" aria-label={`Cor ${i + 1}`} aria-pressed={cor === c} className={`size-11 rounded-full border-4 ${cor === c ? 'border-slate-400' : 'border-white'}`} style={{ background: c }} onClick={() => setCor(c)} />)}</div></fieldset>}
            <fieldset><legend className="mb-1.5 text-sm font-medium">Ícone</legend><div className="grid grid-cols-6 gap-1">{Object.entries(ICONES).map(([k, { nome: n, Icone }]) => <button key={k} type="button" aria-label={n} aria-pressed={icone === k} className={`grid min-h-11 place-items-center rounded-lg ${icone === k ? 'bg-marca text-white' : 'hover:bg-slate-100'}`} onClick={() => setIcone(k)}><Icone size={20} /></button>)}</div></fieldset>
          </div>
        </Folha>
      )}
    </Pagina>
  );
}

// ---- Outros controles ----

export function NovoEspaco() {
  const { estado, executar, ocupado } = useApp();
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<'financeiro' | 'contribuicoes'>('financeiro');
  const criar = async () => {
    const itens = tipo === 'financeiro' ? estruturaEspaco(nome.trim(), 'financeiro', estado.espacos.length).itens : [inserir('espacos', { nome: nome.trim(), tipo, ordem: estado.espacos.length, custo_mensal_centavos: null, arquivado: false })];
    if (await executar(`${nome.trim()} criado`, itens)) irPara('/mais');
  };
  return (
    <Pagina titulo="Novo controle" voltar="/mais"><div className="max-w-lg space-y-5">
      <p className="text-suave">Fica separado: nada daqui entra nas contas da casa.</p>
      <Campo rotulo="Nome"><input className="campo" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
      <Opcoes rotulo="Para que serve?" valor={tipo} aoMudar={setTipo} opcoes={[['financeiro', 'Entradas e contas'], ['contribuicoes', 'Contribuição em grupo']]} />
      <Botao className="w-full" disabled={ocupado || !nome.trim()} onClick={() => void criar()}>Criar</Botao>
    </div></Pagina>
  );
}

export function GrupoContribuicoes({ id }: { id: string }) {
  const { estado, mes, executar, ocupado } = useApp();
  const espaco = estado.espacos.find((e) => e.id === id);
  const [p, setP] = useState<Participante | 'novo' | null>(null);
  const [custo, setCusto] = useState<Centavos | null | undefined>(undefined);
  const [nome, setNome] = useState('');
  const [esperado, setEsperado] = useState<Centavos | null>(null);
  const [recebido, setRecebido] = useState<Centavos | null>(null);
  if (!espaco) return <Pagina titulo="Controle" voltar="/mais"><Vazio>Este controle não existe mais.</Vazio></Pagina>;
  const r = resumoContribuicoes(estado, id, mes);
  const contribuicao = (x: Participante) => estado.contribuicoes.find((c) => c.participante_id === x.id && c.competencia === mes);
  const pessoas = estado.participantes.filter((x) => x.espaco_id === id && (!x.arquivado || contribuicao(x))).sort((a, b) => a.ordem - b.ordem);
  const meses = sequencia(somarMeses(mes, -5), 6).map((m) => resumoContribuicoes(estado, id, m));
  const gravar = (x: Participante, e: Centavos, v: Centavos | null): Item => { const c = contribuicao(x); return c ? atualizar('contribuicoes', c, { esperado_centavos: e, recebido_centavos: v }) : inserir('contribuicoes', { participante_id: x.id, competencia: mes, esperado_centavos: e, recebido_centavos: v }); };
  const abrir = (x: Participante | 'novo') => { const c = x === 'novo' ? undefined : contribuicao(x); setNome(x === 'novo' ? '' : x.nome); setEsperado(x === 'novo' ? null : c?.esperado_centavos ?? x.esperado_centavos); setRecebido(c?.recebido_centavos ?? null); setP(x); };
  const salvar = async () => {
    const itens = p === 'novo' ? [inserir('participantes', { espaco_id: id, nome: nome.trim(), esperado_centavos: esperado ?? 0, ordem: estado.participantes.length, arquivado: false })]
      : [...(nome.trim() !== p!.nome ? [atualizar('participantes', p!, { nome: nome.trim() })] : []), gravar(p!, esperado ?? 0, recebido)];
    if (await executar(`${nome.trim()} salvo`, itens)) setP(null);
  };
  return (
    <Pagina titulo={espaco.nome} voltar="/mais">
      <SeletorMes />
      <Painel className="mt-0! p-5">
        <p className="text-sm text-suave">{r.sobra < 0 ? 'Falta para cobrir o mês' : 'Sobra depois de pagar'}</p><p className={`text-3xl font-semibold ${r.sobra < 0 ? 'text-negativo' : 'text-positivo'}`} data-testid="sobra-grupo"><Valor c={Math.abs(r.sobra)} /></p>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-linha pt-4"><Dado rotulo="Recebido"><Valor c={r.recebido} /></Dado><Dado rotulo="Esperado"><Valor c={r.esperado} /></Dado><Dado rotulo="Ainda não chegou"><Valor c={r.falta} /></Dado><Dado rotulo="Custo do mês"><Valor c={r.custo} /> <button type="button" className="min-h-11 text-sm font-semibold text-marca-forte" onClick={() => setCusto(espaco.custo_mensal_centavos)}>Mudar</button></Dado></dl>
      </Painel>
      <Secao titulo="Participantes" acao={<Botao variante="texto" className="-mr-2" onClick={() => abrir('novo')}><Plus size={18} />Pessoa</Botao>}>
        {pessoas.length === 0 ? <Vazio>Ninguém cadastrado.</Vazio> : <Painel><ul className="divide-y divide-linha">{pessoas.map((x) => {
          const c = contribuicao(x); const e = c?.esperado_centavos ?? x.esperado_centavos; const v = c?.recebido_centavos ?? null;
          return <li key={x.id} className="flex items-center pr-2"><button type="button" className="min-h-16 min-w-0 flex-1 px-4 py-2 text-left" onClick={() => abrir(x)}><span className="block font-medium">{x.nome}</span><span className="text-sm text-suave">Esperado <Valor c={e} />{v !== null && v !== e && <>, {v < e ? 'falta' : 'a mais'} <Valor c={Math.abs(e - v)} /></>}</span></button>
            {v === null ? <Botao variante="leve" disabled={ocupado} onClick={() => void executar(`${x.nome}: recebido`, [gravar(x, e, e)])}>Recebi</Botao> : <button type="button" className="min-h-11 px-3" onClick={() => abrir(x)}><Valor c={v} className="font-semibold text-positivo" /></button>}</li>;
        })}</ul></Painel>}
      </Secao>
      <Secao titulo="Últimos meses"><Painel className="p-4"><GraficoMeses key={mes} titulo="Recebido e custo por mês" inicial={5} meses={sequencia(somarMeses(mes, -5), 6)} series={[{ nome: 'Recebido', cor: '#2563EB', valores: meses.map((m) => m.recebido) }, { nome: 'Custo', cor: '#94A3B8', valores: meses.map((m) => m.custo) }]} /></Painel></Secao>
      {p && <Folha titulo={p === 'novo' ? 'Nova pessoa' : `${p.nome}, ${mesCurtoAno(mes)}`} aoFechar={() => setP(null)} rodape={<>{p !== 'novo' && <Botao variante="leve" disabled={ocupado} onClick={async () => { if (await executar(`${p.nome} atualizado`, [atualizar('participantes', p, { arquivado: !p.arquivado })])) setP(null); }}>{p.arquivado ? 'Reativar' : 'Arquivar'}</Botao>}<Botao disabled={ocupado || !nome.trim()} onClick={() => void salvar()}>Salvar</Botao></>}>
        <div className="space-y-4"><Campo rotulo="Nome"><input className="campo" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo><CampoValor rotulo="Valor esperado" valor={esperado} aoMudar={setEsperado} />{p !== 'novo' && <CampoValor rotulo="Valor recebido" valor={recebido} aoMudar={setRecebido} dica="Deixe vazio se ainda não chegou." />}</div></Folha>}
      {custo !== undefined && <Folha titulo="Custo de cada mês" aoFechar={() => setCusto(undefined)} rodape={<Botao disabled={ocupado} onClick={async () => { if (await executar('Custo atualizado', [atualizar('espacos', espaco, { custo_mensal_centavos: custo })])) setCusto(undefined); }}>Salvar</Botao>}><CampoValor rotulo="Valor pago por mês" valor={custo} aoMudar={setCusto} destaque foco /></Folha>}
    </Pagina>
  );
}

// ---- Acesso e instalação ----

export function Acesso() {
  const links = useAdmin();
  const { avisar } = useApp();
  const [confirmar, setConfirmar] = useState(false);
  const [novo, setNovo] = useState<string | null>(null);
  const trocar = async () => {
    const chave = sortearChave();
    try { await trocarLink(await resumoDaChave(chave)); setNovo(montarLink(chave)); } catch { avisar('Não foi possível trocar o link. Tente de novo.', true); }
    setConfirmar(false);
  };
  return (
    <Pagina titulo="Link de acesso" voltar="/mais">
      {!links ? <Vazio>Só o link de administrador pode trocar o acesso.</Vazio> : <>
        {novo ? <Painel className="p-5"><p className="font-semibold">Link novo criado. O anterior parou de funcionar.</p><p className="mt-1 text-suave">Copie agora: ele não pode ser mostrado de novo.</p><input readOnly aria-label="Link novo" className="campo mt-3 text-sm" value={novo} onFocus={(e) => e.target.select()} /><Botao className="mt-3 w-full" onClick={() => { void navigator.clipboard.writeText(novo); avisar('Link copiado'); }}><Copy size={18} />Copiar link</Botao></Painel>
          : <Painel className="p-5"><p>Se o link da família vazar, crie outro. O atual para de funcionar na hora, em todos os aparelhos.</p><Botao className="mt-4 w-full" onClick={() => setConfirmar(true)}>Criar link novo</Botao></Painel>}
        <Secao titulo="Histórico"><Painel><ul className="divide-y divide-linha">{links.map((l) => <li key={l.criada_em} className="px-4 py-3"><span className="font-medium">{l.revogada_em ? 'Cancelado' : 'Em uso'}</span><span className="block text-sm text-suave">Criado em {dataCompleta(l.criada_em)}{l.ultimo_uso && `, usado em ${dataCompleta(l.ultimo_uso)}`}</span></li>)}</ul></Painel></Secao></>}
      {confirmar && <Confirmar titulo="Criar link novo?" acao="Criar e cancelar o atual" aoFechar={() => setConfirmar(false)} texto="Quem usa o link atual perde o acesso até receber o novo." aoConfirmar={() => void trocar()} />}
    </Pagina>
  );
}

export function Instalar() {
  return (
    <Pagina titulo="Colocar na tela do celular" voltar="/mais"><div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Painel className="p-5"><h2 className="text-lg font-semibold">iPhone</h2><ol className="mt-2 list-decimal space-y-2 pl-5"><li>Abra o link da família no Safari.</li><li>Toque em <Share size={17} className="inline align-text-bottom" aria-hidden /> Compartilhar.</li><li>Toque em “Adicionar à Tela de Início” e confirme.</li></ol></Painel>
      <Painel className="p-5"><h2 className="text-lg font-semibold">Android</h2><ol className="mt-2 list-decimal space-y-2 pl-5"><li>Abra o link da família no Chrome.</li><li>Toque nos três pontinhos, no alto.</li><li>Toque em “Adicionar à tela inicial” e confirme.</li></ol></Painel>
    </div></Pagina>
  );
}
