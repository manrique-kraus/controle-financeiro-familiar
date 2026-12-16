// Aplica gravações em memória, do jeito que o banco faria. Serve à prévia da importação e aos testes.
import type { Estado, Item } from './tipos';

export function aplicarEmMemoria(estado: Estado, itens: Item[]): Estado {
  const novo = { ...estado } as unknown as Record<string, { id: string; versao: number }[]>;
  for (const i of itens) {
    const linhas = novo[i.tabela];
    if (i.acao === 'inserir') novo[i.tabela] = [...linhas, { id: i.id, versao: 1, ...i.dados }];
    else if (i.acao === 'excluir') novo[i.tabela] = linhas.filter((l) => l.id !== i.id);
    else novo[i.tabela] = linhas.map((l) => (l.id === i.id ? { ...l, ...i.dados, versao: l.versao + 1 } : l));
  }
  return novo as unknown as Estado;
}
