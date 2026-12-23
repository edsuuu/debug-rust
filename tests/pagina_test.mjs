// Confere a página no Chrome sem janela: a linha atual sempre à vista e o contraste do texto.
// Uso: node tests/pagina_test.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';

const PORT = 4594;
const MINIMUM_CONTRAST = 4.5;
const SIZES = [[375, 667], [375, 812], [768, 1024], [920, 700], [1280, 720], [1440, 900]];
const ROUTES = {
  'linha a linha': ['entrar', ...Array(6).fill('proxima'), 'voltar', 'voltar', 'sair', 'proxima', 'proxima', 'entrar'],
  'até o fim': Array(6).fill('continuar'),
};
const page = new URL('../site/index.html', import.meta.url).href;
const temp = mkdtempSync('/private/tmp/stepinto-pagina-');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failures = 0;

// As duas funções abaixo rodam dentro da página.
async function currentLine(button) {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  if (button) document.getElementById(button).click();
  const line = document.querySelector('.atual');
  for (let still = 0, before; still < 10;) {
    await frame();
    const { top } = line.getBoundingClientRect();
    still = top === before && !document.getAnimations().length ? still + 1 : 0;
    before = top;
  }
  const { left, top, bottom } = line.getBoundingClientRect();
  const visible = [top + 1, bottom - 1].every((y) => line.contains(document.elementFromPoint(left + 5, y)));
  const { top: controls } = document.getElementById('proxima').getBoundingClientRect();
  return { line: line.dataset.linha, visible: visible && controls >= 0 && controls < innerHeight, top, bottom, controls, scroll: scrollY };
}

function lowestContrast() {
  const channels = (color) => color.match(/[\d.]+/g).map(Number);
  const luminance = (color) => channels(color).slice(0, 3).map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const isClear = (color) => channels(color)[3] === 0;
  // A faixa da linha atual é um ::before, que o fundo do elemento não mostra.
  const background = (element) => {
    for (let node = element; node; node = node.parentElement) {
      const paints = node.matches('.linhas .atual') ? ['::before', null] : [null];
      const color = paints.map((pseudo) => getComputedStyle(node, pseudo).backgroundColor).find((paint) => !isClear(paint));
      if (color) return color;
    }
    return 'rgb(255, 255, 255)';
  };
  const measured = [...document.querySelectorAll('body *')].filter((element) => element.checkVisibility()).flatMap((element) => {
    const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
    const pseudos = ['::before', '::after'].filter((pseudo) => /\w/.test(getComputedStyle(element, pseudo).content.replace(/^(none|normal)$/, '')));
    return [...(hasText ? [null] : []), ...pseudos].map((pseudo) => {
      const [low, high] = [getComputedStyle(element, pseudo).color, background(element)].map(luminance).sort((a, b) => a - b);
      return { ratio: (high + 0.05) / (low + 0.05), text: `${pseudo ?? ''} ${element.textContent.trim().slice(0, 40)}`, pseudo: Boolean(pseudo) };
    });
  });
  return { ...measured.reduce((lowest, item) => (item.ratio < lowest.ratio ? item : lowest)), pseudos: measured.filter(({ pseudo }) => pseudo).length };
}

function check(passed, message) {
  if (!passed) failures += 1;
  console.log(`${passed ? 'ok   ' : 'FALHA'}  ${message}`);
}

async function connect() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const targets = await fetch(`http://127.0.0.1:${PORT}/json`).then((reply) => reply.json()).catch(() => []);
    const target = targets.find(({ type }) => type === 'page');
    if (target) return target.webSocketDebuggerUrl;
    await wait(300);
  }
  throw new Error('o Chrome não abriu');
}

async function openSocket(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  let nextId = 0;
  await new Promise((resolve) => { socket.onopen = resolve; });
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    pending.get(id)?.(error ?? result);
    pending.delete(id);
  };
  return (method, params = {}) => new Promise((resolve) => {
    nextId += 1;
    pending.set(nextId, resolve);
    socket.send(JSON.stringify({ id: nextId, method, params }));
  });
}

async function run() {
  const send = await openSocket(await connect());
  const evaluate = async (code, ...values) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${code})(...${JSON.stringify(values)})`, awaitPromise: true, returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception.description);
    return result.value;
  };
  const open = async ([width, height], theme, motion) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: motion },
    ] });
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url: page });
    await wait(700);
  };

  for (const size of SIZES) {
    for (const motion of ['no-preference', 'reduce']) {
      for (const [route, buttons] of Object.entries(ROUTES)) {
        await open(size, 'dark', motion);
        const label = `${size.join('x')}, ${motion === 'reduce' ? 'sem' : 'com'} movimento, ${route}`;
        const start = await evaluate(currentLine);
        check(start.scroll === 0, `${label}: abrir a página não rola`);
        const hidden = [];
        for (const button of buttons) {
          const position = await evaluate(currentLine, button);
          if (!position.visible) hidden.push(`${button} parou na ${position.line} (y ${Math.round(position.top)} a ${Math.round(position.bottom)}, botões em ${Math.round(position.controls)})`);
        }
        check(!hidden.length, `${label}: linha atual e botões à vista ${hidden.join('; ')}`);
      }
    }
    for (const theme of ['light', 'dark']) {
      await open(size, theme, 'reduce');
      for (const button of [null, 'entrar']) {
        await evaluate(currentLine, button);
        const { ratio, text, pseudos } = await evaluate(lowestContrast);
        check(ratio >= MINIMUM_CONTRAST, `${size.join('x')}, ${theme}, ${button ? 'dentro de parse_line' : 'ao abrir'}: contraste mínimo ${ratio.toFixed(2)}:1 em "${text}", com ${pseudos} pseudo-elementos de texto`);
      }
    }
  }
}

const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--no-first-run',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${temp}/chrome`, 'about:blank'], { stdio: 'ignore' });

async function close() {
  chrome.kill();
  await wait(1000);
  chrome.kill('SIGKILL');
  rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => close().finally(() => process.exit(130)));
try {
  await run();
} finally {
  await close();
}
process.exit(failures ? 1 : 0);
