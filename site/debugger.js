const BREAKPOINTS = [23, 33];
const LAST = STEPS.length - 1;
const byId = (id) => document.getElementById(id);
const program = byId('program');
const dock = document.querySelector('.dock');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const lineOf = (number) => program.querySelector(`[data-line="${number}"]`);
const depth = (step) => STEPS[step].stack.length;
const find = (condition) => STEPS.findIndex((_, step) => step > current && condition(step));
let current = 0;

function grow(frame, from) {
  if (reducedMotion.matches) return;
  frame.style.overflowY = 'clip';
  const animation = frame.animate([{ height: `${from}px` }, { height: `${frame.offsetHeight}px` }], { duration: 160, easing: 'cubic-bezier(.2, 0, 0, 1)' });
  animation.finished.finally(() => { frame.style.overflowY = ''; });
}

function openFrames(stack) {
  const opened = stack.map(({ function: name }) => name);
  for (const frame of program.querySelectorAll('[data-function]')) {
    const isOpen = opened.includes(frame.dataset.function);
    const isOpening = isOpen && frame.classList.contains('is-closed');
    const from = frame.offsetHeight;
    frame.classList.toggle('is-closed', !isOpen);
    if (isOpening) grow(frame, from);
  }
}

function markCurrent(line) {
  const before = document.querySelector('.current');
  before.classList.remove('current');
  before.removeAttribute('aria-current');
  before.querySelector('.values')?.remove();
  line.classList.add('current');
  line.setAttribute('aria-current', 'step');
  document.querySelector('.is-active')?.classList.remove('is-active');
  line.closest('.frame').classList.add('is-active');
}

// Uma linha conta como executada só na volta atual do laço e na chamada atual da função.
function markDone() {
  program.querySelectorAll('.is-done').forEach((line) => line.classList.remove('is-done'));
  for (let level = 1; level <= depth(current); level += 1) {
    let next = STEPS[current].stack.at(-level).line;
    for (let step = current - 1; step >= 0 && depth(step) >= level; step -= 1) {
      const { line } = STEPS[step].stack.at(-level);
      if (line > next) break;
      if (line < next) lineOf(line).classList.add('is-done');
      next = line;
    }
  }
}

function showValues(line) {
  const { stack: [{ function: name }], variables } = STEPS[current];
  const before = STEPS.slice(0, current).findLast(({ stack }) => stack[0].function === name)?.variables ?? {};
  const code = line.querySelector('code').textContent;
  const declared = code.match(/^let (?:mut )?(\w+)/)?.[1];
  const values = document.createElement('span');
  values.className = 'values';
  const isNew = ([variable, value]) => current > 0 && value !== before[variable];
  const known = Object.entries(variables);
  // O que mudou vem primeiro e não encolhe; o que esta linha vai criar vem por último.
  const items = [...known.filter(isNew), ...known.filter((entry) => !isNew(entry)), ...(declared ? [[declared, 'sem valor']] : [])];
  items.forEach(([variable, value], index) => {
    const item = document.createElement('span');
    // O espaço de "Ana " é a pista do exercício: não pode virar quebra de linha.
    item.textContent = `${variable}: ${value.replace(/"[^"]*"/g, (text) => text.replaceAll(' ', '\u00a0'))}`;
    item.style.setProperty('--name', variable.length + 3); // o nome, ": " e as reticências
    item.classList.toggle('is-new', index < known.filter(isNew).length);
    item.classList.toggle('is-used', variable !== declared && new RegExp(`\\b${variable}\\b`).test(code));
    values.append(item);
  });
  if (values.childElementCount) line.append(values);
  markCut();
}

// O valor cortado com reticências aparece inteiro quando recebe foco.
function markCut() {
  const values = program.querySelector('.values');
  if (!values || values === document.activeElement) return;
  const isCut = [...values.children].some((item) => item.scrollWidth > item.clientWidth);
  isCut ? values.setAttribute('tabindex', '0') : values.removeAttribute('tabindex');
}

function describe({ function: name, line }) {
  if (current === LAST) return 'Fim do programa. O certo é 50: recomece e olhe as aspas em fields.';
  return `Parado na linha ${line}${name === 'parse_line' ? ' de parse_line' : ''}. Passo ${current + 1} de ${STEPS.length}.`;
}

function measureDock() {
  document.documentElement.style.setProperty('--dock-height', `${dock.offsetHeight}px`);
}

function updateDock() {
  const { stack: [top], output } = STEPS[current];
  const isEnd = current === LAST;
  byId('status').textContent = describe(top);
  byId('output').textContent = output ?? 'nada ainda';
  byId('next').firstElementChild.textContent = isEnd ? 'Recomeçar' : 'Próxima linha';
  byId('continue').firstElementChild.textContent = isEnd ? 'Ir para a lição 01' : 'Continuar';
  const canEnter = !isEnd && depth(current + 1) > depth(current);
  const suggested = isEnd ? 'continue' : canEnter ? 'enter' : 'next';
  dock.querySelectorAll('.button').forEach((button) => button.classList.toggle('is-primary', button.id === suggested));
  byId('enter').setAttribute('aria-disabled', !canEnter);
  byId('leave').setAttribute('aria-disabled', top.function !== 'parse_line');
  // O texto pode ganhar uma linha: a rolagem precisa da altura nova já neste passo.
  measureDock();
}

function show(step) {
  current = step;
  const { stack } = STEPS[current];
  const line = lineOf(stack[0].line);
  openFrames(stack);
  markCurrent(line);
  markDone();
  showValues(line);
  updateDock();
}

// O degrau que abre muda o lugar da linha, então a rolagem espera ele acabar.
async function follow() {
  await Promise.allSettled(document.getAnimations().map(({ finished }) => finished));
  document.querySelector('.current').scrollIntoView({ block: 'nearest' });
}

function goToFirstLesson() {
  const lesson = byId('licao-01');
  byId('licoes').parentElement.open = true;
  markCurrent(lesson);
  lesson.querySelector('a').focus({ preventScroll: true });
}

const ACTIONS = {
  enter: () => show(current + 1),
  next: () => show(current === LAST ? 0 : find((step) => depth(step) <= depth(current))),
  leave: () => show(find((step) => depth(step) < depth(current))),
  continue: () => {
    if (current === LAST) return goToFirstLesson();
    const stop = find((step) => BREAKPOINTS.includes(STEPS[step].stack[0].line));
    show(stop === -1 ? LAST : stop);
  },
};

for (const [id, action] of Object.entries(ACTIONS)) {
  byId(id).addEventListener('click', ({ currentTarget }) => {
    if (currentTarget.getAttribute('aria-disabled') === 'true') return;
    action();
    follow();
  });
}

function openTarget() {
  const details = byId(location.hash.slice(1))?.closest('details');
  if (details) details.open = true;
}

for (const details of document.querySelectorAll('.file > details')) {
  details.open = false;
  details.addEventListener('toggle', () => details.open && grow(details.querySelector('.frame'), 0));
}

show(0);
dock.hidden = false;
openTarget();
addEventListener('hashchange', openTarget);
addEventListener('resize', markCut);
document.fonts.ready.then(markCut);
new IntersectionObserver(([entry]) => dock.classList.toggle('is-away', !entry.isIntersecting)).observe(program);
new ResizeObserver(measureDock).observe(dock);
