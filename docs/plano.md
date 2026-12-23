# debug-rust: plano de implementação

> **Para quem executa:** use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans`, tarefa por tarefa. Os passos usam `- [ ]`.

**Objetivo:** quem programa em Rust acha um bug real usando debugger, sem depender de `println!`.

**Arquitetura:** um repositório com cinco programas quebrados de propósito (`src/bin/exNN_*.rs`), lições em Markdown e um `confere.sh` que prova três coisas: o exercício falha, a sessão de debugger da lição roda em lote, a solução conserta. O CI repete isso em macOS (LLDB) e Linux (GDB).

**Stack:** Rust 1.100.0 (edition 2024) fixado em `rust-toolchain.toml`; tokio 1.55 como única dependência; `rust-lldb` do Command Line Tools no macOS; `rust-gdb` com GDB no Linux, executado daqui numa VM QEMU; VS Code com CodeLLDB 1.12.3 e rust-analyzer; bash 3.2 para o `confere.sh`; site em HTML e CSS sem build; GitHub Actions (`macos-26`, `ubuntu-24.04`); MIT.

**Especificação:** `docs/objetivo.md` (critérios de aceite) e `docs/arquitetura.md` (módulos, os cinco programas, decisões, tokens). Leia os dois antes de qualquer tarefa.

Este plano é a segunda versão. A primeira foi reprovada em revisão; o que mudou e o que não foi adotado está em `docs/decisoes.md`, seção "Revisão do plano".

## Restrições globais

- Pasta: a raiz deste repositório. Não sair dela, não fazer push, não publicar.
- `vez` abaixo é `python3 ../programa/bin/vez`. Compilação, `cargo test`, `./confere.sh tudo` e comando dentro da VM: `CARGO_BUILD_JOBS=2 vez pesado 3 <comando>`. Abrir janela, capturar ou gravar tela: `vez tela 1 <comando>`, e a captura pega só a janela do produto. Processo que fica em segundo plano (a VM) nunca sobe por dentro do `vez`, porque seguraria a vaga.
- Portas: só 4100 a 4109 em 127.0.0.1. A 4100 é o SSH da VM.
- Temporário de quem executa a tarefa: só em pasta nova criada com `mktemp -d /private/tmp/debug-rust-XXXXXX`. Não usar nem apagar pasta que a tarefa não criou.
- Toolchain `1.100.0`, edition 2024. Única dependência: `tokio = { version = "1.55", features = ["rt-multi-thread", "macros", "sync", "time"] }`.
- `confere.sh` roda em `/bin/bash` 3.2, sem `timeout`, sem `sudo`, sem array associativo, sem `mapfile`. Saídas: 0 passou, 1 falhou, 2 uso ou ferramenta ausente, 3 não executado.
- Identificadores em inglês. Lições, mensagens, dados e comentários em português do Brasil.
- Breakpoint só em linha com instrução. Inspecionar com `v`. `p` e `expr` servem para inteiros, comparações e campos de struct; não servem para método, trait nem macro (`docs/arquitetura.md`, "Expressões no LLDB").
- `.esperado` cita só código do tutorial e valores que exigem o programa parado. Nunca endereço, tid ou frame da std. Única exceção escrita: `park` no roteiro 05a.
- Nenhuma saída de sessão é escrita de cabeça. Bloco de lição só mostra saída copiada de uma execução real. Enquanto o debugger não rodou, o bloco mostra só os comandos, debaixo do aviso `Bloco LLDB não executado` ou `Bloco GDB não executado`, e o roteiro fica sem `.esperado`.
- Nenhuma lição manda colocar `println!` ou `dbg!` para achar o bug.
- Só se escreve "funciona" para o que foi executado. O resto vai como "não executado" em `docs/validacao.md` e na seção "Limites conhecidos" do README.
- Decisão tomada no caminho e item não executado vão em `docs/notas/TN.md`, um arquivo por tarefa (tarefas em paralelo não dividem arquivo). A T7 junta tudo em `docs/decisoes.md` e `docs/validacao.md`.
- Git: commits locais pequenos, um por passo que fecha, sempre com caminho explícito (`git add <arquivos>` e `git commit -- <arquivos>`). Sem `Co-Authored-By`.
- Duas tarefas rodam ao mesmo tempo nesta pasta. Proibido: `git stash`, `git checkout .`, `git restore .`, `git reset --hard`, `git clean`, `git add -A`, `git add .` e `git commit -a`. Arquivo de outra tarefa não se edita, não se desfaz e não se inclui em commit.
- Correção em arquivo comum (`confere.sh`, `scripts/vm-linux.sh`) durante T3 e T4: só se `git status --porcelain -- <arquivo>` estiver vazio, mudança mínima e commit na hora só desse arquivo. Se não estiver vazio, a outra tarefa está mexendo: esperar.
- Nunca iniciar o LLDB com processo (`run`, `-p`) enquanto `DevToolsSecurity -status` responder `disabled`. Isso abre o pedido de senha na tela do dono.

## Foco de revisão

Condições que a especificação implica e que derrubam um leitor de verdade. Cada uma tem teste na T7.

1. Modo desenvolvedor desligado: `ambiente` sai com 1 e mostra o comando; `roteiro` e `tudo` saem com 3, imprimem `NÃO EXECUTADO (modo desenvolvedor desligado)`, nunca `ok`, e não chamam o LLDB com processo.
2. macOS sem `/usr/bin/timeout`: o script roda com `PATH` sem ele.
3. `tudo` nunca escreve na árvore de quem chama: com árvore suja, com outra tarefa no meio de um arquivo e com Ctrl-C no meio, `git status --porcelain` e `git diff` saem iguais ao que entraram.
4. Clone num caminho com espaço, e script chamado de outro diretório: funciona.
5. Linux com `ptrace_scope=1`: anexar falha com a mensagem que dá as duas saídas, sem `sudo` automático.
6. Linha esperada que aparece sem o programa parar: um roteiro com breakpoint numa linha que nunca executa faz `roteiro` sair com 1.
7. Lição 02: nenhum comando contém a resposta nem a resposta menos 1.

## Ordem

```
T1 ─┬─ T2 ─┬─ T3 ─┬─ T5 ─┐
    │      └─ T4 ─┘      ├─ T7 ── T8
    └─ T6 ───────────────┘
