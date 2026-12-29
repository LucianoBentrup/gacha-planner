// Texto de uma seção da página, do título dela até o próximo. O que vem antes do primeiro título fica fora.
export function secao(html, titulo) {
  const parte = html.split(/<h[1-6]\b[^>]*>/).slice(1).find((trecho) => limpar(trecho).startsWith(titulo));
  return parte ? limpar(parte) : '';
}

const limpar = (html) =>
  html
    .replace(/<(script|style)\b.*?<\/\1>/gs, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&times;/g, '×')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const LIMITE = 10_000;

export function quantidade(achado) {
  const n = Number(achado?.[1].replaceAll(',', ''));
  return n > 0 && n <= LIMITE ? n : undefined;
}
