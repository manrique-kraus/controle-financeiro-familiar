import { ArrowLeft, Baby, Banknote, Book, Car, ChevronLeft, ChevronRight, CreditCard, Dumbbell, Gift, GraduationCap, HeartPulse, House, Landmark, Lightbulb, Minus, PawPrint, Plane, Plus, Shirt, ShoppingBag, Smartphone, Store, Tag, Utensils, Wallet, Wifi, Wrench, X, Droplet, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { SituacaoCompra } from '../nucleo/calculos';
import { formatar } from '../nucleo/dinheiro';
import { anoDe, mesAtual, mesPorExtenso, NOMES_MESES, criarMes, numeroDe, somarMeses } from '../nucleo/meses';
import type { Centavos, Estado, Mes } from '../nucleo/tipos';
import { irPara, useApp } from './contexto';

export const ICONES: Record<string, { nome: string; Icone: LucideIcon }> = {
  etiqueta: { nome: 'Etiqueta', Icone: Tag }, casa: { nome: 'Casa', Icone: House }, carteira: { nome: 'Carteira', Icone: Wallet },
  sacola: { nome: 'Sacola', Icone: ShoppingBag }, cartao: { nome: 'Cartão', Icone: CreditCard }, loja: { nome: 'Loja', Icone: Store },
  luz: { nome: 'Luz', Icone: Lightbulb }, agua: { nome: 'Água', Icone: Droplet }, internet: { nome: 'Internet', Icone: Wifi },
  telefone: { nome: 'Telefone', Icone: Smartphone }, saude: { nome: 'Saúde', Icone: HeartPulse }, exercicio: { nome: 'Exercício', Icone: Dumbbell },
  comida: { nome: 'Comida', Icone: Utensils }, roupa: { nome: 'Roupa', Icone: Shirt }, carro: { nome: 'Carro', Icone: Car },
  banco: { nome: 'Banco', Icone: Landmark }, livro: { nome: 'Livro', Icone: Book }, estudo: { nome: 'Estudo', Icone: GraduationCap },
  presente: { nome: 'Presente', Icone: Gift }, crianca: { nome: 'Criança', Icone: Baby }, animal: { nome: 'Animal', Icone: PawPrint },
  viagem: { nome: 'Viagem', Icone: Plane }, conserto: { nome: 'Conserto', Icone: Wrench }, dinheiro: { nome: 'Dinheiro', Icone: Banknote },
};
export const CORES = ['#2563EB', '#0891B2', '#4F46E5', '#B45309', '#15803D', '#BE185D', '#7C3AED', '#475569'];

export function IconeDe({ nome, cor = '#2563EB' }: { nome: string; cor?: string }) {
  const { Icone } = ICONES[nome] ?? ICONES.etiqueta;
  return <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: `${cor}14`, color: cor }} aria-hidden><Icone size={19} /></span>;
}

export function Valor({ c, className = '', sinal = false, curto = false }: { c: Centavos | null; className?: string; sinal?: boolean; curto?: boolean }) {
  const { ocultar } = useApp();
  if (c === null) return <span className={`whitespace-nowrap text-pendente ${className}`}>Informar valor</span>;
  if (ocultar) return <span className={`num ${className}`} aria-label="Valor oculto">{curto ? '' : 'R$ '}••••</span>;
  return <span className={`num ${className}`}>{sinal && c > 0 ? '+ ' : ''}{curto ? formatar(c).replace(/R\$\s*/, '') : formatar(c)}</span>;
}

