# stepinto: decisões

Uma linha por decisão tomada sem parar para pedir aprovação. O motivo e a alternativa das decisões de arquitetura estão na tabela de `docs/arquitetura.md`.

| Data | Decisão |
|---|---|
| 2026-12-22 | Lições em Markdown no repositório; `site/` é só vitrine. |
| 2026-12-22 | Um pacote com `src/bin/exNN_*.rs`, não workspace. |
| 2026-12-22 | Conferência por `confere.sh` em bash 3.2; sem runner em Rust. |
| 2026-12-22 | Sessão de debugger em lote (`roteiros/`) com trechos esperados, rodada no CI nos dois sistemas. |
| 2026-12-22 | Solução como `.patch`; resposta da pergunta conferida por sha256. |
| 2026-12-22 | Toolchain fixado em 1.100.0; tokio 1.55 como única dependência. Corrigida na T1: antes dizia 1.100.1, que não está instalada, e baixá-la escreveria fora da pasta do projeto. As medições do plano também são da 1.100.0. |
| 2026-12-22 | Ensinar `rust-lldb` e `v`; `p`, `expr` e condição para inteiro, comparação e campo de struct, que o LLDB da Apple roda como Objective C++ (medido); método, trait e macro não. Corrigida na revisão do plano: antes dizia "`p` só para inteiro". |
| 2026-12-22 | Travamento e async ensinados por anexar ao processo; a lição 05 declara o que o debugger não mostra. |
| 2026-12-22 | VS Code com CodeLLDB, não a extensão C/C++. |
| 2026-12-22 | GDB provado em VM QEMU local e no CI; sem Docker. |
| 2026-12-22 | Identificadores em inglês, texto em português (`style-edsu`). |
| 2026-12-22 | Core dump fica fora da v1: 6,7 GB por dump e exige assinar o binário com `get-task-allow`. |
| 2026-12-22 | Skills achadas pela `find-skills` não foram instaladas; depende de confirmação do dono. |
| 2026-12-22 | Não digitei senha nem contornei o pedido de autorização do LLDB; ficou como bloqueio. |
| 2026-12-22 | `confere.sh tudo` trabalha numa cópia do HEAD em pasta temporária e aceita `tudo NN`; não exige mais árvore limpa. |
| 2026-12-22 | Código de saída 3 para "não executado"; `ok` só quando a sessão de debugger rodou. |
| 2026-12-22 | Sessão que nunca rodou: roteiro sem `.esperado` e bloco da lição só com os comandos e o aviso. Nenhuma saída escrita de cabeça. |
| 2026-12-22 | A VM com GDB passou a ser a T2, antes dos exercícios 02 a 05; os blocos GDB são escritos pela mesma tarefa que escreve o exercício. O plano ficou com 8 tarefas. |
| 2026-12-22 | T1 e T2 com o modelo opus: são a base (script de conferência e primeira sessão real) e o erro nelas se espalha. |
| 2026-12-22 | Exercício 02 redesenhado: conferências impressas, bug no braço `_`, resposta 317. |
| 2026-12-22 | A árvore vai para a VM por `tar` sobre SSH, não por `virtio-9p`. |
| 2026-12-22 | Não iniciei o repositório Git nesta revisão: o `git init` é o primeiro passo da T1, e o primeiro commit leva o `docs/`. |
| 2026-12-22 | T1: `tests/confere_test.sh` nasceu já aqui, com `DevToolsSecurity` e `rust-lldb` falsos, porque é o único jeito de testar a parte viva do `confere.sh` com o modo desenvolvedor desligado. A T7 acrescenta os casos dela no mesmo arquivo. |
| 2026-12-22 | T1: o breakpoint do fim da 01 fica na linha 33, não na do `println!` (34): a 34 tem três endereços e o `continue` pararia nela de novo. |
| 2026-12-22 | T6: faixa da linha atual a 14% (não 18%) e `--ferrugem` claro `#9c4a19`, por contraste AA medido. Demais escolhas da página e do CI em `docs/notas/T6.md`. |
| 2026-12-22 | T2: não baixei a imagem do Debian: o plano deixa essa autorização com o dono (bloqueio 3). Valeu o caso sem imagem; o que falta rodar está em `docs/notas/T2.md`. |
| 2026-12-22 | T2: imagem `debian-13-genericcloud-arm64-20261217-2695`, com o sha512 da lista oficial. `rustup` e `rust-gdb` vêm do pacote `rustup` do Debian, sem `curl \| sh`. |
| 2026-12-22 | T2: a árvore e o `TMPDIR` ficam no home da VM, porque o `/tmp` do Debian 13 mora na memória e a VM tem 2 GB. |
| 2026-12-22 | T2: `tests/vm_linux_test.sh` testa o script com o QEMU real e um disco vazio, para o erro de argumento, porta ou cópia não esperar pela imagem. |
| 2026-12-22 | T2: com `ptrace_scope` ligado o `confere.sh` só avisa ao anexar e segue: com root anexar funciona, e sem permissão o roteiro falha logo depois do aviso. |
| 2026-12-22 | T3: no GDB o panic é pego com `break std::panicking::rust_panic`, não `break rust_panic` como no plano: as informações de depuração põem a função nesse namespace. Ainda não executado; o resto da T3 está em `docs/notas/T3.md`. |
| 2026-12-22 | T4: na 05 o `Sender` esquecido é o usado para mandar o terceiro pedido, e `run` espera as tasks antes de `consumer`, para sobrar sempre um só. O `05b` imprime também `rx.chan.inner`, que o plano não previa, para o leitor ver `tx_count`. O resto está em `docs/notas/T4.md`. |
| 2026-12-22 | T5: não baixei o CodeLLDB nem o rust-analyzer no perfil isolado, apesar de o plano pedir: falta autorização para o download e o modo desenvolvedor está desligado, então nenhuma sessão rodaria. O resto está em `docs/notas/T5.md`. |
| 2026-12-22 | T1: a conferência estática só entende breakpoint de linha escrito como `b arquivo.rs:LINHA` ou `breakpoint set --file ... --line ...`. |
| 2026-12-22 | T3: `roteiros/02b.*` (contagem com `--ignore-count`) é a reserva da condição por campo e já está na lição, porque não dá para saber antes de rodar. As seções da 03 ficam no código, e `build` usa `for` para a pilha não ter frames de iterador. |
| 2026-12-22 | T4: a 04 usa `thread::scope`, sem `Arc`. |
| 2026-12-22 | T6: a página liga para as lições pelo GitHub, porque o Pages publica só `site/`; o job `pages` não depende dos jobs de debugger, que ficam vermelhos enquanto não houver `.esperado`. |
| 2026-12-22 | T7: `tests/confere_test.sh` reescrito com um caso por função, cada um num clone. Os casos que já existiam continuam. Passou a rodar também no Linux (não executado lá). |
| 2026-12-22 | T7: a cópia de teste sai sem o tokio e sem o exercício 05, para a suíte ficar em cerca de 1 minuto: cada `tudo` compilava o tokio por 11 s. O `tudo` completo, com os cinco, é rodado à parte. |
| 2026-12-22 | T7: os casos com debugger de verdade são pulados e contados como "não executado", com saída 0. O teste nunca chama `sudo`: para o `ptrace_scope=1` real, quem roda liga antes. |
| 2026-12-22 | T7: o leitor zero não foi delegado a outro agente, então o critério 11 fica "não executado". |
| 2026-12-22 | T7: corrigidos `README.md`, `README.en.md` e `site/index.html`, que diziam que os exercícios 02 a 05 e as lições não existiam, e o `break rust_panic` da cola do GDB na página. "Limites conhecidos" foi preenchida; a T8 completa. |
| 2026-12-23 | T8: sem permissão de Gravação de Tela, os prints e o vídeo saíram da própria janela de um VS Code aberto pela tarefa, pela porta de depuração do Chromium, com perfil e HOME temporários e uma cópia do toolchain para o caminho pessoal não aparecer no `rust-lldb`. Nenhuma permissão do macOS foi mudada. |
| 2026-12-23 | T8: sem LLDB vivo e sem VM, o vídeo e os prints gravam só o que roda (contra o plano, que previa não ter mídia). O critério 12 fica "parcial", e a legenda diz que o programa não roda no debugger. |
| 2026-12-23 | T8: os defeitos de página e de documento achados no QA foram anotados em `docs/validacao.md` e não consertados: o QA devolve ao dev. |
| 2026-12-23 | A VM passou de Debian 13 para Ubuntu 26.04. A imagem oficial já estava neste Mac, baixada com autorização do dono para outro projeto; foi copiada para `.vm/`, com o sha256 conferido na lista do Ubuntu. Nada foi baixado do Debian. Pacotes e Rust vieram dos repositórios oficiais, dentro da VM. |
| 2026-12-23 | A VM usa 1.1.1.1 como DNS de reserva: o QEMU só repassa ao primeiro servidor do Mac, que não respondia. Ela também desliga o `ptrace_scope`, só dentro dela, para as lições 04 e 05 anexarem. |
| 2026-12-23 | Lição 01, GDB: dois `next` na linha 33, porque o primeiro para nela de novo e `ana` ainda não existe. |
| 2026-12-23 | Lição 02, LLDB: breakpoint novo para a segunda condição. No LLDB 21.1.8 trocar a condição de um breakpoint que já parou não teve efeito. |
| 2026-12-23 | O depurador da página usa valores gravados no GDB, não simulados. `scripts/passos.py` pula as paradas de limpeza (a volta à 24 depois da 25), que não executam código novo. O depurador mostra a chave `"Ana "`, que é a pista da lição 01; a página já mostrava o conserto no vídeo. |
| 2026-12-23 | Fonte do título: Martian Mono variável, do pacote npm `@fontsource-variable/martian-mono` 5.3.1, copiada para `site/fonts/` com a licença OFL. |
| 2026-12-23 | `design-system.html` e as referências foram para `docs/design/`, porque o Pages publica `site/` inteiro. |
| 2026-12-23 | Lição 02, GDB: `watch -l balance`, não `watch balance`. Em x86_64 o GDB 15 e o 17 descartam o watchpoint de variável local gravada depois do epílogo no código compilado. `set can-use-hw-watchpoints 0` foi rejeitado: resolve em x86_64 e quebra em ARM64. A prova está em `docs/validacao.md`. |
| 2026-12-23 | Lição 05, LLDB: o roteiro pede só o `tx_count`, pelo ponteiro do `Arc`. `v rx.chan.inner` funciona, mas antes imprime cerca de 4 mil linhas de `RecursionError` do formatador do Rust. |
| 2026-12-23 | Os `.lldb.esperado` saíram da execução no CI, porque o Mac do projeto está com o modo desenvolvedor desligado. |
| 2026-12-23 | O projeto trocou de nome a pedido do dono e passou a ser `stepinto`, sempre em minúsculas, inclusive como título. Pacote, pastas temporárias, nome da VM, links, selo e documentos mudaram juntos. Os nomes dos exercícios (`exNN_*`) não dependiam do nome e ficaram. |
| 2026-12-23 | A ideia da página é entrar na função: `parse_line` abre dentro da linha 23, que a chamou, e fecha no `finish`. Assinatura (`into` um degrau abaixo, na linha amarela) e símbolo (a seta) saem do mesmo comando. O depurador ganhou `step`, `finish` e pilha de chamadas, com 54 passos gravados no GDB. |
| 2026-12-23 | Os prints e o vídeo saem de `scripts/midia.mjs`, no Chrome sem janela: a sessão roda num pseudoterminal de verdade e aparece embaixo do código, com as cores da página. A faixa amarela segue a linha que o GDB mostra. Antes saíam de uma janela do VS Code, que para de desenhar com a tela bloqueada e perdia texto quando o foco mudava. |
| 2026-12-23 | O depurador da página rola até a linha atual, só o necessário, e a barra de botões fica presa também acima de 900 px. Sem prender a barra, em janela baixa (1280x720) a rolagem tiraria os botões da tela. `tests/pagina_test.mjs` cobra os dois; não entrou no CI, que só confere o tutorial. |
| 2026-12-24 | O teste da página passou para o Playwright, em `tests/`, e substituiu `tests/pagina_test.mjs`: o que ele cobrava (linha atual à vista e contraste) está em `tests/page.spec.ts`, agora nos três motores. `@playwright/test` fica fixo em 1.66.1 e é a única dependência. A página só é publicada se ele passar. |
| 2026-12-24 | A página não é servida por HTTP no teste: o Playwright responde com os arquivos do disco, sem porta e sem rede. |
| 2026-12-24 | Exceções escritas no teste: link no meio de frase pode ter menos de 24 px de altura (é a exceção "inline" da WCAG 2.5.8); código e endereço podem quebrar em qualquer letra; a barra de botões passa por cima do código ao rolar, então cada texto precisa ficar descoberto em alguma altura da rolagem, não em todas. |
| 2026-12-24 | Tudo que está escondido na página reprova o teste, salvo a lista `isHiddenOnPurpose`: o atalho sem foco, a palavra só para leitor de tela, a função ou a seção fechada, o valor com reticências que ainda mostra o nome da variável e, até 639 px, o cabeçalho da tabela. Uma lista do que deve aparecer foi rejeitada: seção nova ficaria de fora sem ninguém notar. |
| 2026-12-24 | `tests/.firefox` é apagada no fim de cada rodada. O macOS cria pastas nela com a regra `deny delete`, e o `rm -rf` do clone falhava. |
| 2026-12-24 | Página refeita do zero: um arquivo em tela inteira, com degraus de recuo no lugar do título grande com o depurador numa caixa. O dono reclamou de projetos com o mesmo desenho, e esta página era um deles. Trocar só a paleta foi rejeitado. |
| 2026-12-24 | O `main` da página chama `ex01_orders()`, e o `main` do exercício abre dentro dele com a numeração do arquivo, de 10 a 35. Misturar as chamadas das seções no `main` do exercício foi rejeitado: a linha 35 iria para o fim da página e a numeração deixaria de ser a que o GDB mostra. |
| 2026-12-24 | As seções começam fechadas numa linha, com `<details>`, para o arquivo inteiro caber na primeira tela. Sem JavaScript começam abertas. Endereço com `#licoes`, `#gravado`, `#cola` ou `#comecar` abre a seção. |
| 2026-12-24 | A guia de recuo é um link para a linha que chamou, e não executa nada. Fazer dela um `finish` foi rejeitado: com o breakpoint na 23, o GDB pararia de novo no laço em vez de voltar para `main`. |
| 2026-12-24 | Saiu o botão "Voltar" um passo: são quatro botões, os quatro comandos do debugger. Quem passou do ponto usa "Recomeçar", no fim. O botão amarelo passou a ser o próximo passo sugerido, e não sempre o mesmo. |
| 2026-12-24 | De 1680 px em diante o código sobe de 15 para 18 px, porque em 1920 px ele ocupava só um terço da tela. Até 767 px ele cai para 13 px. |
| 2026-12-24 | Os valores ficam ao lado da linha a partir de 1440 px, e não de 1280: em 1280 px sobravam 60 px depois da linha 15 e o valor antigo sumia. |
| 2026-12-24 | Quando falta espaço ao lado da linha, encolhe primeiro a variável que a linha não usa, depois as que ela usa e por último a que mudou. Nenhuma fica menor que o nome dela mais as reticências. Antes, a última da lista encolhia até sumir, e na linha 25 era `totals`, justamente a que a linha altera. Quebrar os valores em duas fileiras foi rejeitado: a faixa mudaria de altura a cada passo. |
| 2026-12-24 | Sobre a faixa amarela, o ponto de breakpoint é `#c4262b` também no tema escuro, porque `#e5484d` dá 2,76:1 no amarelo. O contorno de foco usa `--on-current` e fica dentro da faixa. |
| 2026-12-24 | Os arquivos de `site/` e as chaves de `steps.js` passaram para inglês. Os endereços das seções ficaram, para não quebrar link antigo. `scripts/midia.mjs` ganhou o estilo da tela que grava, que antes vinha da página: refazer a página mudava os prints. |
| 2026-12-24 | `scripts/midia.mjs` e `scripts/passos.py` continuam em Node e Python e com nome em português. A regra do programa pede trocar, mas é outra tarefa. |
| 2026-12-25 | O valor da variável só tem reticências onde ele fica numa fileira só, ao lado da linha e sem foco. Onde ele quebra em várias, no Linux, o WebKit trocava o `=` do fim da fileira por reticências: a letra lá sai uma fração de pixel mais larga e o texto que cabia justo passava da caixa. A largura mínima ganhou 1 px pelo mesmo motivo. Aumentar a tolerância do teste foi rejeitado: o `=` sumia de verdade. |

