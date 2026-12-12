#!/usr/bin/env node
/* Limpeza de caixas expiradas do Firebase RTDB.
 * Roda via GitHub Action (cron diário). Precisa dos secrets FIREBASE_SERVICE_ACCOUNT
 * e CAIXA_CODIGO (código da caixa permanente — nunca hardcoded neste repo público).
 * Regra: apaga boxes/{codigo} cuja última mensagem (`criado`) seja mais antiga que o
 * prazo da caixa (`ttlHoras`, 1–168h, escolhido na criação) — padrão: TTL_DIAS dias.
 */
import { readFileSync } from 'node:fs';

const CAIXA_PERMANENTE = (process.env.CAIXA_CODIGO || '').trim();
if (!CAIXA_PERMANENTE) {
  console.error('ERRO: variável de ambiente CAIXA_CODIGO não definida. Defina o secret CAIXA_CODIGO (código da caixa permanente) no repositório/ambiente antes de rodar a limpeza — sem ele a caixa permanente seria apagada.');
  process.exit(1);
}

let raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
if (!raw) {
  console.log('⚠️  Secret FIREBASE_SERVICE_ACCOUNT ausente — limpeza pulada.');
  console.log('   Configure em: repo → Settings → Secrets and variables → Actions.');
  process.exit(0);
}
if (!raw.startsWith('{')) {
  try { raw = Buffer.from(raw, 'base64').toString('utf8'); } catch {}
}
let sa;
try { sa = JSON.parse(raw); }
catch (e) { console.error('❌ Secret não é um JSON válido de service account:', e.message); process.exit(1); }

const { initializeApp, cert } = await import('firebase-admin/app');
const { getDatabase } = await import('firebase-admin/database');

const DB_URL = sa.databaseURL || 'https://caixa-agente-default-rtdb.firebaseio.com';
initializeApp({ credential: cert(sa), databaseURL: DB_URL });

const TTL_DIAS = parseInt(process.env.TTL_DIAS || '7', 10);
const corte = Date.now() - TTL_DIAS * 86400000;

const snap = await getDatabase().ref('boxes').once('value');
const total = snap.numChildren();
const vencidas = [];
snap.forEach(ch => {
  const v = ch.val() || {};
  if (ch.key === CAIXA_PERMANENTE || v.permanente === true) return;  // caixa permanente: nunca é varrida
  const t = typeof v.criado === 'number' ? v.criado : 0;
  const ttlH = (typeof v.ttlHoras === 'number' && v.ttlHoras >= 1 && v.ttlHoras <= 168)
    ? Math.round(v.ttlHoras) : TTL_DIAS * 24;
  if (t && t < Date.now() - ttlH * 3600000) vencidas.push(ch.key);
});

console.log(`Varredura: ${total} caixa(s) · TTL padrão ${TTL_DIAS} dias (caixas podem ter prazo próprio de 24h a 7 dias) · ${vencidas.length} vencida(s)`);
let removidas = 0;
for (const code of vencidas) {
  try {
    await getDatabase().ref('boxes/' + code).remove();
    removidas++;
    console.log('  🗑 removida:', code);
  } catch (e) {
    console.error('  ❌ falha ao remover', code, e.message);
  }
}
console.log(`✅ Fim: ${removidas} caixa(s) removida(s).`);
process.exit(0);  /* o client do RTDB segura sockets abertos - sem isso o runner fica pendurado */