type Variante = 'forte' | 'leve' | 'perigo' | 'texto';
const VARIANTES: Record<Variante, string> = {
  forte: 'bg-marca text-white hover:bg-marca-forte', leve: 'bg-marca-clara text-marca-forte hover:bg-blue-100',
  perigo: 'border border-linha bg-white text-negativo hover:bg-slate-50', texto: 'text-marca-forte hover:bg-marca-clara',
};
export function Botao({ variante = 'forte', className = '', children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return <button type="button" {...p} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors disabled:opacity-50 ${VARIANTES[variante]} ${className}`}>{children}</button>;
}
export function BotaoIcone({ rotulo, children, className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { rotulo: string }) {
  return <button type="button" aria-label={rotulo} title={rotulo} {...p} className={`grid size-11 shrink-0 place-items-center rounded-full hover:bg-slate-200/60 disabled:opacity-30 ${className}`}>{children}</button>;
}

/** Janela que sobe do rodapé no celular e fica no centro no computador. */
export function Folha({ titulo, aoFechar, children, rodape }: { titulo: string; aoFechar: () => void; children: ReactNode; rodape?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // O navegador põe o foco no botão de fechar; aqui ele vai para o campo principal.
    d.querySelector<HTMLElement>('[data-foco]')?.focus();
    document.body.style.overflow = 'hidden';
    return () => { if (!document.querySelector('dialog[open]')) document.body.style.overflow = ''; };
  }, []);
  return (
    <dialog ref={ref} className="folha" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); aoFechar(); }}
      onMouseDown={(e) => { if (e.target === ref.current) aoFechar(); }}>
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-2 py-2 pr-2 pl-5">
          <h2 id={id} className="text-lg font-semibold">{titulo}</h2>
          <BotaoIcone rotulo="Fechar" onClick={aoFechar}><X size={22} /></BotaoIcone>
        </header>
        <div className={`min-h-0 overflow-y-auto overscroll-contain px-5 pt-1 ${rodape ? 'pb-4' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]'}`}>{children}</div>
        {rodape && <footer className="flex gap-3 border-t border-linha px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] *:flex-1">{rodape}</footer>}
      </div>
    </dialog>
  );
}

export function Confirmar({ titulo, texto, acao, aoConfirmar, aoFechar, perigo = true }: { titulo: string; texto: ReactNode; acao: string; aoConfirmar: () => void; aoFechar: () => void; perigo?: boolean }) {
  const { ocupado } = useApp();
  return (
    <Folha titulo={titulo} aoFechar={aoFechar} rodape={<>
      <Botao variante="leve" onClick={aoFechar}>Voltar</Botao>
      <Botao variante={perigo ? 'perigo' : 'forte'} disabled={ocupado} onClick={aoConfirmar}>{acao}</Botao>
    </>}><div className="text-suave">{texto}</div></Folha>
  );
}

export function Campo({ rotulo, dica, erro, children }: { rotulo: string; dica?: ReactNode; erro?: string | null; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{rotulo}</span>
      {children}
      {erro ? <span role="alert" className="mt-1 block text-sm text-negativo">{erro}</span> : dica && <span className="mt-1 block text-sm text-suave">{dica}</span>}
    </label>
  );
}

/** Digitação de app de banco: os números entram pela direita, já com centavos. */
export function CampoValor({ rotulo, valor, aoMudar, erro, dica, destaque = false, foco = false }: { rotulo: string; valor: Centavos | null; aoMudar: (v: Centavos | null) => void; erro?: string | null; dica?: ReactNode; destaque?: boolean; foco?: boolean }) {
  // Ao entrar no campo, o primeiro número digitado substitui o valor antigo em vez de continuar nele.
  const intocado = useRef(false);
  return (
    <Campo rotulo={rotulo} erro={erro} dica={dica}>
      <input className={`campo num ${destaque ? 'min-h-16 text-3xl font-semibold' : ''}`} inputMode="numeric" autoComplete="off" autoFocus={foco} data-foco={foco || undefined} placeholder="R$ 0,00" aria-label={rotulo}
        value={valor === null ? '' : formatar(valor)}
        onChange={(e) => {
          const digitado = (e.nativeEvent as InputEvent).data?.replace(/\D/g, '');
          const texto = intocado.current && digitado ? digitado : e.target.value.replace(/\D/g, '');
          intocado.current = false;
          aoMudar(texto ? Number(texto.replace(/^0+/, '').slice(0, 11)) : null);
        }}
        onFocus={(e) => { intocado.current = true; const t = e.target; requestAnimationFrame(() => t.setSelectionRange(t.value.length, t.value.length)); }} />
    </Campo>
  );
}

export function CampoMes({ rotulo, valor, aoMudar, dica }: { rotulo: string; valor: Mes; aoMudar: (m: Mes) => void; dica?: ReactNode }) {
  const ano = anoDe(valor);
  const atual = anoDe(mesAtual());
  const anos = [...new Set([ano, ...Array.from({ length: 8 }, (_, i) => atual - 2 + i)])].sort();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{rotulo}</legend>
      <div className="grid grid-cols-[3fr_2fr] gap-2">
        <select className="campo" aria-label={`${rotulo}: mês`} value={numeroDe(valor)} onChange={(e) => aoMudar(criarMes(ano, Number(e.target.value)))}>
          {NOMES_MESES.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
        </select>
        <select className="campo" aria-label={`${rotulo}: ano`} value={ano} onChange={(e) => aoMudar(criarMes(Number(e.target.value), numeroDe(valor)))}>
          {anos.map((a) => <option key={a}>{a}</option>)}
        </select>
      </div>
      {dica && <p className="mt-1 text-sm text-suave">{dica}</p>}
    </fieldset>
  );
}

