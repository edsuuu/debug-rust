# stepinto: arquitetura

## Desenho

O produto é um repositório: programas quebrados, lições em Markdown e um script que confere tudo. Não tem servidor, banco nem build além do `cargo`.

```
leitor ── lê ──> licoes/NN-*.md
   │                 │ mostra os mesmos comandos de
   │                 v
   │            roteiros/NN.lldb | NN.gdb  ──(lote)──> saída ── contém? ── roteiros/NN.<dbg>.esperado
   │                 │ depura
   v                 v
confere.sh ──> cargo test --bin exNN_*  <── src/bin/exNN_*.rs (bug de propósito)
   │
   └── tudo: copia o HEAD para uma pasta temporária e lá aplica solucoes/NN.patch
```

O que mantém o tutorial verdadeiro: a sessão que a lição mostra é a mesma que o CI executa em lote. Se o toolchain ou o debugger mudar o comportamento, o CI quebra antes do leitor.

## Módulos

| Caminho | Responsabilidade |
|---|---|
| `Cargo.toml`, `rust-toolchain.toml` | Um pacote `stepinto`, edition 2024, toolchain `1.100.0`. Única dependência: `tokio` (só a 05 usa). |
| `src/bin/exNN_<nome>.rs` | Um exercício por arquivo. Lógica em funções puras (o núcleo), `main` só lê o dado e imprime (a borda), `#[cfg(test)]` no mesmo arquivo. O teste falha por causa do bug. |
| `dados/` | Entrada dos exercícios, embutida com `include_str!` para o programa não depender do diretório atual. |
| `licoes/NN-<tema>.md` | Sintoma, sessão passo a passo (bloco LLDB e bloco GDB), pergunta, conserto, como conferir, comandos novos. `00-preparo.md`, `06-vscode.md`, `cola.md`. |
| `roteiros/NN[a-z].lldb`, `.gdb` | Comandos do debugger para rodar em lote. Cabeçalho: `# modo: lanca` ou `# modo: anexa`, e `# sai: 1` quando o debugger deve terminar com erro (padrão 0). |
| `roteiros/NN[a-z].lldb.esperado`, `.gdb.esperado` | Um trecho fixo por linha; linha começada por `!` é trecho que não pode aparecer. Só existe se a sessão rodou de verdade: é copiado da saída. Formato e regras em "Roteiro e `.esperado`". |
| `roteiros/NN.resposta.sha256` | Hash da resposta da pergunta da lição. |
| `solucoes/NN.patch` | O conserto como diff. Serve de gabarito e de prova no CI. |
| `confere.sh` | Única ferramenta. Bash 3.2, sem `sudo`, sem `timeout`. |
| `.vscode/launch.json`, `extensions.json` | Uma configuração por exercício e uma de anexar. |
| `scripts/vm-linux.sh` | `sobe`, `para` e `'<comando>'`: VM Ubuntu arm64 no QEMU (`hvf`, sem janela, SSH em `127.0.0.1:4590`) para rodar o GDB a partir do Mac. Copia a árvore para dentro da VM por `tar` sobre SSH; a VM compila no disco dela. Imagem, disco e chave em `.vm/`, fora do Git. Ferramenta de quem mantém, não do leitor. |
| `site/` | Página estática. `index.html`, `style.css`, `debugger.js`, `steps.js` (gravado, não se edita), `symbol.svg`, `fonts/`, `img/`, `video/`. |
| `docs/` | Objetivo, arquitetura, plano, decisões, validação, primeiras tarefas. |

### Interface do `confere.sh`

```
./confere.sh ambiente             0 pronto, 1 falta algo (imprime o comando de conserto)
./confere.sh NN                   cargo test --bin exNN_*  -> 0 corrigido, 1 ainda quebrado
./confere.sh NN resposta VALOR    sha256 de VALOR (sem espaço nas pontas) contra roteiros/NN.resposta.sha256
./confere.sh roteiro NN           roda roteiros/NN*.lldb (Darwin) ou NN*.gdb (Linux), vigia de 60 s
./confere.sh tudo [NN ...]        confere o commit HEAD numa cópia temporária; sem NN, todos os exercícios
```

