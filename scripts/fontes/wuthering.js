import { limpar, quantidade, secao } from '../premios.js';

// Datas da wiki (CC BY-SA), reunidas pelo gacha-events. O prêmio está na página de cada evento.
const pagina = (nome) => `https://wutheringwaves.wiki.gg/wiki/${encodeURI(nome.replaceAll(' ', '_')).replace(/[?#]/g, encodeURIComponent)}`;

const data = (texto, fuso) => {
  if (!texto) return undefined;
  const sinal = fuso < 0 ? '-' : '+';
  return texto.replace(' ', 'T') + (fuso === null ? '' : `${sinal}${String(Math.abs(fuso)).padStart(2, '0')}:00`);
};

// Página com data no fim do nome é banner, que se repete.
const ehBanner = (id) => /\/\d{4}-\d\d-\d\d/.test(id);

// Evento que volta usa a mesma página, e ela pode ainda estar com a edição passada.
const ehDestaEdicao = (html, { inicio, fim }) =>
  [inicio, fim].filter(Boolean).some((texto) => {
    const dia = texto.slice(0, 10);
    const porExtenso = new Date(dia).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
    return html.includes(porExtenso) || html.includes(dia) || html.includes(dia.replaceAll('-', '/'));
  });

export const wuthering = {
  url: 'https://raw.githubusercontent.com/AureusX-io/gacha-events/HEAD/events.json',
  ler({ events }) {
    const daqui = events
      .filter((e) => e.game === 'wuwa' && e.place !== 'irl')
      .map((e) => ({ id: e.id, nome: e.name, inicio: data(e.start, e.startZone), fim: data(e.end, e.endZone) }));
    return {
      eventos: daqui.filter((e) => !ehBanner(e.id)).map(({ id, ...e }) => ({ ...e, pagina: pagina(e.nome) })),
      banners: daqui
        .filter((e) => ehBanner(e.id))
        .map(({ id, nome, inicio, fim }) => {
          const arma = nome.match(/^Absolute Pulsation: (.+)/)?.[1];
          return arma ? { nome: arma, arma: true, inicio, fim } : { id: nome, inicio, fim, pagina: pagina(id.slice('wuwa/'.length)) };
        }),
    };
  },
  // O banner tem título próprio, e quem está nele só aparece na página.
  personagem: (html) => limpar(html).match(/5-star Resonators?: (.+?) 4-star/)?.[1],
  premio(html, evento) {
    if (!ehDestaEdicao(html, evento)) return {};
    const texto = secao(html, 'Total Rewards');
    const tiros = quantidade(texto.match(/([\d,]+) Radiant Tide/));
    return { valor: quantidade(texto.match(/([\d,]+) Astrite/)) ?? (tiros && 0), tiros };
  },
};
