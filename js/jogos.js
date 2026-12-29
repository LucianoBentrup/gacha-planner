const TRES_REGIOES = { america: -5, europa: 1, asia: 8 };

// `extra` é a moeda que vira a principal. `arma` tem pull próprio, que não serve pra personagem.
export const JOGOS = [
  { id: 'zzz', sigla: 'ZZZ', nome: 'Zenless Zone Zero', moeda: 'Polychrome', tiro: 'Encrypted Master Tape', custo: 160, cor: '#f2c230', servidores: TRES_REGIOES },
  { id: 'hsr', sigla: 'HSR', nome: 'Honkai: Star Rail', moeda: 'Stellar Jade', tiro: 'Star Rail Special Pass', custo: 160, cor: '#8fb4ff', servidores: TRES_REGIOES },
  { id: 'silver-palace', sigla: 'SP', nome: 'Silver Palace', moeda: 'Reactor Crystal', tiro: 'Judgement Shot', custo: 160, arma: { nome: 'Deduction Shot', custo: 1, pulls: 1 }, cor: '#f09ab8', servidores: TRES_REGIOES },
  { id: 'endfield', sigla: 'EF', nome: 'Arknights: Endfield', moeda: 'Oroberyl', tiro: 'Chartered HH Permit', custo: 500, extra: { nome: 'Origeometry', vale: 75 }, arma: { nome: 'Arsenal Ticket', custo: 1980, pulls: 10 }, cor: '#a9d4c4', servidores: { americaEuropa: -5, asia: 8 } },
  { id: 'wuthering-waves', sigla: 'WW', nome: 'Wuthering Waves', moeda: 'Astrite', tiro: 'Radiant Tide', custo: 160, arma: { nome: 'Forging Tide', custo: 1, pulls: 1 }, cor: '#c9b8f5', servidores: TRES_REGIOES },
];

export const jogoPorId = (id) => JOGOS.find((jogo) => jogo.id === id);

export function servidorPadrao(jogo) {
  const fuso = -new Date().getTimezoneOffset() / 60;
  if (fuso >= 5) return 'asia';
  if (jogo.servidores.americaEuropa) return 'americaEuropa';
  return fuso >= 0 ? 'europa' : 'america';
}
