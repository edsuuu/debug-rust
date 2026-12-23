# 05: async que não termina

Você vai ver o que o debugger não mostra de uma task do tokio e achar o bug assim mesmo, com um breakpoint dentro dela.

## Sintoma

Em `src/bin/ex05_queue.rs`, `run` cria duas tasks que dobram um número e mandam o resultado por um canal, manda ela mesma o terceiro e chama `consumer`, que soma tudo até o canal fechar. Rode o programa:

```
cargo run --bin ex05_queue
```

Saída (o número do processo muda a cada execução):

```
Processo 12881: somando os pedidos
```

E para aí. A linha `Total:` nunca sai. Aperte Ctrl-C.

## O que o debugger não mostra

Comece como na lição 04: deixe o programa travado num terminal e anexe em outro.

```
cargo build --bin ex05_queue
target/debug/ex05_queue
```

Nos blocos abaixo, `PID` é o número que o programa imprimiu.

No LLDB:

```
rust-lldb -p PID
```

```
(lldb) thread backtrace all
```

No GDB:

```
rust-gdb -p PID
```

```
(gdb) thread apply all bt
```

A thread principal e as duas do tokio estão paradas em funções com `park` no nome: estão dormindo, à espera de trabalho. Nenhum frame fala em `consumer`.

Não é erro seu nem do debugger. Uma task parada num `.await` não está em thread nenhuma. O que ela guarda (o `total`, o `rx`, o ponto em que parou) fica na memória, dentro da future, uma máquina de estados que o compilador gerou. A pilha só mostra o que está executando agora. O LLDB e o GDB **não têm lista de tasks, não dizem em qual `.await` cada uma está parada e não mostram o estado de uma future estacionada** de um jeito que dê para ler. Se a pilha só tem `park`, anexar não vai responder onde o seu código async está.

Saia do debugger com `quit` e encerre o programa com Ctrl-C.

## Parar enquanto a task roda

Não dá para olhar a task dormindo, mas dá para parar o programa quando ela está acordada. A soma fica na linha 16 de `consumer`.

## Sessão no LLDB

A saída abaixo e a sessão de anexar, acima, são do `lldb-2100.0.17.203`, num Mac ARM64 do GitHub Actions (`macos-26`).

```
rust-lldb target/debug/ex05_queue
```

```
(lldb) b ex05_queue.rs:16
(lldb) run
(lldb) bt
(lldb) v value total
(lldb) v rx.chan.inner.ptr.pointer->data.tx_count
(lldb) continue
```

Começo do `bt`, sem os endereços e os argumentos, e a primeira saída de `v value total`:

```
  * frame #0: ex05_queue::consumer::{closure#0} at ex05_queue.rs:16:9
    frame #1: ex05_queue::run::{closure#0} at ex05_queue.rs:35:18
    frame #2: ex05_queue::main::{closure#0} at ex05_queue.rs:41:23
(unsigned int) value = 2
(unsigned int) total = 0
```

Agora o `bt` mostra `consumer` chamado por `run`, porque o tokio está executando essa future neste momento. O nome aparece como `consumer::{closure#0}`: por baixo, um `async fn` é uma espécie de closure.

Repita `v value total` e `continue`, contando as paradas. Chega uma vez em que o `continue` não volta: o programa está esperando um valor que não vem. Aperte Ctrl-C para retomar o prompt.

### Quem ainda pode mandar

`rx.recv()` só devolve `None` quando **todos** os `Sender` do canal foram descartados. O próprio canal conta quantos existem: numa das paradas, peça o `tx_count`. Saída:

```
rx.chan.inner.ptr.pointer->data.tx_count = {inner:{value:{v:{value:{0:1}}}}}
```

O número é o último: 1. O caminho é comprido porque passa por dentro do `Arc`. Não peça `v rx.chan.inner` inteiro: o formatador do Rust se perde no canal e imprime milhares de linhas de erro de Python antes da resposta.

As duas tasks já terminaram (`join_all` esperou por elas) e `drop(tx)` já rodou. Se a conta ainda não é zero, algum `Sender` está vivo dentro de `run`, esperando junto com você pelo fim da função. Ache qual.

## Sessão no GDB

Esta sessão e a de anexar, acima, rodaram no GDB 17.1, no Ubuntu 26.04 ARM64.

```
rust-gdb target/debug/ex05_queue
```

```
(gdb) break ex05_queue.rs:16
(gdb) run
(gdb) bt
(gdb) print value
(gdb) print total
(gdb) print rx.chan.inner
(gdb) continue
```

Começo do `bt`, sem os endereços. O GDB chama o `async fn` de `{async_fn#0}`:

```
#0  ex05_queue::consumer::{async_fn#0} () at src/bin/ex05_queue.rs:16
#1  ex05_queue::run::{async_fn#0} () at src/bin/ex05_queue.rs:35
#2  ex05_queue::main::{async_block#0} () at src/bin/ex05_queue.rs:41
```

Repita os dois `print` e o `continue` até o programa não parar mais, e aperte Ctrl-C. Em `print rx.chan.inner`, procure `tx_count`: depois de vários tipos aninhados vem o número entre parênteses.

## Pergunta

Quantas vezes o breakpoint em `total += value` dispara antes de o programa parar de andar?

```
./confere.sh 05 resposta VALOR
```

## Conserto

Descarte o último `Sender` antes de esperar o consumidor. O programa tem que imprimir o total e terminar.

Confira:

```
./confere.sh 05
```

Antes do conserto ele termina com `05 ainda quebrado`; depois, com `05 corrigido`. Se travar, o gabarito está em `solucoes/05.patch`.

## Comandos novos

| LLDB | GDB | O que faz |
|---|---|---|
| `v a b` | `print a` e `print b` | mostra mais de uma variável |
| `v a.b.c` | `print a.b.c` | entra nos campos de uma struct |
| Ctrl-C | Ctrl-C | interrompe o programa rodando e volta ao debugger |
