// O `id` é o dia em que a temporada abriu, porque o fim às vezes muda e quem já marcou perderia a marca.
export const passe = (jogo, nome) => ({
  url: 'https://raw.githubusercontent.com/AureusX-io/gacha-events/HEAD/events.json',
  ler({ events }, _dados, agora) {
    const data = (texto, fuso) => texto.replace(' ', 'T') + (fuso === null ? '' : `${fuso < 0 ? '-' : '+'}${String(Math.abs(fuso)).padStart(2, '0')}:00`);
    const emMs = (texto) => Date.parse(`${texto.replace(' ', 'T')}Z`);
    const aberta = events.find((e) => e.game === jogo && e.name === nome && e.end && emMs(e.start) <= agora && emMs(e.end) > agora);
    return { passe: aberta && { id: aberta.start.slice(0, 10), fim: data(aberta.end, aberta.endZone) } };
  },
});
