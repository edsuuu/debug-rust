// A página de site/ e o design system em seis larguras, nos dois temas, com e sem movimento, nos três navegadores.
// SHOTS=<pasta> grava os prints, só no Chromium. SITE_URL=<endereço> confere a página já publicada.
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const sizes = [[320, 568], [375, 812], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
// Janela baixa é onde a linha atual some atrás dos botões ou sai da tela.
const shortSizes = [[375, 667], [920, 700], [1280, 720]];
const publishedUrl = process.env.SITE_URL;
const siteUrl = publishedUrl ?? 'http://stepinto.test/site/index.html';
const pages = [
    { name: 'page', url: siteUrl },
    ...(publishedUrl ? [] : [{ name: 'design-system', url: 'http://stepinto.test/docs/design/design-system.html' }]),
];
const states = [
    { name: 'open', clicks: [] },
    { name: 'inside', clicks: ['entrar', ...Array(5).fill('proxima')] },
    { name: 'end', clicks: Array(7).fill('continuar') },
];
const controlSelector = 'a[href], button, video, [tabindex="0"]';

let problems: string[];

test.beforeEach(async ({ page, context }) => {
    problems = [];
    page.on('pageerror', (error) => problems.push(`erro na página: ${error.message}`));
    page.on('console', (message) => message.type() === 'error' && problems.push(`erro no console: ${message.text()}`));
    page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} em ${response.url()}`));

    if (publishedUrl) {
        return;
    }

    // Os arquivos saem direto do disco: sem servidor, sem porta e sem rede.
    await context.route(/^https?:/, (route) => {
        const { hostname, pathname } = new URL(route.request().url());

        return hostname === 'stepinto.test' ? route.fulfill({ path: join(import.meta.dirname, '..', pathname) }) : route.abort();
    });
});

test.afterEach(() => expect(problems).toEqual([]));

// Roda dentro da página e devolve o que está errado em `scopeSelector`.
async function inspect({ isReduced, scopeSelector, controlSelector }: { isReduced: boolean, scopeSelector: string, controlSelector: string }) {
    type Box = { owner: Element, pin: Element | null, left: number, top: number, right: number, bottom: number };

    const found = new Set<string>();
    const root = document.documentElement;
    const scope = document.querySelector(scopeSelector)!;
    const describe = (node: Element) => `${node.tagName.toLowerCase()} "${(node.getAttribute('aria-label') ?? node.getAttribute('alt') ?? node.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
    const paint = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const ancestors = (node: Element) => {
        const list: Element[] = [];

        for (let each: Element | null = node; each; each = each.parentElement) {
            list.push(each);
        }

        return list;
    };

    const isSkipLink = (node: Element) => node.matches('.pula');
    // Tudo que some da vista de propósito está aqui; o resto escondido é defeito.
    const isHiddenOnPurpose = (node: Element) => (isSkipLink(node) && node !== document.activeElement)
        || Boolean(node.closest('.linhas > :not(.chamada) + .dentro')) // parse_line, enquanto a execução não entra nela
        || (innerWidth <= 900 && Boolean(node.closest('.linhas:has(> .chamada) > li:nth-last-child(-n+6)'))) // a main, enquanto a execução está em parse_line
        || (innerWidth <= 640 && Boolean(node.closest('.controles code, .empilha thead'))); // nome do comando no botão; cabeçalho, que segue para leitor de tela
    const isShown = (node: Element) => {
        if (isHiddenOnPurpose(node)) {
            return false;
        }

        const isVisible = node.checkVisibility({ visibilityProperty: true, opacityProperty: true });

        if (!isVisible) {
            found.add(`escondido: ${describe(node)}`);
        }

        return isVisible;
    };

    await paint();
    const animations = document.getAnimations();

    if (isReduced && animations.length) {
        found.add(`movimento com prefers-reduced-motion: ${animations.length} animações`);
    }

    animations.forEach((animation) => animation.finish());

    for (const image of scope.querySelectorAll('img')) {
        image.loading = 'eager';
        await image.decode().catch(() => {});

        if (!image.naturalWidth) {
            found.add(`imagem quebrada: ${image.src}`);
        }

        isShown(image);
    }

    await document.fonts.ready;

    if (![...document.fonts].some((face) => face.family.includes('Martian Mono') && face.status === 'loaded')) {
        found.add('fonte não carregou: Martian Mono');
    }

    scrollTo({ top: 0, behavior: 'instant' });
    await paint();

    if (root.scrollWidth > root.clientWidth) {
        found.add(`rolagem lateral: ${root.scrollWidth} em ${root.clientWidth} px`);
    }

    // A barra de botões gruda na tela e passa por cima do código: quem está nela anda junto com ela.
    const pinOf = (node: Element) => ancestors(node).find((each) => getComputedStyle(each).position === 'sticky') ?? null;

    const words: (Box & { text: Node })[] = [];
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);

    while (walker.nextNode()) {
        const text = walker.currentNode as Text;
        const owner = text.parentElement!;

        if (!text.data.trim() || !isShown(owner)) {
            continue;
        }

        const above = ancestors(owner).map((each) => ({ box: each.getBoundingClientRect(), style: getComputedStyle(each) }));
        const { box: edge } = above.find(({ style }) => style.display !== 'inline')!;
        const range = document.createRange();

        // Palavra por palavra: o espaço no fim da linha passa da borda sem aparecer.
        const rects = [...text.data.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
            range.setStart(text, index);
            range.setEnd(text, index + word.length);
            const parts = [...range.getClientRects()].filter(({ width, height }) => width >= 1 && height >= 1);

            if (!parts.length) {
                found.add(`escondido: ${describe(owner)}`);
            }

            // Código e endereço podem quebrar em qualquer letra; palavra comum, não.
            if (/^[\p{L}\p{N}]{2,20}[.,:;?!]?$/u.test(word) && new Set(parts.map(({ top }) => Math.round(top))).size > 1) {
                found.add(`palavra partida: ${word}`);
            }

            return parts;
        });

        for (const { left, top, right, bottom } of rects) {
            if (left < -1 || right > innerWidth + 1) {
                found.add(`texto fora da tela: ${describe(owner)}`);
            }

            if (left < edge.left - 1 || right > edge.right + 1) {
                found.add(`texto vaza da caixa: ${describe(owner)}`);
            }

            const isCut = above.some(({ box, style }) => (style.overflowX !== 'visible' && (left < box.left - 1 || right > box.right + 1)) || (style.overflowY !== 'visible' && (top < box.top - 1 || bottom > box.bottom + 1)));

            if (isCut) {
                found.add(`texto cortado: ${describe(owner)}`);
            }

            words.push({ text, owner, pin: pinOf(owner), left, top, right, bottom });
        }
    }

    // O retângulo da palavra inclui a folga da fonte, tirada aqui: só conta letra em cima de letra.
    const inked = words.filter(({ owner }) => !isSkipLink(owner)).map((word) => {
        const slack = (word.bottom - word.top) / 4;

        return { ...word, top: word.top + slack, bottom: word.bottom - slack };
    }).sort((first, second) => first.top - second.top);

    inked.forEach((word, position) => {
        for (const other of inked.slice(position + 1)) {
            if (other.top >= word.bottom) {
                break;
            }

            if (other.text !== word.text && other.pin === word.pin && other.left < word.right - 1 && word.left < other.right - 1) {
                found.add(`texto sobreposto: ${describe(word.owner)} e ${describe(other.owner)}`);
            }
        }
    });

    const controls: Box[] = [];

    for (const control of scope.querySelectorAll(controlSelector)) {
        if (!isShown(control)) {
            continue;
        }

        const box = control.getBoundingClientRect();
        // Link no meio de uma frase tem a altura da linha: é a exceção "inline" da WCAG 2.5.8.
        const isInSentence = getComputedStyle(control).display === 'inline' && control.parentElement!.textContent!.trim() !== control.textContent!.trim();

        if (!isInSentence && (box.width < 23.99 || box.height < 23.99)) {
            found.add(`alvo menor que 24 px: ${describe(control)} ${Math.round(box.width)}x${Math.round(box.height)}`);
        }

        if (box.left < -1 || box.right > innerWidth + 1) {
            found.add(`controle fora da tela: ${describe(control)}`);
        }

        const [{ left, top, right, bottom }] = control.getClientRects();
        controls.push({ owner: control, pin: pinOf(control), left, top, right, bottom });
    }

    // Desce a página inteira: cada palavra e cada controle precisa ficar por cima em alguma altura da rolagem.
    const pinTops = new Map([...words, ...controls].filter(({ pin }) => pin).map(({ pin }) => [pin!, pin!.getBoundingClientRect().top]));
    const covers = new Map<Box, string>();
    let pending: Box[] = [...words, ...controls];

    for (let offset = 0; pending.length; offset += innerHeight * 0.4) {
        scrollTo({ top: offset, behavior: 'instant' });
        const moves = new Map([...pinTops].map(([pin, top]) => [pin, pin.getBoundingClientRect().top - top]));

        pending = pending.filter((each) => {
            const y = (each.top + each.bottom) / 2 + (each.pin ? moves.get(each.pin)! : -scrollY);

            if (y <= 1 || y >= innerHeight - 1) {
                return true;
            }

            const above = document.elementFromPoint((each.left + each.right) / 2, y);

            if (above && (each.owner.contains(above) || isSkipLink(above))) {
                return false;
            }

            covers.set(each, above ? describe(above) : 'nada');

            return true;
        });

        if (scrollY + 1 < offset) {
            break;
        }
    }

    pending.forEach((each) => found.add(covers.has(each) ? `coberto: ${describe(each.owner)} por ${covers.get(each)}` : `inalcançável com a rolagem: ${describe(each.owner)}`));
    scrollTo({ top: 0, behavior: 'instant' });

    // Contraste AA com as cores calculadas. A página só usa cor sólida, então basta o primeiro fundo pintado.
    const luminance = (color: string) => {
        const [red, green, blue] = color.match(/[\d.]+/g)!.slice(0, 3).map((value) => Number(value) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));

        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    // A faixa da linha atual é um ::before, que o fundo do elemento não mostra.
    const paperOf = (node: Element) => ancestors(node).flatMap((each) => [...(each.matches('.linhas .atual') ? [getComputedStyle(each, '::before')] : []), getComputedStyle(each)])
        .map(({ backgroundColor }) => backgroundColor).find((color) => color !== 'rgba(0, 0, 0, 0)') ?? 'rgb(255, 255, 255)';
    const checkContrast = (owner: Element, { color, fontSize, fontWeight }: CSSStyleDeclaration, label: string) => {
        const pixels = parseFloat(fontSize);
        const minimum = pixels >= 24 || (pixels >= 18.66 && Number(fontWeight) >= 700) ? 3 : 4.5;
        const [high, low] = [luminance(color), luminance(paperOf(owner))].sort((first, second) => second - first);
        const ratio = (high + 0.05) / (low + 0.05);

        if (ratio < minimum) {
            found.add(`contraste ${ratio.toFixed(2)}, mínimo ${minimum}: ${label}${describe(owner)}`);
        }
    };

    new Set(words.map(({ owner }) => owner)).forEach((owner) => checkContrast(owner, getComputedStyle(owner), ''));

    // Os rótulos LLDB, GDB e VS Code da cola no celular são ::before.
    for (const cell of scope.querySelectorAll('[data-rotulo]')) {
        const label = getComputedStyle(cell, '::before');

        if (!['none', 'normal'].includes(label.content)) {
            checkContrast(cell, label, 'rótulo de ');
        }
    }

    return [...found];
}

