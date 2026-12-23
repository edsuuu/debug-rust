const BREAKPOINTS = [23, 33];
const VARIAVEIS = {
  parse_line: ['line', 'fields', 'amount', 'customer'],
  group_by_customer: ['line', 'parsed', 'amount', 'customer', 'totals'],
  main: ['totals', 'ana'],
};
const elemento = (id) => document.getElementById(id);
const depurador = document.querySelector('.depurador');
const chamada = depurador.querySelector('[data-linha="23"]');
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const ultimo = PASSOS.length - 1;
const profundidade = (passo) => PASSOS[passo].pilha.length;
const procurar = (condicao) => PASSOS.findIndex((_, indice) => indice > atual && condicao(indice));
let atual = 0;

function criar(nome, texto, classe = '') {
  const novo = document.createElement(nome);
  novo.textContent = texto;
  novo.className = classe;
  return novo;
}

function moverLinha(linha) {
  const antes = depurador.querySelector('.atual');
  const depois = depurador.querySelector(`[data-linha="${linha}"]`);
  const distancia = antes.getBoundingClientRect().top - depois.getBoundingClientRect().top;
  antes.classList.remove('atual');
  antes.removeAttribute('aria-current');
  depois.classList.add('atual');
  depois.setAttribute('aria-current', 'step');
  if (semMovimento.matches) return;
  depois.animate(
    [{ transform: `translateY(${distancia}px)` }, { transform: 'none' }],
    { duration: 240, easing: 'cubic-bezier(.2, .7, .2, 1)', pseudoElement: '::before' },
  );
}

// A transição de parse_line muda o lugar da linha, então a rolagem espera ela acabar.
async function seguirLinha() {
  const parseLine = depurador.querySelector('.dentro');
  await Promise.allSettled(parseLine.getAnimations().map(({ finished }) => finished));
  depurador.querySelector('.atual').scrollIntoView({ block: 'nearest' });
}

function mostrarPilha(pilha) {
  elemento('pilha').replaceChildren(...pilha.toReversed().map(({ funcao, linha }) => {
    const item = criar('li', ` linha ${linha}`);
    item.prepend(criar('span', funcao));
    return item;
  }));
}

function mostrarValores(funcao, variaveis) {
  const anterior = PASSOS.slice(0, atual).findLast((passo) => passo.pilha[0].funcao === funcao);
  elemento('funcao').textContent = funcao;
  elemento('valores').replaceChildren(...VARIAVEIS[funcao].map((nome) => {
    const valor = variaveis[nome];
    const mudou = valor !== undefined && valor !== anterior?.variaveis[nome] ? 'mudou' : '';
    const linha = document.createElement('div');
    linha.append(criar('dt', nome), criar('dd', valor ?? 'sem valor nesta linha', valor === undefined ? 'ausente' : mudou));
    return linha;
  }));
}

function descrever({ funcao, linha }) {
  if (atual === ultimo) return 'Fim do programa. O certo é 50: volte e olhe as aspas em fields.';
  const lugar = funcao === 'parse_line' ? `, dentro de ${funcao}` : '';
  return `Parado na linha ${linha}${lugar}. Passo ${atual + 1} de ${PASSOS.length}.`;
}

function irPara(passo) {
  atual = passo;
  const { pilha, variaveis, saida } = PASSOS[atual];
  const { funcao, linha } = pilha[0];
  const dentro = funcao === 'parse_line';
  moverLinha(linha);
  chamada.classList.toggle('chamada', dentro);
  mostrarPilha(pilha);
  mostrarValores(funcao, variaveis);
  elemento('saida').textContent = saida ?? 'nada ainda';
  elemento('situacao').textContent = descrever(pilha[0]);
  elemento('proxima').firstElementChild.textContent = atual === ultimo ? 'Recomeçar' : 'Próxima linha';
  atualizarBotoes();
  seguirLinha();
}

function atualizarBotoes() {
  const entra = atual < ultimo && profundidade(atual + 1) > profundidade(atual);
  elemento('entrar').setAttribute('aria-disabled', !entra);
  elemento('sair').setAttribute('aria-disabled', PASSOS[atual].pilha[0].funcao !== 'parse_line');
  elemento('continuar').setAttribute('aria-disabled', atual === ultimo);
  elemento('voltar').setAttribute('aria-disabled', atual === 0);
}

const ACOES = {
  entrar: () => atual + 1,
  proxima: () => (atual === ultimo ? 0 : procurar((passo) => profundidade(passo) <= profundidade(atual))),
  sair: () => procurar((passo) => profundidade(passo) < profundidade(atual)),
  continuar: () => {
    const parada = procurar((passo) => BREAKPOINTS.includes(PASSOS[passo].pilha[0].linha));
    return parada === -1 ? ultimo : parada;
  },
  voltar: () => atual - 1,
};

for (const [id, destino] of Object.entries(ACOES)) {
  elemento(id).addEventListener('click', ({ currentTarget }) => {
    if (currentTarget.getAttribute('aria-disabled') !== 'true') irPara(destino());
  });
}

atualizarBotoes();
depurador.querySelector('.controles').hidden = false;
