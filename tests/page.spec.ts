// A página de site/ e o design system em seis larguras, nos dois temas, com e sem movimento, nos três navegadores.
// SHOTS=<pasta> grava os prints, só no Chromium. SITE_URL=<endereço> confere a página já publicada.
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const sizes = [[320, 568], [375, 812], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
// Janela baixa é onde a linha atual some atrás dos botões ou sai da tela.
const shortSizes = [[375, 667], [920, 700], [1280, 720]];
// Em 1680 px a letra cresce: é onde sobra menos espaço para os valores ao lado da linha.
const tightSize = [1680, 1050];
const publishedUrl = process.env.SITE_URL;
const siteUrl = publishedUrl ?? 'http://stepinto.test/site/index.html';
const pages = [
    { name: 'page', url: siteUrl },
    ...(publishedUrl ? [] : [{ name: 'design-system', url: 'http://stepinto.test/docs/design/design-system.html' }]),
];
const states = [
    { name: 'open', clicks: [] },
    { name: 'inside', clicks: ['continue', 'continue', 'enter', 'next', 'next'] },
    { name: 'end', clicks: Array(7).fill('continue') },
    { name: 'lesson', clicks: Array(8).fill('continue') },
    { name: 'sections', clicks: [] },
];
const controlSelector = 'a[href], button, summary, video, [tabindex="0"]';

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
    type Place = { owner: Element, top: number, bottom: number };
    type Box = Place & { pin: Element | null, left: number, right: number };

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

    const isSkipLink = (node: Element) => node.matches('.skip');
    // Reticências só valem com o nome da variável inteiro antes delas: menos que isso, a pessoa não sabe o que falta.
    const isCutValue = (node: Element) => {
        if (!node.matches('.values[tabindex]:not(:focus) > span') || node.scrollWidth <= node.clientWidth) {
            return false;
        }

        const { data } = node.firstChild as Text;
        const name = document.createRange();
        name.setStart(node.firstChild!, 0);
        name.setEnd(node.firstChild!, data.indexOf(':') + 2);
        const { paddingLeft, paddingRight } = getComputedStyle(node);
        const nameWidth = name.getBoundingClientRect().width;
        const smallest = nameWidth * (1 + 1 / name.toString().length) + parseFloat(paddingLeft) + parseFloat(paddingRight);

        if (node.getBoundingClientRect().width < smallest - 1) {
            found.add(`valor esmagado: ${describe(node)} em ${Math.round(node.getBoundingClientRect().width)} px`);
        }

        return true;
    };
    // Tudo que some da vista de propósito está aqui; o resto escondido é defeito.
    const isHiddenOnPurpose = (node: Element) => (isSkipLink(node) && node !== document.activeElement)
        || Boolean(node.closest('.unseen')) // a palavra "breakpoint", que é do leitor de tela
        || Boolean(node.closest('details:not([open]) > :not(summary)')) // seção fechada
        || Boolean(node.closest('.is-closed > .guide, .is-closed > ol > li:not(:first-child)')) // função em que a execução não está
        || isCutValue(node) // valor com reticências, que aparece inteiro no foco: tem teste próprio
        || (innerWidth < 640 && Boolean(node.closest('thead'))); // cabeçalho da tabela, que segue para leitor de tela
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
    // Quem desceu até a lição deixou a barra de botões recolhida: ela volta com a rolagem, em 160 ms.
    document.getAnimations().forEach((animation) => animation.finish());
    await paint();

    if (root.scrollWidth > root.clientWidth) {
        found.add(`rolagem lateral: ${root.scrollWidth} em ${root.clientWidth} px`);
    }

    // A barra de botões e a chamada da seção aberta grudam na tela: quem está nelas anda junto com elas.
    const pinOf = (node: Element) => ancestors(node).find((each) => ['sticky', 'fixed'].includes(getComputedStyle(each).position)) ?? null;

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

        const smallest = innerWidth < 768 ? 44 : 24;

        if (!isInSentence && (box.width < smallest - 0.01 || box.height < smallest - 0.01)) {
            found.add(`alvo menor que ${smallest} px: ${describe(control)} ${Math.round(box.width)}x${Math.round(box.height)}`);
        }

        if (box.left < -1 || box.right > innerWidth + 1) {
            found.add(`controle fora da tela: ${describe(control)}`);
        }

        const [{ left, top, right, bottom }] = control.getClientRects();
        // As guias de recuo se encaixam uma na outra; a primeira linha de cada uma é sempre só dela.
        controls.push({ owner: control, pin: pinOf(control), left, top, right, bottom: control.matches('.guide') ? top + 20 : bottom });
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

            // No celular a guia, transparente, fica por cima do número da linha.
            const isGuideOverNumber = above?.matches('.guide') && each.owner.closest('.number');

            if (above && (each.owner.contains(above) || isSkipLink(above) || isGuideOverNumber)) {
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
    // A faixa da linha atual é um ::before, que o fundo do elemento não mostra. Ela só cobre a primeira fileira da linha.
    const bandOf = (line: Element) => {
        const { top } = line.getBoundingClientRect();

        return { top, bottom: top + parseFloat(getComputedStyle(line, '::before').height) };
    };
    const paperOf = (place: Place) => ancestors(place.owner).flatMap((each) => [...(each.matches('.current') && (place.top + place.bottom) / 2 < bandOf(each).bottom ? [getComputedStyle(each, '::before')] : []), getComputedStyle(each)])
        .map(({ backgroundColor }) => backgroundColor).find((color) => color !== 'rgba(0, 0, 0, 0)') ?? 'rgb(255, 255, 255)';
    const checkContrast = (place: Place, color: string, minimum: number, label: string) => {
        const [high, low] = [luminance(color), luminance(paperOf(place))].sort((first, second) => second - first);
        const ratio = (high + 0.05) / (low + 0.05);

        if (ratio < minimum) {
            found.add(`contraste ${ratio.toFixed(2)}, mínimo ${minimum}: ${label}${describe(place.owner)}`);
        }
    };
    const checkText = (place: Place, { color, fontSize, fontWeight }: CSSStyleDeclaration, label: string) => {
        const pixels = parseFloat(fontSize);
        checkContrast(place, color, pixels >= 24 || (pixels >= 18.66 && Number(fontWeight) >= 700) ? 3 : 4.5, label);
    };
    const placeOf = (owner: Element): Place => {
        const { top, bottom } = owner.getBoundingClientRect();

        return { owner, top, bottom };
    };

    words.forEach((word) => checkText(word, getComputedStyle(word.owner), ''));

    for (const point of scope.querySelectorAll('.breakpoint')) {
        if (isShown(point)) {
            checkContrast(placeOf(point), getComputedStyle(point, '::before').backgroundColor, 3, 'ponto de ');
        }
    }

    const focused = document.activeElement!;
    const focusedLine = focused.closest('.current');

    if (focusedLine && focused.matches(':focus-visible')) {
        const { outlineColor, outlineOffset, outlineWidth } = getComputedStyle(focused);
        const place = placeOf(focused);
        const band = bandOf(focusedLine);
        const spread = parseFloat(outlineOffset) + parseFloat(outlineWidth);
        checkContrast(place, outlineColor, 3, 'foco de ');

        if (place.top - spread < band.top - 0.5 || place.bottom + spread > band.bottom + 0.5) {
            found.add(`foco sai da faixa: ${describe(focused)}`);
        }
    }

    // Os rótulos LLDB, GDB e VS Code da cola no celular são ::before.
    for (const cell of scope.querySelectorAll('[data-label]')) {
        const label = getComputedStyle(cell, '::before');

        if (!['none', 'normal'].includes(label.content)) {
            checkText(placeOf(cell), label, 'rótulo de ');
        }
    }

    return [...found];
}

const check = (page: Page, isReduced: boolean, scopeSelector = 'body') => page.evaluate(inspect, { isReduced, scopeSelector, controlSelector });

const openSections = (page: Page) => page.evaluate(() => document.querySelectorAll('details').forEach((details) => (details.open = true)));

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

    const line = document.querySelector<HTMLElement>('.current')!;

    for (let still = 0, before = NaN; still < 6;) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const { top } = line.getBoundingClientRect();
        still = top === before && !document.getAnimations().length ? still + 1 : 0;
        before = top;
    }

    const { top, right, bottom } = line.getBoundingClientRect();
    const lost = [...document.querySelectorAll('.dock button')].filter((each) => {
        const box = each.getBoundingClientRect();

        return !each.contains(document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2));
    });
    const isVisible = [top + 1, bottom - 1].every((y) => line.contains(document.elementFromPoint(right - 5, y)));

    return [
        ...(isVisible ? [] : [`linha ${line.dataset.line} fora da vista, de ${Math.round(top)} a ${Math.round(bottom)}`]),
        ...lost.map(({ id }) => `botão ${id} fora da vista na linha ${line.dataset.line}`),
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

                        if (state.name === 'sections') {
                            await openSections(page);
                        }

                        if (process.env.SHOTS && browserName === 'chromium' && reducedMotion === 'reduce') {
                            // As seções abertas saem inteiras; o resto, como a pessoa vê a tela.
                            if (state.name === 'sections') {
                                await page.setViewportSize({ width: size[0], height: await page.evaluate(() => document.documentElement.scrollHeight) });
                                await page.waitForTimeout(300);
                            }

                            await page.screenshot({ path: join(process.env.SHOTS, `${name}-${colorScheme}-${size[0]}-${state.name}.png`) });
                        }

                        expect.soft(await check(page, reducedMotion === 'reduce'), state.name).toEqual([]);
                    }
                });
            }
        }
    }
}