```

A VM com GDB (T2) vem logo depois do exercício 01 porque é o único debugger que roda nesta máquina sem senha. T3 e T4 já nascem com um debugger de verdade.

Em paralelo, sem arquivo em comum: T2 com T6; T3 com T4; T5 com T6. Durante o paralelo ninguém prova com `./confere.sh tudo` completo: cada tarefa usa `./confere.sh tudo NN`, que confere só os seus exercícios numa cópia do HEAD. O `tudo` completo fica para T7, T8 e CI.

## O que é entregue conforme os bloqueios

Os bloqueios 1 (modo desenvolvedor) e 3 (imagem da VM) são pedidos ao dono antes da T1. O plano não espera por eles.

| Modo desenvolvedor | Imagem da VM | O que sai |
|---|---|---|
| ligado | baixada | LLDB e GDB executados nas cinco lições. `tudo` sai com 0 no Mac e na VM. |
| desligado | baixada | GDB executado nas cinco lições, com `.gdb.esperado`. Roteiros `.lldb` escritos, com breakpoints conferidos sem processo, sem `.lldb.esperado`; blocos LLDB com o aviso. `tudo` sai com 3 no Mac e com 0 na VM. VS Code, critérios 5 e 10: "não executado". Prints e vídeo são do GDB na VM. |
| ligado | ausente | LLDB executado. Roteiros `.gdb` escritos a partir da documentação, sem `.gdb.esperado`; blocos GDB com o aviso. Critério 6 fica "não executado" até o CI. |
| desligado | ausente | Programas, testes, patches, respostas, lições só com os comandos e os dois avisos, `confere.sh` com a parte estática. Nenhuma sessão de debugger executada. `tudo` sai com 3. Sem prints nem vídeo de debugger. A v1 não é anunciada como pronta; a primeira execução real passa a ser o CI depois do push (bloqueio 4). |

Em qualquer linha, o que não rodou está em `docs/validacao.md` e em "Limites conhecidos".

---

### T1: Fio de ponta a ponta: exercício 01 e `confere.sh`

**Papel:** dev-back · **Modelo:** opus · **Effort:** high · **Depende:** nada

**Arquivos (criar):** `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `.gitignore` (com `target/` e `.vm/`), `.editorconfig`, `.gitattributes`, `dados/orders.csv`, `src/bin/ex01_orders.rs`, `licoes/00-preparo.md` (parte macOS), `licoes/01-valor-errado.md` (bloco LLDB), `roteiros/01.lldb`, `roteiros/01b.lldb`, `roteiros/01.resposta.sha256`, `solucoes/01.patch`, `confere.sh`, `README.md` (como começar e índice das 7 lições), `docs/notas/T1.md`. Com modo desenvolvedor ligado, também `roteiros/01.lldb.esperado` e `roteiros/01b.lldb.esperado`.

**Resultado:** uma pessoa clona, confere o ambiente, depura o `ex01_orders` no LLDB seguindo a lição, responde a pergunta, conserta e vê o exercício passar. O mantenedor roda `./confere.sh tudo 01`. Com o modo desenvolvedor desligado, tudo isso existe e a sessão de LLDB fica marcada como não executada.

**Interfaces que as outras tarefas usam:**
- `./confere.sh ambiente | NN | NN resposta VALOR | roteiro NN | tudo [NN ...]` como em `docs/arquitetura.md`, com os códigos 0, 1, 2 e 3.
- `tudo` copia o HEAD para uma pasta temporária própria (`git archive HEAD | tar -x -C "$T"`, `trap` que apaga a pasta e mata o que iniciou) e faz tudo lá, patch incluído. Nunca escreve na árvore de quem chama. Sempre `cargo ... --bin exNN_*`, nunca o pacote inteiro.
- Linha por exercício: `NN ok`, `NN parcial: roteiro NÃO EXECUTADO (<motivo>)` ou `NN FALHOU: <etapa>`. Motivos: `modo desenvolvedor desligado`, `sem .esperado`.
- Descoberta por `src/bin/ex??_*.rs`, `roteiros/NN*.{lldb,gdb}`, `solucoes/NN.patch`. Exercício novo não edita o script.
- Roteiro começa com `# modo: lanca` ou `# modo: anexa`; opcional `# sai: 1` quando o debugger deve sair com erro.
- `.esperado`: um trecho fixo por linha; linha começada por `!` é trecho que não pode aparecer. A busca ignora o eco dos comandos e as linhas de criação e de lista de breakpoint.
- Lição mostra comando como `(lldb) comando` ou `(gdb) comando` no começo da linha. Aviso de bloco não executado: texto fixo `Bloco LLDB não executado` ou `Bloco GDB não executado`.
- `ex01_orders.rs`: `fn group_by_customer(csv: &str) -> HashMap<String, u32>`; teste `ana_total_is_50`.

