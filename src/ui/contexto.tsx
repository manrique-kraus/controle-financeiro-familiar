import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { mesAtual } from '../nucleo/meses';
import { novoId } from '../nucleo/operacoes';
import type { Espaco, Estado, Item, Mes } from '../nucleo/tipos';
import { chaveAtual, enderecoInterno } from './acesso';
import { aplicar, buscarEstado, desfazer, ErroApi } from './api';

const MENSAGENS: Record<string, string> = {
  rede: 'Sem conexão com a internet. Nada foi alterado. Tente de novo.',
  conflito: 'Esta informação mudou em outro aparelho. Já atualizei a tela: confira e tente de novo.',
  recusado: 'Não foi possível salvar. Confira os dados e tente de novo.',
  chave_invalida: 'Este link não vale mais.',
  muitas_tentativas: 'Muitas tentativas. Espere 15 minutos.',
};

interface Aviso { texto: string; erro: boolean; operacao?: string }
interface Valor {
  estado: Estado
  espaco: Espaco
  trocarEspaco: (id: string) => void
  mes: Mes
  setMes: (m: Mes) => void
  ocultar: boolean
  setOcultar: (v: boolean) => void
  ocupado: boolean
  conectado: boolean
  /** Grava tudo ou nada. Devolve o id da operação, ou null se falhou. */
  executar: (descricao: string, itens: Item[], operacao?: string) => Promise<string | null>
  desfazerOperacao: (id: string) => Promise<boolean>
  aviso: Aviso | null
  avisar: (texto: string, erro?: boolean) => void
  fecharAviso: () => void
}

const Contexto = createContext<Valor | null>(null);
export const useApp = (): Valor => useContext(Contexto)!;

export type Abertura = { fase: 'carregando' } | { fase: 'sem_chave' } | { fase: 'erro'; codigo: string } | { fase: 'vazio' };

export function Provedor({ children, abertura }: { children: ReactNode; abertura: (a: Abertura, tentar: () => void) => ReactNode }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [conectado, setConectado] = useState(true);
  const [mes, setMes] = useState<Mes>(() => mesAtual());
  const [espacoId, setEspacoId] = useState<string | null>(null);
  const [ocultar, setOcultarEstado] = useState(() => { try { return localStorage.getItem('minhas-contas:ocultar') === '1'; } catch { return false; } });
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const revisao = useRef<number | null>(null);
  const trava = useRef(false);

  const receber = useCallback((r: { revisao: number; dados?: Estado; igual?: boolean }) => {
    setConectado(true);
    // Uma resposta atrasada nunca substitui dados mais novos.
    if (r.igual || !r.dados || (revisao.current !== null && r.revisao < revisao.current)) return;
    revisao.current = r.revisao;
    setEstado(r.dados);
  }, []);

  const atualizar = useCallback(async () => {
    try {
      receber(await buscarEstado(revisao.current));
      setErro(null);
    } catch (e) {
      const codigo = e instanceof ErroApi ? e.codigo : 'recusado';
      if (codigo === 'chave_invalida') { setEstado(null); revisao.current = null; }
      if (codigo === 'rede') setConectado(false);
      setErro(codigo);
    }
  }, [receber]);

  useEffect(() => {
    if (!chaveAtual()) return;
    void atualizar();
    const aoVoltar = () => { if (document.visibilityState === 'visible') void atualizar(); };
    const relogio = setInterval(aoVoltar, 20000);
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('online', aoVoltar);
    return () => { clearInterval(relogio); document.removeEventListener('visibilitychange', aoVoltar); window.removeEventListener('online', aoVoltar); };
  }, [atualizar]);

  const avisar = useCallback((texto: string, comErro = false) => setAviso({ texto, erro: comErro }), []);

  const gravar = useCallback(async (acao: () => ReturnType<typeof aplicar>): Promise<boolean> => {
    if (trava.current) return false;
    trava.current = true;
    setOcupado(true);
    try {
      receber(await acao());
      return true;
    } catch (e) {
      const codigo = e instanceof ErroApi ? e.codigo : 'recusado';
      if (codigo === 'rede') setConectado(false); else await atualizar();
      setAviso({ texto: MENSAGENS[codigo] ?? MENSAGENS.recusado, erro: true });
      return false;
    } finally {
      trava.current = false;
      setOcupado(false);
    }
  }, [atualizar, receber]);

  const executar = useCallback(async (descricao: string, itens: Item[], operacao = novoId()) => {
    if (itens.length === 0) return operacao;
    if (!(await gravar(() => aplicar(operacao, descricao, itens)))) return null;
    setAviso({ texto: descricao, erro: false, operacao });
    return operacao;
  }, [gravar]);

  const desfazerOperacao = useCallback(async (id: string) => {
    const ok = await gravar(() => desfazer(id, novoId()));
    if (ok) setAviso({ texto: 'Pronto, voltou como estava.', erro: false });
    return ok;
  }, [gravar]);

  const principal = estado?.espacos.find((e) => e.tipo === 'principal');
  const espaco = estado?.espacos.find((e) => e.id === espacoId && !e.arquivado) ?? principal;
  const valor = useMemo<Valor | null>(() => (estado && espaco ? {
    estado, espaco, trocarEspaco: setEspacoId, mes, setMes, ocultar, ocupado, conectado, executar, desfazerOperacao, aviso, avisar,
    setOcultar: (v) => { setOcultarEstado(v); try { localStorage.setItem('minhas-contas:ocultar', v ? '1' : '0'); } catch { /* sem armazenamento */ } },
    fecharAviso: () => setAviso(null),
  } : null), [estado, espaco, mes, ocultar, ocupado, conectado, executar, desfazerOperacao, aviso, avisar]);

  if (!chaveAtual()) return abertura({ fase: 'sem_chave' }, () => {});
  if (valor) return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
  return abertura(estado ? { fase: 'vazio' } : erro ? { fase: 'erro', codigo: erro } : { fase: 'carregando' }, () => { setErro(null); void atualizar(); });
}

// ---- Endereços internos ----

const lerRota = (): string => location.hash.replace(/^#/, '').split('?')[0] || '/inicio';
export function useRota(): string {
  const [rota, setRota] = useState(lerRota);
  useEffect(() => {
    const mudou = () => { setRota(lerRota()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', mudou);
    return () => window.removeEventListener('hashchange', mudou);
  }, []);
  return rota;
}
export const irPara = (caminho: string): void => { location.hash = enderecoInterno(caminho); };
