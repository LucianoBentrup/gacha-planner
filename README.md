# Gacha Planner

por Fairexd Labs

Administra vários gachas num lugar só: o que fecha primeiro, o que já fiz, quantos pulls vou ter no fim do patch e que banner vem pela frente. Não é calculadora de conta nem de build.

Jogos: Zenless Zone Zero, Honkai: Star Rail, Silver Palace, Arknights: Endfield e Wuthering Waves. Em português e inglês. Sem login: o que você marca fica salvo só no seu navegador, e dá pra exportar.

## Rodar

Não tem build nem dependência. Qualquer servidor de arquivos serve:

    python3 -m http.server

`npm test` confere a conta dos pulls e a leitura das fontes (Node 22).

## Publicar

Feito pro Cloudflare Pages: `npm run montar` como comando de build e `dist` como pasta de saída. O site abre em `/gachaplanner`.

O botão de feedback só aparece quando o projeto tem um banco D1 ligado com o nome `BANCO`. Ele guarda o texto, a tela, o idioma e o dia, nada sobre quem escreveu.

## Contagem

Com o mesmo `BANCO`, o site conta quantas pessoas abriram e quantas ligaram algum jogo no dia, na semana (segunda a domingo) e no mês, e quantas fizeram cada evento no mês. O dia vira à meia-noite de São Paulo. O saldo e o resto das marcações não saem do navegador.

O IP só serve pra não contar a mesma pessoa duas vezes. Ele é misturado com o navegador, o item contado e um segredo que o servidor sorteia, e só o resultado é gravado. Cada dia, semana e mês tem o seu segredo. Quando o período acaba, a próxima visita guarda o total e apaga o segredo e os códigos. O navegador guarda o que já foi contado, pra não mandar de novo.

Os números abrem em `/gachaplanner/numeros?chave=...`, com a chave na variável `CHAVE_NUMEROS` do projeto. Sem ela a página não existe.

## Dados

Cada jogo tem um arquivo em `dados/`. O workflow `dados` roda `npm run dados` a cada 6 horas e só faz commit quando algum evento mudou. Se uma fonte falhar, o arquivo daquele jogo fica como estava.

- Data sem fuso é a hora do servidor do jogador; com fuso, vale igual pra todo mundo.
- `valor` nulo é prêmio que ainda não consegui confirmar, e fica fora da conta. Prêmio já preenchido não é trocado: se a fonte discordar, o log avisa.
- `proximos`: próximos patches já conhecidos. Sem data de fim, o site estima 42 dias.
- `ignorar`: nomes que a fonte traz e não interessam, tipo evento de drop em dobro.
- `banners`: `arma` separa a arma do personagem. No ZZZ a arma entra à mão, porque a API usa outro nome. `outroTiro` é o banner que não aceita o tiro normal do jogo.
- `sorteio`: evento de skin, em que o prêmio sai na sorte. Fica fora da conta.
- `ciclo`: endgame que repete a cada tantos dias.
- `login`: quantos dias de login o evento pede. `porDia` é o prêmio de cada dia; sem ele, o total é dividido por igual.

## Fontes

- ZZZ e Star Rail: [api.ennead.cc](https://api.ennead.cc), e os logins do ZZZ no [anúncio oficial de cada versão](https://zenless.hoyoverse.com/en-us/news)
- Silver Palace: avisos do jogo, arquivados em [silver-palace-api-archive](https://github.com/daydreamer-json/silver-palace-api-archive)
- Endfield: [notícias oficiais](https://endfield.gryphline.com/en-us/news) pras datas, [EndSync](https://endsync.vercel.app) pros prêmios
- Wuthering Waves: [Wuthering Waves Wiki](https://wutheringwaves.wiki.gg), sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), com as datas reunidas pelo [gacha-events](https://github.com/AureusX-io/gacha-events)

Projeto de fã, sem ligação com as empresas dos jogos. Nomes e artes são dos donos.