**Passos:**
- [ ] `git init`; primeiro commit com o `docs/` que já existe. `Cargo.toml` com o tokio já declarado, `rust-toolchain.toml` com `channel = "1.100.0"`.
- [ ] `dados/orders.csv` com cabeçalho `valor;cliente`, três clientes e a linha `20;Ana ` (espaço no fim). `.editorconfig` e `.gitattributes` protegem o espaço.
- [ ] Teste `ana_total_is_50` (espera 50). Rodar: falha com 30.
- [ ] `ex01_orders.rs` com o bug (nome sem `trim()`); `main` imprime só `Total da Ana: {}`.
- [ ] `confere.sh ambiente`: `rustc`, `cargo`, `rust-lldb`, `DevToolsSecurity -status` no Darwin; `rust-gdb`, `gdb`, `ptrace_scope` no Linux.
- [ ] `confere.sh NN` e `NN resposta VALOR` (`shasum -a 256`).
- [ ] `roteiros/01.lldb`: `b`, `run`, `next`, `step`, `finish`, `v`, `bt`, até mostrar `size=4` no mapa. `roteiros/01b.lldb` (`# sai: 1`): para no mesmo ponto e termina em `p` com método, que falha.
- [ ] `confere.sh roteiro NN`: vigia de 60 s, os dois modos, `# sai:`, filtro do eco e das linhas de breakpoint, linhas `!`, código 3 nos dois motivos. Com modo desenvolvedor desligado não chama o debugger com processo. Sem `.esperado` roda, imprime a saída inteira e sai com 3.
- [ ] `solucoes/01.patch` e `confere.sh tudo [NN ...]`: parte estática (teste falha; patch aplica e o teste passa; todo `(lldb) x` e `(gdb) x` da lição é linha de um roteiro `NN*`; aviso da lição bate com a falta de `.esperado`; no Darwin, os breakpoints de linha do roteiro resolvem sem processo na linha pedida) e parte viva (`roteiro NN`).
- [ ] Lição 00 (macOS) e lição 01. Com LLDB executado: bloco copiado da saída real e `.esperado` com `stop reason = breakpoint`, `at ex01_orders.rs:<linha>:` e valores de `v`. Sem: só os comandos, com o aviso.
- [ ] `README.md` e `docs/notas/T1.md` (dizer qual dos dois casos valeu).

**Prova:** `CARGO_BUILD_JOBS=2 python3 ../programa/bin/vez pesado 3 ./confere.sh tudo 01; c=$?; test $c -eq 0 -o $c -eq 3` sai com 0. Com modo desenvolvedor ligado o código é 0 e a saída tem `01 ok`. Desligado, o código é 3, a saída tem `01 roteiro: NÃO EXECUTADO (modo desenvolvedor desligado)` e `01 parcial`, não tem `01 ok`, e `licoes/01-valor-errado.md` tem `Bloco LLDB não executado`. Nos dois casos: `./confere.sh 01` sai com 1, `./confere.sh 01 resposta 4` com 0, `./confere.sh 01 resposta 5` com 1, e `test -z "$(git status --porcelain)"`.

---

### T2: VM Linux e GDB no exercício 01

**Papel:** dev-back · **Modelo:** opus · **Effort:** high · **Depende:** T1

**Arquivos:** criar `scripts/vm-linux.sh`, `roteiros/01.gdb`, `roteiros/01b.gdb`, `docs/notas/T2.md` e, com a VM no ar, os `.gdb.esperado`; editar `licoes/00-preparo.md` (parte Linux), `licoes/01-valor-errado.md` (bloco GDB) e `confere.sh` só no ramo Linux.

**Resultado:** a primeira sessão de debugger executada de verdade neste projeto: a lição 01 em `rust-gdb` num Linux arm64, e o caminho pronto para T3 e T4 rodarem as delas.

**Interfaces:**
- `./scripts/vm-linux.sh sobe`: inicia a VM (QEMU `-accel hvf`, 2 vCPUs, 2 GB, `-display none`, SSH em `127.0.0.1:4100`), guarda o pid em `.vm/qemu.pid`. Não roda por dentro do `vez`. Sem a imagem em `.vm/`, sai com 2 e imprime `imagem ausente (bloqueio 3)`.
- `./scripts/vm-linux.sh '<comando>'`: copia a árvore (com `.git`, sem `target/` e sem `.vm/`) por `tar` sobre SSH para uma pasta nova dentro da VM, roda o comando lá, apaga a pasta e devolve o código de saída. Duas chamadas ao mesmo tempo não se enxergam.
- `./scripts/vm-linux.sh para`: desliga só a VM do `.vm/qemu.pid`.
- Imagem, disco e chave SSH ficam em `.vm/`, fora do Git. A chave é gerada ali; não usa a do dono.

