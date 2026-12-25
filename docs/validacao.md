# stepinto: validação

Cada critério de `docs/objetivo.md` com o comando e o que saiu. Só conta como "passou" o que foi executado.

Máquina: macOS 27.2 ARM64, Rust 1.100.0, `lldb-2103.0.34.407`, com o modo desenvolvedor desligado. Linux: Ubuntu 26.04 ARM64 na VM de `scripts/vm-linux.sh` (QEMU 11.2, `hvf`), GDB 17.1. CI do GitHub: `macos-26` (ARM64, `lldb-2100.0.17.203`, modo desenvolvedor ligado) e `ubuntu-24.04` (x86_64, GDB 15.1).

Resumo em 2026-12-23, conferido de novo na [validação do produto pronto](#validação-do-produto-pronto-2026-12-23): 14 critérios passaram, 2 seguem sem prova (10 e 11) e nenhum falhou. O que falta depende do CodeLLDB e de um leitor que não conheça o projeto. O LLDB da Apple e o CI foram provados depois, em [LLDB da Apple e watchpoint em x86_64](#lldb-da-apple-e-watchpoint-em-x86_64-2026-12-23). A v1 não está provada no VS Code.

| # | Critério | Resultado | Comando | Saída resumida | Data |
|---|---|---|---|---|---|
| 1 | `ambiente` confere a máquina | passou | `./confere.sh ambiente` | Linux e Mac do CI, com o modo ligado: saiu 0, tudo OK. Mac com o modo desligado: saiu 1, `FALTA  modo desenvolvedor: sudo DevToolsSecurity -enable` | 2026-12-23 |
| 2 | os 5 compilam sem erro nem aviso | passou | `cargo build --locked`, em clone novo | saiu 0, nenhum aviso | 2026-12-23 |
| 3 | cada exercício falha antes e passa depois | passou | `./confere.sh NN` antes e depois do conserto | 01 a 05: saiu 1 no original e 0 consertado. A 01 foi consertada à mão pela lição; 02 a 05, com `solucoes/NN.patch` | 2026-12-23 |
| 4 | resposta certa e errada | passou | `./confere.sh NN resposta VALOR` | 01 a 05: certa saiu 0, `errada` saiu 1 | 2026-12-23 |
| 5 | roteiros de LLDB | passou | `./confere.sh tudo` e `bash tests/confere_test.sh` em `macos-26` | `01 ok` a `05 ok`; breakpoint em linha que nunca executa saiu com 1. No Mac local, com o modo desligado: 3, `NÃO EXECUTADO (modo desenvolvedor desligado)` | 2026-12-23 |
| 6 | roteiros de GDB no Linux | passou | `./scripts/vm-linux.sh './confere.sh tudo'` | saiu 0, `01 ok` a `05 ok`; 04 e 05 repetidas três vezes, todas passaram | 2026-12-23 |
| 7 | comandos da lição existem nos roteiros e o aviso bate | passou | `./confere.sh tudo`, `bash tests/confere_test.sh` | a parte estática passou nos 5; comando fora do roteiro, aviso sobrando e aviso faltando saem com 1 | 2026-12-23 |
| 8 | `tudo` não altera a árvore | passou | `./confere.sh tudo` com árvore limpa, suja e com `kill -INT` no grupo | saiu 3, 3 e 130; `git status --porcelain`, `git diff` e `git stash list` iguais; nenhuma pasta temporária sobrando. A saída 0 saiu no CI, nos dois sistemas | 2026-12-23 |
| 9 | nenhuma solução imprime | passou | `grep -E '^\+.*(println!\|dbg!)' solucoes/*.patch` | não devolveu nada | 2026-12-23 |
| 10 | VS Code para no breakpoint | não executado | nenhum | CodeLLDB não instalado e modo desenvolvedor desligado; não existe `site/img/vscode-01.png`, e a página não tem print do VS Code | 2026-12-23 |
| 11 | leitor que não viu o projeto termina a 01 | não executado | roteiro "Leitor zero", abaixo | quem percorreu já tinha lido o projeto, e a sessão de debugger não rodou | 2026-12-23 |
| 12 | página completa, com 6 prints e 1 vídeo | passou | Chrome sem janela em `file://`, 375, 768 e 1440 px, claro e escuro | 8 imagens, 1 vídeo e o depurador com 54 passos. Largura do documento igual à da janela, nenhum texto abaixo de 4,5:1, 0 animações com movimento reduzido, console vazio, primeira parada legível sem JavaScript. O vídeo e dois prints mostram o programa parado no GDB | 2026-12-23 |
| 13 | arquivos de comunidade | passou | `test -s` em cada um | nenhum faltando; `docs/primeiras-tarefas.md` com 6 tarefas | 2026-12-23 |
| 14 | CI nos dois sistemas | passou | `./confere.sh tudo` em `macos-26` e `ubuntu-24.04` | `01 ok` a `05 ok` nos dois, na [execução 51252226912](https://github.com/edsuuu/stepinto/actions/runs/51252226912) | 2026-12-23 |
| 15 | README lista o que não foi testado | passou | leitura do `README.md` | seção "Limites conhecidos" preenchida | 2026-12-23 |
| 16 | a 02 não entrega a resposta | passou | `bash tests/confere_test.sh`; `./confere.sh tudo 02` no Linux | nenhum comando tem 317 nem 316, e o caminho da lição chegou ao movimento no GDB e no LLDB do Ubuntu | 2026-12-23 |

## Página refeita (2026-12-24)

`npx playwright test --workers=1`, em `tests/`, com `@playwright/test` 1.66.1 no macOS 27.2: 297 casos, 99 em cada motor (Chromium, Firefox e WebKit). Passaram 285 e falharam 12, em 16,3 min.

As 12 falhas eram uma só, da própria conferência: em 320 px com movimento, ela media a barra de botões enquanto a barra ainda voltava para a tela. Corrigida a conferência, os 135 casos com movimento ou que provam a conferência rodaram de novo nos três motores e passaram, em 5,8 min. Os outros 162 passaram na primeira rodada e não foram repetidos. A página não mudou entre as duas.

| Casos por motor | O que |
|---|---|
| 48 | a página e o design system em 320, 375, 768, 1024, 1440 e 1920 px, claro e escuro, com e sem movimento reduzido. Cada caso confere cinco estados: aberta, dentro de `parse_line`, fim do programa, parada na lição 01 e todas as seções abertas |
| 20 | os 54 passos nas seis larguras e em 375x667, 920x700, 1280x720 e 1680x1050, e uma ida e volta com movimento |
| 10 | Tab com foco à vista, Enter entra e sai, guia de recuo volta à linha que chamou, seções abrem por clique, Enter e endereço, valor cortado inteiro no foco, rodapé que sai e que cresce, fim que leva à lição 01, arquivos citados existem, tudo aberto sem JavaScript |
| 21 | a prova da conferência: cada um estraga a página de um jeito e exige que o defeito apareça com o nome certo |

Outras provas:

| O que | Resultado |
|---|---|
| Conferência nova contra o estilo de antes | falhou como devia, no Chromium: texto da lição 01 a 1,04:1 em 375 px, foco a 1,00:1, ponto de breakpoint a 2,76:1 e valor esmagado em 1440 e 1920 px. Com o conserto, passou |
| Primeira dobra em tons de cinza | `docs/evidencias/design/grayscale-fold.jpg`: escuro, claro e invertido, a 360 px. Comparada com as dobras dos outros projetos, não repete título grande com janela embaixo |
| Fonte mais larga | cópia da página com Verdana no texto, Chromium: 37 casos, 1 falhou. Em 320 px o rodapé crescia no fim e cobria a linha 35. Corrigido, com teste próprio que falha no script de antes; na cópia corrigida, 38 passaram |
| Código da página igual ao do exercício | os comandos de `case_site_debugger_matches_the_source`, um a um: 24 linhas iguais às de `ex01_orders.rs`, 54 passos e a saída `Total da Ana: 30` |
| Tela do gravador | a página de `scripts/midia.mjs` desenhada com o estilo novo: arquivo, linha parada e terminal aparecem |

As telas de 320, 375, 768, 1440 e 1920 px foram olhadas na página, nos dois temas, e estão em `docs/evidencias/design/`.

Não testado: `tests/confere_test.sh` inteiro, que compila os exercícios; `scripts/passos.py` e `scripts/midia.mjs` depois da troca de nomes, que precisam da VM; o job `page` no Linux, que depende do push; Safari, celular de verdade e leitor de tela.

### Letra um fio mais larga (2026-12-25)

No CI, em `ubuntu-24.04`, dois dos 297 casos falharam, só no WebKit: os 54 passos em 768 e em 1440 px. No macOS passavam. Com a letra do código em 15,0001 px no lugar de 15, o WebKit do macOS acusou os mesmos valores, na mesma ordem.

| O que | Resultado |
|---|---|
| `npx playwright test -g "fio mais larga"`, com o estilo de antes | Chromium e Firefox passaram; WebKit falhou nos dois tamanhos: 1 `escondido` em 768 px e 13 `valor esmagado` em 1440 px |
| O mesmo comando, com o conserto | passou nos três motores |
| `npx playwright test` | 303 casos, 101 em cada motor, todos passaram, em 9,3 min |
| A suíte no Linux, com o conserto | não executado: depende do próximo envio ao CI |

## Troca de nome e página nova (2026-12-23)

| O que | Comando | Obtido |
|---|---|---|
| Nome antigo | `git grep -il` e `git ls-files`, com o nome antigo | nada, nem em nome de arquivo |
| Testes no Mac | `bash tests/confere_test.sh` e `bash tests/vm_linux_test.sh` | 0 (2 casos não executados) e 0 |
| Testes no Ubuntu | `./scripts/vm-linux.sh 'bash tests/confere_test.sh'` | 0 (2 casos não executados) |
| Tutorial no Ubuntu, GDB 17.1 | `./scripts/vm-linux.sh './confere.sh ambiente; ./confere.sh tudo'` | 0 e 0, `01 ok` a `05 ok` |
| Tutorial no Mac | `./confere.sh tudo` | 3, `NÃO EXECUTADO (modo desenvolvedor desligado)` |
| Passos do depurador da página | `scripts/passos.py` rodado de novo na VM | os 54 iguais aos de `site/passos.js`, fora a ordem das chaves do `HashMap` |
| Prints e vídeo | `node scripts/midia.mjs` | 8 prints e `ex01.mp4` (58 s) regravados e abertos um por um, o vídeo quadro a quadro de 4 em 4 s |
| Página | Chrome sem janela, `file://`, 375, 768 e 1440 px, claro e escuro | sem rolagem lateral, console vazio, 0 animações com movimento reduzido, primeira parada legível sem JavaScript |
| Teclado | Tab pela página inteira e Enter em `step` e `finish` | todo elemento da página com contorno; entra na linha 11 e volta para a 24. O foco dentro do vídeo é o do navegador |

As telas daquela página foram trocadas pelas da página refeita. O CI com o nome novo ainda não rodou: depende do push. A numeração das linhas e a saída dos debuggers nas lições não mudaram com o nome, e o `tudo` acima confere as duas.

### Revisão da página no celular (2026-12-23)

A revisão independente achou o que a rodada acima não mediu: o contraste dos rótulos feitos com `::before` e a linha atual escondida atrás dos botões. `node tests/pagina_test.mjs` reproduziu os dois antes do conserto e depois saiu 0; em 24/12 ele deu lugar ao [teste no Playwright](#página-no-playwright-2026-12-24).

| O que | Antes | Agora |
|---|---|---|
| Linha amarela em 375x812 | linhas 15 a 18, 33 e 35 atrás da barra de botões, no todo ou em parte | à vista em todos os passos do teste, com e sem movimento |
| Linha amarela em 1280x720 e 920x700 | 18 e 33 fora da tela; em 920x700, da 14 à 18 e a 33 | à vista, com os botões presos em cima |
| Contraste mínimo, contando os `::before` | tema escuro 1,73:1 e claro 4,83:1, em `LLDB:` na linha "Entrar na função" | escuro 7,12:1 e claro 6,39:1 |
| Faixa de "Entrar na função" em 375 px | dois retalhos amarelos soltos | um bloco só, nos dois temas |
| Abrir a página | não rola | não rola |

Tamanhos: 375x667, 375x812, 768x1024, 920x700, 1280x720 e 1440x900, sempre no Chrome. Refeitas as quatro telas de 375 px; as `-dentro` agora param na linha 17, sem rolagem à mão. Os prints e o vídeo da lição não usam o que mudou e não foram regravados.

Rodados de novo depois do conserto: `bash tests/vm_linux_test.sh` 0, `bash tests/confere_test.sh` 0 no Mac e no Ubuntu (2 casos não executados em cada), `./confere.sh tudo` 3 no Mac (modo desenvolvedor desligado) e 0 no Ubuntu.

### Publicação do nome novo (2026-12-23)

| O que | Resultado |
|---|---|
| CI | `lldb`, `gdb`, `site` e `pages` passaram na [execução 51446695694](https://github.com/edsuuu/stepinto/actions/runs/51446695694), do commit `4b5001d` |
| Endereços | o repositório e <https://edsuuu.github.io/stepinto/> respondem 200, e o `git clone` do README funciona. O endereço antigo da página responde 404 |
| Links e mídia | os links externos da página, dos dois READMEs e das lições respondem 200; os 8 prints e o vídeo carregam |
| Página no ar | Chrome sem janela, 1440 e 375 px, claro e escuro: sem rolagem lateral e sem erro no console. O Tab chega ao rodapé |

### Página no Playwright (2026-12-24)

`npm test`, em `tests/`, com `@playwright/test` 1.66.1 no macOS 27.2: 252 casos passaram e nenhum falhou.

| Motor | Casos | Passaram | Tempo, com 2 workers |
|---|---|---|---|
| Chromium | 84 | 84 | 4,0 min |
| Firefox | 84 | 84 | 4,3 min |
| WebKit | 84 | 84 | 4,1 min |

O que os 84 casos de cada motor cobrem:

| Casos | O que |
|---|---|
| 48 | a página e o design system em 320, 375, 768, 1024, 1440 e 1920 px, claro e escuro, com e sem movimento reduzido. Cada caso confere três estados: aberta, dentro de `parse_line` e fim do programa |
| 18 | o depurador nas seis larguras e em 375x667, 920x700 e 1280x720: os 54 passos, e uma ida e volta com movimento |
| 4 | Tab chega a todo controle com o foco à vista, Enter entra e sai da função, os arquivos citados existem, a primeira parada aparece sem JavaScript |
| 14 | a prova da conferência: cada um estraga a página aberta de um jeito (rolagem lateral, texto fora da tela, cortado, vazado, partido ou sobreposto, controle coberto, pequeno ou fora da tela, contraste do texto e do rótulo, movimento, imagem quebrada, linha atual atrás dos botões) e exige que o defeito apareça com o nome certo |

Defeitos achados e corrigidos. A página de antes, no commit `f799f9b`, foi testada de novo para confirmar:

- pelo teste: `println!` partido ao meio no design system, em 320 e 375 px;
- só pelo olho, em 320 px: título em três linhas, `or_insert` partido no código e botões com o texto colado na borda.

As telas de 320, 375, 768 e 1440 px foram olhadas nos dois temas, na página e no design system. Os prints e o vídeo publicados não usam o que mudou e não foram regravados.

O CI ganhou o job `page`, no Ubuntu, e a página só é publicada se ele passar.

Não testado: o job `page` no Linux, que depende do push; a página publicada com estes consertos; Safari, celular de verdade e leitor de tela. Para reduzir o risco do Linux, 33 casos rodaram no Chromium numa cópia da página com Verdana e Menlo, de largura parecida com as fontes de lá, e passaram.

As lições são arquivos Markdown lidos no GitHub: o desenho delas é do GitHub e ficou fora deste teste.

## Validação do produto pronto (2026-12-23)

Clone novo do commit `b5c99f6`, seguindo o README do começo, sem mexer no código. Quem validou leu este arquivo antes, então o critério 11 continua sem prova.

| Passo | Comando | Obtido |
|---|---|---|
| Preparo no Mac | `./confere.sh ambiente` | saiu 1, `FALTA  modo desenvolvedor: sudo DevToolsSecurity -enable` |
| Compilar | `cargo build --locked` | saiu 0 em 20 s, sem aviso |
| Sintomas | os cinco programas | iguais aos das lições; 04 e 05 ainda parados depois de 4 s |
| Conserto | `solucoes/NN.patch` e `./confere.sh NN` | 01 a 05: 1 antes, 0 depois. Consertados: `50`; diferenças 0; relatório até o fim; `Corrente: 80, poupança: 70`; `Total: 12` |
| Respostas | `./confere.sh NN resposta VALOR` | 01 a 05: certa 0, `errada` 1 |
| LLDB da Apple | `./confere.sh roteiro NN` | 01 a 05: saiu 3, `NÃO EXECUTADO (modo desenvolvedor desligado)` |
| VM do zero | `./scripts/vm-linux.sh sobe`, com a imagem copiada de outra pasta deste Mac | na terceira tentativa, 89 s. As duas primeiras falharam pelo defeito D7 |
| GDB 17.1 | `./scripts/vm-linux.sh './confere.sh ambiente; ./confere.sh tudo'` | 0 e 0, `01 ok` a `05 ok` |
| Lição 01 digitada no GDB | a sequência da lição, uma linha por vez | mesma saída da lição, incluindo o `Value returned` errado do `finish`; gravada em `site/video/ex01.mp4` |
| `tudo` no Mac | árvore limpa, suja (só `tudo 01`) e suja com SIGINT em todos os processos do grupo aos 4 s e aos 10 s | 3, 3, 130 e 130; árvore igual; nenhuma pasta temporária sobrando |
| Testes | `bash tests/confere_test.sh`, `bash tests/vm_linux_test.sh` | 0 e 0 no Mac; o primeiro também 0 no Ubuntu |
| Página | Chrome 159 sem janela, `file://`, 375, 768 e 1440 px, claro e escuro | sem rolagem horizontal; 7 imagens carregam e o vídeo toca; Tab passa por tudo com foco visível; Enter leva o depurador do passo 1 ao 21; 0 animações com movimento reduzido; nenhum erro no console; sem JavaScript a primeira parada fica legível e os botões somem |
| Valores do depurador da página | `scripts/passos.py` rodado de novo na VM | iguais aos de `site/passos.js`; só muda a ordem das chaves do `HashMap`, que é aleatória |

### Mídia daquela rodada

Trocada pela do `scripts/midia.mjs`. `site/video/ex01.mp4` (65 s), `site/img/01-fields.png` e `site/img/01-totals.png` mostravam a lição 01 com o programa parado no GDB. Foram gravados como os outros prints de então (VS Code com perfil temporário, imagem da própria janela), com o terminal ligado por SSH à VM. É GDB no terminal: a depuração pela interface do VS Code continua sem execução.

### Defeito D7, corrigido

Só afetava quem mantém: `scripts/vm-linux.sh sobe` não se recuperava depois de encontrar a porta 4590 ocupada por outro SSH.

1. Num clone com a VM no ar, deixe a porta 4590 ocupada.
2. Em outro clone, com a imagem em `.vm/`, rode `./scripts/vm-linux.sh sobe`. Ele sai 1, `o QEMU parou`, o que está certo.
3. Pare a primeira VM e repita o `sobe` no segundo clone.

Esperado: a VM sobe. Obtido antes: depois de 180 s, `a VM não respondeu por SSH em 180 s`, em toda tentativa. No passo 2 o `ssh` já tinha gravado em `.vm/known_hosts` a chave do outro servidor, e a VM certa passa a ser recusada. Reproduzido duas vezes.

Agora o arquivo é apagado antes de cada boot. Com uma chave errada gravada de propósito em `.vm/known_hosts`, `sobe` respondeu `VM no ar` em 25 s.

## LLDB da Apple e watchpoint em x86_64 (2026-12-23)

A [primeira execução do CI](https://github.com/edsuuu/stepinto/actions/runs/51249900881) foi também a primeira das sessões de LLDB com o programa vivo. As lições 01 a 05 mostram essa saída, e os `.lldb.esperado` saem dela.

| Sessão | O que apareceu |
|---|---|
| 01, 01b | `fields`, `parsed`, as quatro chaves de `totals` e `ana = Some(30)`; `p totals.len()` dá `no member named 'len'` |
| 02, 02b | 271 e 294 inocentes, depois um estorno; watchpoint de 1666 para 1650; a lista vai até o 1000 |
| 03 | `render` é o frame 10 e mostra a seção vazia |
| 04 | `ida` é a thread 2, `volta` a 3, `transfer` o frame 6 nas duas, saldos cruzados |
| 05a | só `park`, nenhum `consumer` |
| 05b | três paradas. `v rx.chan.inner` imprimiu cerca de 4 mil linhas de `RecursionError` do formatador do Rust antes da resposta. O roteiro agora pede só o `tx_count`, que vale 1 |

### `watch balance` não parava em x86_64

No `ubuntu-24.04` o `watch balance` da lição 02 era criado e o `continue` seguia até o próximo breakpoint, sem `Old value`. A suspeita era a máquina virtual não ter watchpoint de hardware. Não é isso.

| Experimento | Resultado |
|---|---|
| Contar 100 escritas com o registrador de debug, por `perf_event_open`, sem GDB | 100 disparos em todas as máquinas, x86_64 e ARM64 |
| `watch` numa variável local de um programa em C, com GDB, nas mesmas máquinas | para, com hardware |
| `set debug infrun on` no exercício 02, x86_64 | o GDB registra `stopped by watchpoint` no endereço de `balance` e continua sem mostrar |
| `maint info line-table` | o epílogo de `balances` está em `+357`, e a gravação em `balance`, em `+400` |
| `watch movement.id`, gravado antes do epílogo, na mesma função | para |
| `watch balance` no GDB 12.1, x86_64, mesmo código | para |
| `watch balance` no GDB 15.1 e no 17.1 | x86_64 não para; ARM64 para |
| `set can-use-hw-watchpoints 0` | x86_64 para; ARM64 falha com `Error evaluating expression for watchpoint 2` |
| `watch -l balance` | para no GDB 12.1, 15.1 e 17.1 em x86_64, e no 15.1 e 17.1 em ARM64 |

Causa: em x86_64, para programa compilado com LLVM, o GDB 15 e o 17 tratam todo endereço depois da marca de epílogo como função que já desmontou o quadro (`amd64_stack_frame_destroyed_p_1`, `return pc > epilogue`), e o watchpoint de variável local é ignorado nesse estado. Aqui o compilador pôs o epílogo no meio da função. O `-l` vigia o endereço e não passa por essa conferência. A lição e o roteiro usam `watch -l balance`; o `.gdb.esperado` não mudou.

Saídas: [primeiro experimento](https://github.com/edsuuu/stepinto/actions/runs/51250343408), [passo a passo](https://github.com/edsuuu/stepinto/actions/runs/51250683794), [epílogo](https://github.com/edsuuu/stepinto/actions/runs/51251385518) e [teste do script no Mac](https://github.com/edsuuu/stepinto/actions/runs/51252555195). As branches foram apagadas.

Não testado: x86_64 fora de máquina virtual, GDB 13, 14 e 16, e as sessões digitadas à mão no LLDB da Apple.

## Correção da reprova final (2026-12-23)

| Ponto | Antes | Agora |
|---|---|---|
| D1, caminho pessoal e nome do dono | 7 linhas em `docs/plano.md` e o nome em três arquivos | `git grep` não acha nada na versão atual, e `tests/confere_test.sh` confere o caminho. |
| Sessões nunca executadas | nenhum `.esperado` | os oito roteiros de GDB têm `.esperado` e as lições mostram a saída real. LLDB da Apple e VS Code seguem sem execução |
| D2 a D5, página | ilustração parada, bolinha nos títulos, sinal de obra, código cortado em 375 px | depurador passo a passo na primeira dobra, amarelo como cor principal, Martian Mono em WOFF2, código que quebra a linha em 375 px |
| D6, design system publicado | `site/design-system.html` dizia "planejada" | está em `docs/design/`, sem estado de tarefa |

Erros que só apareceram com o debugger de verdade, já corrigidos:

- Lição 01, GDB: depois de um `next` o programa ainda estava na linha 33 e `ana` não existia. São dois.
- Lição 02, LLDB: trocar a condição do breakpoint que já parou não teve efeito no LLDB 21.1.8, e o programa foi até o fim. A lição cria um breakpoint novo.
- `tests/confere_test.sh`: o caso da linha que nunca executa apontava para a 11, que executa. A certa é a 12. E o caso sem `timeout` falhava no Ubuntu, onde o `cargo` mora ao lado dele.

Testes: `bash tests/confere_test.sh` saiu 0 no Mac (2 casos não executados) e no Ubuntu com `ptrace_scope=1` (0 não executados com o LLDB instalado na VM; 1 na VM que o `sobe` prepara, que não tem LLDB). `bash tests/vm_linux_test.sh` saiu 0. `./confere.sh tudo` saiu 3 no Mac e 0 no Ubuntu.

As seções abaixo são o registro das rodadas anteriores.

## Teste do script

`bash tests/confere_test.sh` saiu 0 em cerca de 1 minuto. Os sete casos do Foco de revisão do plano:

- Modo desenvolvedor desligado: `ambiente` sai 1, `roteiro` e `tudo` saem 3, sem `01 ok` e sem roteiro nem processo no LLDB (falso).
- `PATH` sem `timeout`: `roteiro`, `tudo` e a vigia funcionam.
- `tudo` e a árvore de quem chama: suja, com arquivo quebrado no meio, e Ctrl-C depois de o patch ser aplicado.
- Clone em caminho com espaço, chamado de outra pasta.
- `ptrace_scope=1`: as duas saídas no `ambiente` e ao anexar, sem `sudo` (ramo do Linux simulado no Mac).
- Linha que aparece sem o programa parar: saída real do LLDB sem processo, e debugger falso.
- Lição 02 sem `317` nem `316`.

Dois casos ficaram como "não executado" e o teste os anuncia: o breakpoint em linha que nunca executa com o programa rodando (modo desenvolvedor desligado) e o `ptrace_scope=1` de verdade (sem Linux).

Para saber se o teste quebra quando a regra some, cada regra foi retirada numa cópia e o teste rodou de novo. Em todas ele saiu com falha:

| Regra retirada | Casos que falharam |
|---|---|
| guarda do modo desenvolvedor (em todo o script, e só no `roteiro`) | 7 e 6 |
| não depender de `timeout` | 4 |
| `tudo` trabalhar na cópia | 6 |
| apagar a pasta temporária | 2 |
| matar o debugger, e matar o programa anexado, na interrupção | 1 cada |
| entrar na pasta do script, e as aspas no caminho | 26 e 2 |
| aviso de `ptrace_scope` ao anexar, e a saída sem `sudo` | 2 cada |
| filtro do eco, linha `!`, código de saída do debugger | 4, 1 e 2 |
| resposta no roteiro da 02 (317) e na lição (316) | 1 e 2 |
| comando de lição fora do roteiro | 1 |
| `src` quebrado na página | 1 |
| aviso de bloco não executado, breakpoint em linha sem instrução | 2 e 1 |
| vigia de 60 s | 1 |
| `ok` só com a sessão rodada | 2 |

## Leitor zero

Clone limpo, seguindo só o `README.md` e a lição 01, sem abrir `solucoes/`. Não vale como o critério 11: quem seguiu foi o testador, que já tinha lido o projeto. Os tempos são só dos comandos; o tempo de leitura de uma pessoa não foi medido.

1. `./confere.sh ambiente`: saiu 1 em 0,8 s, `FALTA  modo desenvolvedor`. A lição 00 explica o conserto, que pede senha de administrador. Não foi feito.
2. `cargo run --bin ex01_orders`: `Total da Ana: 30`, 6,6 s com a primeira compilação.
3. `rust-lldb` com os dois breakpoints da lição, sem `run`: resolveram nas linhas 23 e 33.
4. Daqui em diante a sessão para: `run` abriria o pedido de senha. A lição avisa que o bloco não foi executado.
5. `./confere.sh 01`: `01 ainda quebrado`.
6. `./confere.sh 01 resposta 4`: certa. O 4 saiu da leitura de `dados/orders.csv`, não do debugger.
7. `.trim()` no nome, em `parse_line`; `./confere.sh 01`: `01 corrigido`; o programa passou a imprimir `Total da Ana: 50`.

Onde travou: na sessão de debugger (passo 4). O que confundia: o README, o README em inglês e a página diziam que as lições 02 a 06 não existiam. Corrigido nesta tarefa.

## Validação final (2026-12-23)

Clone novo em pasta temporária, com o README e as lições na mão. Quem validou não escreveu o projeto, mas leu estes documentos antes, então o critério 11 continua sem prova.

| Passo | Comando | Obtido |
|---|---|---|
| Preparo | `./confere.sh ambiente` | saiu 1; `rustc`, `cargo` e `rust-lldb` OK, `FALTA  modo desenvolvedor` |
| Compilar | `cargo build --locked` | saiu 0 em 7 s, sem aviso |
| Sintomas | `cargo run --bin ex01_orders`, `ex02_stock`, `ex03_report` | `Total da Ana: 30`; diferenças 0, -32, -60 e -84; panic em `ex03_report.rs:24:26` |
| Travados | `ex04_transfer` e `ex05_queue` | parados depois de 4 s, encerrados pelo PID |
| Antes e depois do conserto | `./confere.sh NN` | 01 a 05: 1 antes, 0 depois |
| Resposta | `./confere.sh NN resposta VALOR` | 01 a 05: certa 0, `errada` 1 |
| Programas consertados | os cinco | `50`; diferenças 0; relatório até o fim; `Corrente: 80, poupança: 70`; `Total: 12` |
| Sessão de debugger | `./confere.sh roteiro NN` | 01 a 05: saiu 3, `NÃO EXECUTADO (modo desenvolvedor desligado)` |
| `tudo` | árvore limpa, suja (só `tudo 01`) e suja com Ctrl-C no grupo aos 12 s | 3, 3 e 130; árvore igual nas três; nenhuma pasta temporária nova |
| Teste do script | `bash tests/confere_test.sh` | saiu 0, 2 casos não executados |
| Teste da VM | `bash tests/vm_linux_test.sh` | saiu 0, com disco vazio, sem Linux |
| VM com GDB | `./scripts/vm-linux.sh sobe` | saiu 2, imagem ausente |

Os sete prints e o vídeo existem, são do VS Code e do terminal de verdade com os dados fictícios do exercício, e aparecem em `site/index.html`. Não foram regravados. Falta a mídia do debugger parado, que só sai com o modo desenvolvedor ligado. As telas daquela rodada foram trocadas pelas da página nova.

Os defeitos D1 a D6 foram reproduzidos nessa rodada e corrigidos depois.

## O que depende do dono

- `sudo DevToolsSecurity -enable`: com as extensões, libera o critério 10.
- Autorizar o download do CodeLLDB e do rust-analyzer: 10.

## QA final (T8)

Clone novo, seguindo o README e as lições 00 a 06. O código só foi aberto depois de os programas rodarem.

| Passo | Resultado | Evidência |
|---|---|---|
| Sintomas das lições 01 a 05 | passou | saída igual à da lição; 04 e 05 seguiam paradas depois de 4 s e foram encerradas |
| Pergunta e conferência das cinco | passou | resposta certa saiu 0, `errada` saiu 1 |
| Comandos de LLDB das lições, com o programa rodando | não testado | modo desenvolvedor desligado |
| Comandos de GDB | não testado | sem Linux; `./scripts/vm-linux.sh sobe` saiu 2 |
| Lição 06 na tela do VS Code | não testado | sem CodeLLDB |
| `bash tests/confere_test.sh` | passou | saiu 0, 2 casos anunciados como não executados |
| `bash tests/vm_linux_test.sh` | passou | saiu 0, sem QEMU nem porta sobrando |

### Como os prints e o vídeo daquela rodada foram feitos

Hoje saem de `scripts/midia.mjs`.

VS Code 1.146 aberto pela própria tarefa, com perfil e HOME em pasta temporária, dentro de `vez tela 1`. A imagem vem da própria janela, pela porta de depuração do Chromium (`Page.captureScreenshot` e `Page.startScreencast`), porque o processo não tem permissão de Gravação de Tela. Os comandos foram digitados por script no terminal integrado. Nenhum `run` foi dado no LLDB. Os prints de terminal foram recortados para tirar a área vazia.

### Defeitos achados naquela rodada, corrigidos em 2026-12-23

| # | Passos | Esperado | Obtido |
|---|---|---|---|
| D1 | `git grep -ni '/user[s]/' -- docs` | nada: a regra comum proíbe caminho da pasta pessoal | 7 linhas em `docs/plano.md`, também no histórico. O nome do dono está em `docs/plano.md`, `docs/decisoes.md` e `docs/notas/T2.md` |
| D2 | abrir `site/index.html` | sem bolinha ao lado de título (pedido do dono) | ponto vermelho no `h1` e em todo `h2` (`.marcado::before` em `site/estilo.css`) |
| D3 | ler a página | a página não mostra obra | "Em construção", "escrita, não executada" e "no repositório" |
| D4 | abrir a primeira dobra | depurador de brinquedo que avança linha a linha com dados reais, e fonte de título em WOFF2 | ilustração de código e fonte do sistema; não há WOFF2 no repositório |
| D5 | abrir em 375 px | nenhum texto cortado | o trecho de código do topo corta as linhas e só mostra o resto rolando a caixa |
| D6 | `grep -c planejada site/design-system.html` | 0, porque as lições existem | 10, num arquivo que é publicado com o site |
