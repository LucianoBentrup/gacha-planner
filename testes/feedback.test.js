import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet, onRequestPost } from '../functions/gachaplanner/feedback.js';

function bancoFalso() {
  const db = new DatabaseSync(':memory:');
  const preparar = (sql, valores = []) => ({
    bind: (...novos) => preparar(sql, novos),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...valores).changes) } }),
  });
  return { prepare: (sql) => preparar(sql), linhas: () => db.prepare('SELECT tela, idioma, texto FROM feedback').all() };
}

const enviar = (env, corpo, origem = 'https://x.test') =>
  onRequestPost({ env, request: new Request('https://x.test/gachaplanner/feedback', { method: 'POST', headers: { Origin: origem }, body: JSON.stringify(corpo) }) });

test('sem banco o botão não aparece nem aceita mensagem', async () => {
  assert.equal(onRequestGet({ env: {} }).status, 404);
  assert.equal((await enviar({}, {})).status, 404);
});

test('guarda só o texto, a tela e o idioma', async () => {
  const BANCO = bancoFalso();
  assert.equal(onRequestGet({ env: { BANCO } }).status, 204);
  assert.equal((await enviar({ BANCO }, { texto: " it's wrong ", tela: 'pulls', idioma: 'en', nome: 'x' })).status, 204);
  assert.deepEqual(BANCO.linhas().map((l) => ({ ...l })), [{ tela: 'pulls', idioma: 'en', texto: "it's wrong" }]);
});

test('recusa mensagem vazia, longa, de outro site ou além do teto do dia', async () => {
  const BANCO = bancoFalso();
  const certo = { texto: 'oi', tela: 'prazos', idioma: 'pt' };
  assert.equal((await enviar({ BANCO }, { ...certo, texto: ' ' })).status, 400);
  assert.equal((await enviar({ BANCO }, { ...certo, texto: 'a'.repeat(2001) })).status, 400);
  assert.equal((await enviar({ BANCO }, { ...certo, tela: 'outra' })).status, 400);
  assert.equal((await enviar({ BANCO }, certo, 'https://y.test')).status, 403);
  for (let i = 0; i < 200; i++) await enviar({ BANCO }, certo);
  assert.equal((await enviar({ BANCO }, certo)).status, 429);
});
