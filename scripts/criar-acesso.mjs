// Sorteia os dois links da família. As chaves ficam só em privado/ (fora do Git);
// para o banco vai apenas o resumo, dentro do SQL impresso aqui.
// Uso: node scripts/criar-acesso.mjs https://SEU-USUARIO.github.io/controle-financeiro-familiar/
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const site = process.argv[2];
if (!site) { console.error('Informe o endereço do site.'); process.exit(1); }
const arquivo = new URL('../privado/links.txt', import.meta.url);
if (existsSync(arquivo)) { console.error('Já existe privado/links.txt. Guarde-o em outro lugar antes de criar novos links.'); process.exit(1); }

const chave = () => randomBytes(32).toString('base64url');
const resumo = (c) => createHash('sha256').update(c).digest('hex');
const [uso, admin] = [chave(), chave()];
const sql = `select privado.criar_familia('Família', '${resumo(uso)}', '${resumo(admin)}');\n`;
mkdirSync(new URL('../privado/', import.meta.url), { recursive: true });
writeFileSync(arquivo, `Link da família:\n${site}#k=${uso}\n\nLink do administrador (não repasse):\n${site}#k=${admin}\n`, { mode: 0o600 });
writeFileSync(new URL('../privado/criar-familia.sql', import.meta.url), sql);
console.log('Links guardados em privado/links.txt.\nExecute no SQL Editor do Supabase:\n\n' + sql);
