import test from 'node:test';
import assert from 'node:assert/strict';
import { linkAgenda } from '../js/agenda.js';

const fim = new Date(2027, 0, 12, 5, 59).getTime();
const evento = { nome: 'Caça & Cia', jogo: { sigla: 'ZZZ' }, fim };
const params = (agora) => new URL(linkAgenda(evento, 'pt', agora)).searchParams;

test('evento da agenda fica na véspera, com o prazo real no texto', () => {
  const p = params(new Date(2026, 11, 29).getTime());
  assert.equal(p.get('dates'), '20270111/20270112');
  assert.equal(p.get('text'), 'Caça & Cia (ZZZ) está acabando');
  assert.match(p.get('details'), /12 de jan.*05:59/);
});

test('se a véspera já passou, fica hoje', () => {
  assert.equal(params(new Date(2027, 0, 12, 1).getTime()).get('dates'), '20270112/20270113');
});