**Passos:**
- [ ] `scripts/vm-linux.sh` com QEMU 11, firmware `edk2-aarch64-code.fd`, imagem cloud Debian arm64 de data fixa com o sha512 escrito no script e conferido antes de usar, cloud-init por disco de semente feito com `hdiutil` (sem instalar nada). O download depende do bloqueio 3.
- [ ] Preparo da VM: `gdb`, `git`, `gcc` e o toolchain do `rust-toolchain.toml` pelo `rustup`.
- [ ] Medir na VM e anotar: `next`, `step`, `finish` e `watch` com `hvf`. Se passo a passo ou watchpoint falhar com `hvf`, repetir com `-accel tcg` antes de declarar "não executado".
- [ ] Medir e anotar o que o filtro do `confere.sh` precisa no GDB: eco de comando em lote, texto da linha de criação de breakpoint, código de saída quando um comando falha.
- [ ] `roteiros/01.gdb` (`break`, `run`, `next`, `step`, `finish`, `info locals`, `print`, `bt`) e `01b.gdb` (o equivalente do `p` com método). `.esperado` copiado da saída real.
- [ ] Lição 00, parte Linux (`gdb`, `rust-gdb`, `ptrace_scope` com as duas saídas). Bloco GDB da lição 01 copiado da saída real.
- [ ] Sem a imagem: script e roteiros escritos pela documentação, sem `.esperado`, lição com `Bloco GDB não executado`, tudo anotado em `docs/notas/T2.md`.

**Prova:** com a VM: `./scripts/vm-linux.sh sobe && CARGO_BUILD_JOBS=2 python3 ../programa/bin/vez pesado 3 ./scripts/vm-linux.sh './confere.sh ambiente && ./confere.sh tudo 01'` sai com 0 e imprime `01 ok`; `lsof -nP -iTCP:4100 -sTCP:LISTEN` mostra só o QEMU em 127.0.0.1. Sem a imagem: `./scripts/vm-linux.sh sobe` sai com 2 com a mensagem do bloqueio 3 e `grep -c 'Bloco GDB não executado' licoes/01-valor-errado.md` devolve 1. Nos dois casos, no Mac, `./confere.sh tudo 01` continua saindo com 0 ou 3, nunca com 1.

---

### T3: Exercícios 02 (breakpoint condicional e watchpoint) e 03 (panic), GDB e LLDB

**Papel:** dev-back · **Modelo:** sonnet · **Effort:** high · **Depende:** T2

**Arquivos (criar):** `src/bin/ex02_stock.rs`, `src/bin/ex03_report.rs`, `dados/ledger.csv`, `licoes/02-no-meio-do-laco.md`, `licoes/03-panic.md`, `roteiros/02.lldb`, `roteiros/02.gdb`, `roteiros/02.resposta.sha256`, `roteiros/03.lldb`, `roteiros/03.gdb`, `roteiros/03.resposta.sha256`, `solucoes/02.patch`, `solucoes/03.patch`, `docs/notas/T3.md`, e os `.esperado` de cada sessão que rodou. Não edita `Cargo.toml` nem `README.md`.

**Resultado:** o leitor parte do que o programa imprime, chega ao movimento errado sem dar mil passos e sem conhecer a resposta de antemão, e descobre qual seção vazia causa o panic lendo a pilha.

**Interfaces:**
- `ex02_stock.rs` (desenho completo em `docs/arquitetura.md`, "Exercício 02"): `enum Kind { In, Out, Refund }`, `#[derive(Clone, Copy)] struct Movement { id: u32, kind: Kind, quantity: u32 }`, `fn movements() -> Vec<Movement>`, `fn signed_quantity(movement: Movement) -> i64` (o bug mora aqui, no braço `_`), `fn balances(movements: &[Movement], checkpoints: &[u32]) -> Vec<i64>` com `movement` por valor e `balance` local no mesmo frame; teste `balances_match_ledger`. `main` imprime uma linha por conferência (250, 500, 750, 1000) com saldo, livro e diferença.
- `ex03_report.rs`: `struct Section { name: String, values: Vec<u32> }`, `fn peak(values: &[u32]) -> u32`, `fn render(section: &Section) -> String`, `fn build(sections: &[Section]) -> String`; a 4ª de 6 seções é `Devolucoes`, vazia; teste `build_handles_empty_section`.

**Passos:**
- [ ] Testes primeiro; rodar e ver falhar (conferência 500 diferente; panic).
- [ ] Programas com o bug. Conferir rodando: a conferência 250 bate, a 500 difere em 32, e os valores do `dados/ledger.csv` são os do programa consertado.
- [ ] Roteiro 02, com todo número tirado da saída do programa: condição `movement.id == 251` e `balance` igual ao livro; condição trocada para `movement.quantity == 16` (metade da diferença); paradas inocentes antes da culpada; `watch` ou `watchpoint set variable balance` e `continue` mostrando valor antigo e novo. No máximo 14 comandos.
- [ ] Se a condição por campo não avaliar com processo vivo no LLDB da Apple: reserva com contagem (`--ignore-count 250`) e breakpoint com comandos (`v movement balance` e `continue`), anotada em `docs/notas/T3.md`.
- [ ] Roteiro 03: `breakpoint set --name rust_panic` ou `break rust_panic`, `run`, `bt`, subir até `render`, `v` ou `print`.
- [ ] Patches, hashes (`317`, `Devolucoes`), lições a partir da saída real. O que não rodou segue a regra do aviso.

