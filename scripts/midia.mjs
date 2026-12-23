// Grava os prints e o vídeo da página num VS Code de verdade, com perfil e pasta pessoal temporários.
// Rode no Mac, com a VM no ar: node scripts/midia.mjs
// Usa a porta 4593 e a do SSH da VM. A imagem sai da própria janela, então não pede Gravação de Tela.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';

const PORT = 4593;
const VM_PORT = 4590;
const FPS = 12;
const TERMINAL_ROW = 15;
const SHORTCUTS = {
  F13: 'workbench.action.closeSidebar',
  F14: 'workbench.action.terminal.new',
  F15: 'workbench.action.focusActiveEditorGroup',
  F16: 'workbench.action.terminal.focus',
};
const root = realpathSync(new URL('..', import.meta.url));
const temp = mkdtempSync('/private/tmp/stepinto-midia-');
const project = `${temp}/stepinto`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const run = (command, args, options) => execFileSync(command, args, { stdio: ['ignore', 'pipe', 'inherit'], ...options });

function prepare() {
  // Com a tela bloqueada o macOS não desenha janela nenhuma.
  if (run('ioreg', ['-n', 'Root', '-d1']).includes('"CGSSessionScreenIsLocked"=Yes')) throw new Error('a tela está bloqueada');
  run('git', ['clone', '-q', root, project]);
  run('cargo', ['build', '--locked', '--quiet'], { cwd: project });
  mkdirSync(`${temp}/perfil/User`, { recursive: true });
  writeFileSync(`${temp}/.zshrc`, "PROMPT='~/stepinto $ '\nunsetopt PROMPT_SP\n");
  // O alias esconde do vídeo a porta e a chave da VM; o que se digita e o que aparece são da sessão real.
  const ssh = `ssh -F /dev/null -p ${VM_PORT} -i ${root}/.vm/chave -o UserKnownHostsFile=${root}/.vm/known_hosts -o LogLevel=ERROR -t ubuntu@127.0.0.1`;
  const remote = "cd stepinto && PS1='~/stepinto $ ' exec bash --norc";
  writeFileSync(`${temp}/linux`, `#!/bin/bash\nclear\nexec ${ssh} "${remote}"\n`, { mode: 0o755 });
  writeFileSync(`${temp}/perfil/User/keybindings.json`, JSON.stringify(
    Object.entries(SHORTCUTS).map(([key, command]) => ({ key: key.toLowerCase(), command })),
  ));
  writeFileSync(`${temp}/perfil/User/settings.json`, JSON.stringify({
    'workbench.colorTheme': 'Default Dark Modern',
    'workbench.startupEditor': 'none',
    'workbench.statusBar.visible': false,
    'workbench.activityBar.location': 'hidden',
    'workbench.secondarySideBar.defaultVisibility': 'hidden',
    'workbench.layoutControl.enabled': false,
    'workbench.tips.enabled': false,
    'window.commandCenter': false,
    'window.title': '${activeEditorShort} — stepinto',
    'window.restoreWindows': 'none',
    'editor.minimap.enabled': false,
    'editor.stickyScroll.enabled': false,
    'editor.fontSize': 13,
    'terminal.integrated.fontSize': 13,
    'terminal.integrated.shellIntegration.enabled': false,
    'terminal.integrated.initialHint': false,
    'terminal.integrated.cwd': project,
    'terminal.integrated.commandsToSkipShell': Object.values(SHORTCUTS),
    'breadcrumbs.enabled': false,
    'chat.disableAIFeatures': true,
    'extensions.ignoreRecommendations': true,
    'git.enabled': false,
    'security.workspace.trust.enabled': false,
    'telemetry.telemetryLevel': 'off',
    'update.mode': 'none',
  }));
}

