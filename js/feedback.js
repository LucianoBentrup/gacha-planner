import { textos } from './textos.js';

const botao = document.querySelector('#abrir-feedback');
const formulario = document.querySelector('#feedback');
const [dica, texto, enviar] = ['label', 'textarea', 'button'].map((parte) => formulario.querySelector(parte));

export function traduzirFeedback(idioma) {
  const t = textos(idioma);
  botao.textContent = t.achouErro;
  dica.textContent = t.feedbackDica;
  enviar.textContent = t.enviar;
}

// O botão só aparece onde existe servidor pra guardar a mensagem.
export async function ligarFeedback(onde, avisar) {
  const temServidor = await fetch('feedback').then((r) => r.status === 204, () => false);
  if (!temServidor) return;
  botao.hidden = false;

  botao.addEventListener('click', () => {
    formulario.hidden = !formulario.hidden;
    if (!formulario.hidden) texto.focus();
  });

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const t = textos(onde().idioma);
    enviar.disabled = true;
    const corpo = JSON.stringify({ texto: texto.value, ...onde() });
    const foi = await fetch('feedback', { method: 'POST', body: corpo }).then((r) => r.ok, () => false);
    enviar.disabled = false;
    avisar(foi ? t.enviado : t.naoEnviou);
    if (!foi) return;
    formulario.reset();
    formulario.hidden = true;
  });
}