**Prova:** com a VM: `CARGO_BUILD_JOBS=2 python3 ../programa/bin/vez pesado 3 ./scripts/vm-linux.sh './confere.sh tudo 02 03'` sai com 0 com `02 ok` e `03 ok`. No Mac: `./confere.sh tudo 02 03` sai com 0, ou com 3 se o modo desenvolvedor estiver desligado; nunca com 1. `grep -nwE '317|316' roteiros/02*.lldb roteiros/02*.gdb` e `grep -E '^\((lldb|gdb)\) ' licoes/02-no-meio-do-laco.md | grep -wE '317|316'` não devolvem nada. `grep -E '^\+.*(println!|dbg!)' solucoes/02.patch solucoes/03.patch` não devolve nada. Os arquivos da tarefa estão em commit: `git status --porcelain | grep -E 'ex0[23]_|/0[23][a-z]?\.|/0[23]-|ledger'` não devolve nada.

---

### T4: Exercícios 04 (travamento com anexar) e 05 (async com tokio), GDB e LLDB

**Papel:** dev-back · **Modelo:** sonnet · **Effort:** high · **Depende:** T2

**Arquivos (criar):** `src/bin/ex04_transfer.rs`, `src/bin/ex05_queue.rs`, `licoes/04-travado.md`, `licoes/05-async.md`, `roteiros/04.lldb`, `roteiros/04.gdb`, `roteiros/04.resposta.sha256`, `roteiros/05a.lldb`, `roteiros/05a.gdb`, `roteiros/05b.lldb`, `roteiros/05b.gdb`, `roteiros/05.resposta.sha256`, `solucoes/04.patch`, `solucoes/05.patch`, `docs/notas/T4.md`, e os `.esperado` de cada sessão que rodou. Não edita `Cargo.toml` nem `README.md`.

**Resultado:** o leitor anexa a um programa travado e lê o deadlock na pilha das threads; no async entende por que anexar não mostra a task e acha o `Sender` vivo com breakpoint.

**Interfaces:**
- `ex04_transfer.rs`: `fn transfer(from: &Mutex<i64>, to: &Mutex<i64>, amount: i64)`, threads nomeadas `ida` e `volta`, `sleep` de 100 ms entre os dois `lock()`; teste `opposite_transfers_finish` com `recv_timeout` de 2 s.
- `ex05_queue.rs`: `async fn double(n: u32) -> u32`, `async fn consumer(rx: mpsc::Receiver<u32>) -> u32`, `async fn run() -> u32` (guarda `spare = tx.clone()` vivo), runtime `multi_thread` com 2 workers; teste `consumer_finishes` com `tokio::time::timeout` de 2 s.

**Passos:**
- [ ] Testes primeiro; rodar e ver os dois falharem por tempo, sem travar o `cargo test`.
- [ ] Programas com o bug.
- [ ] Roteiro 04 (`# modo: anexa`): `thread backtrace all` ou `thread apply all bt`, escolher thread e frame, `v` ou `print`. Esperado: `transfer(` e `ex04_transfer.rs:<linha do segundo lock>`.
- [ ] Roteiro 05a (`# modo: anexa`): pilhas de todas as threads. `.esperado` com `park` (a exceção escrita) e `!consumer`. Roteiro 05b (`# modo: lanca`): breakpoint em `total +=`, três paradas, `bt` com o frame de `consumer`.
- [ ] Lição 05 diz com todas as letras o que o debugger não mostra (task estacionada, estado da future) e como contornar com breakpoint.
- [ ] Patches, hashes, lições a partir da saída real. O que não rodou segue a regra do aviso.

**Prova:** com a VM: `CARGO_BUILD_JOBS=2 python3 ../programa/bin/vez pesado 3 ./scripts/vm-linux.sh './confere.sh tudo 04 05 && for i in 1 2 3 4 5; do ./confere.sh roteiro 04 && ./confere.sh roteiro 05 || exit 1; done'` sai com 0 com `04 ok` e `05 ok` (cinco repetições contra temporização). No Mac: `./confere.sh tudo 04 05` sai com 0, ou com 3 se o modo desenvolvedor estiver desligado; nunca com 1; com o modo ligado, o mesmo laço de cinco repetições sai com 0. `grep -E '^\+.*(println!|dbg!)' solucoes/04.patch solucoes/05.patch` não devolve nada. Os arquivos da tarefa estão em commit: `git status --porcelain | grep -E 'ex0[45]_|/0[45][a-z]?\.|/0[45]-'` não devolve nada.

---

### T5: VS Code com CodeLLDB, lição 06 e cola

**Papel:** dev-back · **Modelo:** sonnet · **Effort:** medium · **Depende:** T3, T4

**Arquivos (criar):** `.vscode/launch.json`, `.vscode/extensions.json`, `licoes/06-vscode.md`, `licoes/cola.md`, `docs/notas/T5.md`, e `docs/evidencias/vscode-01.png` se a sessão rodar. Não edita as lições 00 a 05.

