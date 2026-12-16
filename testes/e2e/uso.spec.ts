// A rotina de quem usa o sistema, do jeito que ela faria. Dados fictícios.
import { expect, test } from '@playwright/test';
import { abrir, adicionar, centavos, foraDoAr, LINK, zerar } from './apoio';

test.beforeEach(() => zerar());

test('abre pelo link, sem login, e a chave sai do endereço', async ({ page, browserName }) => {
  await abrir(page);
  await expect(page.locator('input')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(entrar|login|criar conta)/i })).toHaveCount(0);
  // No iPhone a chave precisa ficar no endereço para o atalho da tela de início.
  if (browserName === 'chromium') expect(page.url()).not.toContain('k=');
});

test('cadastra a luz e, ao repetir, troca o valor em vez de duplicar', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'total-despesas');
  await adicionar(page, 'Nova despesa');
  await page.getByLabel('Nome da despesa').fill('Luz');
  await page.getByLabel('Valor', { exact: true }).pressSequentially('17200');
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue('R$ 172,00');
  await expect(page.getByLabel('Categoria').locator('option:checked')).toHaveText('Luz');
  await page.getByRole('button', { name: 'Salvar despesa' }).click();
  await expect(page.getByText('Luz adicionada')).toBeVisible();
  expect(await centavos(page, 'total-despesas')).toBe(antes + 17200);

  await adicionar(page, 'Nova despesa');
  await page.getByLabel('Nome da despesa').fill('conta de luz');
  await page.getByLabel('Valor', { exact: true }).fill('30000');
  await page.getByLabel('Categoria').selectOption({ label: 'Luz' });
  await page.getByRole('button', { name: 'Salvar despesa' }).click();
  await page.getByRole('button', { name: 'Trocar para R$ 300,00' }).click();
  await expect(page.getByText('Luz atualizada')).toBeVisible();
  expect(await centavos(page, 'total-despesas')).toBe(antes + 30000);
});

test('informa a fatura do cartão', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'total-despesas');
  await adicionar(page, 'Informar fatura do cartão');
  await page.getByLabel('Valor total da fatura').fill('200000');
  await page.getByRole('button', { name: 'Salvar fatura' }).click();
  await expect(page.getByText(/Fatura de .* salva/)).toBeVisible();
  expect(await centavos(page, 'total-despesas')).toBe(antes + 200000 - 174320);
});

test('cadastra uma compra em 6x e vê as parcelas futuras', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'parcelas-mes');
  await adicionar(page, 'Nova compra parcelada');
  await page.getByLabel('Nome da compra').fill('Fogão');
  await page.getByLabel('Valor total', { exact: true }).fill('120000');
  await page.getByLabel('Categoria').selectOption({ label: 'Compras parceladas' });
  await page.getByRole('button', { name: '6x', exact: true }).click();
  await expect(page.getByTestId('previa')).toContainText('6 parcelas de R$ 200,00');
  await page.getByRole('button', { name: 'Salvar despesa' }).click();
  await expect(page.getByText('Fogão: 6 parcelas lançadas')).toBeVisible();
  expect(await centavos(page, 'parcelas-mes')).toBe(antes + 20000);
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Parcelas', exact: true }).click();
  await page.getByRole('button', { name: /^Fogão/ }).click();
  await expect(page.getByRole('heading', { name: 'Todas as parcelas' })).toBeVisible();
  await expect(page.getByRole('button', { name: /R\$ 200,00/ })).toHaveCount(6);
});

test('simula uma compra sem gravar nada', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'total-despesas');
  await page.getByRole('button', { name: 'Simular uma compra' }).click();
  await page.getByLabel('Valor da compra').fill('600000');
  await page.getByRole('button', { name: '2x', exact: true }).click();
  await expect(page.getByTestId('simulacao')).toContainText('2 parcelas de R$ 3.000,00');
  await expect(page.getByTestId('novo-saldo')).toContainText('R$');
  await page.getByRole('button', { name: 'Início' }).click();
  expect(await centavos(page, 'total-despesas')).toBe(antes);
});

test('navega pelos meses e volta', async ({ page }) => {
  await abrir(page);
  const titulo = page.getByRole('button', { name: /^Escolher mês/ });
  const atual = await titulo.innerText();
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(titulo).not.toHaveText(atual);
  await page.getByRole('button', { name: 'Mês atual' }).click();
  await expect(titulo).toHaveText(atual);
});

test('marca como paga e desfaz', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'total-pago');
  await page.getByRole('button', { name: 'Marcar Casa como paga' }).click();
  await expect(page.getByText('Casa paga')).toBeVisible();
  expect(await centavos(page, 'total-pago')).toBe(antes + 120000);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('voltou como estava')).toBeVisible();
  expect(await centavos(page, 'total-pago')).toBe(antes);
});

test('corrige um valor pelo lápis, mesmo depois de pago', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'total-despesas');
  const pago = await centavos(page, 'total-pago');
  await page.getByRole('button', { name: 'Contas', exact: true }).click();
  await page.getByRole('button', { name: 'Mudar valor de Presente de aniversário' }).click();
  await page.getByLabel(/^Valor em/).fill('18000');
  await page.getByRole('button', { name: 'Salvar valor' }).click();
  await expect(page.getByText('Presente de aniversário: R$ 180,00')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Início' }).click();
  expect(await centavos(page, 'total-despesas')).toBe(antes + 3000);
  expect(await centavos(page, 'total-pago')).toBe(pago + 3000);
});