function sendProjectToVm() {
  const ssh = ['-F', '/dev/null', '-p', VM_PORT, '-i', `${root}/.vm/chave`, '-o', `UserKnownHostsFile=${root}/.vm/known_hosts`, 'ubuntu@127.0.0.1'];
  run('bash', ['-c', `COPYFILE_DISABLE=1 git -C '${root}' archive --prefix=stepinto/ HEAD | ssh "$@"`, '-', ...ssh,
    'rm -rf ~/stepinto && tar -xf - && cd stepinto && cargo build --locked --quiet --bin ex01_orders']);
}

async function connect() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const pages = await fetch(`http://127.0.0.1:${PORT}/json`).then((reply) => reply.json()).catch(() => []);
    const page = pages.find(({ type, url }) => type === 'page' && url.includes('workbench'));
    if (page) return page.webSocketDebuggerUrl;
    await wait(300);
  }
  throw new Error('o VS Code não abriu');
}

class Editor {
  static async open(url) {
    const editor = new Editor();
    editor.socket = new WebSocket(url);
    editor.pending = new Map();
    editor.frames = [];
    editor.nextId = 0;
    await new Promise((resolve) => { editor.socket.onopen = resolve; });
    editor.socket.onmessage = ({ data }) => editor.receive(JSON.parse(data));
    return editor;
  }

  receive({ id, method, params, result }) {
    if (method === 'Page.screencastFrame') {
      this.frames.push({ time: params.metadata.timestamp, data: params.data });
      this.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
    }
    this.pending.get(id)?.(result);
    this.pending.delete(id);
  }

  send(method, params = {}) {
    this.nextId += 1;
    this.socket.send(JSON.stringify({ id: this.nextId, method, params }));
    return new Promise((resolve, reject) => {
      const limit = setTimeout(() => reject(new Error(`o VS Code não respondeu a ${method}`)), 20000);
      this.pending.set(this.nextId, (result) => {
        clearTimeout(limit);
        resolve(result);
      });
    });
  }

  size(height) {
    return this.send('Emulation.setDeviceMetricsOverride', { width: 1100, height, deviceScaleFactor: 2, mobile: false });
  }

