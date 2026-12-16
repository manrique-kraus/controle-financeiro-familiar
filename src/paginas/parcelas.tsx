import { useState } from 'react';
import { projecao, resumoParcelamentos, simularCompra, situacaoCompra } from '../nucleo/calculos';
import { dividir, formatar } from '../nucleo/dinheiro';
import { hoje, mesAtual, mesPorExtenso, somarMeses } from '../nucleo/meses';
import { anteciparParcelas, atualizar, cancelarParcelasFuturas, excluirCompra, quitarCompra } from '../nucleo/operacoes';
import type { Centavos, Parcela } from '../nucleo/tipos';
import { Botao, Caixa, Campo, CampoMes, CampoValor, Confirmar, Dado, Folha, LinhaCompra, Pagina, Painel, Progresso, Secao, SeletorCategoria, SeletorMes, Valor, Vazio } from '../ui/componentes';
import { irPara, useApp } from '../ui/contexto';
import { EscolhaParcelas, FormDespesa } from '../ui/formularios';
import { GraficoMeses } from '../ui/grafico';

export function Parcelas({ aoAdicionar }: { aoAdicionar: () => void }) {
  const { estado, espaco, mes } = useApp();
  const r = resumoParcelamentos(estado, espaco.id, mes);
  const meses = projecao(estado, espaco.id, mes, 12);
  const fins = meses.filter((m) => m.terminam.length > 0);
  return (
    <Pagina titulo="Parcelas">
      <SeletorMes />
      <Painel className="mt-0! p-5">
        <p className="text-sm text-suave">Parcelas de {mesPorExtenso(mes).toLowerCase()}</p>
        <p className="text-4xl font-semibold tracking-tight"><Valor c={r.previstoMes} /></p>
        {r.percentual !== null && <p className="mt-1">São <strong>{r.percentual}%</strong> do que entra no mês</p>}
        <div className="mt-4"><Progresso feito={r.pagoMes} total={r.previstoMes} rotulo="Parcelas pagas neste mês" /></div>
        <p className="mt-1.5 text-sm text-suave">Já pago neste mês: <Valor c={r.pagoMes} /></p>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-linha pt-4 lg:grid-cols-4">
          <Dado rotulo="Falta pagar no total"><Valor c={r.totalRestante} /></Dado><Dado rotulo="Já pago no total"><Valor c={r.totalPago} /></Dado>
          <Dado rotulo="Compras ativas">{r.ativas.length}</Dado><Dado rotulo="Parcelas que faltam">{r.parcelasRestantes}</Dado>
        </dl>
      </Painel>
      <div className="grid gap-3 min-[420px]:grid-cols-2"><Botao onClick={aoAdicionar}>Nova compra parcelada</Botao><Botao variante="leve" onClick={() => irPara('/simular')}>Simular uma compra</Botao></div>

      <div className="grid gap-7 lg:grid-cols-2 lg:items-start">
        <Secao titulo="Compras em andamento">
          {r.ativas.length === 0 ? <Vazio>Nenhuma compra parcelada em andamento.</Vazio> : <Painel className="divide-y divide-linha overflow-hidden">{r.ativas.map((s) => <LinhaCompra key={s.compra.id} s={s} />)}</Painel>}
        </Secao>
        <div className="space-y-7">
          <Secao titulo="Próximos 12 meses"><Painel className="p-4"><GraficoMeses key={mes} titulo="Parcelas dos próximos 12 meses" meses={meses.map((m) => m.mes)} series={[{ nome: 'Parcelas', cor: '#2563EB', valores: meses.map((m) => m.parcelas) }]} /></Painel></Secao>
          <Secao titulo="Quando cada compra termina">
            {fins.length === 0 ? <Vazio>Nenhuma compra termina nos próximos 12 meses.</Vazio> : (
              <Painel><ol className="divide-y divide-linha">{fins.map((m) => (
                <li key={m.mes} className="px-4 py-3.5"><strong className="font-semibold">{mesPorExtenso(m.mes)}</strong>
                  <ul className="mt-1 space-y-1 text-[0.9375rem]">{m.terminam.map((s) => <li key={s.compra.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{s.compra.nome}</span><span className="whitespace-nowrap text-positivo">menos <Valor c={s.valorParcela} /></span></li>)}</ul></li>
              ))}</ol></Painel>
            )}
          </Secao>
        </div>
      </div>
      {r.finalizadas.length > 0 && <details><summary className="flex min-h-12 items-center text-lg font-semibold">Compras finalizadas ({r.finalizadas.length})</summary><Painel className="mt-2 divide-y divide-linha overflow-hidden">{r.finalizadas.map((s) => <LinhaCompra key={s.compra.id} s={s} />)}</Painel></details>}
    </Pagina>
  );
}

type Acao = null | 'editar' | 'valor' | 'antecipar' | 'quitar' | 'cancelar' | 'excluir' | Parcela;

export function DetalheCompra({ id }: { id: string }) {
  const { estado, espaco, executar, ocupado } = useApp();
  const compra = estado.compras.find((c) => c.id === id);
  const [acao, setAcao] = useState<Acao>(null);
  const [valor, setValor] = useState<Centavos | null>(null);
  const [alvo, setAlvo] = useState(mesAtual());
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [nome, setNome] = useState(compra?.nome ?? '');
  const [categoria, setCategoria] = useState(compra?.categoria_id ?? '');
  if (!compra) return <Pagina titulo="Compra" voltar="/parcelas"><Vazio>Esta compra não existe mais.</Vazio></Pagina>;
  const s = situacaoCompra(estado, compra);
  const pendentes = s.parcelas.filter((p) => p.situacao === 'pendente');
  const cartao = estado.cartoes.find((c) => c.id === compra.cartao_id);
  const fazer = async (texto: string, itens: Parameters<typeof executar>[1]) => { const ok = await executar(texto, itens); if (ok) { setAcao(null); setValor(null); } return ok; };
  const abrir = (a: Acao) => { setValor(null); setEscolhidas([]); setAlvo(mesAtual()); setAcao(a); };
  const situacao = (p: Parcela) => ({ paga: 'Paga', cancelada: 'Cancelada', pendente: 'Pendente' })[p.situacao];

  return (
    <Pagina titulo={compra.nome} voltar="/parcelas">
      <Painel className="p-5">
        <p className="text-sm text-suave">{s.ativa ? `Parcela ${s.proxima!.numero} de ${compra.qtd_parcelas}` : 'Compra finalizada'}{cartao && ` · na fatura ${cartao.nome}`}</p>
        <p className="text-3xl font-semibold"><Valor c={s.valorParcela} /></p>
        <div className="mt-4"><Progresso feito={s.pagas} total={compra.qtd_parcelas} rotulo="Parcelas pagas" /></div>
        <p className="mt-1.5 text-sm text-suave">{s.pagas} de {compra.qtd_parcelas} parcelas pagas</p>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-linha pt-4 lg:grid-cols-4">
          <Dado rotulo="Falta pagar"><Valor c={s.valorRestante} /></Dado><Dado rotulo="Parcelas que faltam">{s.restantes}</Dado>
          <Dado rotulo="Valor total"><Valor c={s.total} /></Dado><Dado rotulo="Última parcela">{s.ultimoMes ? mesPorExtenso(s.ultimoMes) : 'Não há'}</Dado>
        </dl>
        {compra.observacao && <p className="mt-4 rounded-lg bg-slate-100 px-3 py-2 text-sm">{compra.observacao}</p>}
      </Painel>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {s.ativa && <><Botao variante="leve" onClick={() => abrir('antecipar')}>Antecipar</Botao><Botao variante="leve" onClick={() => abrir('quitar')}>Quitar tudo</Botao><Botao variante="leve" onClick={() => abrir('valor')}>Mudar valores</Botao></>}
        <Botao variante="leve" onClick={() => abrir('editar')}>Editar</Botao>
        {s.ativa && <Botao variante="leve" onClick={() => abrir('cancelar')}>Cancelar futuras</Botao>}
        <Botao variante="perigo" onClick={() => abrir('excluir')}>Excluir</Botao>
      </div>
      <Secao titulo="Todas as parcelas">
        {compra.parcelas_anteriores > 0 && <p className="mb-3 text-sm text-suave">{compra.parcelas_anteriores === 1 ? 'A primeira parcela foi paga' : `As ${compra.parcelas_anteriores} primeiras foram pagas`} antes do cadastro: <Valor c={compra.valor_anterior_centavos} />.</p>}
        <Painel><ul className="divide-y divide-linha">{s.parcelas.map((p) => (
          <li key={p.id}><button type="button" className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50" onClick={() => abrir(p)}>
            <span className="num w-7 text-suave">{p.numero}</span><span className="min-w-0 flex-1">{mesPorExtenso(p.competencia)}</span>
            <span className="text-right"><Valor c={p.valor_centavos} className={`block font-semibold ${p.situacao === 'cancelada' ? 'line-through' : ''}`} /><span className={`text-sm ${p.situacao === 'paga' ? 'text-positivo' : p.situacao === 'pendente' ? 'text-pendente' : 'text-suave'}`}>{situacao(p)}</span></span>
          </button></li>
        ))}</ul></Painel>
      </Secao>

      {acao && typeof acao === 'object' && (
        <Folha titulo={`Parcela ${acao.numero} de ${compra.qtd_parcelas}`} aoFechar={() => setAcao(null)}>
          <div className="space-y-3">
            <p className="text-suave">{mesPorExtenso(acao.competencia)}, {formatar(acao.valor_centavos)}, {situacao(acao).toLowerCase()}</p>
            {acao.situacao !== 'paga' && <Botao className="w-full" disabled={ocupado} onClick={() => void fazer(`Parcela ${acao.numero} paga`, [atualizar('parcelas', acao, { situacao: 'paga', pago_em: hoje() })])}>Marcar como paga</Botao>}
            {acao.situacao !== 'pendente' && <Botao variante="leve" className="w-full" disabled={ocupado} onClick={() => void fazer(`Parcela ${acao.numero} pendente`, [atualizar('parcelas', acao, { situacao: 'pendente', pago_em: null })])}>Voltar para pendente</Botao>}
            <CampoValor rotulo="Mudar o valor desta parcela" valor={valor ?? acao.valor_centavos} aoMudar={setValor} />
            <Botao variante="leve" className="w-full" disabled={ocupado || valor === null} onClick={() => void fazer(`Parcela ${acao.numero} alterada`, [atualizar('parcelas', acao, { valor_centavos: valor! })])}>Salvar valor</Botao>
          </div>
        </Folha>
      )}
      {acao === 'valor' && (
        <Folha titulo="Mudar valores" aoFechar={() => setAcao(null)} rodape={<Botao disabled={ocupado || !valor} onClick={() => void fazer(`${compra.nome}: novo valor`, pendentes.map((p) => atualizar('parcelas', p, { valor_centavos: valor! })))}>Salvar</Botao>}>
          <CampoValor rotulo="Novo valor de cada parcela que falta" valor={valor} aoMudar={setValor} destaque foco dica={`Vale para ${pendentes.length === 1 ? '1 parcela' : `${pendentes.length} parcelas`}. As pagas não mudam.`} />
        </Folha>
      )}
      {acao === 'antecipar' && (
        <Folha titulo="Antecipar parcelas" aoFechar={() => setAcao(null)} rodape={<Botao disabled={ocupado || !escolhidas.length} onClick={() => void fazer(escolhidas.length === 1 ? '1 parcela antecipada' : `${escolhidas.length} parcelas antecipadas`, anteciparParcelas(pendentes.filter((p) => escolhidas.includes(p.id)), alvo, valor ? { valorPago: valor } : {}))}>Antecipar</Botao>}>
          <div className="space-y-4">
            <div><p className="text-sm font-medium">Quais parcelas?</p>{pendentes.map((p) => <Caixa key={p.id} marcado={escolhidas.includes(p.id)} aoMudar={(m) => setEscolhidas(m ? [...escolhidas, p.id] : escolhidas.filter((x) => x !== p.id))}>{p.numero}ª, {mesPorExtenso(p.competencia).toLowerCase()}, {formatar(p.valor_centavos)}</Caixa>)}</div>
            <CampoMes rotulo="Pagar em" valor={alvo} aoMudar={setAlvo} />
            <CampoValor rotulo="Valor total com desconto (opcional)" valor={valor} aoMudar={setValor} dica="Deixe vazio se não houve desconto." />
          </div>
        </Folha>
      )}
      {acao === 'quitar' && (
        <Folha titulo="Quitar a compra" aoFechar={() => setAcao(null)} rodape={<Botao disabled={ocupado} onClick={() => void fazer(`${compra.nome} quitada`, quitarCompra(estado, compra, alvo, valor ?? s.valorRestante))}>Registrar quitação</Botao>}>
          <div className="space-y-4">
            <CampoValor rotulo="Quanto foi pago para quitar?" valor={valor ?? s.valorRestante} aoMudar={setValor} destaque dica={`Faltavam ${formatar(s.valorRestante)} em ${s.restantes} parcelas.`} />
            <CampoMes rotulo="Mês do pagamento" valor={alvo} aoMudar={setAlvo} />
          </div>
        </Folha>
      )}
      {acao === 'editar' && (
        <Folha titulo="Editar compra" aoFechar={() => setAcao(null)} rodape={<Botao disabled={ocupado || !nome.trim()} onClick={() => void fazer(`${nome.trim()} alterada`, [atualizar('compras', compra, { nome: nome.trim(), categoria_id: categoria })])}>Salvar</Botao>}>
          <div className="space-y-4"><Campo rotulo="Nome da compra"><input className="campo" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo><SeletorCategoria estado={estado} espacoId={espaco.id} valor={categoria} aoMudar={setCategoria} /></div>
        </Folha>
      )}
      {acao === 'cancelar' && (() => {
        const futuras = cancelarParcelasFuturas(estado, compra, somarMeses(mesAtual(), 1));
        return <Confirmar titulo="Cancelar parcelas futuras?" acao="Cancelar parcelas" aoFechar={() => setAcao(null)} texto={futuras.length ? `As ${futuras.length} parcelas depois de ${mesPorExtenso(mesAtual()).toLowerCase()} deixam de contar. O que já foi pago continua registrado.` : 'Não há parcelas pendentes depois deste mês.'}
          aoConfirmar={() => void fazer(`${compra.nome}: parcelas futuras canceladas`, futuras)} />;
      })()}
      {acao === 'excluir' && <Confirmar titulo={`Excluir ${compra.nome}?`} acao="Excluir compra" aoFechar={() => setAcao(null)} texto={`A compra e suas ${s.parcelas.length} parcelas saem de todos os meses, inclusive dos que já passaram. Use para cadastros errados.`}
        aoConfirmar={async () => { if (await fazer(`${compra.nome} excluída`, excluirCompra(estado, compra))) irPara('/parcelas'); }} />}
    </Pagina>
  );
}

export function Simulador() {
  const { estado, espaco, ocultar } = useApp();
  const [valor, setValor] = useState<Centavos | null>(null);
  const [quantidade, setQuantidade] = useState(6);
  const [inicio, setInicio] = useState(somarMeses(mesAtual(), 1));
  const [cadastrar, setCadastrar] = useState(false);
  const [tudo, setTudo] = useState(false);
  const valores = valor && valor >= quantidade ? dividir(valor, quantidade) : null;
  const meses = valores ? simularCompra(estado, espaco.id, valores, inicio) : [];
  const negativos = meses.filter((m) => m.saldo < 0);
  const primeiro = meses[0];
  const semRenda = meses.some((m) => m.antes.entradas === 0);
  const incertos = meses.some((m) => m.antes.semValor.length > 0);
  const n = (c: number) => (ocultar ? 'R$ ••••' : formatar(c));
  return (
    <Pagina titulo="Simular compra" voltar="/parcelas">
      <p className="mt-0! text-suave">Veja como fica o mês antes de comprar. Nada é salvo.</p>
      <div className="grid gap-7 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <CampoValor rotulo="Valor da compra" valor={valor} aoMudar={setValor} destaque />
          <EscolhaParcelas quantidade={quantidade} aoMudar={setQuantidade} />
          <CampoMes rotulo="Primeira parcela" valor={inicio} aoMudar={setInicio} />
        </div>
        {!primeiro ? <Vazio>Informe o valor da compra para ver o resultado.</Vazio> : (
          <div className="space-y-6" data-testid="simulacao">
            <div className={`rounded-2xl p-5 ${negativos.length ? 'bg-red-50' : 'bg-green-50'}`} role="status">
              <p className={`text-lg font-semibold ${negativos.length ? 'text-negativo' : 'text-positivo'}`}>{negativos.length === 0 ? 'Cabe no orçamento' : negativos.length === 1 ? 'Vai faltar dinheiro em 1 mês' : `Vai faltar dinheiro em ${negativos.length} meses`}</p>
              <p className="mt-1">{quantidade} parcelas de <strong className="num">{n(valores![quantidade - 1])}</strong>, de {mesPorExtenso(inicio).toLowerCase()} a {mesPorExtenso(meses[meses.length - 1].mes).toLowerCase()}.</p>
              {negativos.length > 0 && <p className="mt-1 text-sm">{negativos.slice(0, 6).map((m) => mesPorExtenso(m.mes)).join(', ')}{negativos.length > 6 && ` e mais ${negativos.length - 6}`}.</p>}
              {semRenda && <p className="mt-2 text-sm">Alguns desses meses ainda não têm entrada cadastrada.</p>}
              {incertos && <p className="mt-2 text-sm">Há contas sem valor informado nesses meses. A sobra real pode ser menor.</p>}
            </div>
            <Secao titulo={`Em ${mesPorExtenso(inicio).toLowerCase()}`}>
              <Painel className="overflow-hidden"><table className="w-full text-[0.9375rem]">
                <thead><tr className="border-b border-linha text-sm text-suave"><th className="px-4 py-2.5 text-left font-medium"><span className="sr-only">Item</span></th><th className="px-2 text-right font-medium">Hoje</th><th className="px-4 text-right font-medium">Com a compra</th></tr></thead>
                <tbody className="*:border-b *:border-linha last:*:border-0">
                  <tr><th scope="row" className="px-4 py-3 text-left font-medium">Despesas</th><td className="px-2 text-right"><Valor c={primeiro.antes.despesas} /></td><td className="px-4 text-right font-semibold"><Valor c={primeiro.despesas} /></td></tr>
                  <tr><th scope="row" className="px-4 py-3 text-left font-medium">Saldo</th><td className="px-2 text-right"><Valor c={primeiro.antes.saldoPrevisto} /></td><td className={`px-4 text-right font-semibold ${primeiro.saldo < 0 ? 'text-negativo' : 'text-positivo'}`} data-testid="novo-saldo"><Valor c={primeiro.saldo} /></td></tr>
                  <tr><th scope="row" className="px-4 py-3 text-left font-medium">Parcelas</th><td className="px-2 text-right">{primeiro.antes.percentualParcelas === null ? 'sem renda' : `${primeiro.antes.percentualParcelas}% da renda`}</td><td className="px-4 text-right font-semibold">{primeiro.percentual === null ? 'sem renda' : `${primeiro.percentual}% da renda`}</td></tr>
                </tbody></table></Painel>
            </Secao>
            <Secao titulo="Saldo de cada mês">
              <Painel><ul className="divide-y divide-linha">{(tudo ? meses : meses.slice(0, 6)).map((m) => (
                <li key={m.mes} className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-3"><span>{mesPorExtenso(m.mes)}</span><span className="text-[0.9375rem] text-suave"><Valor c={m.antes.saldoPrevisto} /> passa a <Valor c={m.saldo} className={`font-semibold ${m.saldo < 0 ? 'text-negativo' : 'text-positivo'}`} /></span></li>
              ))}</ul>{meses.length > 6 && <button type="button" className="min-h-12 w-full border-t border-linha font-semibold text-marca-forte" onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Mostrar os ${meses.length} meses`}</button>}</Painel>
            </Secao>
            <Botao className="w-full" onClick={() => setCadastrar(true)}>Comprei, quero cadastrar</Botao>
          </div>
        )}
      </div>
      {cadastrar && <FormDespesa inicio={{ forma: 'parcelado', total: valor!, quantidade, mes: inicio }} aoFechar={() => setCadastrar(false)} />}
    </Pagina>
  );
}
