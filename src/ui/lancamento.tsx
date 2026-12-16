import { Check, ChevronRight, Copy, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Lancamento } from '../nucleo/calculos';
import { formaTexto, situacaoTexto } from '../nucleo/exportacao';
import { formatar } from '../nucleo/dinheiro';
import { dataCompleta, dataCurta, hoje, mesPorExtenso } from '../nucleo/meses';
import { atualizar, corrigirLancamento, duplicarLancamento, excluirLancamento, marcarPago } from '../nucleo/operacoes';
import type { Centavos, Estado } from '../nucleo/tipos';
import { Botao, BotaoIcone, Campo, CampoMes, CampoValor, Confirmar, Folha, IconeDe, SeletorCategoria, Valor } from './componentes';
import { irPara, useApp } from './contexto';

export function iconeDoLancamento(estado: Estado, l: Lancamento): { icone: string; cor: string } {
  if (l.tipo === 'entrada') return { icone: 'dinheiro', cor: '#15803D' };
  const g = estado.grupos.find((x) => x.id === l.grupoId);
  const c = estado.categorias.find((x) => x.id === l.categoriaId);
  return { icone: c?.icone && c.icone !== 'etiqueta' ? c.icone : g?.icone ?? 'etiqueta', cor: g?.cor ?? '#475569' };
}

/** No celular, a data de vencimento toma o lugar do tipo da conta para caber em uma linha. */
function Detalhe({ l }: { l: Lancamento }) {
  const vence = !l.paga && l.vencimento ? `${l.vencimento < hoje() ? 'venceu' : 'vence'} ${dataCurta(l.vencimento)}` : null;
  const outros = [l.parcial && 'só compras detalhadas', !l.soma && l.cartao && `na fatura ${l.cartao.nome}`].filter(Boolean);
  return (
    <span className="block text-sm text-suave">
      <span className={vence ? 'max-sm:hidden' : ''}>{formaTexto(l)}</span>
      {vence && <><span className="max-sm:hidden"> · </span><span className="inline-block max-sm:first-letter:uppercase">{vence}</span></>}
      {outros.map((t) => ` · ${t}`)}
      {l.paga && <> · <span className="text-positivo">{situacaoTexto(l)}</span></>}
    </span>
  );
}

/** Linha de lançamento, com o lápis (nome e valor) e o botão de pagar à mão. */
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
          <span className="block font-medium break-words">{l.nome}</span>
          <Detalhe l={l} />
        </span>
        <Valor c={l.valor} className={`font-semibold ${l.tipo === 'entrada' && !semValor ? 'text-positivo' : ''}`} />
      </button>
      <BotaoIcone rotulo={`${semValor ? 'Informar' : 'Mudar nome ou'} valor de ${l.nome}`} className={`-ml-1.5 ${semValor ? 'text-pendente' : 'text-suave'}`} onClick={() => setCorrigindo(true)}><Pencil size={18} /></BotaoIcone>
      {(!semValor || l.paga) && (
        <BotaoIcone rotulo={l.paga ? `Desmarcar ${l.nome} como ${feito}` : `Marcar ${l.nome} como ${feito}`} aria-pressed={l.paga} disabled={ocupado}
          onClick={() => void executar(l.paga ? `${l.nome} voltou para pendente` : `${l.nome} ${feito}`, marcarPago(estado, l, !l.paga))}>
          <span className={`grid size-7 place-items-center rounded-full border-2 ${l.paga ? 'border-positivo bg-positivo text-white' : 'border-slate-400 text-transparent'}`}><Check size={16} strokeWidth={3} /></span>
        </BotaoIcone>
      )}
      {corrigindo && <FolhaLancamento l={l} corrigir aoFechar={() => setCorrigindo(false)} />}
    </li>
  );
}

