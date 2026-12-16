import { CalendarRange, CreditCard, Ellipsis, House, Layers, List, PiggyBank, Plus, Repeat, Settings, WifiOff, type LucideIcon } from 'lucide-react';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { lancamentosDoMes, saldoReserva, type Lancamento } from './nucleo/calculos';
import { Backups, Importar } from './paginas/arquivos';
import { Contas, Planejamento } from './paginas/contas';
import { Inicio } from './paginas/inicio';
import { Acesso, Cartoes, Categorias, GrupoContribuicoes, Instalar, Mais, NovoEspaco, Recorrentes, Reservas } from './paginas/outras';
import { DetalheCompra, Parcelas, Simulador } from './paginas/parcelas';
import { iniciarAcesso } from './ui/acesso';
import { Botao, Folha, Painel, Valor } from './ui/componentes';
import { irPara, Provedor, useApp, useRota, type Abertura } from './ui/contexto';
import './ui/estilo.css';
import { FormDespesa, FormEntrada, FormFatura, FormReserva } from './ui/formularios';
import { FolhaLancamento } from './ui/lancamento';

type Adicao = 'menu' | 'despesa' | 'entrada' | 'parcelada' | 'recorrente' | 'fatura' | 'atualizar' | 'reserva';

const LATERAL: [string, string, LucideIcon][] = [
  ['/inicio', 'Início', House], ['/contas', 'Movimentações', List], ['/parcelas', 'Parcelamentos', Layers], ['/cartoes', 'Cartões', CreditCard],
  ['/recorrentes', 'Contas recorrentes', Repeat], ['/planejamento', 'Planejamento', CalendarRange], ['/reservas', 'Reservas', PiggyBank], ['/mais', 'Configurações', Settings],
];
const DE_MAIS = ['/mais', '/categorias', '/importar', '/backup', '/instalar', '/acesso', '/espacos', '/grupo'];

function MenuAdicionar({ escolher, aoFechar }: { escolher: (a: Adicao) => void; aoFechar: () => void }) {
  const { estado, espaco } = useApp();
  const outras: [Adicao, string][] = [['parcelada', 'Nova compra parcelada'], ['entrada', 'Nova entrada'], ['atualizar', 'Atualizar conta existente'], ['recorrente', 'Nova conta de todo mês'], ['reserva', 'Guardar dinheiro na reserva']];
  if (estado.cartoes.some((c) => c.espaco_id === espaco.id && !c.arquivado)) outras.splice(1, 0, ['fatura', 'Informar fatura do cartão']);
  return (
    <Folha titulo="O que você quer adicionar?" aoFechar={aoFechar}>
      <Botao className="min-h-14 w-full text-lg" onClick={() => escolher('despesa')}>Nova despesa</Botao>
      <ul className="mt-2 divide-y divide-linha">{outras.map(([a, t]) => <li key={a}><button type="button" className="min-h-13 w-full text-left font-medium" onClick={() => escolher(a)}>{t}</button></li>)}</ul>
    </Folha>
  );
}

