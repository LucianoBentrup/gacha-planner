export const HORA = 3600e3;
export const DIA = 24 * HORA;

// Data sem fuso é a hora do servidor de quem joga; com fuso, é igual pra todo mundo.
export function instante(texto, fuso) {
  if (!texto) return null;
  if (/(Z|[+-]\d\d:\d\d)$/.test(texto)) return Date.parse(texto);
  return Date.parse(texto + 'Z') - fuso * HORA;
}

// O dia do jogo vira às 4h do servidor.
export const diaDoJogo = (quando, fuso) => Math.floor((quando + (fuso - 4) * HORA) / DIA);

// O dia 0 da contagem Unix foi quinta, e a semana dos jogos vira na segunda.
export const semanaDoJogo = (quando, fuso) => Math.floor((diaDoJogo(quando, fuso) + 3) / 7);