**Resultado:** o leitor abre a pasta no VS Code, aceita as duas extensões e refaz a 01 (variáveis), a 03 (pilha no panic) e a 04 (anexar) pela interface. `cola.md` é a tabela LLDB, GDB e VS Code lado a lado.

**Interfaces:** `launch.json` em JSON puro (sem comentário), uma configuração `type: "lldb"` por exercício com `"cargo": { "args": ["build", "--bin=exNN_nome"] }` e nome igual ao do binário, mais `Anexar a processo` com `request: "attach"` e `pid: "${command:pickMyProcess}"`. `extensions.json` recomenda `vadimcn.vscode-lldb` e `rust-lang.rust-analyzer`.

**Passos:**
- [ ] `launch.json` e `extensions.json`.
- [ ] Instalar as duas extensões num perfil isolado, em pasta de `mktemp -d /private/tmp/debug-rust-XXXXXX`: `code --user-data-dir <tmp>/dados --extensions-dir <tmp>/ext --install-extension ...`. Não tocar no perfil do dono.
- [ ] Só com modo desenvolvedor ligado (o CodeLLDB também depende dele): abrir a pasta nesse perfil com `vez tela 1 code --wait --new-window ...`, parar no breakpoint do `ex01_orders` e guardar em `docs/evidencias/vscode-01.png` a captura só da janela do VS Code.
- [ ] Lição 06 com a preparação do VS Code dentro dela e os três percursos. Sem sessão executada, leva o aviso `Bloco VS Code não executado` e não descreve tela que ninguém viu.
- [ ] `cola.md`: uma linha por ação (parar numa linha, condicional, watchpoint, pilha, threads, anexar, parar no panic). As colunas LLDB e GDB só trazem comando que está em algum roteiro.
- [ ] O que não deu para clicar ou ver vai como "não executado" em `docs/notas/T5.md`.

**Prova:** `python3 -c "import json; json.load(open('.vscode/launch.json')); json.load(open('.vscode/extensions.json'))" && for b in $(grep -o 'bin=ex[0-9]*_[a-z]*' .vscode/launch.json | sort -u); do test -f "src/bin/${b#bin=}.rs" || exit 1; done` sai com 0; e ou `docs/evidencias/vscode-01.png` mostra o VS Code parado no breakpoint com o painel Variables aberto, ou `licoes/06-vscode.md` tem `Bloco VS Code não executado` e `docs/notas/T5.md` diz o motivo.

---

### T6: Página em site/, licença, arquivos de comunidade e CI

**Papel:** dev-front · **Modelo:** sonnet · **Effort:** medium · **Depende:** T1

**Arquivos (criar):** `site/design-system.html`, `site/index.html`, `site/estilo.css`, `site/referencias/README.md`, `site/img/.gitkeep`, `site/video/.gitkeep`, `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/bug.md`, `.github/ISSUE_TEMPLATE/licao.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/workflows/ci.yml`, `README.en.md`, `docs/primeiras-tarefas.md`, `docs/notas/T6.md`. Edita `README.md` (link do site, selo do CI, seção "Limites conhecidos" vazia para a T8).

**Resultado:** a vitrine do tutorial e tudo que o repositório precisa para receber gente de fora. A página abre inteira mesmo sem nenhum print gravado.

**Interfaces:** o `index.html` só referencia arquivo que existe. Os componentes de galeria e de vídeo ficam prontos no `design-system.html`; o `index.html` desta tarefa não tem `<img>` nem `<video>` de sessão. A T8 acrescenta cada bloco junto com o arquivo, com os nomes `img/lldb-01.png` a `img/lldb-05.png`, `img/gdb-01.png` a `img/gdb-05.png`, `img/vscode-01.png` e `video/ex01.mp4`. `ci.yml`: jobs `lldb` (`macos-26`), `gdb` (`ubuntu-24.04`, com `sudo apt-get install -y gdb` e `sudo sysctl -w kernel.yama.ptrace_scope=0`), os dois rodando `./confere.sh ambiente && ./confere.sh tudo` e guardando a saída como artefato (é de lá que sai o `.esperado` de sessão que nunca rodou aqui), e `pages` (só na `main`) publicando `site/`.

**Passos:**
- [ ] Skill `front-end-design-system`: 2 a 4 referências anotadas em `site/referencias/README.md`.
- [ ] `design-system.html` com os tokens de `docs/arquitetura.md`, a calha de código (ponto e seta), cartão de lição, tabela, galeria e vídeo. Medir contraste AA nos dois temas e corrigir o token que não passar.
- [ ] `index.html` só com o que o design system tem. Sem JS obrigatório. Seta parada com `prefers-reduced-motion`.
- [ ] Conferir no navegador em 1440 px e 375 px, claro e escuro, teclado, console sem erro. Se abrir janela, é com `vez tela 1` e captura só da janela da página.
- [ ] `LICENSE`, comunidade, modelos, `README.en.md` curto.
- [ ] `ci.yml` com `permissions: contents: read`, `actions/checkout@v7`, `upload-pages-artifact@v5`, `deploy-pages@v5`.
- [ ] `docs/primeiras-tarefas.md` com 5 tarefas pequenas de verdade (por exemplo: lição nova com `Rc<RefCell>`, coluna Zed na cola, revisar o inglês).