Saída: 0 passou; 1 a conferência falhou; 2 uso errado ou ferramenta ausente; 3 não executado (nada falhou, mas a sessão de debugger não rodou). Quando há mais de um resultado, vale 1, depois 3, depois 0.

`tudo` tem duas partes por exercício.

- Estática, não depende de permissão de debugger: o teste falha no código original; `solucoes/NN.patch` aplica e o teste passa; todo comando `(lldb)` e `(gdb)` da lição NN é linha de algum roteiro `NN*`; a lição tem o aviso `Bloco LLDB não executado` (ou GDB) se, e só se, algum roteiro daquele debugger está sem `.esperado`; no Darwin, cada breakpoint de linha do roteiro resolve, sem processo, na linha pedida.
- Viva: `roteiro NN`.

Uma linha por exercício: `NN ok` (as duas partes passaram), `NN parcial: roteiro NÃO EXECUTADO (<motivo>)` (a estática passou e a viva não rodou) ou `NN FALHOU: <etapa>`. `ok` nunca aparece sem a parte viva. Quando a viva não roda, sai também a linha `NN roteiro: NÃO EXECUTADO (<motivo>)`.

`roteiro NN` devolve 3 em dois casos. `modo desenvolvedor desligado` (Darwin, lido de `DevToolsSecurity -status`): o script não chama o debugger com processo, então o pedido de senha do sistema não aparece. `sem .esperado`: a sessão roda, a saída inteira é impressa para quem mantém copiar dela, e o resultado continua 3.

Não existe arquivo de registro: o script descobre os exercícios por `src/bin/ex??_*.rs`. Um exercício novo não edita o script.

## Fluxo de dados

- `NN`: `src/bin/exNN_*.rs` → `cargo test --bin` → código de saída.
- `roteiro NN` em modo `lanca`: `cargo build --bin exNN_*` → `rust-lldb --batch -s roteiros/NN.lldb target/debug/exNN_*` → código de saída igual ao `# sai:` → saída filtrada → cada linha do `.esperado` por `grep -F` (as de `!` não podem aparecer).
- `roteiro NN` em modo `anexa`: o script inicia o binário em segundo plano, espera 1 s, roda `rust-lldb --batch -p <pid> -s ...`, mata o processo que ele mesmo iniciou.
- `tudo [NN ...]`: `T=$(mktemp -d)` → `git archive HEAD | tar -x -C "$T"` → as duas partes dentro de `$T`, com o `target/` de lá → `trap` apaga `$T` e mata o que o script iniciou, também no Ctrl-C. A árvore de quem chama não é lida nem escrita: mudança sem commit não entra, e o script avisa disso numa linha. Sempre `cargo ... --bin exNN_*`, para um exercício de outra tarefa que não compila não derrubar a conferência deste.
- Na VM: `scripts/vm-linux.sh '<comando>'` manda a árvore por `tar` sobre SSH para uma pasta nova no disco da VM e roda o comando lá. O `target/` do Mac (Mach-O) e o da VM (ELF) nunca são o mesmo diretório.

## Roteiro e `.esperado`

Medido aqui: um roteiro só com `b ex01_orders.rs:11` e `breakpoint list`, sem processo nenhum, faz `grep -F 'ex01_orders.rs:11'` achar três linhas (o eco do comando, a criação do breakpoint e a lista). Por isso:

- Antes da busca, o script descarta as linhas que começam com `(lldb) ` ou `(gdb) `, as de criação de breakpoint (`Breakpoint N: ` no LLDB, `Breakpoint N at ` no GDB) e as de lista (`N: file = `, `N.N: where = `).
- O debugger tem que sair com o código do cabeçalho `# sai:` (0 se não houver).
- O `.esperado` usa só texto que exige o programa parado: `stop reason = breakpoint`, `at ex01_orders.rs:14:` (com o `:` da coluna, para não casar com a linha 140), `Breakpoint 1, ` no GDB, e valores mostrados por `v` ou `print`.
- Linha `!trecho`: o trecho não pode aparecer na saída filtrada. É como o 05a afirma que nenhuma pilha cita `consumer`.
- Nunca endereço, tid nem frame da std ou do tokio. Única exceção: `park` no 05a, que é justamente o que a lição ensina a reconhecer.
- Comando que deve falhar (o `p` com método da lição 01) fica num roteiro próprio, `NNb`, como último comando, com `# sai: 1` e o texto do erro no `.esperado`. Medido: o LLDB em lote para no primeiro erro e sai com 1; os comandos seguintes não rodam.
- A prova de que isso funciona é um teste da T7: roteiro com breakpoint numa linha que nunca executa e `.esperado` citando essa linha tem que sair com 1.

Medido no GDB 17.1: em lote ele não ecoa os comandos, cria com `Breakpoint N at ` e sai com 1 quando o último comando falha. O filtro não precisou mudar.

## Os cinco programas

| NN | Arquivo | Bug | Pergunta (resposta só vista no debugger) | Conserto |
|---|---|---|---|---|
| 01 | `ex01_orders.rs` | `dados/orders.csv` tem `20;Ana ` com espaço no fim; o nome não passa por `trim()`, e "Ana" vira duas chaves. O programa imprime só `Total da Ana: 30` (certo: 50). | Quantas chaves o mapa tem no fim de `group_by_customer`? `4` | `.trim()` no nome |
| 02 | `ex02_stock.rs` | 1000 movimentos por fórmula fixa. O sinal sai de um `match` em que só `Kind::In` soma e o braço `_` subtrai: `Kind::Refund` cai junto com `Kind::Out`. Três estornos em mil. O programa imprime saldo e livro nas conferências 250, 500, 750 e 1000; a 250 bate, a 500 difere em 32. | Qual o `id` do primeiro movimento aplicado com o sinal errado? `317` | `Kind::Refund` soma |
| 03 | `ex03_report.rs` | `peak()` faz `values.iter().max().unwrap()`; a 4ª de 6 seções chega vazia. A mensagem do panic não diz qual. | Qual o `name` da seção vazia? `Devolucoes` | `peak` devolve `Option`, `render` escreve "sem dados" |
| 04 | `ex04_transfer.rs` | Duas threads (`ida`, `volta`) travam dois `Mutex` em ordem oposta. | Em que linha as duas threads estão paradas? (a linha do segundo `lock()`) | travar sempre na mesma ordem |
| 05 | `ex05_queue.rs` | `consumer` espera `rx.recv()` devolver `None`, mas `main` guarda um `tx.clone()` vivo. | Quantas vezes o breakpoint em `total += ...` dispara antes de o programa parar de andar? `3` | soltar o clone antes de esperar |

Identificadores em inglês; mensagens, dados e comentários em português (regra da `style-edsu`).

Os testes da 04 e da 05 nunca travam: usam `recv_timeout` e `tokio::time::timeout` de 2 s e falham.

### Exercício 02: de onde sai a condição

A primeira versão mandava parar "no `id` 97", que é a resposta. O leitor não tinha de onde tirar esse número, e um breakpoint na linha do braço `Kind::Refund` parava no culpado na primeira vez, sem técnica nenhuma. O desenho novo:

- `kind`: `Refund` quando `(id + 8) % 325 == 0` (317, 642 e 967), senão `Out` quando `id % 3 == 0`, senão `In`. `quantity = 5 + (id * 7) % 23`. O número 317 não aparece no código.
- `signed_quantity` devolve `quantity` para `Kind::In` e `-quantity` no braço `_`. A linha do bug roda para toda saída e todo estorno: um breakpoint nela para 105 vezes antes de chegar ao 317.
- `dados/ledger.csv` (`id;saldo`) traz o saldo certo nas quatro conferências: 1298, 2638, 3980, 5368. O programa com o bug chega a 1298, 2606, 3920 e 5284. Valores calculados com a fórmula em Python; a T3 confere com o programa.
- O laço de `balances` tem `movement` por valor e `balance` local no mesmo frame, para a mesma condição valer em LLDB e GDB sem `->`.