function EscolherConta({ aoEscolher, aoFechar }: { aoEscolher: (l: Lancamento) => void; aoFechar: () => void }) {
  const { estado, espaco, mes } = useApp();
  const contas = lancamentosDoMes(estado, espaco.id, mes).filter((l) => l.soma).sort((a, b) => Number(a.valor !== null) - Number(b.valor !== null) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return (
    <Folha titulo="Qual conta mudou?" aoFechar={aoFechar}>
      {contas.length === 0 ? <p className="pb-4 text-suave">Não há contas neste mês.</p> : <ul className="divide-y divide-linha">{contas.map((l) => <li key={l.chave}><button type="button" className="flex min-h-13 w-full items-center justify-between gap-3 text-left" onClick={() => aoEscolher(l)}><span className="min-w-0 font-medium">{l.nome}</span><Valor c={l.valor} /></button></li>)}</ul>}
    </Folha>
  );
}

function Avisos() {
  const { aviso, fecharAviso, desfazerOperacao, ocupado } = useApp();
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(fecharAviso, aviso.operacao ? 9000 : 6000);
    return () => clearTimeout(t);
  }, [aviso, fecharAviso]);
  // popover deixa o aviso acima das janelas abertas.
  return (
    <div ref={(e) => { if (e && aviso) { try { e.hidePopover(); e.showPopover(); } catch { /* navegador antigo: fica abaixo da janela */ } } }} popover="manual" role={aviso?.erro ? 'alert' : 'status'}
      className={`inset-x-4 top-auto bottom-[calc(5.75rem+env(safe-area-inset-bottom))] mx-auto w-auto max-w-md rounded-xl px-4 py-2 text-white lg:bottom-6 ${aviso ? '' : 'hidden!'} ${aviso?.erro ? 'bg-red-700' : 'bg-tinta'}`}>
      <div className="flex min-h-11 items-center justify-between gap-3"><span>{aviso?.texto}</span>
        {aviso?.operacao ? <button type="button" disabled={ocupado} className="min-h-11 shrink-0 px-2 font-semibold text-blue-300" onClick={() => void desfazerOperacao(aviso.operacao!)}>Desfazer</button>
          : <button type="button" className="min-h-11 shrink-0 px-2 font-semibold" onClick={fecharAviso}>Fechar</button>}</div>
    </div>
  );
}

function Aplicativo() {
  const { estado, espaco, trocarEspaco, conectado } = useApp();
  const rota = useRota();
  const [adicao, setAdicao] = useState<Adicao | null>(null);
  const [conta, setConta] = useState<Lancamento | null>(null);
  const [, secao, id] = rota.split('/');
  const fechar = () => setAdicao(null);
  const nova = () => setAdicao('despesa');
  const pagina = {
    contas: <Contas key={id} grupoInicial={id} />, parcelas: id ? <DetalheCompra key={id} id={id} /> : <Parcelas aoAdicionar={() => setAdicao('parcelada')} />,
    simular: <Simulador />, cartoes: <Cartoes />, recorrentes: <Recorrentes />, planejamento: <Planejamento />, reservas: <Reservas />, mais: <Mais />,
    categorias: <Categorias />, importar: <Importar />, backup: <Backups />, instalar: <Instalar />, acesso: <Acesso />, espacos: <NovoEspaco />, grupo: <GrupoContribuicoes key={id} id={id} />,
  }[secao] ?? <Inicio aoAdicionar={nova} />;
  const ativa = (r: string) => `/${secao}` === r || (r === '/parcelas' && secao === 'simular') || (r === '/mais' && DE_MAIS.includes(`/${secao}`));
  const inferior = (r: string, nome: string, Icone: LucideIcon, marcada = ativa(r)) => (
    <button type="button" aria-current={marcada ? 'page' : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${marcada ? 'text-marca-forte' : 'text-suave'}`} onClick={() => irPara(r)}><Icone size={23} strokeWidth={marcada ? 2.4 : 2} />{nome}</button>
  );
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-linha bg-white p-4 lg:flex">
        <p className="px-3 pt-2 pb-5 text-lg font-semibold tracking-tight">Minhas Contas</p>
        <Botao className="mb-4" onClick={() => setAdicao('menu')}><Plus size={19} />Adicionar</Botao>
        <nav aria-label="Principal" className="space-y-1">{LATERAL.map(([r, n, Icone]) => <button key={r} type="button" aria-current={ativa(r) ? 'page' : undefined} className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left font-medium ${ativa(r) ? 'bg-marca-clara text-marca-forte' : 'text-suave hover:bg-slate-100'}`} onClick={() => irPara(r)}><Icone size={20} />{n}</button>)}</nav>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pt-[env(safe-area-inset-top)] pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-4 lg:pb-12">
        {!conectado && <p role="status" className="mt-3 flex items-center gap-3 rounded-xl border border-linha bg-white px-4 py-3"><WifiOff size={20} className="shrink-0" />Sem internet. Estes números podem estar desatualizados.</p>}
        {espaco.tipo !== 'principal' && <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-tinta px-4 py-1 text-white"><span>Você está em <strong>{espaco.nome}</strong></span><button type="button" className="min-h-11 font-semibold text-blue-300" onClick={() => { trocarEspaco(estado.espacos.find((e) => e.tipo === 'principal')!.id); irPara('/inicio'); }}>Voltar para Casa</button></div>}
        {pagina}
      </main>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-linha bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center">
          {inferior('/inicio', 'Início', House, !['contas', 'parcelas', 'simular'].includes(secao) && (secao === 'inicio' || !LATERAL.some(([r]) => r === `/${secao}`) && !DE_MAIS.includes(`/${secao}`)))}{inferior('/contas', 'Contas', List)}
          <button type="button" aria-label="Adicionar" className="mx-auto -mt-5 grid size-15 place-items-center rounded-full border-4 border-fundo bg-marca text-white active:bg-marca-forte" onClick={() => setAdicao('menu')}><Plus size={28} strokeWidth={2.4} /></button>
          {inferior('/parcelas', 'Parcelas', Layers)}{inferior('/mais', 'Mais', Ellipsis, DE_MAIS.includes(`/${secao}`) || ['cartoes', 'recorrentes', 'planejamento', 'reservas'].includes(secao))}
        </div>
      </nav>
      {adicao === 'menu' && <MenuAdicionar escolher={setAdicao} aoFechar={fechar} />}
      {adicao === 'despesa' && <FormDespesa aoFechar={fechar} />}
      {adicao === 'parcelada' && <FormDespesa inicio={{ forma: 'parcelado' }} aoFechar={fechar} />}
      {adicao === 'recorrente' && <FormDespesa inicio={{ forma: 'recorrente' }} aoFechar={fechar} />}
      {adicao === 'entrada' && <FormEntrada aoFechar={fechar} />}
      {adicao === 'fatura' && <FormFatura aoFechar={fechar} />}
      {adicao === 'reserva' && <FormReserva saldo={saldoReserva(estado, espaco.id)} aoFechar={fechar} />}
      {adicao === 'atualizar' && <EscolherConta aoFechar={fechar} aoEscolher={(l) => { setConta(l); fechar(); }} />}
      {conta && <FolhaLancamento l={conta} aoFechar={() => setConta(null)} />}
      <Avisos />
    </div>
  );
}