  async key(key, code, keyCode, modifiers = 0, text = undefined) {
    const event = { key, code, windowsVirtualKeyCode: keyCode, modifiers, text };
    await this.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...event });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  }

  async type(text, pause = 0) {
    for (const letter of text) {
      await this.send('Input.insertText', { text: letter });
      await wait(pause);
    }
  }

  enter() {
    return this.key('Enter', 'Enter', 13, 0, '\r');
  }

  async shortcut(key) {
    const event = { key, code: key, windowsVirtualKeyCode: 111 + Number(key.slice(1)) };
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
    await wait(1000);
    // Depois de o foco mudar: sem ver a tecla subir, o terminal descarta o próximo texto.
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  }

  async goToLine(line) {
    await this.key('g', 'KeyG', 71, 2);
    await wait(1000);
    await this.type(String(line));
    await wait(500);
    await this.enter();
    await wait(400);
  }

  async shell(line, pause = 1500, typing = 0) {
    await this.type(line, typing);
    await wait(typing ? 350 : 50);
    await this.enter();
    await wait(pause);
  }

  async print(name, clip) {
    await wait(400);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png', clip });
    writeFileSync(`${root}/site/img/${name}.png`, Buffer.from(data, 'base64'));
  }

  // Só o texto do terminal, sem a área vazia embaixo dele.
  async printTerminal(name, rows) {
    const expression = "document.querySelector('.terminal-wrapper.active .xterm-screen').getBoundingClientRect().toJSON()";
    const { result } = await this.send('Runtime.evaluate', { expression, returnByValue: true });
    const { x, y } = result.value;
    await this.print(name, { x: x - 14, y: y - 8, width: 720, height: rows * TERMINAL_ROW + 24, scale: 1 });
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
    writeFileSync(`${temp}/quadros.txt`, `${list.join('\n')}\n`);
    run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${temp}/quadros.txt`, '-vf', `fps=${FPS},scale=1100:900:flags=lanczos`,
      '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-map_metadata', '-1', file]);
  }
}

async function printMac(editor) {
  await editor.size(720);
  await editor.shortcut('F13');
  await editor.shortcut('F14');
  await wait(2500);
  await editor.shell('cargo run -q --bin ex01_orders');
  await editor.print('01-sintoma');
  for (const [name, command, rows] of [
    ['02-sintoma', 'cargo run -q --bin ex02_stock', 6],
    ['03-panic', 'cargo run -q --bin ex03_report', 6],
    ['04-travado', 'cargo run -q --bin ex04_transfer', 3],
  ]) {
    await editor.shell('clear', 500);
    await editor.shell(command, 2500);
    await editor.printTerminal(name, rows);
  }
  await editor.key('c', 'KeyC', 67, 2);
  await wait(500);
  await editor.shell('clear', 500);
  await editor.shell('./confere.sh 01 resposta 4');
  run('git', ['apply', 'solucoes/01.patch'], { cwd: project });
  await editor.shortcut('F15');
  await editor.goToLine(16);
  await editor.shortcut('F16');
  await editor.print('01-conserto');
  // Compila antes para o print não mostrar o caminho da pasta temporária.
  run('cargo', ['test', '--locked', '--quiet', '--no-run', '--bin', 'ex01_orders'], { cwd: project });
  await editor.shell('clear', 500);
  await editor.shell('./confere.sh 01', 5000);
  await editor.shell('cargo run -q --bin ex01_orders', 2500);
  await editor.print('01-corrigido');
  run('git', ['apply', '-R', 'solucoes/01.patch'], { cwd: project });
}

async function recordGdb(editor) {
  await editor.size(900);
  await editor.shortcut('F15');
  await editor.goToLine(23);
  await editor.shortcut('F16');
  await editor.shell(`${temp}/linux`, 2500);
  await editor.startVideo();
  await wait(800);
  await editor.shell('rust-gdb -q target/debug/ex01_orders', 3500, 45);
  const session = ['break ex01_orders.rs:23', 'run', 'print line', 'step', 'next', 'next', 'print fields', 'finish', 'next',
    'print parsed', 'disable 1', 'break ex01_orders.rs:33', 'continue', 'print totals', 'next', 'next', 'info locals', 'continue'];
  for (const line of session) {
    await editor.shell(line, line.startsWith('print') || line === 'info locals' ? 3200 : 1700, 45);
    // A imagem parada é da mesma sessão do vídeo, no mesmo instante.
    if (line === 'print fields') await editor.print('01-fields');
    if (line === 'print totals') await editor.print('01-totals');
  }
  await wait(2000);
  await editor.saveVideo(`${root}/site/video/ex01.mp4`);
  await editor.shell('quit');
}

let code;
let editor;

async function close() {
  await Promise.race([editor?.send('Browser.close').catch(() => {}), wait(5000)]);
  code?.kill();
  await wait(1500);
  code?.kill('SIGKILL');
  rmSync(temp, { recursive: true, force: true });
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => close().finally(() => process.exit(130)));
try {
  prepare();
  sendProjectToVm();
  const { HOME, PATH } = process.env;
  code = spawn('/Applications/Visual Studio Code.app/Contents/MacOS/Code', [`--user-data-dir=${temp}/perfil`,
    `--extensions-dir=${temp}/extensoes`, `--remote-debugging-port=${PORT}`,
    // Sem isto a janela coberta por outra para de desenhar e a gravação congela.
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes',
    project, '-g', `${project}/src/bin/ex01_orders.rs`], {
    stdio: 'ignore',
    env: { PATH, SHELL: '/bin/zsh', LANG: 'pt_BR.UTF-8', HOME: temp, ZDOTDIR: temp, CARGO_HOME: `${HOME}/.cargo`, RUSTUP_HOME: `${HOME}/.rustup` },
  });
  editor = await Editor.open(await connect());
  await wait(5000);
  await printMac(editor);
  await recordGdb(editor);
} finally {
  await close();
}
