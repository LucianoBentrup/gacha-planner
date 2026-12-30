import test from 'node:test';
import assert from 'node:assert/strict';
import { mesclar } from '../scripts/mesclar.js';
import { passe } from '../scripts/fontes/passe.js';
import { silverPalace } from '../scripts/fontes/silver-palace.js';

const AGORA = Date.parse('2026-12-30T19:30Z');

test('a temporada aberta vem com o dia em que abriu, e o fim no fuso da fonte', () => {
  const evento = (start, end, endZone) => ({ game: 'zzz', name: 'New Eridu City Fund', start, startZone: 8, end, endZone });
  const events = [evento('2026-10-21 11:00', '2026-11-30 03:59', null), evento('2026-12-02 11:00', '2027-01-11 03:59', null), { ...evento('2026-12-02 11:00', '2027-02-01 03:59', 8), name: 'Outro' }];
  const { ler } = passe('zzz', 'New Eridu City Fund');
  assert.deepEqual(ler({ events }, {}, AGORA), { passe: { id: '2026-12-02', fim: '2027-01-11T03:59' } });
  assert.deepEqual(ler({ events }, {}, Date.parse('2027-01-12T00:00Z')), { passe: undefined });
});

test('o aviso do Truthfinder’s Warrant dá a temporada do Silver Palace', () => {
  const noticeContent = '◇ Event Duration\n◆ From the Version 1.0 update until 2027/02/17 03:59:59 (server time).';
  const data = [{ contentList: [{ languageType: 'en_US', shortTitle: '"Truthfinder\'s Warrant" Details', noticeContent }] }];
  const lido = silverPalace.ler({ rsp: { ret: { data } } });
  assert.deepEqual([lido.passe, lido.eventos], [{ id: '1.0', fim: '2027-02-17T03:59' }, []]);
});

test('entre uma temporada e outra, a data que já tem continua', () => {
  const dados = { patch: {}, eventos: [], endgame: [], passe: { id: '2026-12-02', fim: '2027-01-11T03:59' } };
  mesclar(dados, { passe: undefined }, AGORA);
  assert.equal(dados.passe.id, '2026-12-02');
  mesclar(dados, { eventos: [] }, AGORA);
  assert.equal(dados.passe.id, '2026-12-02');
  mesclar(dados, { passe: { id: '2027-01-13', fim: '2027-02-22T03:59' } }, AGORA);
  assert.equal(dados.passe.id, '2027-01-13');
});