O caminho do leitor, com todo número tirado da saída do programa:

1. Roda. A conferência 250 bate; a 500 sai 32 abaixo do livro. O erro está entre o 251 e o 500.
2. Breakpoint com condição `movement.id == 251`. `v balance` mostra 1298, igual ao livro: o estado entra certo no intervalo.
3. Uma diferença de 32 é o que sobra quando um movimento de 16 entra com o sinal trocado. Condição nova, `movement.quantity == 16`. No LLDB ela vai num breakpoint novo: na versão 21.1.8 trocar a condição de um breakpoint que já parou não teve efeito. Para no 271 (entrada, o saldo sobe 16) e no 294 (saída, desce 16): inocentes.
4. Na terceira parada o movimento é um estorno. Watchpoint em `balance` (`watch -l` no GDB; o motivo está em `docs/validacao.md`), `continue`: valor antigo e valor novo mostram o saldo caindo 16 num estorno. O `id` dessa parada é a resposta.

Nenhum comando contém 317 nem 316; o número só aparece na saída do debugger. A hipótese do passo 3 é uma hipótese, e a lição diz o que fazer se ela não der em nada (olhar o intervalo com a reserva abaixo).

Reserva, se a condição por campo não avaliar com processo vivo no LLDB da Apple: contagem (`--ignore-count 250`, o 250 vem da conferência que bateu) e breakpoint com comandos (`v movement balance` e `continue`), lendo a lista. As duas formas rodaram no LLDB da Apple em 2026-12-23.

## O que foi executado nesta máquina

Esta seção é a medição de 2026-12-22, antes do primeiro código. O GDB, a VM e o LLDB da Apple (no CI) rodaram em 2026-12-23: ver `docs/validacao.md`.

macOS 27.2.1 ARM64, `lldb-2103.0.34.407` (Command Line Tools), Rust 1.97.1, tokio 1.54.1. Protótipo em diretório temporário com quatro programas (`logica`, `panico`, `travado`, `assincrono`); os quatro compilaram e se comportaram como previsto (50 em vez de 60; panic; os dois últimos sem terminar em 3 s).

**Executado e funcionou**

- Sem processo: `breakpoint set --file --line`, `b arquivo:linha`, `breakpoint set --name`, `--func-regex`, `breakpoint modify -c`, `breakpoint list`, `image lookup -n`, `source list`, `type category list Rust`.
- `rust-lldb` carrega os formatadores de Rust no LLDB da Apple: `Category: Rust (enabled)`.
- `breakpoint set --name rust_panic` resolve para ``__rustc::rust_panic`` (mangling v0, padrão desde a 1.97).
- Num core dump: `thread list`, `thread backtrace all`, `thread backtrace unique`, `thread select`, `frame select`, `up`, `v` (`frame variable`), `p <inteiro>`.
- `v *pedido` mostrou `String` como `"Ana"`, `Vec` como `size=3` com os itens, `Option` como `Some("DEZ")` e o enum como `Pago{valor:60}`.
- No deadlock a pilha entrega o diagnóstico: thread 2 em `transfere(de=0x…450, para=0x…3a0)` e thread 3 em `transfere(de=0x…3a0, para=0x…450)`, as duas na linha 8.

**Executado e não funcionou (vira conteúdo da lição)**

