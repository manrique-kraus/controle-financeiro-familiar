// A chave chega no fragmento do link (#k=...), que o navegador nunca envia ao servidor da página.
const ONDE = 'minhas-contas:chave';
const FORMATO = /^[A-Za-z0-9_-]{40,100}$/;

const iosNoNavegador = (): boolean =>
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)) &&
  !(navigator as { standalone?: boolean }).standalone;

let chave: string | null = null;

const guardar = (valor: string | null): void => {
  try {
    if (valor) localStorage.setItem(ONDE, valor); else localStorage.removeItem(ONDE);
  } catch { /* navegação privada: a chave vale só enquanto a página estiver aberta */ }
};

export function iniciarAcesso(): void {
  const doLink = /[#&?]k=([A-Za-z0-9_-]+)/.exec(location.hash)?.[1];
  if (doLink && FORMATO.test(doLink)) {
    chave = doLink;
    guardar(chave);
  } else {
    try { chave = localStorage.getItem(ONDE); } catch { chave = null; }
  }
  if (iosNoNavegador()) {
    // No iPhone o app instalado não enxerga o que o Safari guardou. Sem o manifesto,
    // "Adicionar à Tela de Início" salva o endereço atual, que precisa manter a chave.
    document.querySelector('link[rel=manifest]')?.remove();
  }
  if (doLink) history.replaceState(null, '', enderecoInterno('/inicio'));
}

export const enderecoInterno = (caminho: string): string => `#${caminho}${chave && iosNoNavegador() ? `?k=${chave}` : ''}`;
export const chaveAtual = (): string | null => chave;
export const esquecerChave = (): void => { chave = null; guardar(null); };
export const montarLink = (k: string): string => `${location.origin}${location.pathname}#k=${k}`;

/** 256 bits sorteados pelo navegador. */
export function sortearChave(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}
export async function resumoDaChave(k: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
