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

// Prêmio de cada dia de login. Quando a fonte só dá o total, divide por igual.
export function premioPorDia({ login, porDia, valor, tiros }) {
  const campo = tiros ? 'tiros' : 'valor';
  const total = tiros || valor || 0;
  if (porDia?.reduce((soma, n) => soma + n, 0) === total) return porDia.map((n) => ({ [campo]: n }));
  const ate = (dia) => Math.round((total * dia) / login);
  return Array.from({ length: login }, (_, i) => ({ [campo]: ate(i + 1) - ate(i) }));
}

// Quando cada dia de login foi marcado. Marcação feita antes de existir contagem de dias vale por todos.
export const diasMarcados = ({ login, marca }) =>
  marca?.dias ?? (marca?.estado === 'feito' ? Array(login).fill(marca.em) : []);

// Quantos dias de login ainda dá pra pegar até o prazo.
export function diasPossiveis(evento, fuso, agora, limite = Infinity) {
  const fim = Math.min(evento.fim ?? Infinity, limite);
  if (fim === Infinity) return Infinity;
  const pegouHoje = diasMarcados(evento).some((em) => diaDoJogo(em, fuso) === diaDoJogo(agora, fuso));
  const comeco = Math.max(agora, evento.inicio ?? 0);
  return Math.max(0, diaDoJogo(fim - 1, fuso) - diaDoJogo(comeco, fuso) + (pegouHoje ? 0 : 1));
}

const somar = (lista) =>
  lista.reduce((soma, { valor, tiros }) => ({ valor: soma.valor + (valor ?? 0), tiros: soma.tiros + (tiros ?? 0) }), { valor: 0, tiros: 0 });

const ganho = (evento, desde) => {
  if (evento.login > 1) {
    const dias = diasMarcados(evento);
    return somar(premioPorDia(evento).filter((_, i) => dias[i] > desde));
  }
  return somar(evento.marca?.estado === 'feito' && evento.marca.em > desde ? [evento] : []);
};

// O prêmio marcado antes do último saldo digitado já está dentro dele, então desmarcar tira de lá.
export function trocarMarca(conta, evento, marca) {
  const dentroDoSaldo = (qual) => {
    const tudo = ganho({ ...evento, marca: qual }, -1);
    const depois = ganho({ ...evento, marca: qual }, conta.saldoEm);
    return { valor: tudo.valor - depois.valor, tiros: tudo.tiros - depois.tiros };
  };
  const antes = dentroDoSaldo(evento.marca);
  const agora = dentroDoSaldo(marca);
  return {
    ...conta,
    saldo: Math.max(0, conta.saldo - antes.valor + agora.valor),
    tiros: Math.max(0, conta.tiros - antes.tiros + agora.tiros),
  };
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

// Banner com as mesmas datas vira uma linha só, com os personagens juntos.
export function bannersDoJogo(jogo, { banners = [] }, servidor, agora) {
  const fuso = jogo.servidores[servidor];
  const janelas = new Map();
  for (const { nome, arma, inicio, fim, previsto, semData, outroTiro } of banners) {
    const janela = { inicio: instante(inicio, fuso), fim: instante(fim, fuso), previsto, semData, outroTiro, nomes: [], armas: [] };
    if (janela.fim === null ? janela.inicio <= agora : janela.fim <= agora) continue;
    const chave = `${janela.inicio}/${janela.fim}/${outroTiro}`;
    if (!janelas.has(chave)) janelas.set(chave, janela);
    janelas.get(chave)[arma ? 'armas' : 'nomes'].push(nome);
  }
  const futuro = (janela) => janela.inicio > agora;
  return [...janelas.values()].sort((a, b) => futuro(a) - futuro(b) || (futuro(a) ? a.inicio - b.inicio : a.fim - b.fim));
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

  const feito = somar(eventos.map((e) => ganho(e, conta.saldoEm)));
  const pendentes = eventos.filter((e) => !e.marca?.estado && !e.venceu && (e.inicio === null || e.inicio < fimPatch));
  const aGanhar = somar(
    pendentes.flatMap((e) => {
      if (!(e.login > 1)) return [e];
      const pegos = diasMarcados(e).length;
      return premioPorDia(e).slice(pegos, pegos + diasPossiveis(e, fuso, agora, fimPatch));
    }),
  );

  const tem = {
    moeda: conta.saldo + diasFeitos * dados.diaria + semanasPassadas * porSemana + feito.valor,
    tiros: conta.tiros + feito.tiros,
  };
  const falta = {
    diarias: conta.diariaAuto ? diasPrevistos * dados.diaria : 0,
    semanais: semanasFaltam * porSemana,
    eventos: aGanhar.valor,
    tiros: aGanhar.tiros,
  };
  const extra = conta.extra * (jogo.extra?.vale ?? 0);
  const moedaNoFim = tem.moeda + extra + falta.diarias + falta.semanais + falta.eventos;

  return {
    tem,
    falta,
    extra,
    arma: jogo.arma ? Math.floor(conta.arma / jogo.arma.custo) * jogo.arma.pulls : 0,
    hoje: emPulls(tem.moeda + extra, tem.tiros, jogo),
    noFim: Math.floor(emPulls(moedaNoFim, tem.tiros + falta.tiros, jogo)),
    diasPrevistos,
    semanasFaltam,
    patch,
    pendentes: pendentes.length,
    semValor: pendentes.filter((e) => e.valor === null).length,
    podePerder: diasFeitos + diasPrevistos > 0,
  };
}

const emPulls = (moeda, tiros, jogo) => Math.max(0, moeda / jogo.custo) + tiros;