- `p pedido->itens.len()` falha. O LLDB da Apple não tem avaliador de Rust, mas não desiste: roda a expressão como Objective C++ (`note: Falling back to default language. Ran expression as 'Objective C++'`). O que isso permite e o que não permite está em "Expressões no LLDB".
- O LLDB em lote para no primeiro comando que falha e sai com 1: de `version`, `p x.len()` e `settings show`, o terceiro não rodou. Com `command source -e 0` ele segue e sai com 0.
- `b arquivo:linha` numa linha sem código gerado não falha: muda de linha (pedi a 18, resolveu na 19) ou fica `no locations (pending)`, e o LLDB sai com 0 nos dois casos. Por isso a parte estática do `tudo` confere a linha em que cada breakpoint resolveu.
- Breakpoint numa linha só com `}` cai na linha seguinte (pedi a 21, parou na 22). As lições só marcam linhas com instrução.
- Programa async travado: as três threads paradas em `Condvar::wait` dentro do `park` do tokio; nenhuma pilha tem `consumidor`. A future aparece como `{async_block_env#0}) f = 0`. O debugger não mostra task estacionada.
- A opção `--regex` não existe em `breakpoint set`; o nome é `--func-regex`.

**Não executado aqui**

- Qualquer comando com processo vivo no LLDB: `run`, `next`, `step`, `finish`, `continue`, condição avaliada, `watchpoint set variable`, anexar com `-p`, `process interrupt`. Motivo: `DevToolsSecurity -status` responde `Developer mode is currently disabled`. O `run` abriu o diálogo do sistema pedindo senha (`authd` validando `system.privilege.taskport.debug`, `SecurityAgent` iniciado às 20:20:02) e ficou parado até eu matar o processo. Não digitei senha nem contornei.
- GDB: nenhum comando foi executado. O GDB instala no Mac ARM pelo Homebrew (18.1, com bottles `arm64_golden_gate`, `arm64_tahoe` e `arm64_sequoia`), mas a fórmula é configurada para alvo x86_64 (`--target=x86_64-apple-darwin20`) e exige assinatura do binário; não foi testado aqui e o tutorial usa LLDB no macOS. A CLI do Docker está instalada mas não há daemon (`/var/run/docker.sock` ausente). Há QEMU 11.2.0 com `hvf`, `virtio-9p` e firmware `edk2-aarch64`; o QEMU inicia com `-accel hvf` sem `sudo` (medido sem sistema convidado). Nenhum Linux foi iniciado.
- Condição de breakpoint, `watchpoint` e passo a passo com processo vivo: nem no LLDB (modo desenvolvedor) nem no GDB (VM ainda não existe).
- VS Code: versão 1.146.0 instalada, sem CodeLLDB e sem rust-analyzer. Nada foi executado. O CodeLLDB também depende do modo desenvolvedor.
- CI: nenhum workflow rodou.

Toolchains instalados: `stable` em 1.97.1 e 1.100.0. As medições da revisão do plano usaram binários da 1.100.0.

Versões conferidas na rede em 2026-12-22: Rust estável 1.100.1 (2026-11-25), tokio 1.55.0, CodeLLDB 1.12.3 (LLDB 22.1.8 embutido), GDB 18.1, runners `macos-26` e `ubuntu-24.04` com Rust 1.100.1, `actions/checkout` v7, `upload-pages-artifact` v5, `deploy-pages` v5. A imagem macOS do GitHub roda `sudo /usr/sbin/DevToolsSecurity --enable` na montagem, então o LLDB funciona no CI.

## Expressões no LLDB

Medido no `lldb-2103` com binário de Rust 1.100.0, sem processo, sobre uma `static` struct. Com processo vivo ainda não foi medido.

| Expressão | Resultado |
|---|---|
| `expr MOV.id == 97` | `(bool) $0 = true` |
| `expr NUM == 41 && MOV.quantity > 2` | `(bool) $1 = true` |
| `p MOV.id + 1` | `(unsigned int) 98` |
| `expr MOV.kind == probe2::Kind::Refund` | `(bool) $0 = true` |
| `expr NUM.count_ones()` | erro: `member reference base type 'unsigned int' is not a structure or union` |
| `expr matches!(MOV.id, 97)` | erro: `use of undeclared identifier 'matches'` |