// Aperta os 54 passos e junta o que cada um deixou errado no programa.
async function walkProgram(page: Page) {
    const found = [];

    for (let step = 1; step < 54; step++) {
        const canEnter = await page.locator('#enter').getAttribute('aria-disabled') === 'false';
        found.push(...await page.evaluate(press, canEnter ? 'enter' : 'next'), ...await check(page, true, '#program'));
    }

    await expect(page.locator('#status')).toContainText('Fim do programa');

    return [...new Set(found)];
}

for (const size of [[768, 1024], [1440, 900]]) {
    // No WebKit do Linux a letra sai uma fração de pixel mais larga que no macOS, e o texto que cabia justo ganhava reticências.
    test(`letra um fio mais larga em ${size.join('x')}: nada cortado no programa`, async ({ page }) => {
        await open(page, siteUrl, size, 'dark', 'reduce');
        await page.addStyleTag({ content: ':root { --code-size: 15.0001px !important }' });
        expect(await walkProgram(page)).toEqual([]);
    });
}

for (const size of [...sizes, ...shortSizes, tightSize]) {
    test(`os 54 passos em ${size.join('x')}: linha atual à vista e nada cortado no programa`, async ({ page }) => {
        await open(page, siteUrl, size, 'dark', 'reduce');
        expect(await walkProgram(page)).toEqual([]);
    });

    test(`com movimento em ${size.join('x')}: abrir não rola e a linha atual fica à vista`, async ({ page }) => {
        await open(page, siteUrl, size, 'dark', 'no-preference');
        await page.evaluate(press, null);
        expect(await page.evaluate(() => scrollY)).toBe(0);
        const found = [];

        for (const button of ['enter', 'next', 'next', 'leave', 'next', 'next', 'enter', ...Array(6).fill('continue')]) {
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
    await expect(page.locator('.skip')).toBeFocused();
    expect(await check(page, true)).toEqual([]);

    await openSections(page);
    const total = await page.locator(controlSelector).count() - await page.locator('.is-closed > .guide').count();
    const seen = new Set<number>();

    for (let presses = 0; presses < 80 && seen.size < total; presses++) {
        const focus = await page.evaluate(async (selector) => {
            // O WebKit só rola até o foco num temporizador depois da tecla: o setTimeout entra na fila atrás dele.
            await new Promise((resolve) => setTimeout(() => requestAnimationFrame(resolve)));
            const node = document.activeElement!;
            const { left, top, right, bottom } = node.getClientRects()[0];
            const y = node.matches('.guide') && top > 0 ? top + 10 : (Math.max(top, 0) + Math.min(bottom, innerHeight)) / 2;
            const above = document.elementFromPoint((left + right) / 2, y);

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

test('Enter no debugger entra e sai da função', async ({ page }) => {
    await open(page, siteUrl, [375, 812], 'dark', 'reduce');
    await page.locator('#enter').press('Enter');
    await expect(page.locator('#status')).toHaveText('Parado na linha 11 de parse_line. Passo 2 de 54.');
    await expect(page.locator('.is-active')).toHaveAttribute('data-function', 'parse_line');
    await page.locator('#leave').press('Enter');
    await expect(page.locator('#status')).toContainText('Parado na linha 24.');
    await expect(page.locator('[data-function="parse_line"]')).toHaveClass(/is-closed/);
});

test('a guia do recuo leva à linha que chamou a função', async ({ page }) => {
    await open(page, siteUrl, [1440, 900], 'dark', 'reduce');
    await page.locator('#enter').click();
    await page.getByRole('link', { name: 'Voltar para group_by_customer' }).press('Enter');
    await expect(page.locator('#line-23')).toBeFocused();
});

test('no fim, continuar abre as lições e para a linha amarela na lição 01', async ({ page }) => {
    await open(page, siteUrl, [375, 812], 'dark', 'reduce');

    for (const button of Array(8).fill('continue')) {
        await page.evaluate(press, button);
    }

    await expect(page.locator('#licao-01')).toHaveClass(/current/);
    await expect(page.locator('#licao-01 a')).toBeFocused();
    await expect(page.locator('#licao-01')).toBeInViewport();
    await page.locator('#next').click();
    await expect(page.locator('#status')).toHaveText('Parado na linha 23. Passo 1 de 54.');
});

test('as seções abrem com clique, com Enter e pelo endereço', async ({ page }) => {
    await open(page, `${siteUrl}#cola`, [1440, 900], 'dark', 'no-preference');
    await expect(page.locator('table')).toBeVisible();
    await expect(page.locator('.lessons')).toBeHidden();
    await page.locator('#licoes').press('Enter');
    await expect(page.locator('.lessons')).toBeVisible();
    await page.locator('#gravado').click();
    await expect(page.locator('video')).toBeVisible();
});

test('o valor cortado aparece inteiro no foco', async ({ page }) => {
    await open(page, siteUrl, [1440, 900], 'dark', 'reduce');
    const isCut = () => page.locator('.values').evaluate((values) => [...values.children].some((item) => item.scrollWidth > item.clientWidth));

    while (!await isCut()) {
        await page.evaluate(press, 'next');
    }

    await page.locator('.values').focus();
    expect(await isCut()).toBe(false);
    expect(await check(page, true, '#program')).toEqual([]);
});

test('a barra de botões sai quando o programa sai da tela', async ({ page }) => {
    await open(page, siteUrl, [375, 812], 'dark', 'reduce');
    await openSections(page);
    await page.locator('table').scrollIntoViewIfNeeded();
    await expect(page.locator('.dock')).toBeHidden();
    await page.locator('h1').scrollIntoViewIfNeeded();
    await expect(page.locator('.dock')).toBeVisible();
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

    test('tudo aparece aberto e parado, sem os botões que dependem dele', async ({ page }) => {
        await page.goto(siteUrl);
        await expect(page.locator('.current')).toContainText('let parsed = parse_line(line);');
        await expect(page.locator('.values')).toContainText('line: "30;Ana"');
        await expect(page.locator('[data-line="18"]')).toBeVisible();
        await expect(page.locator('.lessons')).toBeVisible();
        await expect(page.locator('video')).toBeVisible();
        await expect(page.locator('table')).toBeVisible();
        await expect(page.locator('.terminal')).toBeVisible();
        await expect(page.locator('.dock')).toBeHidden();
    });
});

test('o rodapé que cresce no fim não cobre a linha atual', async ({ page }) => {
    await open(page, siteUrl, [320, 568], 'dark', 'reduce');
    // Letra maior, no lugar da fonte larga do Linux: a frase do fim ocupa duas linhas a mais que a do passo anterior.
    await page.addStyleTag({ content: '#status { font-size: 33px }' });

    for (const button of [...Array(6).fill('continue'), 'next']) {
        await page.evaluate(press, button);
    }

    // Sem os valores da linha 34, a última linha encosta no rodapé, que cresce no mesmo passo.
    const gap = async () => {
        const [line, dock] = await Promise.all(['[data-line="35"]', '.dock'].map((selector) => page.locator(selector).boundingBox()));
        return dock!.y - line!.y - line!.height;
    };
    await page.evaluate((distance) => scrollBy({ top: -distance - document.querySelector<HTMLElement>('.values')!.offsetHeight, behavior: 'instant' }), await gap());
    await page.evaluate(press, 'next');
    await expect(page.locator('#status')).toContainText('Fim do programa');
    expect(await gap()).toBeGreaterThanOrEqual(-0.5);
});

// A prova de que a conferência pega o que promete: cada estrago precisa aparecer com o nome dele.
const damages = [
    ['rolagem lateral', 'footer { width: 1200px }'],
    ['texto fora da tela', 'footer { width: 1200px; white-space: nowrap }'],
    ['texto cortado', '.lessons .prose { height: 20px; overflow: hidden }'],
    ['texto vaza da caixa', '.button { width: 40px; white-space: nowrap }'],
    ['palavra partida', '.prose { width: 60px }'],
    ['texto sobreposto', '.lessons .prose { margin-top: -20px }'],
    ['coberto', '.lessons { position: relative } .lessons::after { content: ""; position: absolute; inset: 0; z-index: 1 }'],
    ['alvo menor que 44 px', '.button { min-height: 0; height: 30px }'],
    ['controle fora da tela', '.buttons { position: relative; left: 340px }'],
    ['contraste', '.lessons .prose { color: #8a8a8a }'],
    ['contraste 1.00, mínimo 4.5: rótulo', 'td::before { color: #f7f6ee !important }'],
    ['movimento', '@keyframes blink { to { opacity: 0 } } h1 { animation: blink 9s !important }'],
    ['escondido: summary "7licoes();', '#licoes { display: none }'],
    ['escondido: button "Continuar', '#continue { display: none }'],
    ['escondido: code "cola', '#cola { opacity: 0 }'],
    ['escondido: img "GDB parado', '.shots img { visibility: hidden }'],
    ['escondido: code "valor_errado', '.lessons a { transform: scale(0) }'],
    ['imagem quebrada', ''],
];

for (const [problem, style] of damages) {
    test(`a conferência acusa ${problem}`, async ({ page }) => {
        await open(page, siteUrl, [375, 812], 'light', 'reduce');
        await openSections(page);

        if (style) {
            await page.addStyleTag({ content: style });
        } else {
            await page.locator('.shots img').first().evaluate((image: HTMLImageElement) => (image.src = 'data:image/png;base64,AAAA'));
        }

        expect((await check(page, true)).filter((each) => each.startsWith(problem))).not.toEqual([]);
    });
}

test('a conferência acusa valor esmagado', async ({ page }) => {
    await open(page, siteUrl, [1440, 900], 'dark', 'reduce');
    await page.addStyleTag({ content: '.values > :last-child { min-width: 0 !important; max-width: 3px !important }' });
    await page.evaluate(press, 'next');
    expect((await check(page, true, '#program')).filter((each) => each.startsWith('valor esmagado: span "totals'))).not.toEqual([]);
});

for (const [name, style, problem] of [
    ['linha atual atrás dos botões', 'html { scroll-padding-block: 0 !important }', /^linha \d+ fora da vista/],
    ['botão que some ao andar', '#leave { display: none }', /^botão leave fora da vista/],
] as const) {
    test(`a conferência acusa ${name}`, async ({ page }) => {
        await open(page, siteUrl, [375, 667], 'dark', 'reduce');
        await page.addStyleTag({ content: style });
        const found = [];

        for (const button of ['enter', ...Array(6).fill('next')]) {
            found.push(...await page.evaluate(press, button));
        }

        expect(found.filter((each) => problem.test(each))).not.toEqual([]);
    });
}
