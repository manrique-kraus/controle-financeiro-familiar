import { useState } from 'react';
import { formatar } from '../nucleo/dinheiro';
import { mesCurto, mesPorExtenso } from '../nucleo/meses';
import type { Centavos, Mes } from '../nucleo/tipos';
import { useApp } from './contexto';

export interface Serie { nome: string; cor: string; valores: Centavos[] }

/** Barras por mês. Tocar em um mês mostra os valores exatos dele. */
export function GraficoMeses({ meses, series, titulo, sinais = false, inicial = 0 }: { meses: Mes[]; series: Serie[]; titulo: string; sinais?: boolean; inicial?: number }) {
  const { ocultar } = useApp();
  const [escolhido, setEscolhido] = useState(inicial);
  const ativo = Math.min(escolhido, meses.length - 1);
  const todos = series.flatMap((s) => s.valores);
  const max = Math.max(0, ...todos);
  const min = Math.min(0, ...todos);
  const faixa = max - min || 1;
  const zero = (max / faixa) * 100;
  const texto = (c: Centavos) => (ocultar ? 'R$ ••••' : formatar(c));
  const cor = (s: Serie, v: Centavos) => (sinais ? (v < 0 ? '#DC2626' : s.cor) : s.cor);
  return (
    <figure aria-label={titulo}>
      <figcaption className="mb-4 min-h-14" aria-live="polite">
        <span className="text-sm text-suave">{mesPorExtenso(meses[ativo])}</span>
        <span className="flex flex-wrap gap-x-5 gap-y-1">
          {series.map((s) => (
            <span key={s.nome} className="flex items-center gap-2">
              <i className="size-2.5 rounded-sm" style={{ background: cor(s, s.valores[ativo]) }} aria-hidden />
              <span className="text-sm">{sinais ? (s.valores[ativo] < 0 ? 'Falta' : 'Sobra') : s.nome}</span>
              <strong className="num font-semibold">{texto(Math.abs(s.valores[ativo]))}</strong>
            </span>
          ))}
        </span>
      </figcaption>
      <div className="flex gap-0.5">
        {meses.map((m, i) => (
          <button key={m} type="button" aria-pressed={i === ativo} aria-label={`${mesPorExtenso(m)}: ${series.map((s) => `${s.nome} ${texto(s.valores[i])}`).join(', ')}`}
            onClick={() => setEscolhido(i)} className={`min-w-0 flex-1 rounded-lg pt-2 pb-1 ${i === ativo ? 'bg-marca-clara' : 'hover:bg-slate-50'}`}>
            <span className="relative block h-32">
              <span className="absolute inset-x-0 h-px bg-slate-300" style={{ top: `${zero}%` }} />
              {series.map((s, j) => {
                const v = s.valores[i];
                const altura = Math.max((Math.abs(v) / faixa) * 100, v === 0 ? 0 : 1.5);
                const largura = series.length === 1 ? 56 : 34;
                return <span key={s.nome} className={`absolute ${v < 0 ? 'rounded-b-[3px]' : 'rounded-t-[3px]'}`} style={{
                  background: cor(s, v), height: `${altura}%`, width: `${largura}%`, maxWidth: 28,
                  left: series.length === 1 ? '50%' : j === 0 ? '48%' : '52%', transform: series.length === 1 ? 'translateX(-50%)' : j === 0 ? 'translateX(-100%)' : undefined,
                  ...(v < 0 ? { top: `${zero}%` } : { bottom: `${100 - zero}%` }),
                }} />;
              })}
            </span>
            <span className={`mt-1 block text-center text-xs ${i === ativo ? 'font-semibold text-marca-forte' : 'text-suave'}`}>{meses.length > 6 ? <><span className="sm:hidden">{mesCurto(m)[0]}</span><span className="hidden sm:inline">{mesCurto(m)}</span></> : mesCurto(m)}</span>
          </button>
        ))}
      </div>
    </figure>
  );
}
