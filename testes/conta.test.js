import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jogoPorId } from '../js/jogos.js';
import { instante, semanaDoJogo } from '../js/tempo.js';
import { eventosDoJogo, preverPulls } from '../js/conta.js';

const dados = JSON.parse(readFileSync(new URL('./zzz-exemplo.json', import.meta.url)));
const zzz = jogoPorId('zzz');
const AGORA = Date.parse('2026-12-29T13:30-03:00');
const UM_DIA = 24 * 3600e3;

const conta = (mudancas) => ({
  servidor: 'america', saldo: 1600, tiros: 2, saldoEm: AGORA, diariaAuto: true,
  diasPerdidos: 0, diasMarcados: {}, semanaisFora: ['ridu', 'hollow'], ...mudancas,
});
const prever = (mudancas, marcas = {}, agora = AGORA) => {
  const c = conta(mudancas);
  return preverPulls(zzz, dados, c, eventosDoJogo(zzz, dados, c.servidor, marcas, agora), agora);
};

test('data sem fuso segue o servidor, com fuso é igual pra todos', () => {
  assert.equal(instante('2027-01-04T03:59', -5), Date.parse('2027-01-04T08:59Z'));
  assert.equal(instante('2027-01-13T06:00+08:00', -5), Date.parse('2027-01-12T22:00Z'));
});

test('a semana vira segunda às 4h do servidor', () => {
  const domingo = instante('2027-01-04T03:59', -5);
  assert.equal(semanaDoJogo(domingo + 60e3, -5) - semanaDoJogo(domingo, -5), 1);
});

test('endgame se repete a cada ciclo até o fim do patch', () => {
  const ids = eventosDoJogo(zzz, dados, 'america', {}, AGORA).map((e) => e.id).filter((id) => id.includes('@'));
  assert.deepEqual(ids.sort(), [
    'deadly_assault@2026-12-18', 'deadly_assault@2027-01-01',
    'shiyu_defense@2026-12-25', 'shiyu_defense@2027-01-08',
  ]);
});

test('previsão soma saldo, 14 diárias e eventos pendentes', () => {
  const p = prever();
  assert.equal(p.hoje, 12);
  assert.equal(p.falta.diarias, 840);
  assert.equal(p.falta.eventos, 2000 + 2 * 300 + 2 * 780);
  assert.equal(p.noFim, Math.floor((1600 + 840 + 4160) / 160) + 2);
});

test('marcar feito muda o que já tem sem mudar o total', () => {
  const p = prever({}, { 'zzz/5000174': { estado: 'feito', em: AGORA + 1 } });
  assert.equal(p.tem.moeda, 2700);
  assert.equal(p.noFim, prever().noFim);
});

test('evento feito antes de digitar o saldo não soma de novo', () => {
  const p = prever({}, { 'zzz/5000174': { estado: 'feito', em: AGORA - 1 } });
  assert.equal(p.tem.moeda, 1600);
});

test('pulado e vencido saem da previsão', () => {
  assert.equal(prever({}, { 'zzz/5000174': { estado: 'pulado' } }).falta.eventos, 4160 - 1100);
  const depois = Date.parse('2027-01-05T12:00Z');
  assert.equal(prever({ saldoEm: depois }, {}, depois).falta.eventos, 4160 - 300 - 300);
});

test('dia que passou vai pro saldo e dia perdido desconta', () => {
  const amanha = AGORA + 2 * UM_DIA;
  assert.equal(prever({}, {}, amanha).tem.moeda, 1720);
  assert.equal(prever({ diasPerdidos: 1 }, {}, amanha).tem.moeda, 1660);
});

test('com a diária automática desligada só conta o que foi marcado', () => {
  const p = prever({ diariaAuto: false, diasMarcados: { 1: AGORA - 5, 2: AGORA + 5 } });
  assert.equal(p.tem.moeda, 1660);
  assert.equal(p.falta.diarias, 0);
});

test('semanais contam a partir do próximo reset', () => {
  const p = prever({ semanaisFora: ['ridu'] });
  assert.equal(p.semanasFaltam, 2);
  assert.equal(p.falta.semanais, 320);
});