export function FolhaLancamento({ l, aoFechar, corrigir = false }: { l: Lancamento; aoFechar: () => void; corrigir?: boolean }) {
  const { estado, espaco, executar, ocupado, setMes } = useApp();
  const semValor = l.valor === null || !!l.parcial;
  const [modo, setModo] = useState<'ver' | 'valor' | 'alcance' | 'dados' | 'duplicar' | 'excluir'>(semValor || corrigir ? 'valor' : 'ver');
  const [valor, setValor] = useState<Centavos | null>(semValor ? null : Math.abs(l.valor!));
  const [erro, setErro] = useState(false);
  const m = l.movimentacao;
  const [nome, setNome] = useState(l.nome);
  const [categoria, setCategoria] = useState(l.categoriaId ?? '');
  const [mes, setMesForm] = useState(l.competencia);
  const [vencimento, setVencimento] = useState(m?.vencimento ?? '');
  const editavel = l.origem === 'movimentacao' && !l.recorrencia;

  const fazer = async (texto: string, itens: Parameters<typeof executar>[1]) => { if (await executar(texto, itens)) aoFechar(); };
  const nomeNovo = nome.trim();
  const mudouNome = nomeNovo !== l.nome;
  const mudouValor = valor !== null && (semValor || valor !== Math.abs(l.valor!));
  const corrigirConta = (alcance: 'mes' | 'proximos') => fazer(mudouValor ? `${nomeNovo}: ${formatar(valor)}` : `${nomeNovo}: nome alterado`,
    corrigirLancamento(estado, l, { nome: mudouNome ? nomeNovo : undefined, valor: mudouValor ? valor : undefined }, alcance));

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
        <p className="mb-4 text-suave">{nomeNovo} passa para <strong className="text-tinta">{formatar(valor!)}</strong>.</p>
        <div className="space-y-3">
          <Botao className="w-full" disabled={ocupado} onClick={() => void corrigirConta('mes')}>Somente {mesPorExtenso(l.competencia).toLowerCase()}</Botao>
          <Botao variante="leve" className="w-full" disabled={ocupado} onClick={() => void corrigirConta('proximos')}>Este mês e os próximos</Botao>
        </div>
        {mudouNome && <p className="mt-4 text-sm text-suave">O nome novo vale para todos os meses.</p>}
      </Folha>
    );
  }
  if (modo === 'valor') {
    const salvar = () => {
      if (!nomeNovo || (valor === null && !(semValor && mudouNome))) setErro(true);
      else if (mudouValor && l.recorrencia) setModo('alcance');
      else if (mudouNome || mudouValor) void corrigirConta('mes');
      else aoFechar();
    };
    return (
      <Folha titulo={l.nome} aoFechar={semValor || corrigir ? aoFechar : () => { setNome(l.nome); setValor(Math.abs(l.valor!)); setModo('ver'); }} rodape={<>
        {semValor && l.recorrencia && <Botao variante="leve" disabled={ocupado} onClick={() => void fazer(`${l.nome} retirada deste mês`, excluirLancamento(estado, l))}>Não tem este mês</Botao>}
        <Botao disabled={ocupado} onClick={salvar}>Salvar</Botao></>}>
        <div className="space-y-4">
          <CampoValor rotulo={`Valor em ${mesPorExtenso(l.competencia).toLowerCase()}`} valor={valor} aoMudar={setValor} destaque foco erro={erro && valor === null ? 'Informe o valor.' : null}
            dica={l.parcial ? `As compras detalhadas já somam ${formatar(l.valor!)}. Informe o total da fatura.` : undefined} />
          <Campo rotulo="Nome" erro={erro && !nomeNovo ? 'Escreva um nome.' : null}
            dica={!mudouNome || editavel ? undefined : l.origem === 'parcela' ? 'O nome muda em todas as parcelas.' : 'O nome muda em todos os meses.'}>
            <input className="campo" maxLength={l.origem === 'fatura' ? 60 : 80} value={nome} onChange={(e) => setNome(e.target.value)} />
          </Campo>
        </div>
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
        <button type="button" className={acao} onClick={() => setModo('valor')}><Pencil size={19} className="text-marca" />Mudar nome ou valor</button>
        {editavel && <button type="button" className={acao} onClick={() => setModo('dados')}><Pencil size={19} className="text-marca" />Editar nome, categoria ou mês</button>}
        {l.compra && <button type="button" className={acao} onClick={() => { aoFechar(); irPara(`/parcelas/${l.compra!.id}`); }}><ChevronRight size={19} className="text-marca" />Ver todas as parcelas</button>}
        {l.cartao && l.origem === 'fatura' && <button type="button" className={acao} onClick={() => { aoFechar(); irPara('/cartoes'); }}><ChevronRight size={19} className="text-marca" />Ver compras da fatura</button>}
        {l.origem !== 'fatura' && l.origem !== 'parcela' && <button type="button" className={acao} onClick={() => setModo('duplicar')}><Copy size={19} className="text-marca" />Duplicar</button>}
        {(l.origem !== 'fatura' || l.fatura) && <button type="button" className={`${acao} text-negativo`} onClick={() => setModo('excluir')}><Trash2 size={19} />Excluir</button>}
      </div>
    </Folha>
  );
}