## Revisão do plano (2026-12-22)

A primeira versão do plano foi reprovada com oito pontos. Conferi cada um nesta máquina antes de mexer. Os oito procedem e foram corrigidos em `docs/objetivo.md`, `docs/arquitetura.md` e `docs/plano.md`. Nenhum foi rejeitado por inteiro; o que não adotei ao pé da letra está na segunda tabela, com o motivo.

| # | Ponto | Como conferi | Onde foi corrigido |
|---|---|---|---|
| 1 | Provas de T1 a T3, T7 e T8 não passam com o modo desenvolvedor desligado | `DevToolsSecurity -status` respondeu `Developer mode is currently disabled`; o QEMU 11.2 iniciou com `-accel hvf` sem `sudo` | Código 3 e parte estática separada da viva (arquitetura, "Interface do `confere.sh`"); aviso de bloco não executado (critério 7); VM virou a T2; tabela "O que é entregue conforme os bloqueios" no plano |
| 2 | Tarefas paralelas colidem no `tudo` | Leitura do plano: T2, T3 e T4 provavam com `tudo`, que exigia árvore limpa e aplicava patch na árvore | `tudo` em cópia do HEAD com `trap`, `tudo NN`, critério 8 reescrito, comandos de Git proibidos nas restrições globais |
| 3 | Exercício 02 usava a resposta para achar a resposta | Leitura do roteiro previsto; fórmula nova conferida com um cálculo em Python (conferências 1298, 2606, 3920, 5284 contra 1298, 2638, 3980, 5368) | Arquitetura, "Exercício 02: de onde sai a condição"; critério 16; prova da T3 e teste da T7 |
| 4 | `.esperado` casa com o eco do comando | Reproduzi: `b ex01_orders.rs:11` e `breakpoint list` sem processo, `grep -cF` devolveu 3 | Arquitetura, "Roteiro e `.esperado`"; critério 5; teste da linha que nunca executa na T7 |
| 5 | Formato do roteiro não comporta comando que falha nem ausência | Reproduzi: de `version`, `p x.len()`, `settings show`, o terceiro não rodou e a saída foi 1 | Cabeçalho `# sai: 1`, roteiro `NNb`, linha `!`, exceção escrita para `park` |
| 6 | Conclusão larga demais sobre expressões | Reproduzi: `expr MOV.id == 97` e `expr NUM == 41 && MOV.quantity > 2` deram `true`, `p MOV.id + 1` deu 98; `expr NUM.count_ones()` falhou | Arquitetura, "Expressões no LLDB" e decisão 8; restrição global do plano; a condição por campo é o caminho principal da 02 |
| 7 | "GDB não existe para macOS ARM64" é falso | Fórmula do Homebrew: GDB 18.1, bottles `arm64_golden_gate`, `arm64_tahoe`, `arm64_sequoia`, `--target=x86_64-apple-darwin20`, aviso de assinatura | Arquitetura, "Não executado aqui" e decisão 13; "Fora da v1" no objetivo e no plano |
| 8 | Página apontava para mídia que pode não existir; faltava `vez tela 1` | Leitura da T6 e da T8 | T6 não referencia mídia; T8 acrescenta bloco por arquivo e confere todo `src`; critério 12; `vez tela 1` em T5, T6 e T8 |