export function Opcoes<T extends string>({ rotulo, valor, aoMudar, opcoes }: { rotulo: string; valor: T; aoMudar: (v: T) => void; opcoes: [T, string][] }) {
  const nome = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{rotulo}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-slate-100 p-1">
        {opcoes.map(([v, t]) => (
          <label key={v} className="relative grid min-h-11 cursor-pointer place-items-center rounded-lg px-1 text-center text-[0.9375rem] leading-tight font-medium text-suave has-checked:bg-white has-checked:text-marca-forte has-checked:shadow-sm has-focus-visible:outline-3 has-focus-visible:outline-blue-300">
            <input type="radio" name={nome} className="absolute inset-0 cursor-pointer opacity-0" checked={valor === v} onChange={() => aoMudar(v)} />{t}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Caixa({ marcado, aoMudar, children }: { marcado: boolean; aoMudar: (v: boolean) => void; children: ReactNode }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-marca" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} /><span>{children}</span></label>;
}

export function Contador({ rotulo, valor, aoMudar, min, max }: { rotulo: string; valor: number; aoMudar: (n: number) => void; min: number; max: number }) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto(String(valor)), [valor]);
  const por = (n: number) => aoMudar(Math.min(max, Math.max(min, n)));
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">{rotulo}</span>
      <div className="flex gap-2">
        <Botao variante="leve" aria-label={`Diminuir ${rotulo}`} className="w-14" disabled={valor <= min} onClick={() => por(valor - 1)}><Minus size={18} /></Botao>
        <input className="campo num text-center font-semibold" inputMode="numeric" aria-label={rotulo} value={texto}
          onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 3); setTexto(d); if (d && Number(d) >= min && Number(d) <= max) aoMudar(Number(d)); }} onBlur={() => setTexto(String(valor))} />
        <Botao variante="leve" aria-label={`Aumentar ${rotulo}`} className="w-14" disabled={valor >= max} onClick={() => por(valor + 1)}><Plus size={18} /></Botao>
      </div>
    </div>
  );
}

