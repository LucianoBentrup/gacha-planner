import { DIA, instante, diaDoJogo, semanaDoJogo } from './tempo.js';

const DURACAO_PATCH = 42 * DIA;

// Quando o patch acaba, segue pro próximo sozinho; sem data conhecida, estima as 6 semanas de sempre.
export function patchAtual({ patch, proximos = [] }, fuso, agora) {
  const fila = [...proximos];
  let atual = { ...patch, fim: instante(patch.fim, fuso) };
  while (atual.fim <= agora) {
    const { nome = null, fim, previsto = !fim } = fila.shift() ?? {};
    atual = { nome, previsto, fim: instante(fim, fuso) ?? atual.fim + DURACAO_PATCH };
  }
  return { ...atual, seguinte: fila[0]?.nome ?? null };
}

export function eventosDoJogo(jogo, dados, servidor, marcas, agora) {
  const fuso = jogo.servidores[servidor];
  const fimPatch = patchAtual(dados, fuso, agora).fim;
  const abertos = [...dados.eventos, ...dados.endgame].flatMap((evento) => {
    const inicio = instante(evento.inicio, fuso);
    const fim = instante(evento.fim, fuso);
    if (!evento.ciclo) return [{ ...evento, inicio, fim }];

    const rodadas = [];
    for (let n = 0; inicio + n * evento.ciclo * DIA < fimPatch; n++) {
      const comeco = inicio + n * evento.ciclo * DIA;
      const data = new Date(comeco + fuso * 3600e3).toISOString().slice(0, 10);
      rodadas.push({ ...evento, id: `${evento.id}@${data}`, inicio: comeco, fim: fim + n * evento.ciclo * DIA });
    }
    return rodadas;
  });

  return abertos
    .map((evento) => {
      const chave = `${jogo.id}/${evento.id}`;
      return { ...evento, chave, jogo, marca: marcas[chave], venceu: evento.fim !== null && evento.fim <= agora };
    })
    .sort((a, b) => (a.fim ?? Infinity) - (b.fim ?? Infinity));
}

export function preverPulls(jogo, dados, conta, eventos, agora) {
  const fuso = jogo.servidores[conta.servidor];
  const patch = patchAtual(dados, fuso, agora);
  const fimPatch = patch.fim;

  const diasPassados = Math.max(0, diaDoJogo(agora, fuso) - diaDoJogo(conta.saldoEm, fuso));
  const diasFaltam = diaDoJogo(fimPatch, fuso) - diaDoJogo(agora, fuso);
  const semanasPassadas = Math.max(0, semanaDoJogo(agora, fuso) - semanaDoJogo(conta.saldoEm, fuso));
  const semanasFaltam = semanaDoJogo(fimPatch, fuso) - semanaDoJogo(agora, fuso);

  const porSemana = dados.semanais
    .filter((item) => !conta.semanaisFora.includes(item.id))
    .reduce((soma, item) => soma + item.valor, 0);

  const perdidos = Math.min(conta.diasPerdidos, diasPassados);
  const diasPrevistos = Math.max(0, diasFaltam - (conta.diasPerdidos - perdidos));
  const diasFeitos = conta.diariaAuto
    ? diasPassados - perdidos
    : Object.values(conta.diasMarcados).filter((quando) => quando > conta.saldoEm).length;

  // O que foi feito antes do último saldo digitado já está dentro dele.
  const feitos = eventos.filter((e) => e.marca?.estado === 'feito' && e.marca.em > conta.saldoEm);
  const pendentes = eventos.filter((e) => !e.marca && !e.venceu && (e.inicio === null || e.inicio < fimPatch));
  const somar = (lista, campo) => lista.reduce((soma, e) => soma + (e[campo] ?? 0), 0);

  const tem = {
    moeda: conta.saldo + diasFeitos * dados.diaria + semanasPassadas * porSemana + somar(feitos, 'valor'),
    tiros: conta.tiros + somar(feitos, 'tiros'),
  };
  const falta = {
    diarias: conta.diariaAuto ? diasPrevistos * dados.diaria : 0,
    semanais: semanasFaltam * porSemana,
    eventos: somar(pendentes, 'valor'),
    tiros: somar(pendentes, 'tiros'),
  };
  const moedaNoFim = tem.moeda + falta.diarias + falta.semanais + falta.eventos;

  return {
    tem,
    falta,
    hoje: emPulls(tem.moeda, tem.tiros, jogo),
    noFim: emPulls(moedaNoFim, tem.tiros + falta.tiros, jogo),
    diasPrevistos,
    semanasFaltam,
    patch,
    pendentes: pendentes.length,
    semValor: pendentes.filter((e) => e.valor === null).length,
    podePerder: diasFeitos + diasPrevistos > 0,
  };
}

const emPulls = (moeda, tiros, jogo) => Math.max(0, Math.floor(moeda / jogo.custo)) + tiros;