const check = (page: Page, isReduced: boolean, scopeSelector = 'body') => page.evaluate(inspect, { isReduced, scopeSelector, controlSelector });

async function open(page: Page, url: string, [width, height]: number[], colorScheme: 'dark' | 'light', reducedMotion: 'no-preference' | 'reduce') {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme, reducedMotion });
    await page.goto(url);
}

// Roda dentro da página: aperta o botão, espera a rolagem assentar e diz o que saiu da vista.
async function press(button: string | null) {
    if (button) {
        document.getElementById(button)!.click();
    }

    const line = document.querySelector<HTMLElement>('.atual')!;

    for (let still = 0, before = NaN; still < 6;) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const { top } = line.getBoundingClientRect();
        still = top === before && !document.getAnimations().length ? still + 1 : 0;
        before = top;
    }

    const { left, top, bottom } = line.getBoundingClientRect();
    const lost = [...document.querySelectorAll('.controles button')].filter((each) => {
        const box = each.getBoundingClientRect();

        return !each.contains(document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2));
    });
    const isVisible = [top + 1, bottom - 1].every((y) => line.contains(document.elementFromPoint(left + 5, y)));

    return [
        ...(isVisible ? [] : [`linha ${line.dataset.linha} fora da vista, de ${Math.round(top)} a ${Math.round(bottom)}`]),
        ...lost.map(({ id }) => `botão ${id} fora da vista na linha ${line.dataset.linha}`),
    ];
}

