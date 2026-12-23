# 02: valor errado no meio de mil

Você vai chegar a um movimento errado entre mil sem dar mil passos: breakpoint com condição, contagem e watchpoint.

## Sintoma

`src/bin/ex02_stock.rs` aplica mil movimentos de estoque (entrada, saída e estorno) e compara o saldo com o do livro, `dados/ledger.csv`, em quatro conferências. Rode o programa:

```
cargo run --bin ex02_stock
```

Saída:

```
Conferência 250: saldo 1298, livro 1298, diferença 0
Conferência 500: saldo 2606, livro 2638, diferença -32
Conferência 750: saldo 3920, livro 3980, diferença -60
Conferência 1000: saldo 5284, livro 5368, diferença -84
```

A conferência 250 bate e a 500 sai 32 abaixo. Então o primeiro erro está entre o movimento 251 e o 500. O saldo muda numa linha só, a 47, dentro de `balances`. Leia o arquivo, mas não mude nada ainda.

## Sessão no LLDB

A saída abaixo veio do `lldb-2100.0.17.203`, num Mac ARM64 do GitHub Actions (`macos-26`).

```
cargo build --bin ex02_stock
rust-lldb target/debug/ex02_stock
```

### Pular o trecho que está certo

```
(lldb) b ex02_stock.rs:47
(lldb) breakpoint modify -c 'movement.id == 251' 1
(lldb) run
(lldb) v balance
```

Saída do `v`:

```
(long) balance = 1298
```

`breakpoint modify -c` põe uma condição no breakpoint 1: o programa só para quando ela é verdadeira. O 251 é o primeiro movimento depois da conferência que bateu. A linha 47 ainda não rodou, então `balance` é o saldo depois do 250. Ele é igual ao do livro: o erro está daqui para a frente.

### Uma hipótese tirada da diferença

Um movimento de 16 aplicado com o sinal trocado deixa 32 de diferença: deveria somar 16 e subtraiu 16, ou o contrário. É só uma hipótese, porque dois erros menores também somam 32. Ela é barata de testar: desligue o breakpoint 1 e crie outro na mesma linha, com a nova condição.

```
(lldb) breakpoint disable 1
(lldb) b ex02_stock.rs:47
(lldb) breakpoint modify -c 'movement.quantity == 16' 2
(lldb) continue
(lldb) v movement
(lldb) continue
(lldb) v movement
(lldb) continue
(lldb) v movement
```

Saída dos dois primeiros `v`; o terceiro é seu:

```
(ex02_stock::Movement) movement = {id:271, kind:In, quantity:16}
(ex02_stock::Movement) movement = {id:294, kind:Out, quantity:16}
```

Em cada parada olhe `kind`. Entrada que soma e saída que subtrai estão certas. Siga até aparecer um tipo que você ainda não tinha visto.

O breakpoint novo não é capricho. O LLDB da Apple aceita trocar a condição do primeiro, mas no LLDB 21.1.8 do Ubuntu trocar a condição de um breakpoint que já parou não teve efeito: ele seguiu com a condição antiga e o programa foi até o fim.

### Ver o saldo mudar

```
(lldb) watchpoint set variable balance
(lldb) continue
```

Saída do `continue`:

```
Watchpoint 1 hit:
old value: 1666
new value: 1650
```

O watchpoint para o programa quando `balance` muda e mostra o valor antigo e o novo. Ao ser criado, ele já imprime um `hit` com o valor atual; o que interessa é o do `continue`. Compare com o que um movimento desse tipo deveria fazer com o estoque. Se o saldo foi para o lado errado, você achou. Para sair do LLDB, digite `quit`.

### Se a condição não funcionar: contar e listar

Se o LLDB reclamar da condição, ou se a hipótese do 16 não der em nada, conte as passagens em vez de testar um campo. Abra o programa de novo:

```
(lldb) b ex02_stock.rs:47
(lldb) breakpoint modify --ignore-count 250 1
(lldb) run
(lldb) v movement balance
```

`--ignore-count 250` deixa as 250 primeiras passagens direto, e o 250 vem da conferência que bateu. Agora faça cada parada imprimir e seguir sozinha:

```
(lldb) breakpoint command add -o 'v movement balance' 1
(lldb) breakpoint modify --auto-continue true 1
(lldb) continue
```

Começo da lista:

