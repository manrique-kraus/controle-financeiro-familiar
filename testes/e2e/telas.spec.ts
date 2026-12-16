import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { CHAVE_ADMIN } from '../../scripts/banco-local.mjs';
import { mesAtual } from '../../src/nucleo/meses';
import { abrir, adicionar, centavos, LINK, zerar } from './apoio';

const ROTAS = ['inicio', 'contas', 'parcelas', 'simular', 'cartoes', 'recorrentes', 'planejamento', 'reservas', 'mais', 'categorias', 'importar', 'backup', 'instalar', 'espacos'];
const ir = async (page: Page, rota: string) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, rota); await page.waitForTimeout(80); };

test.describe('responsividade', () => {
  test.beforeAll(() => zerar());
  for (const largura of [320, 360, 375, 390, 412, 430, 768, 1024, 1440]) {
    test(`${largura}px sem rolagem lateral, cortes ou botões pequenos`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura < 768 ? 740 : 900 });
      await abrir(page);
      const problemas: string[] = [];
      const medir = async (onde: string) => {
        const p = await page.evaluate(() => {
          const r: string[] = [];
          if (document.documentElement.scrollWidth > document.documentElement.clientWidth) r.push(`rolagem lateral: ${document.documentElement.scrollWidth}`);
          for (const e of document.querySelectorAll('figure')) if (e.scrollWidth > e.clientWidth + 1) r.push(`gráfico cortado: ${e.scrollWidth} em ${e.clientWidth}`);
          const raiz = document.querySelector('dialog[open]') ?? document;
          for (const e of raiz.querySelectorAll<HTMLElement>('button, select, summary, input:not(.sr-only)')) {
            const b = (e.matches('[type=radio],[type=checkbox]') ? e.closest('label')! : e).getBoundingClientRect();
            if (!b.width || !e.checkVisibility()) continue;
            const largo = !!e.closest('figure, table');
            if (b.height < 43.5 || (b.width < 43.5 && !largo)) r.push(`pequeno ${Math.round(b.width)}x${Math.round(b.height)}: ${e.textContent?.slice(0, 30) || e.ariaLabel}`);
            if (!e.closest('table') && (b.right > innerWidth + 1 || b.left < -1)) r.push(`fora da tela: ${e.textContent?.slice(0, 30)}`);
          }
          for (const e of raiz.querySelectorAll<HTMLElement>('.num')) if (e.checkVisibility() && !e.closest('table') && (e.getBoundingClientRect().right > innerWidth - 8 || (e.tagName !== 'INPUT' && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1))) r.push(`valor cortado: ${e.textContent}`);
          const tabela = raiz.querySelector('table')?.parentElement;
          if (tabela && innerWidth >= 1440 && tabela.scrollWidth > tabela.clientWidth) r.push(`tabela cortada: ${tabela.scrollWidth} em ${tabela.clientWidth}`);
          const nums = [...raiz.querySelectorAll<HTMLElement>('.num')].filter((e) => e.checkVisibility() && e.textContent).map((e) => ({ t: e.textContent, b: e.getBoundingClientRect() }));
          nums.forEach((x, i) => { for (const y of nums.slice(i + 1)) if (x.b.right > y.b.left - 2 && y.b.right > x.b.left - 2 && x.b.bottom > y.b.top + 4 && y.b.bottom > x.b.top + 4) r.push(`valores encostados: ${x.t} e ${y.t}`); });
          return r;
        });
        problemas.push(...p.map((x) => `${onde}: ${x}`));
      };
      for (const rota of ROTAS) { await ir(page, rota); await medir(rota); }
      await ir(page, 'inicio');
      for (const opcao of ['Nova despesa', 'Nova compra parcelada', 'Nova conta de todo mês', 'Nova entrada', 'Guardar dinheiro na reserva']) {
        await adicionar(page, opcao); await medir(opcao);
        await page.getByRole('button', { name: 'Fechar' }).first().click();
      }
      expect(problemas).toEqual([]);
    });
  }
});