export function SeletorCategoria({ estado, espacoId, valor, aoMudar, erro }: { estado: Estado; espacoId: string; valor: string; aoMudar: (id: string) => void; erro?: string | null }) {
  const grupos = estado.grupos.filter((g) => g.espaco_id === espacoId && !g.arquivado).sort((a, b) => a.ordem - b.ordem);
  return (
    <Campo rotulo="Categoria" erro={erro}>
      <select className="campo" value={valor} onChange={(e) => aoMudar(e.target.value)}>
        <option value="" disabled>Escolha</option>
        {grupos.map((g) => (
          <optgroup key={g.id} label={g.nome}>
            {estado.categorias.filter((c) => c.grupo_id === g.id && (!c.arquivada || c.id === valor)).sort((a, b) => a.ordem - b.ordem).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </optgroup>
        ))}
      </select>
    </Campo>
  );
}

export function SeletorMes() {
  const { mes, setMes } = useApp();
  const [aberto, setAberto] = useState(false);
  const [ano, setAno] = useState(anoDe(mes));
  return (
    <div className="flex items-center justify-between gap-1">
      <BotaoIcone rotulo="Mês anterior" onClick={() => setMes(somarMeses(mes, -1))}><ChevronLeft /></BotaoIcone>
      <div className="flex flex-wrap items-center justify-center gap-x-2">
        <button type="button" className="min-h-11 rounded-lg px-2 text-lg font-semibold hover:bg-slate-200/60" aria-label={`Escolher mês. Atual: ${mesPorExtenso(mes)}`} onClick={() => { setAno(anoDe(mes)); setAberto(true); }}>{mesPorExtenso(mes)}</button>
        {mes !== mesAtual() && <button type="button" className="min-h-11 rounded-lg px-2 text-sm font-semibold text-marca-forte" onClick={() => setMes(mesAtual())}>Mês atual</button>}
      </div>
      <BotaoIcone rotulo="Próximo mês" onClick={() => setMes(somarMeses(mes, 1))}><ChevronRight /></BotaoIcone>
      {aberto && (
        <Folha titulo="Escolher mês" aoFechar={() => setAberto(false)}>
          <div className="mb-3 flex items-center justify-between">
            <BotaoIcone rotulo="Ano anterior" onClick={() => setAno(ano - 1)}><ChevronLeft /></BotaoIcone>
            <strong className="num text-lg">{ano}</strong>
            <BotaoIcone rotulo="Próximo ano" onClick={() => setAno(ano + 1)}><ChevronRight /></BotaoIcone>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {NOMES_MESES.map((n, i) => {
              const m = criarMes(ano, i + 1);
              return <Botao key={n} variante={m === mes ? 'forte' : 'leve'} className="px-1 text-[0.9375rem]" onClick={() => { setMes(m); setAberto(false); }}>{n}</Botao>;
            })}
          </div>
        </Folha>
      )}
    </div>
  );
}

export function Pagina({ titulo, voltar, acao, children }: { titulo: string; voltar?: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="flex min-h-14 items-center gap-1 pt-2">
        {voltar && <BotaoIcone rotulo="Voltar" className="-ml-2" onClick={() => irPara(voltar)}><ArrowLeft size={22} /></BotaoIcone>}
        <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight">{titulo}</h1>{acao}
      </header>
      <div className="space-y-7 pt-3">{children}</div>
    </>
  );
}

export function Secao({ titulo, acao, children, className = '' }: { titulo: string; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="flex min-h-11 items-center justify-between gap-3"><h2 className="text-lg font-semibold">{titulo}</h2>{acao}</div>
      {children}
    </section>
  );
}
export const Painel = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <div className={`rounded-2xl border border-linha bg-white ${className}`}>{children}</div>;
export const Vazio = ({ children }: { children: ReactNode }) => <Painel className="px-5 py-7 text-center text-suave">{children}</Painel>;
export const Dado = ({ rotulo, children, className = '' }: { rotulo: string; children: ReactNode; className?: string }) =>
  <div className={`min-w-0 ${className}`}><dt className="text-sm text-suave">{rotulo}</dt><dd className="mt-0.5 font-semibold">{children}</dd></div>;

export const Link = ({ para, children }: { para: string; children: ReactNode }) =>
  <button type="button" className="-mr-2 min-h-11 shrink-0 rounded-lg px-2 text-[0.9375rem] font-semibold text-marca-forte hover:underline" onClick={() => irPara(para)}>{children}</button>;

export function Progresso({ feito, total, rotulo }: { feito: number; total: number; rotulo: string }) {
  const p = total > 0 ? Math.min(100, Math.max(0, (feito * 100) / total)) : 0;
  return <div role="progressbar" aria-label={rotulo} aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-marca" style={{ width: `${p}%` }} /></div>;
}

export function LinhaCompra({ s }: { s: SituacaoCompra }) {
  const numero = s.proxima?.numero ?? s.compra.qtd_parcelas;
  return (
    <button type="button" className="block w-full px-4 py-4 text-left hover:bg-slate-50" onClick={() => irPara(`/parcelas/${s.compra.id}`)}>
      <span className="flex items-baseline justify-between gap-3"><strong className="min-w-0 font-semibold break-words">{s.compra.nome}</strong><Valor c={s.valorParcela} className="font-semibold" /></span>
      <span className="mt-0.5 mb-2.5 flex justify-between gap-3 text-sm text-suave">
        <span>{s.ativa ? `Parcela ${numero} de ${s.compra.qtd_parcelas}` : 'Finalizada'}</span>
        {s.ultimoMes && <span>{s.ativa ? 'até' : 'última em'} {mesPorExtenso(s.ultimoMes).toLowerCase()}</span>}
      </span>
      <Progresso feito={s.pagas} total={s.compra.qtd_parcelas} rotulo={`${s.pagas} de ${s.compra.qtd_parcelas} parcelas pagas`} />
      {s.ativa && <span className="mt-2 flex justify-between gap-3 text-sm"><span>{s.restantes === 1 ? 'Falta 1 parcela' : `Faltam ${s.restantes} parcelas`}</span><span>Falta pagar <Valor c={s.valorRestante} className="font-semibold" /></span></span>}
    </button>
  );
}