```
(ex02_stock::Movement) movement = {id:252, kind:Out, quantity:21}
(long) balance = 1312
(ex02_stock::Movement) movement = {id:253, kind:In, quantity:5}
(long) balance = 1291
```

O saldo de cada parada é o de antes do movimento, então o efeito aparece na parada seguinte. Leia a lista até o primeiro saldo que não combina com o tipo do movimento anterior.

## Sessão no GDB

A saída abaixo veio do GDB 17.1, no Ubuntu 26.04 ARM64.

```
cargo build --bin ex02_stock
rust-gdb target/debug/ex02_stock
```

### Pular o trecho que está certo

```
(gdb) break ex02_stock.rs:47
(gdb) condition 1 movement.id == 251
(gdb) run
(gdb) print balance
```

Saída do `print`:

```
$1 = 1298
```

`condition 1` põe uma condição no breakpoint 1. O saldo aqui tem que ser o do livro na conferência 250.

### Uma hipótese tirada da diferença

Um movimento de 16 com o sinal trocado deixa 32 de diferença. Teste:

```
(gdb) condition 1 movement.quantity == 16
(gdb) continue
(gdb) print movement
(gdb) continue
(gdb) print movement
(gdb) continue
(gdb) print movement
```

Saída dos dois primeiros `print`; o terceiro é seu:

```
$2 = ex02_stock::Movement {id: 271, kind: ex02_stock::Kind::In, quantity: 16}
$3 = ex02_stock::Movement {id: 294, kind: ex02_stock::Kind::Out, quantity: 16}
```

Siga enquanto o sinal combinar com `kind`: entrada soma, saída subtrai.

### Ver o saldo mudar

```
(gdb) watch -l balance
(gdb) continue
```

Saída:

```
Hardware watchpoint 2: -location balance

Old value = 1666
New value = 1650
```

`watch` para quando `balance` muda e mostra o valor antigo e o novo. O `-l` vigia o endereço da variável, e aqui ele faz falta: em x86_64, no GDB 15 e no 17, `watch balance` sem `-l` passa direto pela mudança, sem avisar. O GDB percebe a gravação, mas acha que a função já está terminando e descarta a parada. Não é defeito de máquina virtual: na mesma nuvem, o GDB 12 para sem o `-l`.

### Se a hipótese não der em nada: contar e listar

Abra o programa de novo:

```
(gdb) break ex02_stock.rs:47
(gdb) ignore 1 250
(gdb) run
(gdb) print movement
(gdb) print balance
```

`ignore 1 250` deixa as 250 primeiras passagens direto. Agora dê ao breakpoint comandos para rodar em cada parada; termine com `end`:

```
(gdb) commands 1
>silent
>print movement
>print balance
>continue
>end
(gdb) continue
```

Começo da lista:

```
$3 = ex02_stock::Movement {id: 252, kind: ex02_stock::Kind::Out, quantity: 21}
$4 = 1312
$5 = ex02_stock::Movement {id: 253, kind: ex02_stock::Kind::In, quantity: 5}
$6 = 1291
```

O saldo de cada parada é o de antes do movimento, então o efeito aparece na parada seguinte. A lista vai até o movimento 1000 e o programa termina.

## Pergunta

Qual o `id` do primeiro movimento aplicado com o sinal errado?

```
./confere.sh 02 resposta VALOR
```

## Conserto

Você viu que tipo de movimento tira do estoque quando deveria devolver. Corrija no `match` que escolhe o sinal. Prefira um braço para cada tipo em vez do `_`: se alguém criar um quarto tipo, o compilador cobra.

Confira:

```
./confere.sh 02
```

Antes do conserto ele termina com `02 ainda quebrado`; depois, com `02 corrigido`. Se travar, o gabarito está em `solucoes/02.patch`.

## Comandos novos

| LLDB | GDB | O que faz |
|---|---|---|
| `breakpoint modify -c 'CONDIÇÃO' N` | `condition N CONDIÇÃO` | só para quando a condição é verdadeira |
| `breakpoint modify --ignore-count K N` | `ignore N K` | deixa passar as K primeiras vezes |
| `breakpoint command add -o 'COMANDO' N` | `commands N` até `end` | roda comandos em cada parada |
| `breakpoint modify --auto-continue true N` | `continue` dentro de `commands` | segue sozinho depois da parada |
| `watchpoint set variable nome` | `watch -l nome` | para quando o valor muda |

Próxima: [03, panic](03-panic.md).