test.describe('acesso', () => {
  test.beforeEach(() => zerar());
  test('sem chave e com chave errada não mostra nada', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByText('Abra pelo link da família')).toBeVisible();
    await page.goto(`./?x#k=${'e'.repeat(43)}`);
    await expect(page.getByText('Abra pelo link da família')).toBeVisible();
    await expect(page.getByTestId('saldo-previsto')).toHaveCount(0);
  });
  test('trocar o link derruba o antigo', async ({ page, browser }) => {
    await page.goto(`./#k=${CHAVE_ADMIN}`);
    await page.getByTestId('saldo-previsto').waitFor();
    await ir(page, 'mais');
    await page.getByRole('button', { name: /^Link de acesso/ }).click();
    await page.getByRole('button', { name: 'Criar link novo' }).click();
    await page.getByRole('button', { name: 'Criar e cancelar o atual' }).click();
    const novo = await page.getByRole('textbox', { name: 'Link novo' }).inputValue();
    const c = await browser.newContext();
    const antigo = await c.newPage();
    await antigo.goto(`${novo.split('#')[0]}${LINK.slice(2)}`);
    await expect(antigo.getByText('Abra pelo link da família')).toBeVisible();
    await antigo.goto(novo); // a página se recarrega sozinha
    await expect(antigo.getByTestId('saldo-previsto')).toBeVisible();
    await ir(antigo, 'mais');
    await expect(antigo.getByRole('button', { name: /^Link de acesso/ })).toHaveCount(0);
    await c.close();
  });
  test('o cache do aplicativo não guarda dados nem a chave', async ({ page }) => {
    await abrir(page);
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
    const guardados = await page.evaluate(async () => { const r: string[] = []; for (const c of await caches.keys()) for (const q of await (await caches.open(c)).keys()) r.push(q.url); return r; });
    expect(guardados.length).toBeGreaterThan(3);
    expect(guardados.filter((u) => /rpc|54321|k=/.test(u))).toEqual([]);
    // Na segunda abertura o programa já vem do aparelho.
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    // Sem rede o programa abre, mas não mostra números velhos.
    await page.context().setOffline(true);
    await page.route('**/rpc/**', (r) => r.abort());
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Sem conexão' })).toBeVisible({ timeout: 15000 });
  });
});