O que a lição ensina: inteiros, comparações e campos de struct funcionam, porque a expressão roda como Objective C++. Método (`.len()`), trait e macro não funcionam. Referência é ponteiro para o LLDB (`pedido->itens`), e por isso os exercícios põem por valor as variáveis que entram em condição. Para olhar coleção, `String`, `Option` e enum, o comando é `v`. No GDB as expressões são Rust.

## Decisões

| # | Decisão | Alternativa | Motivo |
|---|---|---|---|
| 1 | Lições em Markdown no repositório | mdBook; site interativo | O GitHub já renderiza. Sem build. O site fica só como vitrine. |
| 2 | Um pacote com vários `src/bin` | workspace com um crate por exercício | Um `cargo build`, um lockfile, um arquivo por exercício para abrir. Custo: compila o tokio mesmo para quem só faz a 01. |
| 3 | `confere.sh` em bash | runner em Rust estilo rustlings | Cerca de 150 linhas contra um crate inteiro. Windows está fora da v1. |
| 4 | Roteiro em lote com trechos esperados | só prints; conferir à mão | Único jeito de provar no CI que os comandos da lição funcionam nos dois sistemas. |
| 5 | Trecho fixo com `grep -F` sobre a saída filtrada, não saída inteira | comparar transcrição completa | Endereços, tids e frames da std mudam a cada execução e versão. O filtro tira o eco e as linhas de breakpoint, que aparecem sem o programa rodar. |
| 6 | Solução como `.patch` | pasta com o arquivo consertado; branch | O diff é o gabarito e o `tudo` aplica numa cópia. Se o exercício mudar e o patch não aplicar, `tudo` acusa. |
| 7 | Toolchain fixado em `1.100.0` | `stable` solto | Linha de breakpoint e nome de símbolo não podem andar sozinhos. Atualizar é uma tarefa, com `tudo` de rede. |
| 8 | `rust-lldb`; `v` para inspecionar; `p`, `expr` e condição para inteiro, comparação e campo | `lldb` puro; `p` para tudo; `p` só para inteiro solto | Medido: sem o wrapper não há formatadores. Expressão simples roda como Objective C++ e funciona; método, trait e macro falham. Dizer que `p` só serve para inteiro ensinaria errado. |
| 9 | Parar no panic com `rust_panic` | `rust_begin_unwind`, `panic_fmt` | Resolveu por nome aqui. Em GDB `break rust_panic` (não executado). |
| 10 | Travamento por anexar ao processo | iniciar no debugger e Ctrl-C | É o caso real (o programa já está travado) e roda em lote. A lição cita o Ctrl-C. |
| 11 | Async com tokio 1.55, 2 workers | async-std, smol | É o runtime que o leitor usa. A lição ensina o limite medido em vez de prometer o que o debugger não faz. |
| 12 | VS Code com CodeLLDB | extensão C/C++ da Microsoft | CodeLLDB traz LLDB próprio com suporte a Rust e monta o binário pelo campo `cargo` do `launch.json`. |
| 13 | GDB provado em VM QEMU local e no CI | Docker; GDB do Homebrew no Mac | Não há daemon de Docker; o QEMU já está instalado. O GDB do Homebrew mira x86_64, pede assinatura e não é o que o leitor de Linux usa. |
| 14 | Resposta conferida por hash | resposta em texto; sem pergunta | A resposta fica fora da vista e a conferência custa 10 linhas. Quem quiser burlar burla, o prejuízo é dele. |
| 15 | MIT | Apache-2.0 | Regra do programa para tutoriais. |
| 16 | `tudo` trabalha numa cópia do HEAD (`git archive HEAD \| tar -x`) | aplicar e desfazer o patch na árvore; `git clone` local; `git worktree` | Duas tarefas dividem a pasta, e um Ctrl-C entre aplicar e desfazer deixava a solução no clone do leitor. `git archive` não cria um segundo `.git`, não registra worktree e não depende de o checkout do CI ser raso. |
| 17 | Código 3 para "não executado", e `ok` só com a parte viva | devolver 0 com aviso; devolver 1 | Com 0 o que não rodou passa por testado. Com 1 toda tarefa herda uma falha que não é dela enquanto o modo desenvolvedor estiver desligado. |
| 18 | Roteiro sem `.esperado` e lição com aviso enquanto a sessão não rodou | escrever a saída a partir da documentação | Nenhuma saída de sessão é escrita de cabeça. O `tudo` cobra que aviso e `.esperado` andem juntos. |
| 19 | VM com GDB logo depois do exercício 01 | GDB só depois dos cinco exercícios em LLDB | É o único debugger que roda nesta máquina sem senha. O maior risco sai do fim. |
| 20 | Árvore vai para a VM por `tar` sobre SSH | pasta compartilhada por `virtio-9p` | A VM compila no disco dela, o `target/` do Mac e o do Linux não se misturam, chamadas em paralelo ganham pastas separadas e não depende de o kernel da imagem ter 9p (não conferido). |
| 21 | Exercício 02 parte das conferências impressas e da diferença de saldo | parar no `id` da resposta; condição "saldo negativo" | O leitor precisa ter de onde tirar a condição. Com esta fórmula o saldo nunca fica negativo, e forçar o primeiro negativo a coincidir com o culpado deixaria o programa artificial. |