for (const { name, url } of pages) {
    for (const size of sizes) {
        for (const colorScheme of ['dark', 'light'] as const) {
            for (const reducedMotion of ['no-preference', 'reduce'] as const) {
                test(`${name}, ${size[0]} px, ${colorScheme}, movimento ${reducedMotion}`, async ({ page, browserName }) => {
                    for (const state of states) {
                        await open(page, url, size, colorScheme, reducedMotion);

                        for (const button of state.clicks) {
                            await page.evaluate(press, button);
                        }

                        expect.soft(await check(page, reducedMotion === 'reduce'), state.name).toEqual([]);

                        if (process.env.SHOTS && browserName === 'chromium' && reducedMotion === 'reduce') {
                            // Na altura da página inteira, a barra de botões fica no lugar dela e não sobre o código.
                            await page.setViewportSize({ width: size[0], height: await page.evaluate(() => document.documentElement.scrollHeight) });
                            await page.screenshot({ path: join(process.env.SHOTS, `${name}-${colorScheme}-${size[0]}-${state.name}.png`) });
                        }
                    }
                });
            }
        }
    }
}

for (const size of [...sizes, ...shortSizes]) {
    test(`os 54 passos em ${size.join('x')}: linha atual à vista e nada cortado no depurador`, async ({ page }) => {
        await open(page, siteUrl, size, 'dark', 'reduce');
        const found = [];

        for (let step = 1; step < 54; step++) {
            const canEnter = await page.locator('#entrar').getAttribute('aria-disabled') === 'false';
            found.push(...await page.evaluate(press, canEnter ? 'entrar' : 'proxima'), ...await check(page, true, '.depurador'));
        }

        await expect(page.locator('#situacao')).toContainText('Fim do programa');
        expect([...new Set(found)]).toEqual([]);
    });

    test(`com movimento em ${size.join('x')}: abrir não rola e a linha atual fica à vista`, async ({ page }) => {
        await open(page, siteUrl, size, 'dark', 'no-preference');
        await page.evaluate(press, null);
        expect(await page.evaluate(() => scrollY)).toBe(0);
        const found = [];

        for (const button of ['entrar', ...Array(6).fill('proxima'), 'voltar', 'voltar', 'sair', 'proxima', 'proxima', 'entrar', ...Array(6).fill('continuar')]) {
            found.push(...await page.evaluate(press, button));
        }

        expect(found).toEqual([]);
    });
}