**Prova:** `for f in LICENSE CONTRIBUTING.md CODE_OF_CONDUCT.md SECURITY.md README.en.md .github/workflows/ci.yml .github/PULL_REQUEST_TEMPLATE.md site/index.html site/design-system.html site/estilo.css docs/primeiras-tarefas.md; do test -s "$f" || echo "FALTA $f"; done` não imprime nada; `ruby -ryaml -e 'YAML.load_file(".github/workflows/ci.yml")'` sai com 0; `grep -oE '(src|href|poster)="[^"#:]+"' site/index.html | cut -d'"' -f2 | while read -r f; do test -e "site/$f" || echo "FALTA $f"; done` não imprime nada; prints do `site/index.html` por `file://` em 1440 px e 375 px, claro e escuro, sem rolagem horizontal. O CI em si fica como "não executado" até o push.

---

### T7: Teste de leitor zero e casos de falha

**Papel:** tester · **Modelo:** sonnet · **Effort:** high · **Depende:** T5, T6

**Arquivos:** criar `tests/confere_test.sh` e `docs/validacao.md`; editar `docs/decisoes.md` juntando `docs/notas/T*.md`. Corrige defeito encontrado no arquivo de quem o criou e anota em `docs/decisoes.md`.

**Resultado:** cada critério de `docs/objetivo.md` tem comando e resultado registrados, e os sete casos do Foco de revisão têm teste.

**Passos:**
- [ ] `tests/confere_test.sh`, só com `test` e códigos de saída, um caso por função, cada um numa cópia em pasta de `mktemp -d`:
  - resposta errada sai com 1; exercício sem conserto sai com 1;
  - árvore suja (arquivo modificado e arquivo novo): `tudo 01` não sai com 2, e `git status --porcelain`, `git diff` e `git stash list` saem iguais ao que entraram;
  - `tudo` interrompido com `kill -INT` no meio: nenhum patch aplicado na árvore e nenhuma pasta temporária do script sobrando;
  - clone em `"$TMP/com espaco/dr"` passa; chamada de outro diretório passa; `PATH` sem `timeout` passa;
  - `DevToolsSecurity` falso no `PATH` respondendo `disabled`, e `rust-lldb` falso que registra as chamadas: `ambiente` sai com 1 e imprime o comando; `tudo 01` sai com 3, imprime `NÃO EXECUTADO (modo desenvolvedor desligado)`, não imprime `01 ok`, e nenhuma chamada registrada roda roteiro;
  - roteiro sem `.esperado`: sai com 3; lição sem o aviso correspondente faz `tudo` sair com 1;
  - `.esperado` com linha `!` que aparece na saída: sai com 1;
  - todo `(lldb)` e `(gdb)` das lições 01 a 05 está em roteiro; nenhum comando da 02 contém `317` nem `316`;
  - todo `src`, `href` e `poster` local do `site/index.html` existe.
- [ ] Onde o debugger roda (VM; Mac só com modo desenvolvedor): um roteiro de teste com breakpoint numa linha que nunca executa e `.esperado` citando essa linha faz `roteiro` sair com 1; na VM, `ptrace_scope=1` faz o roteiro 04 falhar com a mensagem das duas saídas. Onde não roda, o caso é pulado e contado como "não executado".
- [ ] Leitor zero: clone limpo em pasta temporária; seguir só o `README.md` e a lição 01, sem abrir `solucoes/`; anotar cada passo, onde travou e o tempo. Com LLDB não executado, o leitor zero segue o bloco GDB dentro da VM, e isso fica escrito.
- [ ] `docs/validacao.md`: tabela com os 16 critérios, comando, saída resumida, data, e "não executado" onde for o caso.

**Prova:** `T=$(mktemp -d /private/tmp/debug-rust-XXXXXX) && git clone -q . "$T/dr" && cd "$T/dr" && { CARGO_BUILD_JOBS=2 python3 ../programa/bin/vez pesado 3 ./confere.sh tudo; c=$?; test $c -eq 0 -o $c -eq 3; } && bash tests/confere_test.sh` sai com 0; com a VM, o mesmo `vez pesado 3` com `./scripts/vm-linux.sh './confere.sh tudo && bash tests/confere_test.sh'` sai com 0; `grep -c '^| [0-9]' docs/validacao.md` devolve 16.

---

### T8: QA final com prints e vídeo reais

**Papel:** qa · **Modelo:** sonnet · **Effort:** high · **Depende:** T7

**Arquivos:** criar em `site/img/` e `site/video/` só o que for gravado de verdade; editar `site/index.html` (um bloco por arquivo gravado), `docs/validacao.md` e a seção "Limites conhecidos" do `README.md`.

**Resultado:** a página mostra o tutorial rodando de verdade, sem imagem nem vídeo quebrado, e o README diz sem enfeite o que ficou sem testar.

