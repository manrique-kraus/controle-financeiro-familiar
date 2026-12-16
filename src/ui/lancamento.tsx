import { Check, ChevronRight, Copy, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Lancamento } from '../nucleo/calculos';
import { formaTexto, situacaoTexto } from '../nucleo/exportacao';
import { formatar } from '../nucleo/dinheiro';
import { dataCompleta, dataCurta, hoje, mesPorExtenso } from '../nucleo/meses';
import { alterarValor, atualizar, duplicarLancamento, excluirLancamento, marcarPago } from '../nucleo/operacoes';
import type { Centavos, Estado } from '../nucleo/tipos';
import { Botao, BotaoIcone, Campo, CampoMes, CampoValor, Confirmar, Folha, IconeDe, SeletorCategoria, Valor } from './componentes';
import { irPara, useApp } from './contexto';

export function iconeDoLancamento(estado: Estado, l: Lancamento): { icone: string; cor: string } {
  if (l.tipo === 'entrada') return { icone: 'dinheiro', cor: '#15803D' };
  const g = estado.grupos.find((x) => x.id === l.grupoId);
  const c = estado.categorias.find((x) => x.id === l.categoriaId);
  return { icone: c?.icone && c.icone !== 'etiqueta' ? c.icone : g?.icone ?? 'etiqueta', cor: g?.cor ?? '#475569' };
}

function detalhe(l: Lancamento): string {
  const partes = [formaTexto(l)];
  if (l.vencimento) partes.push(!l.paga && l.vencimento < hoje() ? `venceu ${dataCurta(l.vencimento)}` : `vence ${dataCurta(l.vencimento)}`);
  if (l.parcial) partes.push('só compras detalhadas');
  if (!l.soma && l.cartao) partes.push(`na fatura ${l.cartao.nome}`);
  return partes.join(' · ');
}

/** Linha de lançamento, com o lápis do valor e o botão de pagar à mão. */
export function LinhaLancamento({ l, aoAbrir }: { l: Lancamento; aoAbrir: (l: Lancamento) => void }) {
  const { estado, executar, ocupado } = useApp();
  const [corrigindo, setCorrigindo] = useState(false);
  const i = iconeDoLancamento(estado, l);
  const feito = l.tipo === 'entrada' ? 'recebida' : 'paga';
  const semValor = l.valor === null;
  return (
    <li className="flex items-center pr-1">
      <button type="button" className="flex min-h-16 min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-3 text-left" onClick={() => aoAbrir(l)}>
        <IconeDe nome={i.icone} cor={i.cor} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="min-w-0 font-medium break-words">{l.nome}</span>
            <Valor c={l.valor} className={`font-semibold ${l.tipo === 'entrada' && !semValor ? 'text-positivo' : ''}`} />
          </span>
          <span className="flex flex-wrap justify-between gap-x-3 text-sm text-suave">
            <span>{detalhe(l)}</span>
            {l.paga && <span className="text-positivo">{situacaoTexto(l)}</span>}
          </span>
        </span>
      </button>
      <BotaoIcone rotulo={`${semValor ? 'Informar' : 'Mudar'} valor de ${l.nome}`} className={semValor ? 'text-pendente' : 'text-suave'} onClick={() => setCorrigindo(true)}><Pencil size={18} /></BotaoIcone>
      {(!semValor || l.paga) && (
        <BotaoIcone rotulo={l.paga ? `Desmarcar ${l.nome} como ${feito}` : `Marcar ${l.nome} como ${feito}`} aria-pressed={l.paga} disabled={ocupado}
          onClick={() => void executar(l.paga ? `${l.nome} voltou para pendente` : `${l.nome} ${feito}`, marcarPago(estado, l, !l.paga))}>
          <span className={`grid size-7 place-items-center rounded-full border-2 ${l.paga ? 'border-positivo bg-positivo text-white' : 'border-slate-400 text-transparent'}`}><Check size={16} strokeWidth={3} /></span>
        </BotaoIcone>
      )}
      {corrigindo && <FolhaLancamento l={l} soValor aoFechar={() => setCorrigindo(false)} />}
    </li>
  );
}

