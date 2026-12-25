// Grava os prints e o vídeo da página, com sessões reais do terminal ao lado do código.
// Rode no Mac, com a VM no ar: node scripts/midia.mjs
// Usa o Chrome sem janela na porta 4593, então funciona com a tela bloqueada, e o SSH da VM para o GDB.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';

const PORT = 4593;
const VM_PORT = 4590;
const FPS = 12;
const COLUMNS = 132;
const ROWS = 16;
const ROW_HEIGHT = 18;
const SOURCE = 'src/bin/ex01_orders.rs';
const PROMPT = '~/stepinto $ ';
const terminals = [];
const PTY = `import pty, sys
pty.spawn(['/bin/bash', '-c', 'stty cols ${COLUMNS} rows ${ROWS}; PS1="${PROMPT}" exec "$@"', '-'] + sys.argv[1:])`;
const root = realpathSync(new URL('..', import.meta.url));
const temp = mkdtempSync('/private/tmp/stepinto-midia-');
const project = `${temp}/stepinto`;
const ssh = ['-F', '/dev/null', '-p', VM_PORT, '-i', `${root}/.vm/chave`, '-o', `UserKnownHostsFile=${root}/.vm/known_hosts`,
  '-o', 'LogLevel=ERROR', 'ubuntu@127.0.0.1'];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const run = (command, args, options) => execFileSync(command, args, { stdio: ['ignore', 'pipe', 'inherit'], ...options });
const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

const PAGE = `<!doctype html><html lang="pt-BR" data-theme="dark"><meta charset="utf-8"><title>stepinto</title>
<link rel="stylesheet" href="file://${root}/site/style.css">
<style>
body { height: 100vh; padding: 0; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; overflow: hidden; --mono: ui-monospace, Menlo, monospace; }
header { height: 48px; padding: 14px 20px; background: #171a21; border-bottom: 1px solid var(--rule); font: 14px/20px var(--mono); }
.source { overflow: hidden; background: #171a21; font: 14px/20px var(--mono); white-space: pre; }
.source li { display: flex; }
.source span { flex: none; width: 68px; padding-right: 16px; text-align: right; color: var(--muted); }
.source code { font: inherit; }
.source .edited { background: var(--rule); }
.source .stopped, .stopped span { background: var(--current); color: var(--on-current); }
.stopped span { font-weight: 700; }
pre { margin: 0; height: ${ROWS * ROW_HEIGHT + 24}px; padding: 12px 20px; border-top: 1px solid var(--rule); overflow: clip; overflow-clip-margin: content-box;
  display: flex; flex-direction: column; font: 13px/${ROW_HEIGHT}px var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
pre.full { justify-content: flex-end; }
i { display: inline-block; width: 1ch; height: 1.2em; vertical-align: text-bottom; background: var(--text); }
.c1 { font-weight: 700; } .c31 { color: #ff8f8f; } .c32, .c92 { color: #7fd88f; } .c33 { color: var(--current); }
.c34 { color: #86b7ff; } .c35 { color: #d9a5f5; } .c36 { color: #7fd6d6; } .c90 { color: var(--muted); }
</style><header>${SOURCE}</header><ol class="source"></ol><pre></pre></html>`;