function TelaAbertura({ a, tentar }: { a: Abertura; tentar: () => void }) {
  if (a.fase === 'carregando') return <div role="status" aria-label="Carregando suas contas" className="mx-auto max-w-lg animate-pulse space-y-5 p-4 pt-20"><div className="h-60 rounded-2xl bg-slate-200" /><div className="h-40 rounded-2xl bg-slate-200/70" /></div>;
  const rede = a.fase === 'erro' && a.codigo === 'rede';
  const [titulo, texto] = a.fase === 'vazio' ? ['Ainda não há contas aqui', 'Peça para quem cuida do sistema concluir a configuração.']
    : rede ? ['Sem conexão', 'Suas contas estão guardadas. Confira a internet e tente de novo.']
      : a.fase === 'erro' && a.codigo === 'muitas_tentativas' ? ['Espere um pouco', 'Houve muitas tentativas seguidas. Tente de novo em 15 minutos.']
        : a.fase === 'erro' && a.codigo !== 'chave_invalida' ? ['Algo deu errado', 'Não foi possível abrir suas contas agora. Tente de novo em instantes.']
          : ['Abra pelo link da família', 'Este endereço só funciona com o link completo. Procure a mensagem em que você recebeu o link e toque nele.'];
  return <main className="grid min-h-dvh place-items-center p-5"><Painel className="max-w-sm p-7 text-center"><h1 className="text-xl font-semibold">{titulo}</h1><p className="mt-2 text-suave">{texto}</p>{a.fase === 'erro' && <Botao className="mt-5 w-full" onClick={tentar}>Tentar de novo</Botao>}</Painel></main>;
}

iniciarAcesso();
registerSW({ immediate: true });
// Um link novo colado com o site já aberto troca a chave.
window.addEventListener('hashchange', () => { if (/^#k=/.test(location.hash)) location.reload(); });
createRoot(document.getElementById('raiz')!).render(<StrictMode><Provedor abertura={(a, tentar) => <TelaAbertura a={a} tentar={tentar} />}><Aplicativo /></Provedor></StrictMode>);