## Segurança

- Sem rede, sem segredo, sem serviço. A superfície é o script e o CI.
- `confere.sh` nunca roda `sudo` e nunca muda configuração do sistema. Quando falta permissão ele imprime o comando e sai com 1.
- Só anexa a processo que ele mesmo iniciou e mata só esse pid.
- `tudo` nunca escreve na árvore de quem chama: copia o HEAD para uma pasta temporária, aplica o patch lá e apaga a pasta ao sair, inclusive no Ctrl-C.
- Com o modo desenvolvedor desligado o script não inicia o LLDB com processo. Não provoca o pedido de senha do sistema.
- A VM só escuta em `127.0.0.1:4590`, usa uma chave SSH gerada em `.vm/` e a imagem é conferida por sha256 antes de usar.
- Lição 00 no Linux: `kernel.yama.ptrace_scope=0` enfraquece uma proteção. A lição explica, oferece a saída sem mexer nisso (iniciar o programa por dentro do GDB) e mostra como voltar para `1`.
- CI com `permissions: contents: read`; só o job de Pages recebe `pages: write` e `id-token: write`. Sem `curl | sh`.
- `SECURITY.md` aponta o canal de relato privado do GitHub.

## Falhas

| Falha | Como aparece | Tratamento |
|---|---|---|
| Modo desenvolvedor desligado no Mac | LLDB para esperando senha | `ambiente` detecta por `DevToolsSecurity -status` e sai com 1; `roteiro` e `tudo` nem chamam o debugger com processo, imprimem `NÃO EXECUTADO (modo desenvolvedor desligado)` e saem com 3. A vigia de 60 s continua para qualquer outro travamento |
| Sessão que nunca rodou | lição mostraria saída inventada | roteiro sem `.esperado` sai com 3; o bloco da lição mostra só os comandos, com o aviso; o `tudo` falha se o aviso faltar ou sobrar |
| Duas tarefas na mesma pasta, ou Ctrl-C no meio do `tudo` | patch aplicado por cima do trabalho de alguém; solução esquecida na árvore | `tudo` em cópia do HEAD com `trap`; `tudo NN` para conferir só os próprios exercícios |
| Linha esperada aparece sem o programa parar | roteiro passa sem provar nada | filtro do eco e das linhas de breakpoint, código de saída do debugger, e o teste da linha que nunca executa |
| Comando do roteiro falha no meio | os comandos seguintes não rodam | o código de saída denuncia; comando que deve falhar vai num roteiro `NNb` com `# sai: 1` |
| macOS sem `/usr/bin/timeout`, bash 3.2 | script quebra | vigia feito com `sleep` e `kill`; nada de array associativo nem `mapfile` |
| Linux com `ptrace_scope=1` | anexar falha na 04 e na 05 | `ambiente` avisa e a lição dá as duas saídas |
| `lldb` sem formatadores | `Vec` aparece cru | lição manda usar `rust-lldb`; `ambiente` confere que existe |
| Editor remove o espaço do `orders.csv` | exercício 01 deixa de falhar | `.editorconfig` e `.gitattributes` protegem o arquivo; `tudo` acusa porque o teste "quebrado" passa |
| Condição com campo de struct não avalia com processo vivo no LLDB da Apple | breakpoint condicional da 02 não para | sem processo avaliou (medido); a condição por campo é o caminho principal e a reserva é contagem com `--ignore-count` mais breakpoint com comandos |
| Passo a passo ou watchpoint não funciona na VM com `hvf` | `next` ou `watch` trava ou falha no GDB | a T2 mede; se falhar, `-accel tcg` |
| Print ou vídeo não gravado | página com imagem quebrada | o `index.html` só referencia arquivo que existe; a prova confere todo `src`, `href` e `poster` local |
| Temporização ao anexar | roteiro 04/05 pega o processo antes de travar | espera de 1 s e a prova da tarefa repete 5 vezes |
| Patch não aplica | `tudo` sai com 1 e diz qual | refazer o patch na mesma tarefa que mudou o exercício |
| Limite de watchpoints de hardware (4 no ARM64) | `watchpoint set` falha | a 02 usa um só |

