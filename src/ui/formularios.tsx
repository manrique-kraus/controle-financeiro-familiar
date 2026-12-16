import { useState } from 'react';
import { buscarSemelhante, normalizar, type Lancamento } from '../nucleo/calculos';
import { dividir, formatar, somar } from '../nucleo/dinheiro';
import { hoje, mesCurtoAno, mesPorExtenso, sequencia, somarMeses } from '../nucleo/meses';
import { alterarValor, criarCompra, criarMovimentacao, criarRecorrencia, inserir, salvarFatura } from '../nucleo/operacoes';
import type { Centavos, Mes } from '../nucleo/tipos';
import { Botao, Caixa, Campo, CampoMes, CampoValor, Contador, Folha, Opcoes, SeletorCategoria } from './componentes';
import { useApp } from './contexto';

const QUANTIDADES = [2, 3, 4, 5, 6, 8, 10, 12, 18, 24];
type Forma = 'avista' | 'parcelado' | 'recorrente';
export interface InicioDespesa { forma?: Forma; nome?: string; total?: Centavos; quantidade?: number; mes?: Mes; cartaoId?: string }

export function EscolhaParcelas({ quantidade, aoMudar }: { quantidade: number; aoMudar: (n: number) => void }) {
  const [outra, setOutra] = useState(!QUANTIDADES.includes(quantidade));
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Em quantas vezes?</legend>
      <div className="grid grid-cols-5 gap-2">
        {QUANTIDADES.map((n) => <Botao key={n} variante={!outra && n === quantidade ? 'forte' : 'leve'} aria-pressed={!outra && n === quantidade} className="px-0!" onClick={() => { setOutra(false); aoMudar(n); }}>{n}x</Botao>)}
      </div>
      <Botao variante={outra ? 'forte' : 'leve'} aria-pressed={outra} className="mt-2 w-full" onClick={() => setOutra(true)}>Outra quantidade</Botao>
      {outra && <div className="mt-3"><Contador rotulo="Quantidade de parcelas" valor={quantidade} aoMudar={aoMudar} min={1} max={480} /></div>}
    </fieldset>
  );
}

export function PreviaParcelas({ valores, primeira, inicio = 0 }: { valores: Centavos[]; primeira: Mes; inicio?: number }) {
  const restantes = valores.slice(inicio);
  const meses = sequencia(primeira, restantes.length);
  const iguais = valores.every((v) => v === valores[0]);
  return (
    <div className="rounded-xl border border-linha p-4" data-testid="previa">
      <p className="text-lg font-semibold">{valores.length} parcelas de <span className="num">{formatar(valores[valores.length - 1])}</span></p>
      {!iguais && <p className="text-sm text-suave">As primeiras são de {formatar(valores[0])} para fechar o valor exato.</p>}
      <dl className="mt-2 space-y-1 text-[0.9375rem]">
        <div className="flex justify-between gap-3"><dt>Valor total</dt><dd className="num font-medium">{formatar(somar(valores))}</dd></div>
        <div className="flex justify-between gap-3"><dt>{inicio ? 'Próxima parcela' : 'Primeira parcela'}</dt><dd className="font-medium">{mesPorExtenso(meses[0])}</dd></div>
        <div className="flex justify-between gap-3"><dt>Última parcela</dt><dd className="font-medium">{mesPorExtenso(meses[meses.length - 1])}</dd></div>
      </dl>
      <details className="mt-2">
        <summary className="flex min-h-11 items-center font-medium text-marca-forte">Ver todos os meses</summary>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">{meses.map((m, i) => <li key={m} className="flex justify-between"><span>{mesCurtoAno(m)}</span><span className="num">{formatar(restantes[i])}</span></li>)}</ul>
      </details>
    </div>
  );
}