**Passos:**
- [ ] Refazer as cinco lições à mão num terminal, do zero, no debugger que roda (LLDB com modo desenvolvedor; GDB na VM), e tirar um print de cada sessão no ponto em que a causa aparece. Toda captura e gravação com `vez tela 1`, só da janela do terminal ou do VS Code desta sessão, nunca da tela inteira.
- [ ] Copiar `docs/evidencias/vscode-01.png` para `site/img/` se existir.
- [ ] Gravar o exercício 01 inteiro (rodar, depurar, responder, consertar, conferir) em `site/video/ex01.mp4`, 30 s a 3 min, H.264, sem áudio. Sem LLDB, a gravação é do GDB na VM.
- [ ] Para cada arquivo gravado, acrescentar o bloco no `site/index.html`. Arquivo que não existe não ganha bloco. O que faltou (por modo desenvolvedor, Gravação de Tela ou VM) vira item de "Limites conhecidos".
- [ ] Abrir o site e conferir os critérios 12 e 10 olhando os prints, não de cabeça. Com menos de 6 prints ou sem vídeo, o critério 12 fica "não executado", não aprovado.
- [ ] Fechar `docs/validacao.md`: nenhum critério sem evidência ou sem "não executado".
- [ ] Preencher "Limites conhecidos" no README. Desligar a VM: `./scripts/vm-linux.sh para`.

**Prova:** `grep -oE '(src|href|poster)="[^"#:]+"' site/index.html | cut -d'"' -f2 | while read -r f; do test -e "site/$f" || echo "FALTA $f"; done` não imprime nada. Se há 6 ou mais `site/img/*.png` e `site/video/ex01.mp4`: `ffprobe -v error -show_entries format=duration -of csv=p=0 site/video/ex01.mp4` devolve entre 30 e 180; se não, a linha do critério 12 em `docs/validacao.md` diz "não executado" e o README lista o que faltou. `./confere.sh tudo` sai com 0 ou 3 e o código confere com o que `docs/validacao.md` registra; `grep -c 'sem evidência' docs/validacao.md` devolve 0; `test ! -f .vm/qemu.pid || ! kill -0 "$(cat .vm/qemu.pid)"` (VM desligada).

---

## Riscos

1. LLDB com processo vivo não roda nesta máquina enquanto o modo desenvolvedor estiver desligado (conferido de novo: `Developer mode is currently disabled`). Tratado: o `confere.sh` devolve 3, as lições levam o aviso e as provas aceitam esse estado. O que se perde está na tabela "O que é entregue conforme os bloqueios".
2. A VM é o único debugger executável sem senha e depende do download da imagem (bloqueio 3). O QEMU 11.2 inicia com `-accel hvf` sem `sudo` (medido, sem sistema convidado). Nenhum Linux foi iniciado ainda.
3. Passo a passo e watchpoint do GDB dentro de uma VM com `hvf` não foram medidos. Se falharem, a T2 repete com `-accel tcg`, mais lento.
4. Condição de breakpoint com processo vivo não foi testada. Sem processo, o LLDB avaliou campos, comparações e até enum (roda como Objective C++). A 02 tem a reserva com contagem e breakpoint com comandos.
5. VS Code com CodeLLDB não foi executado: extensões ausentes, depende do modo desenvolvedor, e a automação de IDE só permite clique. Pode sobrar como "não executado".
6. Async: o debugger não mostra task estacionada (medido). A lição 05 ensina o limite; se ficar frustrante, é a primeira candidata a encolher.
7. Temporização ao anexar nas lições 04 e 05, principalmente no CI.
8. Toolchain: a máquina tem a `stable` em 1.97.1 e a 1.100.0; o projeto fixa a 1.100.0, já instalada (o `rustup` baixa para quem não tem). Nome de símbolo e linha mudam entre versões.
9. Vídeo e prints dependem de permissão de gravação de tela. Sem ela a página sai sem galeria e o critério 12 fica "não executado".
10. Duas tarefas na mesma pasta: tratado com `tudo` em cópia do HEAD, `tudo NN` e a lista de comandos de Git proibidos. Continua valendo a disciplina de commit com caminho explícito.
11. O diretório temporário é dividido entre agentes em paralelo: um protótipo da primeira rodada foi sobrescrito por outro. Usar sempre pasta nova de `mktemp -d /private/tmp/debug-rust-XXXXXX`.
12. Sessão de LLDB que nunca rodou aqui só ganha `.esperado` depois do primeiro CI. Até lá o job `lldb` sai com 3 e fica vermelho de propósito.

## Fora da v1

Windows; core dump e pós-morte; `rr`; `tokio-console`; Zed, RustRover e Neovim; build `--release`, FFI, `unsafe`, Miri e sanitizers; depuração remota e embarcada; tradução completa para inglês; lições renderizadas no site ou exercícios no navegador; profiling; GDB nativo no macOS.

## Bloqueios (só o dono resolve)

O 1 e o 3 são pedidos antes da T1. Nenhum deles para o plano; a tabela "O que é entregue conforme os bloqueios" diz o que sai sem cada um.

1. Ligar o modo desenvolvedor: `sudo DevToolsSecurity -enable` (pede a senha de administrador). Há um diálogo de senha do sistema aberto pelo teste das 20:20 da primeira rodada; pode cancelar.
2. Conceder Gravação de Tela e o controle do Terminal e do VS Code para a T5 e a T8 gravarem prints e vídeo.
3. Autorizar o download da imagem Debian arm64 (cerca de 400 MB, do site oficial, com sha512 conferido) para a VM do GDB. Sem isso o GDB só é provado no CI.
4. Push para `edsuuu/debug-rust` e ativação do GitHub Pages. É quando o CI roda pela primeira vez.
5. Opcional: confirmar a instalação das skills que a `find-skills` achou (`mohitmishra786/low-level-dev-skills@lldb` e `@rust-debugging`). O plano não depende delas.