test('Tab chega a todo controle, com o foco à vista', async ({ page, browserName }) => {
    await open(page, siteUrl, [375, 812], 'light', 'reduce');
    // No Safari do macOS, o Tab sozinho pula os links.
    const key = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
    await page.keyboard.press(key);
    await expect(page.locator('.pula')).toBeFocused();
    expect(await check(page, true)).toEqual([]);

    const total = await page.locator(controlSelector).count();
    const seen = new Set<number>();

    for (let presses = 0; presses < 80 && seen.size < total; presses++) {
        const focus = await page.evaluate((selector) => {
            const node = document.activeElement!;
            const { left, top, right, bottom } = node.getClientRects()[0];
            const above = document.elementFromPoint((left + right) / 2, (Math.max(top, 0) + Math.min(bottom, innerHeight)) / 2);

            // O vídeo mostra o foco nos controles dele, que são do navegador.
            return { index: [...document.querySelectorAll(selector)].indexOf(node), isVisible: node.matches('video') || (getComputedStyle(node).outlineStyle === 'solid' && node.contains(above)), text: node.textContent!.trim() };
        }, controlSelector);

        if (focus.index >= 0) {
            expect.soft(focus.isVisible, `foco à vista em "${focus.text}"`).toBe(true);
            seen.add(focus.index);
        }

        await page.keyboard.press(key);
    }

    expect(seen.size).toBe(total);
});

