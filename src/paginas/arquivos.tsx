// Importar planilha, exportar relatórios e backup.
import { useState } from 'react';
import { formatar } from '../nucleo/dinheiro';
import { criarBackup, csvLancamentos, relatorioAnual, relatorioMensal, validarBackup, type Backup } from '../nucleo/exportacao';
import { interpretar, lerCsv, lerXlsx, montarImportacao, montarPrevia, opcoesDeMes, rotuloPeriodo, saldosDepois, type Aba, type Escolha1, type Leitura, type Previsto } from '../nucleo/importacao';
import { anoDe, dataCompleta, hoje, mesAtual, mesPorExtenso, sequencia, somarMeses } from '../nucleo/meses';
import { atualizar, inserir, restaurar } from '../nucleo/operacoes';
import type { Importacao, Mes } from '../nucleo/tipos';
import { Botao, Caixa, Campo, Confirmar, Opcoes, Pagina, Painel, Secao, Vazio } from '../ui/componentes';
import { irPara, useApp } from '../ui/contexto';

function baixar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: `${tipo};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function Backups() {
  const { estado, espaco, mes, executar, avisar } = useApp();
  const [lido, setLido] = useState<Backup | null>(null);
  const ano = anoDe(mes);
  const ultimo = estado.preferencias.find((p) => p.nome === 'ultimo_backup');
  const fazer = async () => {
    baixar(`minhas-contas-${hoje()}.json`, JSON.stringify(criarBackup(estado)), 'application/json');
    const valor = new Date().toISOString();
    await executar('Backup salvo no aparelho', [ultimo ? atualizar('preferencias', ultimo, { valor }) : inserir('preferencias', { nome: 'ultimo_backup', valor })]);
  };
  const ler = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 20_000_000) throw new Error('O arquivo é grande demais.');
      setLido(validarBackup(await f.text()));
    } catch (e) { avisar((e as Error).message, true); }
  };
  return (
    <Pagina titulo="Backup e relatórios" voltar="/mais"><div className="grid grid-cols-1 gap-7 lg:grid-cols-2">
      <Secao titulo="Backup"><Painel className="p-5">
        <p>O backup é uma cópia de tudo, guardada no seu aparelho.</p><p className="mt-1 text-suave">{ultimo ? `Último: ${dataCompleta(ultimo.valor)}` : 'Nenhum backup feito ainda.'}</p>
        <Botao className="mt-4 w-full" onClick={() => void fazer()}>Fazer backup agora</Botao>
        <label className="mt-3 flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-marca-clara font-semibold text-marca-forte has-focus-visible:outline-3 has-focus-visible:outline-blue-300">Restaurar um backup<input type="file" accept=".json,application/json" className="sr-only" aria-label="Restaurar um backup" onChange={(e) => { void ler(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </Painel></Secao>
      <Secao titulo="Relatórios"><Painel className="space-y-3 p-5">
        <Botao variante="leve" className="w-full" onClick={() => baixar(`contas-${mes}.html`, relatorioMensal(estado, espaco.id, mes), 'text/html')}>Relatório de {mesPorExtenso(mes).toLowerCase()}</Botao>
        <Botao variante="leve" className="w-full" onClick={() => baixar(`contas-${ano}.html`, relatorioAnual(estado, espaco.id, ano), 'text/html')}>Relatório do ano de {ano}</Botao>
        <Botao variante="leve" className="w-full" onClick={() => baixar(`despesas-${mes}.csv`, csvLancamentos(estado, espaco.id, [mes]), 'text/csv')}>Planilha (CSV) do mês</Botao>
        <Botao variante="leve" className="w-full" onClick={() => baixar(`despesas-${ano}.csv`, csvLancamentos(estado, espaco.id, sequencia(`${ano}-01`, 12)), 'text/csv')}>Planilha (CSV) do ano</Botao>
        <p className="text-sm text-suave">Os relatórios abrem no navegador e podem ser impressos.</p>
      </Painel></Secao>
    </div>
      {lido && <Confirmar titulo="Restaurar este backup?" acao="Substituir tudo" aoFechar={() => setLido(null)}
        texto={<><p>Backup de {dataCompleta(lido.criado_em)}, com {lido.dados.movimentacoes.length} lançamentos e {lido.dados.compras.length} compras parceladas.</p><p className="mt-2">Ele substitui <strong className="text-tinta">tudo</strong> o que está no sistema agora. Dá para desfazer logo depois.</p></>}
        aoConfirmar={async () => { if (await executar('Backup restaurado', restaurar(estado, lido.dados))) setLido(null); }} />}
    </Pagina>
  );
}

export function Importar() {
  const { estado, espaco, executar, desfazerOperacao, avisar, ocupado } = useApp();
  const [arquivo, setArquivo] = useState('');
  const [abas, setAbas] = useState<Aba[]>([]);
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [meses, setMeses] = useState<Map<number, Mes | null | undefined>>(new Map());
  const [umReal, setUmReal] = useState<Escolha1 | ''>('');
  const [pagoAte, setPagoAte] = useState<Mes | ''>(somarMeses(mesAtual(), -1));
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [desfazer, setDesfazer] = useState<Importacao | null>(null);

  const escolherAba = (a: Aba) => {
    const l = interpretar(a, anoDe(mesAtual()));
    if (!l) { avisar(`A aba ${a.nome} não tem o formato de contas por mês.`, true); return; }
    setLeitura(l); setFora(new Set()); setUmReal('');
    setMeses(new Map(l.colunas.map((c) => [c.indice, c.mes ?? undefined])));
  };
  const ler = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 10_000_000) throw new Error('O arquivo é grande demais.');
      const lidas = /\.csv$/i.test(f.name) ? lerCsv(await f.text(), f.name) : lerXlsx(new Uint8Array(await f.arrayBuffer()));
      const uteis = lidas.filter((a) => interpretar(a, anoDe(mesAtual())));
      if (!uteis.length) throw new Error('Não encontrei contas por mês neste arquivo.');
      setArquivo(f.name); setAbas(uteis); setLeitura(null);
      if (uteis.length === 1) escolherAba(uteis[0]);
    } catch (e) { avisar((e as Error).message, true); }
  };

  const temUm = leitura?.linhas.some((l) => [...l.valores.values()].includes(100)) ?? false;
  const mesesOk = [...meses.values()].every((m) => m !== undefined);
  const usados = [...meses.values()].filter(Boolean) as Mes[];
  const repetidos = new Set(usados).size !== usados.length;
  const pronto = !!leitura && mesesOk && !repetidos && usados.length > 0 && (!temUm || umReal !== '');
  const escolhas = { meses: meses as Map<number, Mes | null>, umReal: (umReal || 'valor') as Escolha1, pagoAte: pagoAte || null };
  const previa = pronto ? montarPrevia(estado, espaco.id, leitura, escolhas) : null;
  const escolhidos = previa?.previstos.filter((p) => !p.duplicado && !fora.has(p.id)) ?? [];
  const depois = previa && escolhidos.length ? saldosDepois(estado, espaco.id, montarImportacao(estado, espaco.id, escolhidos, escolhas, arquivo).itens, previa.totais.map((t) => t.mes)) : [];

  const importar = async () => {
    const { operacaoId, itens } = montarImportacao(estado, espaco.id, escolhidos, escolhas, `${arquivo}, aba ${leitura!.aba}`);
    if (await executar(`${escolhidos.length} lançamentos importados`, itens, operacaoId)) { setLeitura(null); setAbas([]); }
  };
  const grupos = previa ? [...new Set(previa.previstos.map((p) => p.grupo))] : [];
  const linha = (p: Previsto) => (
    <li key={p.id} className="px-4 py-1"><Caixa marcado={!p.duplicado && !fora.has(p.id)} aoMudar={(m) => { if (p.duplicado) return; const n = new Set(fora); if (m) n.delete(p.id); else n.add(p.id); setFora(n); }}>
      <span className={p.duplicado ? 'text-suave' : ''}><span className="font-medium">{p.nome}</span>, {rotuloPeriodo(p)}, {p.valores.length > 1 && `${p.valores.length}x de `}{p.valores[0] === null ? 'valor não informado' : formatar(p.valores[0])}
        {p.duplicado && <span className="block text-sm">Já existe no sistema. Não será importado.</span>}{p.aviso && <span className="block text-sm text-pendente">{p.aviso}</span>}</span></Caixa></li>
  );

  return (
    <Pagina titulo="Importar planilha" voltar="/mais"><div className="space-y-7">
      <Painel className="p-5"><p>Escolha um arquivo XLSX ou CSV no formato da planilha da família: uma conta por linha e um mês por coluna. A planilha original não é alterada.</p>
        <label className="mt-4 flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-marca font-semibold text-white has-focus-visible:outline-3 has-focus-visible:outline-blue-300">Escolher arquivo<input type="file" accept=".xlsx,.csv" className="sr-only" aria-label="Escolher arquivo" onChange={(e) => { void ler(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {arquivo && abas.length > 0 && <p className="mt-2 text-sm break-words text-suave">{arquivo}</p>}</Painel>
      {abas.length > 1 && <Secao titulo="Qual aba importar?"><div className="flex flex-wrap gap-2">{abas.map((a) => <Botao key={a.nome} variante={leitura?.aba === a.nome ? 'forte' : 'leve'} onClick={() => escolherAba(a)}>{a.nome}</Botao>)}</div></Secao>}
      {leitura && <>
        <Secao titulo="Confirme os meses"><Painel><ul className="divide-y divide-linha">{leitura.colunas.map((c) => (
          <li key={c.indice} className="px-4 py-3"><Campo rotulo={`Coluna “${c.rotulo}”`} dica={c.motivo && <span className="text-pendente">{c.motivo}</span>}>
            <select className="campo" value={meses.get(c.indice) === undefined ? '' : meses.get(c.indice) ?? 'fora'} onChange={(e) => setMeses(new Map(meses).set(c.indice, e.target.value === 'fora' ? null : e.target.value))}><option value="" disabled>Escolha o mês</option><option value="fora">Não importar esta coluna</option>{opcoesDeMes(c.mes ? anoDe(c.mes) : anoDe(leitura.colunas.find((x) => x.mes)?.mes ?? mesAtual())).map((m) => <option key={m} value={m}>{mesPorExtenso(m)}</option>)}</select></Campo></li>
        ))}</ul></Painel>{repetidos && <p role="alert" className="mt-2 text-negativo">Duas colunas estão com o mesmo mês.</p>}</Secao>
        {temUm && <Opcoes rotulo="Os valores de R$ 1,00 significam" valor={umReal as Escolha1} aoMudar={setUmReal} opcoes={[['nao_informado', 'Falta informar'], ['valor', 'R$ 1,00 mesmo'], ['ignorar', 'Ignorar']]} />}
        <Campo rotulo="Marcar como pago até"><select className="campo" value={pagoAte} onChange={(e) => setPagoAte(e.target.value)}><option value="">Nada foi pago</option>{sequencia(somarMeses(mesAtual(), -12), 14).map((m) => <option key={m} value={m}>{mesPorExtenso(m)}</option>)}</select></Campo>
      </>}
      {leitura && !pronto && <Vazio>Confirme {!mesesOk ? 'os meses' : repetidos ? 'os meses repetidos' : 'o significado dos valores de R$ 1,00'} para ver a prévia.</Vazio>}
      {previa && <>
        {previa.divergencias.length > 0 && <Secao titulo="Contas que não fecham na planilha"><Painel><ul className="divide-y divide-linha" data-testid="divergencias">{previa.divergencias.map((d) => <li key={d.mes + d.qual} className="px-4 py-3"><strong className="font-semibold">{d.qual} de {mesPorExtenso(d.mes).toLowerCase()}</strong><span className="block text-[0.9375rem]">A planilha mostra {formatar(d.planilha)}. A soma certa é {formatar(d.recalculado)}.</span></li>)}</ul></Painel></Secao>}
        <Secao titulo={`Prévia: ${escolhidos.length} de ${previa.previstos.length}`}><p className="-mt-1 mb-3 text-sm text-suave">{leitura!.zerados} células com zero foram deixadas de fora. Os subtotais não são importados.</p>
          <div className="space-y-3">{grupos.map((g) => { const l = previa.previstos.filter((p) => p.grupo === g); return <Painel key={g}><details><summary className="flex min-h-14 items-center justify-between px-4 font-semibold"><span>{g}</span><span className="text-sm font-normal text-suave">{l.length} lançamentos</span></summary><ul className="divide-y divide-linha border-t border-linha">{l.map(linha)}</ul></details></Painel>; })}</div></Secao>
        {depois.length > 0 && <Secao titulo="Como fica cada mês"><Painel><ul className="divide-y divide-linha">{depois.map((m) => <li key={m.mes} className="flex flex-wrap justify-between gap-x-3 px-4 py-2.5"><span>{mesPorExtenso(m.mes)}</span><span>saldo <strong className={`num ${m.saldoPrevisto < 0 ? 'text-negativo' : ''}`}>{formatar(m.saldoPrevisto)}</strong></span></li>)}</ul></Painel></Secao>}
        <Botao className="w-full" disabled={ocupado || escolhidos.length === 0} onClick={() => void importar()}>Importar {escolhidos.length} lançamentos</Botao>
      </>}
      {estado.importacoes.length > 0 && <Secao titulo="Importações feitas"><Painel><ul className="divide-y divide-linha">{[...estado.importacoes].sort((a, b) => b.criado_em.localeCompare(a.criado_em)).map((i) => <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3"><span className="min-w-0"><span className="block font-medium break-words">{i.arquivo}</span><span className="text-sm text-suave">{dataCompleta(i.criado_em)}, {i.qtd_lancamentos} lançamentos</span></span><Botao variante="texto" onClick={() => setDesfazer(i)}>Desfazer</Botao></li>)}</ul></Painel></Secao>}
      {estado.movimentacoes.length > 0 && !leitura && <Botao variante="texto" className="w-full" onClick={() => irPara('/backup')}>Fazer um backup antes</Botao>}
    </div>
      {desfazer && <Confirmar titulo="Desfazer esta importação?" acao="Desfazer" aoFechar={() => setDesfazer(null)} texto={`Os ${desfazer.qtd_lancamentos} lançamentos importados serão retirados. Se algum já foi alterado depois, nada muda.`} aoConfirmar={async () => { await desfazerOperacao(desfazer.operacao_id); setDesfazer(null); }} />}
    </Pagina>
  );
}