export function FormDespesa({ inicio = {}, aoFechar }: { inicio?: InicioDespesa; aoFechar: () => void }) {
  const { estado, espaco, mes: mesTela, executar, ocupado } = useApp();
  const [nome, setNome] = useState(inicio.nome ?? '');
  const [valor, setValor] = useState<Centavos | null>(inicio.total ?? null);
  const [categoria, setCategoria] = useState('');
  const [mes, setMes] = useState<Mes>(inicio.mes ?? mesTela);
  const [forma, setForma] = useState<Forma>(inicio.forma ?? 'avista');
  const [modo, setModo] = useState<'total' | 'parcela'>('total');
  const [quantidade, setQuantidade] = useState(inicio.quantidade ?? 2);
  const [andamento, setAndamento] = useState(false);
  const [proxima, setProxima] = useState(2);
  const [cartao, setCartao] = useState(inicio.cartaoId ?? '');
  const [vencimento, setVencimento] = useState('');
  const [dia, setDia] = useState('');
  const [variavel, setVariavel] = useState<'fixo' | 'variavel'>('fixo');
  const [temFim, setTemFim] = useState(false);
  const [fim, setFim] = useState<Mes>(somarMeses(mesTela, 11));
  const [paga, setPaga] = useState(false);
  const [estorno, setEstorno] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [repetida, setRepetida] = useState<Lancamento | null>(null);
  const cartoes = estado.cartoes.filter((c) => c.espaco_id === espaco.id && !c.arquivado);

  const valores = forma === 'parcelado' && valor ? (modo === 'total' ? dividir(valor, quantidade) : Array<number>(quantidade).fill(valor)) : null;
  const anteriores = andamento ? Math.min(proxima, quantidade) - 1 : 0;

  // Aproveita a categoria de uma conta com o mesmo nome.
  const sugerir = (n: string) => {
    if (categoria || !n.trim()) return;
    const alvo = normalizar(n);
    const daCasa = new Set(estado.grupos.filter((g) => g.espaco_id === espaco.id).map((g) => g.id));
    const igual = [...estado.recorrencias, ...estado.compras, ...estado.movimentacoes].find((x) => x.espaco_id === espaco.id && x.categoria_id && normalizar(x.nome) === alvo)?.categoria_id
      ?? estado.categorias.find((c) => daCasa.has(c.grupo_id) && !c.arquivada && normalizar(c.nome) === alvo)?.id;
    if (igual) setCategoria(igual);
  };

  const salvar = async (separada = false) => {
    const e: Record<string, string> = {};
    if (!nome.trim()) e.nome = 'Escreva um nome, por exemplo: Luz.';
    if (!valor) e.valor = 'Informe o valor.';
    if (!categoria) e.categoria = 'Escolha uma categoria.';
    if (temFim && forma === 'recorrente' && fim < mes) e.fim = 'O fim precisa ser depois do início.';
    if (modo === 'total' && forma === 'parcelado' && valor && valor < quantidade) e.valor = 'Valor pequeno demais para tantas parcelas.';
    setErros(e);
    if (Object.keys(e).length || !valor) return;
    if (!separada) {
      const igual = buscarSemelhante(estado, espaco.id, mes, nome);
      if (igual) { setRepetida(igual); return; }
    }
    const itens = forma === 'avista'
      ? criarMovimentacao({ espacoId: espaco.id, tipo: 'despesa', nome, valor, categoriaId: categoria, mes, vencimento: vencimento || null, paga, estorno, cartaoId: cartao || null })
      : forma === 'parcelado'
        ? criarCompra({ espacoId: espaco.id, nome, categoriaId: categoria, cartaoId: cartao || null, valores: valores!, mesProxima: mes, anteriores })
        : criarRecorrencia({ espacoId: espaco.id, tipo: 'despesa', nome, categoriaId: categoria, valor, variavel: variavel === 'variavel', dia: dia ? Number(dia) : null, inicio: mes, fim: temFim ? fim : null });
    const texto = forma === 'parcelado' ? `${nome.trim()}: ${quantidade - anteriores} parcelas lançadas` : `${nome.trim()} adicionada`;
    if (await executar(texto, itens)) aoFechar();
  };

  if (repetida) {
    return (
      <Folha titulo={`${repetida.nome} já existe em ${mesPorExtenso(mes).toLowerCase()}`} aoFechar={() => setRepetida(null)}>
        <p className="mb-4 text-suave">O valor atual é <strong className="text-tinta">{repetida.valor === null ? 'não informado' : formatar(repetida.valor)}</strong>. O que você quer fazer?</p>
        <div className="space-y-3">
          {forma === 'avista' && repetida.valor !== null && repetida.valor < 0 ? null : forma === 'avista' && (
            <Botao className="w-full" disabled={ocupado} onClick={async () => { if (await executar(`${repetida.nome} atualizada`, alterarValor(estado, repetida, valor!))) aoFechar(); }}>Trocar para {formatar(valor!)}</Botao>
          )}
          <Botao variante="leve" className="w-full" disabled={ocupado} onClick={() => void salvar(true)}>Adicionar como outra despesa</Botao>
        </div>
      </Folha>
    );
  }

  return (
    <Folha titulo="Nova despesa" aoFechar={aoFechar} rodape={<Botao disabled={ocupado} onClick={() => void salvar()}>{ocupado ? 'Salvando…' : 'Salvar despesa'}</Botao>}>
      <div className="space-y-4">
        <Campo rotulo={forma === 'parcelado' ? 'Nome da compra' : 'Nome da despesa'} erro={erros.nome}>
          <input className="campo" value={nome} maxLength={80} autoComplete="off" autoCapitalize="sentences" placeholder={forma === 'parcelado' ? 'Ex.: Geladeira' : 'Ex.: Luz'} onChange={(e) => setNome(e.target.value)} onBlur={() => sugerir(nome)} />
        </Campo>
        <Opcoes rotulo="Tipo de pagamento" valor={forma} aoMudar={setForma} opcoes={[['avista', 'À vista'], ['parcelado', 'Parcelado'], ['recorrente', 'Todo mês']]} />
        {forma === 'parcelado' && <Opcoes rotulo="O valor que vou informar é" valor={modo} aoMudar={setModo} opcoes={[['total', 'Total da compra'], ['parcela', 'De cada parcela']]} />}
        <CampoValor rotulo={forma === 'parcelado' ? (modo === 'total' ? 'Valor total' : 'Valor da parcela') : forma === 'recorrente' ? 'Valor por mês' : 'Valor'} valor={valor} aoMudar={setValor} erro={erros.valor} destaque />
        <SeletorCategoria estado={estado} espacoId={espaco.id} valor={categoria} aoMudar={setCategoria} erro={erros.categoria} />
        {forma === 'parcelado' && <>
          <EscolhaParcelas quantidade={quantidade} aoMudar={setQuantidade} />
          {quantidade > 1 && <Caixa marcado={andamento} aoMudar={setAndamento}>Já paguei algumas parcelas</Caixa>}
          {andamento && quantidade > 1 && <Contador rotulo="Próxima parcela a pagar" valor={Math.min(proxima, quantidade)} aoMudar={setProxima} min={2} max={quantidade} />}
        </>}
        <CampoMes rotulo={forma === 'parcelado' ? (andamento ? 'Mês da próxima parcela' : 'Mês da primeira parcela') : forma === 'recorrente' ? 'Começa em' : 'Mês'} valor={mes} aoMudar={setMes} />
        {forma === 'recorrente' && <>
          <Opcoes rotulo="O valor" valor={variavel} aoMudar={setVariavel} opcoes={[['fixo', 'É sempre igual'], ['variavel', 'Muda todo mês']]} />
          <Campo rotulo="Dia do vencimento (opcional)"><select className="campo" value={dia} onChange={(e) => setDia(e.target.value)}><option value="">Sem dia certo</option>{Array.from({ length: 31 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></Campo>
          <Caixa marcado={temFim} aoMudar={setTemFim}>Tem data para acabar</Caixa>
          {temFim && <CampoMes rotulo="Último mês" valor={fim} aoMudar={setFim} dica={erros.fim && <span role="alert" className="text-negativo">{erros.fim}</span>} />}
        </>}
        {forma === 'avista' && <Caixa marcado={paga} aoMudar={setPaga}>Já está paga</Caixa>}
        {forma !== 'recorrente' && (
          <details open={!!inicio.cartaoId}>
            <summary className="flex min-h-11 items-center font-medium text-marca-forte">Mais opções</summary>
            <div className="space-y-4 pt-1">
              {cartoes.length > 0 && (
                <Campo rotulo="Vem na fatura de um cartão?" dica={cartao ? 'Ela aparece dentro da fatura e não soma duas vezes.' : undefined}>
                  <select className="campo" value={cartao} onChange={(e) => setCartao(e.target.value)}><option value="">Não, pago separado</option>{cartoes.map((c) => <option key={c.id} value={c.id}>Sim, {c.nome}</option>)}</select>
                </Campo>
              )}
              {forma === 'avista' && <>
                <Campo rotulo="Vencimento"><input type="date" className="campo" value={vencimento} onChange={(e) => setVencimento(e.target.value)} /></Campo>
                <Caixa marcado={estorno} aoMudar={setEstorno}>É um estorno (dinheiro devolvido)</Caixa>
              </>}
            </div>
          </details>
        )}
        {valores && <PreviaParcelas valores={valores} primeira={mes} inicio={anteriores} />}
      </div>
    </Folha>
  );
}

export function FormEntrada({ aoFechar }: { aoFechar: () => void }) {
  const { estado, espaco, mes: mesTela, executar, ocupado } = useApp();
  const [nome, setNome] = useState('');
  const [valor, setValor] = useState<Centavos | null>(null);
  const [mes, setMes] = useState(mesTela);
  const [forma, setForma] = useState<'uma' | 'mensal'>('uma');
  const [recebida, setRecebida] = useState(false);
  const [erro, setErro] = useState(false);
  const [repetida, setRepetida] = useState<Lancamento | null>(null);
  const salvar = async (separada = false) => {
    setErro(true);
    if (!nome.trim() || !valor) return;
    const igual = buscarSemelhante(estado, espaco.id, mes, nome, 'entrada');
    if (igual && !separada) { setRepetida(igual); return; }
    const itens = forma === 'uma'
      ? criarMovimentacao({ espacoId: espaco.id, tipo: 'entrada', nome, valor, categoriaId: null, mes, paga: recebida })
      : criarRecorrencia({ espacoId: espaco.id, tipo: 'entrada', nome, categoriaId: null, valor, variavel: false, dia: null, inicio: mes, fim: null });
    if (await executar(`${nome.trim()} adicionada`, itens)) aoFechar();
  };
  if (repetida) {
    return (
      <Folha titulo={`${repetida.nome} já existe neste mês`} aoFechar={() => setRepetida(null)}>
        <div className="space-y-3">
          <Botao className="w-full" disabled={ocupado} onClick={async () => { if (await executar(`${repetida.nome} atualizada`, alterarValor(estado, repetida, valor!))) aoFechar(); }}>Trocar para {formatar(valor!)}</Botao>
          <Botao variante="leve" className="w-full" disabled={ocupado} onClick={() => void salvar(true)}>Adicionar como outra entrada</Botao>
        </div>
      </Folha>
    );
  }
  return (
    <Folha titulo="Nova entrada" aoFechar={aoFechar} rodape={<Botao disabled={ocupado} onClick={() => void salvar()}>{ocupado ? 'Salvando…' : 'Salvar entrada'}</Botao>}>
      <div className="space-y-4">
        <Campo rotulo="De onde vem o dinheiro?" erro={erro && !nome.trim() ? 'Escreva um nome, por exemplo: Salário.' : null}><input className="campo" value={nome} maxLength={80} autoComplete="off" placeholder="Ex.: Salário" onChange={(e) => setNome(e.target.value)} /></Campo>
        <CampoValor rotulo="Valor" valor={valor} aoMudar={setValor} erro={erro && !valor ? 'Informe o valor.' : null} destaque />
        <Opcoes rotulo="Quando entra?" valor={forma} aoMudar={setForma} opcoes={[['uma', 'Só neste mês'], ['mensal', 'Todo mês']]} />
        <CampoMes rotulo={forma === 'mensal' ? 'Começa em' : 'Mês'} valor={mes} aoMudar={setMes} />
        {forma === 'uma' && <Caixa marcado={recebida} aoMudar={setRecebida}>Já recebi</Caixa>}
      </div>
    </Folha>
  );
}

export function FormFatura({ cartaoId, mes: mesInicial, aoFechar }: { cartaoId?: string; mes?: Mes; aoFechar: () => void }) {
  const { estado, espaco, mes: mesTela, executar, ocupado } = useApp();
  const cartoes = estado.cartoes.filter((c) => c.espaco_id === espaco.id && !c.arquivado);
  const [cartao, setCartao] = useState(cartaoId ?? cartoes[0]?.id ?? '');
  const [mes, setMes] = useState(mesInicial ?? mesTela);
  const atual = estado.faturas.find((f) => f.cartao_id === cartao && f.competencia === mes)?.valor_centavos ?? null;
  const [valor, setValor] = useState<Centavos | null>(null);
  const [erro, setErro] = useState(false);
  const salvar = async () => {
    if (valor === null) { setErro(true); return; }
    if (await executar(`Fatura de ${mesPorExtenso(mes).toLowerCase()} salva`, salvarFatura(estado, cartao, mes, valor))) aoFechar();
  };
  return (
    <Folha titulo="Fatura do cartão" aoFechar={aoFechar} rodape={<Botao disabled={ocupado} onClick={() => void salvar()}>Salvar fatura</Botao>}>
      <div className="space-y-4">
        {cartoes.length > 1 && <Campo rotulo="Cartão"><select className="campo" value={cartao} onChange={(e) => setCartao(e.target.value)}>{cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>}
        <CampoValor rotulo="Valor total da fatura" valor={valor} aoMudar={setValor} erro={erro && valor === null ? 'Informe o valor.' : null} dica={atual !== null ? `Valor atual: ${formatar(atual)}` : 'Ainda não informado neste mês.'} destaque foco />
        <CampoMes rotulo="Mês" valor={mes} aoMudar={setMes} />
      </div>
    </Folha>
  );
}

export function FormReserva({ tipo: tipoInicial = 'deposito', saldo, aoFechar }: { tipo?: 'deposito' | 'retirada'; saldo: Centavos; aoFechar: () => void }) {
  const { espaco, executar, ocupado } = useApp();
  const [tipo, setTipo] = useState(tipoInicial);
  const [valor, setValor] = useState<Centavos | null>(null);
  const [data, setData] = useState(hoje());
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState('');
  const salvar = async () => {
    if (!valor) { setErro('Informe o valor.'); return; }
    if (tipo === 'retirada' && valor > saldo) { setErro(`A reserva tem ${formatar(saldo)}.`); return; }
    if (!data) return;
    const item = inserir('reserva_movimentos', { espaco_id: espaco.id, tipo, valor_centavos: valor, data, observacao: obs.trim() || null });
    if (await executar(tipo === 'deposito' ? 'Dinheiro guardado na reserva' : 'Retirada registrada', [item])) aoFechar();
  };
  return (
    <Folha titulo="Reserva" aoFechar={aoFechar} rodape={<Botao disabled={ocupado} onClick={() => void salvar()}>{tipo === 'deposito' ? 'Guardar' : 'Retirar'}</Botao>}>
      <div className="space-y-4">
        <Opcoes rotulo="O que aconteceu?" valor={tipo} aoMudar={setTipo} opcoes={[['deposito', 'Guardei'], ['retirada', 'Retirei']]} />
        <CampoValor rotulo="Valor" valor={valor} aoMudar={(v) => { setValor(v); setErro(''); }} erro={erro} destaque />
        <Campo rotulo="Data"><input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
        <Campo rotulo="Observação (opcional)"><input className="campo" maxLength={120} value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
        <p className="text-sm text-suave">Isto não conta como despesa do mês.</p>
      </div>
    </Folha>
  );
}
