// Texto de uma seção da página, do título dela até o próximo. O que vem antes do primeiro título fica fora.
export function secao(html, titulo) {
  const parte = html.split(/<h[1-6]\b[^>]*>/).slice(1).find((trecho) => limpar(trecho).startsWith(titulo));
  return parte ? limpar(parte) : '';
}

export const limpar = (html) =>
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

// Um parágrafo por linha.
export const paraLinhas = (html) =>
  html
    .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((linha) => linha.trim())
    .filter(Boolean);