test.describe('arquivos', () => {
  test.beforeEach(() => zerar());
  test('importa XLSX, aponta a soma errada e desfaz', async ({ page }) => {
    // Ano distante para não coincidir com os dados fictícios.
    const linhas: (string | number)[][] = [['geral', 'JAN', 'FEV', 'MAR'], ['Luz', 150, 1, 160], ['Água', 90, 90, 90], ['Total 1', 240, 91, 250], ['Ovos', 0, 20, 0], ['Total 2 (Diversos)', 0, 20, 0], ['Total 3 (Cartão)', 500, 600, 1], ['TV 3x', 100, 100, 100], ['Cadeira', 50], ['Total 4 Magazine', 100, 100, 100], ['TOTAL GERAL', 840, 811, 351], ['entrada', 2000, 2000, 2000], ['reserva e ou Negativo', 1160, 1189, 1649]];
    const celula = (v: string | number, l: number, c: number) => { const ref = `${'ABCD'[c]}${l + 1}`; return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`; };
    const xlsx = zipSync({
      'xl/workbook.xml': strToU8('<workbook xmlns:r="r"><sheets><sheet name="Casa 2040" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${linhas.map((l, i) => `<row>${l.map((v, c) => celula(v, i, c)).join('')}</row>`).join('')}</sheetData></worksheet>`),
    });
    await abrir(page); await ir(page, 'importar');
    await page.getByLabel('Escolher arquivo').setInputFiles({ name: 'contas.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(xlsx) });
    await page.getByText('Falta informar').click();
    await expect(page.getByTestId('divergencias')).toContainText('A planilha mostra R$ 100,00. A soma certa é R$ 150,00');
    await page.getByRole('button', { name: /^Importar \d+ lançamentos/ }).click();
    await expect(page.getByText(/lançamentos importados/)).toBeVisible();
    await expect(page.getByText('contas.xlsx, aba Casa 2040')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar' }).or(page.getByRole('button', { name: 'Desfazer' })).last().waitFor();
    await ir(page, 'planejamento');
    while ((await page.getByTestId('ano').innerText()) !== '2040') await page.getByRole('button', { name: 'Próximo ano' }).click();
    const janeiro = page.getByRole('listitem').filter({ hasText: 'Janeiro' });
    const texto = await janeiro.innerText();
    expect(texto).toContain('R$');
    await ir(page, 'importar');
    await page.getByRole('main').getByRole('button', { name: 'Desfazer' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByText('contas.xlsx, aba Casa 2040')).toHaveCount(0);
  });
  test('faz backup, altera e restaura', async ({ page }) => {
    await abrir(page);
    const antes = await centavos(page, 'total-pago');
    await ir(page, 'backup');
    const [baixado] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Fazer backup agora' }).click()]);
    const conteudo = await readFile((await baixado.path())!);
    await expect(page.getByText(/Último: /)).toBeVisible();
    await ir(page, 'inicio');
    await page.getByRole('button', { name: 'Marcar Casa como paga' }).click();
    await expect(page.getByText('Casa paga')).toBeVisible();
    await ir(page, 'backup');
    await page.getByLabel('Restaurar um backup').setInputFiles({ name: 'errado.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await expect(page.getByText('O arquivo não é um backup do Minhas Contas.')).toBeVisible();
    await page.getByLabel('Restaurar um backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: conteudo });
    await page.getByRole('button', { name: 'Substituir tudo' }).click();
    await expect(page.getByText('Backup restaurado')).toBeVisible();
    await ir(page, 'inicio');
    expect(await centavos(page, 'total-pago')).toBe(antes);
  });
  test('exporta CSV no formato brasileiro e relatórios', async ({ page }) => {
    await abrir(page); await ir(page, 'backup');
    const baixar = async (nome: string | RegExp) => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: nome }).click()]); return readFile((await d.path())!, 'utf8'); };
    const csv = await baixar('Planilha (CSV) do mês');
    expect(csv).toContain(`"${mesAtual()}";"Despesa";"Casa";"Despesas gerais";"Casa";"Todo mês"`);
    expect(csv).toContain('"1200,00"');
    expect(await baixar(/^Relatório de /)).toContain('R$ 1.200,00');
    expect(await baixar(/^Relatório do ano/)).toContain('Saldo realizado');
  });
});

test('capturas de tela', async ({ page }) => {
  test.skip(!process.env.CAPTURAS, 'só quando CAPTURAS=1');
  await zerar();
  const pasta = process.env.CAPTURAS === '1' ? 'docs/imagens' : process.env.CAPTURAS!;
  for (const [nome, width, height] of [['celular', 390, 844], ['computador', 1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await abrir(page);
    for (const rota of ['inicio', 'contas', 'parcelas', 'simular', 'cartoes', 'planejamento', 'reservas', 'mais', 'recorrentes']) {
      await ir(page, rota);
      if (rota === 'simular') await page.getByLabel('Valor da compra').fill('480000');
      await page.screenshot({ path: `${pasta}/${nome}-${rota}.png`, fullPage: nome === 'computador' && rota === 'inicio' });
    }
    await ir(page, 'inicio');
    await page.getByRole('button', { name: 'Mudar nome ou valor de Casa', exact: true }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${pasta}/${nome}-lapis.png` });
    await page.getByRole('button', { name: 'Fechar' }).click();
    await adicionar(page, 'Nova compra parcelada');
    await page.getByLabel('Nome da compra').fill('Fogão');
    await page.getByLabel('Valor total', { exact: true }).fill('120000');
    await page.getByRole('button', { name: '6x', exact: true }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${pasta}/${nome}-nova-compra.png` });
  }
});