export function FolhaLancamento({ l, aoFechar, soValor = false }: { l: Lancamento; aoFechar: () => void; soValor?: boolean }) {
  const { estado, espaco, executar, ocupado, setMes } = useApp();
  const semValor = l.valor === null || !!l.parcial;
  const [modo, setModo] = useState<'ver' | 'valor' | 'alcance' | 'dados' | 'duplicar' | 'excluir'>(semValor || soValor ? 'valor' : 'ver');
  const [valor, setValor] = useState<Centavos | null>(null);
  const [erro, setErro] = useState(false);
  const m = l.movimentacao;
  const [nome, setNome] = useState(l.nome);
  const [categoria, setCategoria] = useState(l.categoriaId ?? '');
  const [mes, setMesForm] = useState(l.competencia);
  const [vencimento, setVencimento] = useState(m?.vencimento ?? '');
  const editavel = l.origem === 'movimentacao' && !l.recorrencia;

  const fazer = async (texto: string, itens: Parameters<typeof executar>[1]) => { if (await executar(texto, itens)) aoFechar(); };
  const salvarValor = (alcance: 'mes' | 'proximos') => fazer(`${l.nome}: ${formatar(valor!)}`, alterarValor(estado, l, valor!, alcance));

  if (modo === 'excluir') {
    const texto = l.origem === 'parcela'
      ? <>A compra inteira será excluída, com todas as {l.compra!.qtd_parcelas} parcelas. Para cancelar só as que faltam, abra a compra em Parcelas.</>
      : l.recorrencia ? <>{l.nome} sai só de {mesPorExtenso(l.competencia).toLowerCase()}. Os outros meses continuam.</>
        : l.origem === 'fatura' ? <>O valor informado desta fatura será apagado. As compras detalhadas continuam.</>
          : <>{l.nome}, de {l.valor === null ? 'valor não informado' : formatar(l.valor)}, será excluída.</>;
    return <Confirmar titulo={`Excluir ${l.nome}?`} texto={texto} acao="Excluir" aoFechar={() => setModo('ver')} aoConfirmar={() => void fazer(`${l.nome} excluída`, excluirLancamento(estado, l))} />;
  }
  if (modo === 'alcance') {
    return (
      <Folha titulo="Mudar em quais meses?" aoFechar={() => setModo('valor')}>
        <p className="mb-4 text-suave">{l.nome} passa para <strong className="text-tinta">{formatar(valor!)}</strong>.</p>
        <div className="space-y-3">
          <Botao className="w-full" disabled={ocupado} onClick={() => void salvarValor('mes')}>Somente {mesPorExtenso(l.competencia).toLowerCase()}</Botao>
          <Botao variante="leve" className="w-full" disabled={ocupado} onClick={() => void salvarValor('proximos')}>Este mês e os próximos</Botao>
        </div>
      </Folha>
    );
  }
  if (modo === 'valor') {
    const salvar = () => { if (valor === null) setErro(true); else if (l.recorrencia) setModo('alcance'); else void salvarValor('mes'); };
    return (
      <Folha titulo={l.nome} aoFechar={semValor || soValor ? aoFechar : () => setModo('ver')} rodape={<>
        {semValor && l.recorrencia && <Botao variante="leve" disabled={ocupado} onClick={() => void fazer(`${l.nome} retirada deste mês`, excluirLancamento(estado, l))}>Não tem este mês</Botao>}
        <Botao disabled={ocupado} onClick={salvar}>Salvar valor</Botao></>}>
        <CampoValor rotulo={`Valor em ${mesPorExtenso(l.competencia).toLowerCase()}`} valor={valor} aoMudar={setValor} destaque foco erro={erro && valor === null ? 'Informe o valor.' : null}
          dica={l.parcial ? `As compras detalhadas já somam ${formatar(l.valor!)}. Informe o total da fatura.` : l.valor !== null ? `Valor atual: ${formatar(Math.abs(l.valor))}` : undefined} />
        {m?.observacao && <p className="mt-3 text-sm text-suave">{m.observacao}</p>}
      </Folha>
    );
  }
  if (modo === 'duplicar') {
    return (
      <Folha titulo={`Duplicar ${l.nome}`} aoFechar={() => setModo('ver')} rodape={<Botao disabled={ocupado} onClick={() => { setMes(mes); void fazer(`${l.nome} duplicada`, duplicarLancamento(l, espaco.id, mes)); }}>Duplicar</Botao>}>
        <CampoMes rotulo="Para qual mês?" valor={mes} aoMudar={setMesForm} />
      </Folha>
    );
  }
  if (modo === 'dados' && m) {
    return (
      <Folha titulo="Editar" aoFechar={() => setModo('ver')} rodape={<Botao disabled={ocupado || !nome.trim()} onClick={() => void fazer(`${nome.trim()} alterada`, [atualizar('movimentacoes', m, {
        nome: nome.trim(), categoria_id: categoria || null, competencia: mes, vencimento: vencimento || null, valor_centavos: valor ?? m.valor_centavos })])}>Salvar</Botao>}>
        <div className="space-y-4">
          <Campo rotulo="Nome"><input className="campo" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
          <CampoValor rotulo="Valor" valor={valor ?? m.valor_centavos} aoMudar={setValor} />
          {l.tipo === 'despesa' && <SeletorCategoria estado={estado} espacoId={espaco.id} valor={categoria} aoMudar={setCategoria} />}
          <CampoMes rotulo="Mês" valor={mes} aoMudar={setMesForm} />
          <Campo rotulo="Vencimento (opcional)"><input type="date" className="campo" value={vencimento} onChange={(e) => setVencimento(e.target.value)} /></Campo>
        </div>
      </Folha>
    );
  }

  const categoriaNome = estado.categorias.find((c) => c.id === l.categoriaId)?.nome;
  const acao = 'flex min-h-13 w-full items-center gap-3 text-left font-medium';
  return (
    <Folha titulo={l.nome} aoFechar={aoFechar} rodape={
      <Botao variante={l.paga ? 'leve' : 'forte'} disabled={ocupado} onClick={() => void fazer(l.paga ? `${l.nome} voltou para pendente` : `${l.nome} ${l.tipo === 'entrada' ? 'recebida' : 'paga'}`, marcarPago(estado, l, !l.paga))}>
        {l.paga ? 'Voltar para pendente' : l.tipo === 'entrada' ? 'Marcar como recebida' : 'Marcar como paga'}</Botao>}>
      <Valor c={l.valor} className="text-3xl font-semibold" />
      <p className="mt-1 text-suave">{[mesPorExtenso(l.competencia), formaTexto(l), situacaoTexto(l), categoriaNome].filter(Boolean).join(' · ')}</p>
      {l.vencimento && <p className="text-suave">Vencimento: {dataCompleta(l.vencimento)}</p>}
      {(m?.observacao ?? l.compra?.observacao) && <p className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-sm">{m?.observacao ?? l.compra?.observacao}</p>}
      <div className="mt-3 divide-y divide-linha border-t border-linha">
        <button type="button" className={acao} onClick={() => setModo('valor')}><Pencil size={19} className="text-marca" />Mudar o valor</button>
        {editavel && <button type="button" className={acao} onClick={() => setModo('dados')}><Pencil size={19} className="text-marca" />Editar nome, categoria ou mês</button>}
        {l.compra && <button type="button" className={acao} onClick={() => { aoFechar(); irPara(`/parcelas/${l.compra!.id}`); }}><ChevronRight size={19} className="text-marca" />Ver todas as parcelas</button>}
        {l.cartao && l.origem === 'fatura' && <button type="button" className={acao} onClick={() => { aoFechar(); irPara('/cartoes'); }}><ChevronRight size={19} className="text-marca" />Ver compras da fatura</button>}
        {l.origem !== 'fatura' && l.origem !== 'parcela' && <button type="button" className={acao} onClick={() => setModo('duplicar')}><Copy size={19} className="text-marca" />Duplicar</button>}
        {(l.origem !== 'fatura' || l.fatura) && <button type="button" className={`${acao} text-negativo`} onClick={() => setModo('excluir')}><Trash2 size={19} />Excluir</button>}
      </div>
    </Folha>
  );
}
