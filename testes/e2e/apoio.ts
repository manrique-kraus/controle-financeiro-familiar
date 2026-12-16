import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { CHAVE_USO } from '../../scripts/banco-local.mjs';
import type { Item } from '../../src/nucleo/tipos';
import { dadosFicticios } from '../dados';

export const BANCO = 'http://localhost:54321';
export const LINK = `./#k=${CHAVE_USO}`;
const post = async (caminho: string, corpo: unknown) => (await fetch(BANCO + caminho, { method: 'POST', body: JSON.stringify(corpo) })).json();
export const rpc = (nome: string, corpo: object) => post(`/rest/v1/rpc/${nome}`, { p_chave: CHAVE_USO, ...corpo });
export const foraDoAr = (valor: boolean) => post('/teste/fora-do-ar', { valor });
export async function zerar(itens: Item[] = dadosFicticios()): Promise<void> {
  await post('/teste/zerar', {});
  const r = await rpc('aplicar', { p_operacao: randomUUID(), p_descricao: 'dados fictícios', p_itens: itens });
  if (!r.ok) throw new Error(JSON.stringify(r));
}
export const abrir = async (page: Page, link = LINK) => { await page.goto(link); await page.getByTestId('saldo-previsto').waitFor(); };
export const adicionar = async (page: Page, opcao: string) => {
  await page.getByRole('button', { name: 'Adicionar', exact: true }).locator('visible=true').click();
  await page.getByRole('dialog').getByRole('button', { name: opcao, exact: true }).click();
};
/** O texto "R$ 1.250,90" vira 125090. */
export const centavos = async (page: Page, id: string) => Number((await page.getByTestId(id).innerText()).replace(/\D/g, ''));
