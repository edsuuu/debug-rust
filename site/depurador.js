const BREAKPOINTS = [23, 33];
const depurador = document.querySelector('.depurador');
const situacao = document.getElementById('situacao');
const saida = document.getElementById('saida');
const proxima = document.getElementById('proxima');
const continuar = document.getElementById('continuar');
const voltar = document.getElementById('voltar');
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const ultimo = PASSOS.length - 1;
let atual = 0;

function moverLinha(linha) {
  const antes = depurador.querySelector('.atual');
  const depois = depurador.querySelector(`[data-linha="${linha}"]`);
  antes.classList.remove('atual');
  antes.removeAttribute('aria-current');
  depois.classList.add('atual');
  depois.setAttribute('aria-current', 'step');
  if (semMovimento.matches) return;
  depois.animate(
    [{ transform: `translateY(${antes.offsetTop - depois.offsetTop}px)` }, { transform: 'none' }],
    { duration: 220, easing: 'cubic-bezier(.2, .7, .2, 1)', pseudoElement: '::before' },
  );
}

function mostrarValores(variaveis) {
  for (const campo of depurador.querySelectorAll('[data-variavel]')) {
    const valor = variaveis[campo.dataset.variavel];
    const texto = valor ?? 'não existe nesta linha';
    campo.classList.toggle('mudou', valor !== undefined && texto !== campo.textContent);
    campo.classList.toggle('ausente', valor === undefined);
    campo.textContent = texto;
  }
}

function irPara(passo) {
  atual = Math.min(Math.max(passo, 0), ultimo);
  const { linha, variaveis, saida: impresso } = PASSOS[atual];
  const terminou = atual === ultimo;
  moverLinha(linha);
  mostrarValores(variaveis);
  saida.textContent = impresso ?? 'nada ainda';
  situacao.textContent = terminou
    ? 'Fim do programa. O certo é 50: volte e compare as chaves de totals.'
    : `Parado na linha ${linha}. Passo ${atual + 1} de ${PASSOS.length}.`;
  proxima.textContent = terminou ? 'Recomeçar' : 'Próxima linha';
  continuar.setAttribute('aria-disabled', terminou);
  voltar.setAttribute('aria-disabled', atual === 0);
}

proxima.addEventListener('click', () => irPara(atual === ultimo ? 0 : atual + 1));
voltar.addEventListener('click', () => irPara(atual - 1));
continuar.addEventListener('click', () => {
  const parada = PASSOS.findIndex((passo, indice) => indice > atual && BREAKPOINTS.includes(passo.linha));
  irPara(parada === -1 ? ultimo : parada);
});

voltar.setAttribute('aria-disabled', 'true');
depurador.querySelector('.controles').hidden = false;
