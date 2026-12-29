import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jogoPorId } from '../js/jogos.js';
import { instante, semanaDoJogo } from '../js/tempo.js';
import { bannersDoJogo, diasPossiveis, eventosDoJogo, premioPorDia, preverPulls, trocarMarca } from '../js/conta.js';

const dados = JSON.parse(readFileSync(new URL('./zzz-exemplo.json', import.meta.url)));
const zzz = jogoPorId('zzz');
const AGORA = Date.parse('2026-12-29T13:30-03:00');
const UM_DIA = 24 * 3600e3;

const conta = (mudancas) => ({
  servidor: 'america', saldo: 1600, tiros: 2, extra: 0, arma: 0, saldoEm: AGORA, diariaAuto: true,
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
  assert.equal(prever({ saldo: 1680 }).hoje, 12.5);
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

const tem = (c, evento, marca) => {
  const p = preverPulls(zzz, { ...dados, eventos: [], endgame: [] }, c, [{ ...evento, marca }], AGORA);
  return [p.tem.moeda, p.tem.tiros];
};
const FESTA = { nome: 'Festa', valor: 300, inicio: null, fim: AGORA + 9 * UM_DIA };
const LOGIN = { nome: 'Login', valor: 0, tiros: 10, login: 7, porDia: [1, 1, 2, 1, 1, 1, 3], inicio: null, fim: AGORA + 9 * UM_DIA };

test('marcar soma, desmarcar tira', () => {
  const marca = { estado: 'feito', em: AGORA + 1 };
  const marcado = trocarMarca(conta(), FESTA, marca);
  assert.deepEqual(tem(marcado, FESTA, marca), [1900, 2]);
  const voltou = trocarMarca(marcado, { ...FESTA, marca }, undefined);
  assert.deepEqual(tem(voltou, FESTA), [1600, 2]);
});

test('quem entra no meio do patch marca o que já fez, corrige o saldo e não conta em dobro', () => {
  const marca = { estado: 'feito', em: AGORA + 1 };
  const corrigida = conta({ saldo: 1600, saldoEm: AGORA + 2 });
  assert.deepEqual(tem(corrigida, FESTA, marca), [1600, 2]);
  const desmarcada = trocarMarca(corrigida, { ...FESTA, marca }, undefined);
  assert.deepEqual(tem(desmarcada, FESTA), [1300, 2]);
  assert.deepEqual(tem(desmarcada, FESTA, { estado: 'feito', em: AGORA + 3 }), [1600, 2]);
});

test('login soma só os dias marcados, e o resto fica na previsão', () => {
  const marca = { dias: [AGORA + 1, AGORA + 1, AGORA + 1], em: AGORA + 1 };
  const p = preverPulls(zzz, { ...dados, semanais: [], diaria: 0 }, conta(), [{ ...LOGIN, marca }], AGORA + 2);
  assert.deepEqual([p.tem.tiros, p.falta.tiros], [2 + 4, 6]);
});

test('login marcado antes de existir contagem de dias continua inteiro', () => {
  assert.deepEqual(tem(conta(), LOGIN, { estado: 'feito', em: AGORA + 1 }), [1600, 12]);
  assert.deepEqual(tem(conta(), LOGIN, { estado: 'feito', em: AGORA - 1 }), [1600, 2]);
});

test('quem começa tarde só conta os dias de login que ainda dá pra pegar', () => {
  const evento = { ...LOGIN, fim: instante('2027-01-01T03:59', -5) };
  assert.equal(diasPossiveis(evento, -5, AGORA), 3);
  assert.equal(diasPossiveis({ ...evento, marca: { dias: [AGORA] } }, -5, AGORA), 2);
  assert.equal(preverPulls(zzz, dados, conta(), [evento], AGORA).falta.tiros, 4);
});

test('sem prêmio por dia na fonte, divide o total por igual', () => {
  const dias = premioPorDia({ login: 7, valor: 1600 }).map((dia) => dia.valor);
  assert.equal(dias.reduce((soma, n) => soma + n), 1600);
  assert.ok(Math.max(...dias) - Math.min(...dias) <= 1);
});

test('banners com a mesma data ficam juntos, sem os que acabaram, e os abertos vêm antes', () => {
  const banners = [
    { nome: 'Depois', inicio: '2027-01-14T10:00', fim: '2027-02-01T11:59' },
    { nome: 'Um', fim: '2027-01-14T09:59' },
    { nome: 'Dois', fim: '2027-01-14T09:59' },
    { nome: 'Arma', arma: true, fim: '2027-01-14T09:59' },
    { nome: 'Collab', fim: '2027-01-14T09:59', outroTiro: true },
    { nome: 'Acabou', fim: '2026-12-20T09:59' },
  ];
  const lidos = bannersDoJogo({ servidores: { asia: 8 } }, { banners }, 'asia', Date.parse('2026-12-29T12:00Z'));
  assert.deepEqual(lidos.map(({ nomes, armas }) => [nomes, armas]), [[['Um', 'Dois'], ['Arma']], [['Collab'], []], [['Depois'], []]]);
});

test('Origeometry entra nos pulls, e a moeda de arma fica à parte', () => {
  const vazio = { patch: { fim: '2027-01-07T06:00+08:00' }, diaria: 0, semanais: [] };
  const endfield = preverPulls(jogoPorId('endfield'), vazio, conta({ servidor: 'asia', saldo: 500, tiros: 0, extra: 20, arma: 2100 }), [], AGORA);
  assert.deepEqual([endfield.hoje, endfield.noFim, endfield.arma], [4, 4, 10]);
  const wuwa = preverPulls(jogoPorId('wuthering-waves'), vazio, conta({ servidor: 'asia', saldo: 160, tiros: 1, arma: 7 }), [], AGORA);
  assert.deepEqual([wuwa.hoje, wuwa.arma], [2, 7]);
});