test('Enter no depurador entra e sai da função', async ({ page }) => {
    await open(page, siteUrl, [375, 812], 'dark', 'reduce');
    await page.locator('#entrar').press('Enter');
    await expect(page.locator('#situacao')).toHaveText('Parado na linha 11, dentro de parse_line. Passo 2 de 54.');
    await page.locator('#sair').press('Enter');
    await expect(page.locator('#situacao')).toContainText('Parado na linha 24.');
});

test('os arquivos da página existem', async ({ page }) => {
    await open(page, siteUrl, [375, 812], 'dark', 'reduce');
    const files = await page.evaluate(async () => {
        const local = [...document.querySelectorAll('[href], [src], [poster]')].flatMap((node) => ['href', 'src', 'poster'].map((name) => node.getAttribute(name)).filter((value) => value && !/^(https:|#)/.test(value)));

        return Promise.all([...new Set(local)].map(async (file) => `${file} ${(await fetch(file!)).status}`));
    });
    expect(files).toContain('video/ex01.mp4 200');
    expect(files.filter((file) => !file.endsWith(' 200'))).toEqual([]);
});

test.describe('sem JavaScript', () => {
    test.use({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });

    test('a primeira parada aparece e os botões que dependem dele não', async ({ page }) => {
        await page.goto(siteUrl);
        await expect(page.locator('.atual')).toContainText('let parsed = parse_line(line);');
        await expect(page.locator('#valores')).toContainText('"30;Ana"');
        await expect(page.locator('.controles')).toBeHidden();
    });
});

// A prova de que a conferência pega o que promete: cada estrago precisa aparecer com o nome dele.
const damages = [
    ['rolagem lateral', '.rodape { width: 1200px; max-width: none }'],
    ['texto fora da tela', '#licoes > p { width: 1200px; max-width: none }'],
    ['texto cortado', '#licoes > p { height: 20px; overflow: hidden }'],
    ['texto vaza da caixa', '.topo li a { width: 20px; white-space: nowrap; overflow-wrap: normal }'],
    ['palavra partida', 'h1 { width: 60px }'],
    ['texto sobreposto', '#licoes > p { margin-top: -40px }'],
    ['coberto', '.abertura { position: relative } .abertura::after { content: ""; position: absolute; inset: 0; z-index: 9 }'],
    ['alvo menor que 24 px', '.topo li a { padding: 0; line-height: 14px }'],
    ['controle fora da tela', '.topo { position: relative; left: 340px }'],
    ['contraste', '#licoes > p { color: #8a8a8a }'],
    ['contraste 1.00, mínimo 4.5: rótulo', 'td::before { color: #f6f7f8 !important }'],
    ['movimento', 'h1 { animation: mudou 9s !important }'],
    ['escondido: a "Lições"', '.topo nav { display: none }'],
    ['escondido: button "Voltar"', '.controles #voltar { display: none }'],
    ['escondido: h2 "Cola', '#cola { opacity: 0 }'],
    ['escondido: img "GDB parado', '.galeria img { visibility: hidden }'],
    ['escondido: a "Vídeo"', '.topo nav { font-size: 0; transform: scale(0) }'],
    ['imagem quebrada', ''],
];

for (const [problem, style] of damages) {
    test(`a conferência acusa ${problem}`, async ({ page }) => {
        await open(page, siteUrl, [375, 812], 'light', 'reduce');

        if (style) {
            await page.addStyleTag({ content: style });
        } else {
            await page.locator('.galeria img').first().evaluate((image: HTMLImageElement) => (image.src = 'data:image/png;base64,AAAA'));
        }

        expect((await check(page, true)).filter((each) => each.startsWith(problem))).not.toEqual([]);
    });
}

for (const [name, style, problem] of [
    ['linha atual atrás dos botões', '.linhas [data-linha] { scroll-margin-block: 0 !important }', /^linha \d+ fora da vista/],
    ['botão que some ao andar', '.controles #voltar { display: none }', /^botão voltar fora da vista/],
] as const) {
    test(`a conferência acusa ${name}`, async ({ page }) => {
        await open(page, siteUrl, [375, 667], 'dark', 'reduce');
        await page.addStyleTag({ content: style });
        const found = [];

        for (const button of ['entrar', ...Array(6).fill('proxima')]) {
            found.push(...await page.evaluate(press, button));
        }

        expect(found.filter((each) => problem.test(each))).not.toEqual([]);
    });
}