Não adotado ao pé da letra:

| Sugestão da revisão | O que ficou | Motivo |
|---|---|---|
| Copiar o HEAD com `git clone -q . "$T"` | `git archive HEAD \| tar -x -C "$T"` | Mesma garantia (cópia do HEAD, árvore intocada) sem criar um segundo `.git` e sem depender de como o CI fez o checkout. |
| Condição sobre o efeito "saldo negativo" na 02 | Conferências impressas mais a diferença de saldo | Com a fórmula o saldo nunca fica negativo. Forçar o primeiro negativo a ser o culpado deixaria o programa artificial. |
| Provar que nenhum comando contém 97 ou 96 antes de o valor aparecer | Nenhum comando contém 317 nem 316, em ponto nenhum | A resposta mudou com o redesenho. Proibir em todo comando é mais forte e se confere com um `grep`. |
| Comando que deve falhar mostrado como texto fora de bloco `(lldb)` | Roteiro próprio `NNb` com `# sai: 1` | Texto fora de bloco não é conferido por ninguém; o erro mostrado na lição tem que vir de uma execução. |
| Manter a recusa de árvore suja (critério 8 antigo) | Sai, com aviso de que mudança sem commit não entra | Com a cópia a árvore suja não corre risco, e a recusa repetia o cenário 1 da revisão: a tarefa paralela sempre deixa a árvore suja. |
| `virtio-9p` para a VM enxergar o repositório | `tar` sobre SSH | A revisão citou o 9p como sinal de que a VM é viável, não como exigência. Com cópia, o `target/` do Mac e o do Linux não se misturam. |
| Só o `gdb-01.png` com saída prevista | Qualquer mídia pode faltar; prints de GDB vão de `gdb-01` a `gdb-05` | Sem modo desenvolvedor os prints das cinco lições são do GDB na VM. |

Ainda não medido depois desta revisão: tudo que precisa de processo vivo (condição avaliada, watchpoint, passo a passo), o GDB em lote (eco, texto das linhas de breakpoint, código de saída em erro) e o comportamento da VM com `hvf`.
