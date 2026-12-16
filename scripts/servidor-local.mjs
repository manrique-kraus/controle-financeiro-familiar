// Banco local com dados fictícios, no mesmo formato da API do Supabase.
import { createServer } from 'node:http';
import { CHAVE_ADMIN, CHAVE_USO, criarBanco } from './banco-local.mjs';

let { rpc } = await criarBanco();
const porta = Number(process.env.PORTA_BANCO ?? 54321);
let foraDoAr = false;

createServer(async (req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
  let texto = '';
  for await (const p of req) texto += p;
  // Controles usados só pelos testes.
  if (req.url === '/teste/zerar') { ({ rpc } = await criarBanco()); foraDoAr = false; res.writeHead(200, cors).end('{}'); return; }
  if (req.url === '/teste/fora-do-ar') { foraDoAr = JSON.parse(texto).valor; res.writeHead(200, cors).end('{}'); return; }
  if (foraDoAr) { res.writeHead(503, cors).end('{}'); return; }
  const nome = /^\/rest\/v1\/rpc\/(\w+)$/.exec(req.url ?? '')?.[1];
  const r = nome ? await rpc(nome, JSON.parse(texto || '{}')) : { status: 404, corpo: { message: 'não existe' } };
  res.writeHead(r.status, cors).end(JSON.stringify(r.corpo));
}).listen(porta, () => {
  const site = 'http://localhost:5173/controle-financeiro-familiar/';
  console.log(`Banco local em http://localhost:${porta}\nUso:   ${site}#k=${CHAVE_USO}\nAdmin: ${site}#k=${CHAVE_ADMIN}`);
});