// Só o que GDB, bash e cargo usam aqui: cor, modo do readline e retorno de carro. Não é um emulador.
const withoutControls = (output) => output.replace(/\x1b(\[\?\d+[hl]|\[K|\(B)|\r/g, '');
const withoutColors = (output) => output.replace(/\x1b\[[\d;]*m/g, '');

function terminalHtml(output) {
  let active = [];
  return output.split(/(\x1b\[[\d;]*m)/).map((part) => {
    const color = part.match(/^\x1b\[([\d;]*)m$/);
    if (!color) return active.length && part ? `<span class="${active.join(' ')}">${escapeHtml(part)}</span>` : escapeHtml(part);
    const codes = (color[1] || '0').split(';').map(Number);
    active = codes.includes(0) ? [] : active;
    active = [...active, ...codes.filter(Boolean).map((code) => `c${code}`)];
    return '';
  }).join('');
}

class Terminal {
  constructor(screen, command) {
    this.screen = screen;
    this.output = '';
    const { HOME, PATH } = process.env;
    this.process = spawn('/usr/bin/python3', ['-c', PTY, ...command], {
      cwd: project,
      stdio: ['pipe', 'pipe', 'inherit'],
      env: { PATH, HOME: temp, TERM: 'xterm-256color', LANG: 'pt_BR.UTF-8', BASH_SILENCE_DEPRECATION_WARNING: '1',
        CARGO_HOME: `${HOME}/.cargo`, RUSTUP_HOME: `${HOME}/.rustup` },
    });
    terminals.push(this);
    this.process.stdout.setEncoding('utf8').on('data', (text) => {
      this.output += text;
      this.draw();
    });
  }

  draw() {
    const output = withoutControls(this.output);
    // Como num debugger, a linha amarela segue a última parada que o GDB mostrou e some quando o programa acaba.
    const stop = withoutColors(output).match(/.*\n(\d+)\t(?!.*exited normally)/s);
    this.screen.show(terminalHtml(output), stop && Number(stop[1]));
  }

  async ready(prompt) {
    for (let attempt = 0; attempt < 600; attempt += 1) {
      if (withoutColors(withoutControls(this.output)).endsWith(prompt)) return;
      await wait(50);
    }
    throw new Error(`o terminal não voltou para "${prompt}":\n${this.output}`);
  }

  async type(line, typing = 0) {
    for (const letter of line) {
      this.process.stdin.write(letter);
      await wait(typing);
    }
    await wait(typing * 6);
    this.process.stdin.write('\r');
    await wait(150);
  }

  close() {
    this.process.stdin.end();
    this.process.kill();
  }
}

class Screen {
  static async open(url) {
    const screen = new Screen();
    screen.socket = new WebSocket(url);
    screen.pending = new Map();
    screen.frames = [];
    screen.nextId = 0;
    await new Promise((resolve) => { screen.socket.onopen = resolve; });
    screen.socket.onmessage = ({ data }) => screen.receive(JSON.parse(data));
    await screen.send('Page.enable');
    await screen.send('Page.navigate', { url: `file://${temp}/tela.html` });
    await wait(1000);
    return screen;
  }

  receive({ id, method, params, result }) {
    if (method === 'Page.screencastFrame') {
      this.frames.push({ time: params.metadata.timestamp, data: params.data });
      this.send('Page.screencastFrameAck', { sessionId: params.sessionId });
    }
    this.pending.get(id)?.(result);
    this.pending.delete(id);
  }

  send(method, params = {}) {
    this.nextId += 1;
    this.socket.send(JSON.stringify({ id: this.nextId, method, params }));
    return new Promise((resolve) => this.pending.set(this.nextId, resolve));
  }

  evaluate(expression) {
    return this.send('Runtime.evaluate', { expression, returnByValue: true });
  }

  size(height) {
    return this.send('Emulation.setDeviceMetricsOverride', { width: 1100, height, deviceScaleFactor: 2, mobile: false });
  }

  openSource(firstLine, editedLine) {
    const lines = readFileSync(`${project}/${SOURCE}`, 'utf8').trimEnd().split('\n').map((text, index) => {
      const code = escapeHtml(text).replace(/\b(const|enum|fn|for|if|in|let|mut|return|use)\b(?=[^"]*(?:"[^"]*"[^"]*)*$)/g, '<b>$1</b>');
      const edited = index + 1 === editedLine ? ' class="edited"' : '';
      return `<li data-line="${index + 1}"${edited}><span>${index + 1}</span><code>${code}</code></li>`;
    });
    return this.evaluate(`document.querySelector('.source').innerHTML = ${JSON.stringify(lines.join(''))};
      document.querySelector('.source').scrollTop = ${(firstLine - 1) * 20}`);
  }

  show(html, line) {
    return this.evaluate(`{ const pre = document.querySelector('pre'); pre.className = '';
      pre.innerHTML = '<div>' + ${JSON.stringify(html)} + '<i></i></div>';
      if (pre.firstChild.offsetHeight > ${ROWS * ROW_HEIGHT}) pre.className = 'full';
      document.querySelector('.stopped')?.classList.remove('stopped');
      document.querySelector('[data-line="${line}"]')?.classList.add('stopped'); }`);
  }

  async print(name, clip) {
    await wait(300);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png', clip });
    writeFileSync(`${root}/site/img/${name}.png`, Buffer.from(data, 'base64'));
  }

  // Só o texto do terminal, sem a área vazia embaixo dele.
  printTerminal(name, rows) {
    const top = 720 - ROWS * ROW_HEIGHT - 24;
    return this.print(name, { x: 0, y: top + 1, width: 720, height: rows * ROW_HEIGHT + 24, scale: 1 });
  }

  startVideo() {
    this.frames = [];
    return this.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  }

  async saveVideo(file) {
    await this.send('Page.stopScreencast');
    const list = this.frames.map(({ time, data }, index) => {
      const image = `${temp}/${String(index).padStart(5, '0')}.png`;
      writeFileSync(image, Buffer.from(data, 'base64'));
      const next = this.frames[index + 1]?.time ?? time + 2;
      return `file '${image}'\nduration ${(next - time).toFixed(3)}`;
    });
    // O ffmpeg ignora a duração do último quadro; repetido, ele fica na tela.
    writeFileSync(`${temp}/quadros.txt`, `${[...list, list.at(-1)].join('\n')}\n`);
    run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${temp}/quadros.txt`, '-vf', `fps=${FPS},scale=1100:900:flags=lanczos:out_color_matrix=bt709`,
      '-c:v', 'libx264', '-crf', '22', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-map_metadata', '-1', file]);
  }
}

function prepare() {
  run('git', ['clone', '-q', root, project]);
  run('cargo', ['build', '--locked', '--quiet'], { cwd: project });
  run('bash', ['-c', `git -C '${root}' archive --prefix=stepinto/ HEAD | ssh "$@"`, '-', ...ssh,
    'rm -rf ~/stepinto && tar -xf - && cd stepinto && cargo build --locked --quiet --bin ex01_orders']);
  writeFileSync(`${temp}/tela.html`, PAGE);
}

async function connect() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const pages = await fetch(`http://127.0.0.1:${PORT}/json`).then((reply) => reply.json()).catch(() => []);
    const page = pages.find(({ type }) => type === 'page');
    if (page) return page.webSocketDebuggerUrl;
    await wait(300);
  }
  throw new Error('o Chrome não abriu');
}

async function printShell(screen, commands, print) {
  const terminal = new Terminal(screen, ['/bin/bash', '--noprofile', '--norc']);
  await terminal.ready(PROMPT);
  for (const command of commands) {
    await terminal.type(command);
    // O exercício 04 trava de propósito e nunca devolve o prompt.
    await (command.endsWith('ex04_transfer') ? wait(2500) : terminal.ready(PROMPT));
  }
  await print();
  terminal.close();
}

async function printMac(screen) {
  await screen.size(720);
  await screen.openSource(1);
  await printShell(screen, ['cargo run -q --bin ex01_orders'], () => screen.print('01-symptom'));
  await printShell(screen, ['cargo run -q --bin ex02_stock'], () => screen.printTerminal('02-symptom', 6));
  await printShell(screen, ['cargo run -q --bin ex03_report'], () => screen.printTerminal('03-panic', 6));
  await printShell(screen, ['cargo run -q --bin ex04_transfer'], () => screen.printTerminal('04-hang', 3));
  run('git', ['apply', 'solucoes/01.patch'], { cwd: project });
  // Compila antes para o print não mostrar o caminho da pasta temporária.
  run('cargo', ['test', '--locked', '--quiet', '--no-run', '--bin', 'ex01_orders'], { cwd: project });
  await screen.openSource(5, 16);
  await printShell(screen, ['./confere.sh 01 resposta 4'], () => screen.print('01-fix'));
  await printShell(screen, ['./confere.sh 01', 'cargo run -q --bin ex01_orders'], () => screen.print('01-fixed'));
  run('git', ['apply', '-R', 'solucoes/01.patch'], { cwd: project });
}

async function recordGdb(screen) {
  await screen.size(900);
  await screen.openSource(9);
  const terminal = new Terminal(screen, ['ssh', ...ssh.slice(0, -1), '-t', ssh.at(-1),
    `cd stepinto && PS1='${PROMPT}' exec bash --noprofile --norc`]);
  await terminal.ready(PROMPT);
  await screen.startVideo();
  await wait(1000);
  await terminal.type('rust-gdb -q target/debug/ex01_orders', 45);
  await terminal.ready('(gdb) ');
  await wait(1200);
  const session = ['break ex01_orders.rs:23', 'run', 'print line', 'step', 'next', 'next', 'print fields', 'finish', 'next',
    'print parsed', 'disable 1', 'break ex01_orders.rs:33', 'continue', 'print totals', 'next', 'next', 'info locals', 'continue'];
  for (const line of session) {
    await terminal.type(line, 45);
    await terminal.ready('(gdb) ');
    await wait(line.startsWith('print') || line === 'info locals' ? 3000 : 1500);
    // A imagem parada é da mesma sessão do vídeo, no mesmo instante.
    if (line === 'print fields') await screen.print('01-fields');
    if (line === 'print totals') await screen.print('01-totals');
  }
  await wait(2000);
  if (!terminal.output.includes('Total da Ana: 30')) throw new Error(`a sessão não chegou ao fim:\n${terminal.output}`);
  await screen.saveVideo(`${root}/site/video/ex01.mp4`);
  terminal.close();
}

let chrome;

async function close() {
  terminals.forEach((terminal) => terminal.close());
  chrome?.kill();
  await wait(1000);
  chrome?.kill('SIGKILL');
  rmSync(temp, { recursive: true, force: true });
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => close().finally(() => process.exit(130)));
try {
  prepare();
  chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--hide-scrollbars', '--no-first-run',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${temp}/chrome`, 'about:blank'], { stdio: 'ignore' });
  const screen = await Screen.open(await connect());
  await printMac(screen);
  await recordGdb(screen);
  screen.socket.close();
} finally {
  await close();
}