## Direção visual do site

A página é um arquivo aberto no debugger, em tela inteira e numa coluna só. Cada função chamada abre recuada dentro da que a chamou, e o recuo é a pilha de chamadas. O amarelo da linha atual é a cor principal; o vermelho só aparece em breakpoint.

- Primeira dobra: o exercício 01 parado na linha 23. A faixa amarela vai de uma borda à outra da janela e os valores aparecem ao lado da linha (embaixo dela abaixo de 1440 px). Os valores vêm de `site/steps.js`, gravado no GDB por `scripts/passos.py`, e `tests/confere_test.sh` confere que o código mostrado é o de `src/bin/ex01_orders.rs`.
- Não há menu. As seções são chamadas em `main`: `licoes()`, `video()`, `cola()` e `comecar()` abrem um degrau adentro. Cada guia de recuo leva de volta à linha que chamou.
- Os quatro botões de passo ficam presos no rodapé enquanto o programa está na tela. O amarelo marca o próximo passo sugerido; no fim, ele leva à lição 01.
- Martian Mono (SIL OFL, `site/fonts/`) no código e no título de 20 px. Texto na fonte do sistema. Raio 0, sem caixa e sem sombra.
- Movimento: a faixa pula de linha, sem deslizar, e um degrau abre em 160 ms. Com `prefers-reduced-motion`, só troca. Sem JavaScript, a primeira parada e todas as seções aparecem abertas.
- Os tokens moram em `site/style.css`. As peças funcionando estão em `docs/design/design-system.html`, fora do que o Pages publica.
- A página não diz o que falta testar: leva a "Limites conhecidos" do README.

## Skills

A `find-skills` foi usada (`npx skills find`). Achou `mohitmishra786/low-level-dev-skills@lldb` (892 instalações), `@rust-debugging` (757), `wondelai/skills@technical-documentation` (3,3 mil), `mcollina/skills@documentation` (2,3 mil) e `pproenca/dot-skills@diataxis` (170). Nenhuma foi instalada: instalação pede confirmação do dono e as duas de debugger estão abaixo de mil instalações. O plano não depende delas; usa as que já existem (`rust-best-practices`, `clean-code`, `ponytail`, `style-edsu`, `front-end-design-system`).