test('digitar em um valor preenchido substitui, e apagar corrige o final', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Contas', exact: true }).click();
  await page.getByRole('button', { name: /^Presente de aniversário/ }).click();
  await page.getByRole('button', { name: 'Editar nome, categoria ou mês' }).click();
  const valor = page.getByLabel('Valor', { exact: true });
  await expect(valor).toHaveValue('R$ 150,00');
  await valor.click();
  await valor.pressSequentially('9990');
  await expect(valor).toHaveValue('R$ 99,90');
  await page.getByRole('textbox', { name: 'Nome' }).click();
  await valor.click();
  await page.waitForTimeout(100);
  await valor.press('Backspace');
  await valor.pressSequentially('5');
  await expect(valor).toHaveValue('R$ 99,95');
});

test('edita, exclui com confirmação e os totais acompanham', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'total-despesas');
  await page.getByRole('button', { name: 'Contas', exact: true }).click();
  await page.getByPlaceholder('Pesquisar').fill('presente');
  await page.getByRole('button', { name: /^Presente de aniversário/ }).click();
  await page.getByRole('button', { name: 'Editar nome, categoria ou mês' }).click();
  await page.getByLabel('Valor', { exact: true }).fill('10000');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Presente de aniversário alterada')).toBeVisible();
  await page.getByRole('button', { name: 'Início' }).click();
  expect(await centavos(page, 'total-despesas')).toBe(antes - 5000);
  await page.getByRole('button', { name: 'Contas', exact: true }).click();
  await page.getByRole('button', { name: /^Presente de aniversário/ }).click();
  await page.getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByText('Presente de aniversário excluída')).toBeVisible();
  await page.getByRole('button', { name: 'Início' }).click();
  expect(await centavos(page, 'total-despesas')).toBe(antes - 15000);
});

test('muda uma conta de todo mês só neste mês ou nos próximos', async ({ page }) => {
  await abrir(page);
  const total = () => centavos(page, 'total-despesas');
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  const proximo = await total();
  await page.getByRole('button', { name: 'Mês atual' }).click();
  const mudar = async (valor: string, alcance: RegExp) => {
    await adicionar(page, 'Atualizar conta existente');
    await page.getByRole('dialog').getByRole('button', { name: /^Internet/ }).click();
    await page.getByRole('button', { name: 'Mudar o valor' }).click();
    await page.getByLabel(/^Valor em/).fill(valor);
    await page.getByRole('button', { name: 'Salvar valor' }).click();
    await page.getByRole('button', { name: alcance }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    const t = await total();
    await page.getByRole('button', { name: 'Mês atual' }).click();
    return t;
  };
  expect(await mudar('12990', /^Somente/)).toBe(proximo);
  expect(await mudar('14990', /e os próximos/)).toBe(proximo + 4000);
});

test('sincroniza entre celular e computador, e guarda ao fechar', async ({ browser, page }) => {
  await abrir(page);
  const outro = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pc = await outro.newPage();
  await abrir(pc, page.url().split('#')[0] + LINK.slice(2));
  await page.getByRole('button', { name: 'Marcar Casa como paga' }).click();
  await expect(page.getByText('Casa paga')).toBeVisible();
  const pago = await page.getByTestId('total-pago').innerText();
  await expect(pc.getByTestId('total-pago')).toHaveText(pago, { timeout: 25000 });
  // Fechar e voltar, agora sem a chave no endereço.
  await pc.close();
  const volta = await outro.newPage();
  await abrir(volta, page.url().split('#')[0]);
  await expect(volta.getByTestId('total-pago')).toHaveText(pago);
  await outro.close();
});

test('clique duplo em salvar não duplica', async ({ page }) => {
  await abrir(page);
  const antes = await centavos(page, 'total-entradas');
  await adicionar(page, 'Nova entrada');
  await page.getByLabel('De onde vem o dinheiro?').fill('Extra');
  await page.getByLabel('Valor', { exact: true }).fill('10000');
  await page.getByRole('button', { name: 'Salvar entrada' }).dblclick();
  await expect(page.getByText('Extra adicionada')).toBeVisible();
  expect(await centavos(page, 'total-entradas')).toBe(antes + 10000);
});

test('sem internet avisa, não perde o que foi digitado e salva depois', async ({ page }) => {
  await abrir(page);
  await adicionar(page, 'Nova entrada');
  await page.getByLabel('De onde vem o dinheiro?').fill('Extra');
  await page.getByLabel('Valor', { exact: true }).fill('10000');
  await foraDoAr(true);
  await page.getByRole('button', { name: 'Salvar entrada' }).click();
  await expect(page.getByText(/Sem conexão com a internet/)).toBeVisible({ timeout: 10000 });
  await foraDoAr(false);
  await page.getByRole('button', { name: 'Salvar entrada' }).click();
  await expect(page.getByText('Extra adicionada')).toBeVisible();
});
