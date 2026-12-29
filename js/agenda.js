import { DIA } from './tempo.js';
import { textos, dataCurta } from './textos.js';

const dataSemHora = (quando) => {
  const d = new Date(quando);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('');
};

// Fica na véspera porque o link da agenda não garante lembrete: quem olhar o dia ainda tem tempo.
export function linkAgenda(evento, idioma, agora) {
  const t = textos(idioma);
  const vespera = Math.max(evento.fim - DIA, agora);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: t.agendaTitulo(evento.nome, evento.jogo.sigla),
    dates: `${dataSemHora(vespera)}/${dataSemHora(vespera + DIA)}`,
    details: t.agendaPrazo(dataCurta(evento.fim, idioma)) + (evento.previsto ? ` (${t.dataPrevista})` : ''),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
