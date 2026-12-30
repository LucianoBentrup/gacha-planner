// O dia vira em São Paulo pra todo mundo, no site e no servidor, senão os dois discordariam.
export const diaDe = (quando) => new Date(quando).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export function somarDias(dia, quantos) {
  const data = new Date(`${dia}T12:00Z`);
  data.setUTCDate(data.getUTCDate() + quantos);
  return data.toISOString().slice(0, 10);
}

// A semana vai de segunda a domingo e leva a data da segunda.
export function periodosDe(dia) {
  const segunda = somarDias(dia, -((new Date(`${dia}T12:00Z`).getUTCDay() + 6) % 7));
  return { dia: `dia ${dia}`, semana: `semana ${segunda}`, mes: `mes ${dia.slice(0, 7)}` };
}
