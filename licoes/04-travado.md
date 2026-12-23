# 04: programa travado

Você vai entrar num programa que já está rodando e não anda, ler a pilha de todas as threads e descobrir quem espera por quem.

## Sintoma

`src/bin/ex04_transfer.rs` faz duas transferências ao mesmo tempo, cada uma numa thread: `ida` leva dinheiro da conta corrente para a poupança e `volta` faz o caminho contrário. Rode o programa:

```
cargo run --bin ex04_transfer
```

Saída (o número do processo muda a cada execução):

```
Processo 12539: duas transferências em andamento
```

E para aí. Não há erro nem panic, e a linha com os saldos nunca sai. Aperte Ctrl-C.

## Anexar a um programa aberto

Anexar é ligar o debugger a um programa que já está rodando. É o caso real: o programa travou e reiniciar jogaria fora justamente o estado que interessa.

Num terminal, deixe o programa travado:

```
cargo build --bin ex04_transfer
target/debug/ex04_transfer
```

Em outro terminal você abre o debugger com o número que o programa imprimiu.

Se preferir um terminal só, abra o programa por dentro do debugger (`rust-lldb target/debug/ex04_transfer`), digite `run`, espere travar e aperte Ctrl-C.

## Sessão no LLDB

A saída abaixo veio do `lldb-2100.0.17.203`, num Mac ARM64 do GitHub Actions (`macos-26`).

Troque `PID` pelo número do processo:

```
rust-lldb -p PID
```

### Ver todas as threads

```
(lldb) thread backtrace all
```

As linhas que interessam, sem os endereços e sem o conteúdo de `from` e `to`:

```
  thread #2, name = 'ida'
    frame #6: ex04_transfer::transfer(from=..., to=..., amount=30) at ex04_transfer.rs:8:25
  thread #3, name = 'volta'
    frame #6: ex04_transfer::transfer(from=..., to=..., amount=10) at ex04_transfer.rs:8:25
```

São três threads. A principal só espera as outras duas terminarem. Procure as que se chamam `ida` e `volta` e, em cada uma, o frame de `transfer`: os frames acima dele, de número menor, são a biblioteca padrão e o sistema esperando um lock. Compare a linha do arquivo nas duas.

### Ver o que cada uma tem e o que cada uma quer

```
(lldb) thread select 2
(lldb) frame select 6
(lldb) v *from
(lldb) v *to
(lldb) thread select 3
(lldb) frame select 6
(lldb) v *from
(lldb) v *to
```

`thread select` escolhe a thread e `frame select` o frame dela. Se no seu `ida` não for a thread 2, ou `transfer` não for o frame 6, use os números da sua lista. No Linux a espera pelo lock usa outras funções, e o número é 5.

Cada `v` mostra o `Mutex` inteiro numa linha comprida. A conta se reconhece pelo saldo, no fim da linha: `data:{value:100}` ou `data:{value:50}`. Na `ida` saem 100 e 50; na `volta`, 50 e 100. Compare o `from` de uma thread com o `to` da outra. Cada thread já travou o seu `from` no primeiro `lock()` e agora espera o `to`, que é a conta que a outra travou. Nenhuma solta o que tem, e isso é um deadlock.

Para sair, digite `quit` e confirme que quer soltar o programa. Ele continua travado: encerre com Ctrl-C no primeiro terminal.

## Sessão no GDB

A saída abaixo veio do GDB 17.1, no Ubuntu 26.04 ARM64, com `ptrace_scope` em 0.

Se o GDB disser `Operation not permitted`, veja `ptrace_scope` na [lição 00](00-preparo.md).

```
rust-gdb -p PID
```

```
(gdb) thread apply all bt
(gdb) thread 2
(gdb) frame function ex04_transfer::transfer
(gdb) print *from
(gdb) print *to
(gdb) thread 3
(gdb) frame function ex04_transfer::transfer
(gdb) print *from
(gdb) print *to
```

As linhas do `bt` que interessam, sem os endereços do programa:

```
Thread 3 "ida":
#5  ex04_transfer::transfer (from=0xfffff2e44240, to=0xfffff2e44250, amount=30) at src/bin/ex04_transfer.rs:8
Thread 2 "volta":
#5  ex04_transfer::transfer (from=0xfffff2e44250, to=0xfffff2e44240, amount=10) at src/bin/ex04_transfer.rs:8
```

O `from` de uma é o `to` da outra, e dá para ver só pelos endereços. Cada `print` mostra o `Mutex` inteiro; o saldo está no fim, em `data`: 50 e 100 na thread 2, 100 e 50 na 3. Qual das duas é a 2 pode mudar.

A leitura é a mesma: duas threads paradas na mesma linha de `transfer`, cada uma segurando a conta que a outra quer.

## Pergunta

Em que linha as duas threads estão paradas?

```
./confere.sh 04 resposta VALOR
```

## Conserto

As duas threads precisam pedir os locks na mesma ordem, qualquer que seja o sentido da transferência. Tirar o `sleep` não conserta: ele só abre a janela para o travamento acontecer sempre, e sem ele o bug fica raro, que é pior.

Confira:

```
./confere.sh 04
```

Antes do conserto ele termina com `04 ainda quebrado`; depois, com `04 corrigido`. Se travar, o gabarito está em `solucoes/04.patch`.

## Comandos novos

| LLDB | GDB | O que faz |
|---|---|---|
| `rust-lldb -p PID` | `rust-gdb -p PID` | anexa a um programa que já está rodando |
| `thread backtrace all` | `thread apply all bt` | mostra a pilha de todas as threads |
| `thread select N` | `thread N` | escolhe a thread N |

Próxima: [05, async que não termina](05-async.md).
