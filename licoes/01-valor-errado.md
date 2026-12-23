# 01: valor errado

Você vai parar um programa no meio, andar linha a linha e olhar uma `String`, um `Vec`, um enum, um `HashMap` e um `Option`.

## Sintoma

`dados/orders.csv` tem os pedidos de uma loja. A Ana comprou 30 e depois 20. Rode o programa:

```
cargo run --bin ex01_orders
```

Saída:

```
Total da Ana: 30
```

O certo é 50. O programa não dá erro e não diz mais nada. Leia `src/bin/ex01_orders.rs`, mas não mude nada ainda.

## Sessão no LLDB

> **Bloco LLDB não executado.** Esta sessão ainda não rodou de verdade: a máquina em que a lição foi escrita estava com o modo desenvolvedor do macOS desligado. Os comandos estão aqui sem a saída. A mesma sequência rodou no LLDB 21.1.8 do Ubuntu, que não é o da Apple. As linhas dos breakpoints foram conferidas no programa compilado.

Compile e abra o programa no debugger:

```
cargo build --bin ex01_orders
rust-lldb target/debug/ex01_orders
```

### Entrar no laço

A linha 23 chama `parse_line` uma vez por linha do arquivo. Pare nela e rode:

```
(lldb) b ex01_orders.rs:23
(lldb) run
(lldb) v line
```

`b` cria o breakpoint, `run` inicia o programa e `v` mostra a variável. `line` é a linha do arquivo que está sendo lida.

### Entrar na função

```
(lldb) step
(lldb) next
(lldb) next
(lldb) v fields
(lldb) bt
```

`step` entra em `parse_line`. `next` anda uma linha sem entrar em outras funções. Depois do segundo `next` a linha 14 já rodou e `fields` existe. `bt` mostra a pilha: quem chamou quem até aqui.

### Voltar para quem chamou

```
(lldb) finish
(lldb) next
(lldb) v parsed
```

`finish` roda até a função atual terminar e devolve você a `group_by_customer`. O `next` termina a linha 23, e `parsed` passa a ter o enum `Line` que a função devolveu.

### Ver o mapa pronto

O laço repete isso para cada linha. Em vez de dar `next` até o fim, desligue o primeiro breakpoint e pare depois do laço, em `main`:

```
(lldb) breakpoint disable 1
(lldb) b ex01_orders.rs:33
(lldb) continue
(lldb) v totals
(lldb) next
(lldb) v ana
(lldb) continue
```

`totals` é o `HashMap`. Compare as chaves com os clientes que você vê no arquivo, prestando atenção nas aspas. Depois do `next`, `ana` é o `Option` que sai da busca por `"Ana"`. O último `continue` deixa o programa terminar. Para sair do LLDB, digite `quit`.

### O que o `p` não faz

O reflexo é perguntar o tamanho do mapa com um método. Em outra sessão, parado na mesma linha 33:

```
(lldb) p totals.len()
```

Esse comando dá erro: o LLDB da Apple não chama método de Rust. Para coleções, use `v`.

## Sessão no GDB

A saída abaixo veio do GDB 17.1, no Ubuntu 26.04 ARM64. Endereços e a ordem das chaves do mapa mudam a cada execução.

No Linux, compile e abra o programa no debugger:

```
cargo build --bin ex01_orders
rust-gdb target/debug/ex01_orders
```

### Entrar no laço

```
(gdb) break ex01_orders.rs:23
(gdb) run
(gdb) print line
```

Saída, sem a mensagem de parada:

```
23	        let parsed = parse_line(line);
$1 = "30;Ana"
```

`break` cria o breakpoint, `run` inicia o programa e `print` mostra o valor de uma expressão. `line` é a linha do arquivo que está sendo lida.

### Entrar na função

```
(gdb) step
(gdb) next
(gdb) next
(gdb) print fields
(gdb) bt
```

Saída do `print` e do `bt`, com os endereços e o `csv` cortados:

```
$2 = Vec(size=2) = {"30", "Ana"}
#0  ex01_orders::parse_line (line="30;Ana") at src/bin/ex01_orders.rs:15
#1  ex01_orders::group_by_customer (csv=...) at src/bin/ex01_orders.rs:23
#2  ex01_orders::main () at src/bin/ex01_orders.rs:32
```

`step` entra em `parse_line`, cada `next` anda uma linha e `bt` mostra a pilha.

### Voltar para quem chamou

```
(gdb) finish
(gdb) next
(gdb) print parsed
```

Saída do `print`:

```
$4 = ex01_orders::Line::Order{amount: 30, customer: "Ana"}
```

`finish` devolve você a `group_by_customer`. Ele também imprime um `Value returned`, e aqui esse valor saiu errado (`amount: 3, customer: ""`): não confie nele, olhe a variável. O `next` termina a linha 23, e `parsed` passa a ter o enum `Line`.

### Ver o mapa pronto

Desligue o primeiro breakpoint e pare depois do laço, em `main`:

```
(gdb) disable 1
(gdb) break ex01_orders.rs:33
(gdb) continue
(gdb) print totals
(gdb) next
(gdb) next
(gdb) info locals
(gdb) continue
```

Saída do `print` e do `info locals`:

```
$5 = HashMap(size=4) = {["Bruno"] = 40, ["Ana "] = 20, ["Ana"] = 30, ["Carla"] = 40}
ana = core::option::Option<u32>::Some(30)
```

`totals` é o `HashMap`. Compare as chaves com os clientes do arquivo, prestando atenção nas aspas. São dois `next` porque o primeiro ainda para na linha 33: ela faz duas chamadas. `info locals` mostra de uma vez as variáveis da função: aqui, `totals` e `ana`. O último `continue` deixa o programa terminar. Para sair do GDB, digite `quit`.

### O que o `print` não faz

O GDB entende expressões de Rust, mas só chama uma função que tenha ido parar no executável. O programa nunca usa `len()` no mapa. Em outra sessão, parado na mesma linha 33:

```
(gdb) print totals.len()
```

O GDB responde `Could not find function named 'std::collections::hash::map::HashMap<...>::len'`. Para coleções, peça a variável inteira: `print totals`.

## Pergunta

Quantas chaves `totals` tem quando o programa para na linha 33?

```
./confere.sh 01 resposta VALOR
```

## Conserto

Agora você sabe quais chaves o mapa tem e por que a busca por `"Ana"` acha só uma parte. Volte à função que cria o nome do cliente e corrija ali, no programa, não no arquivo de dados: o próximo arquivo pode vir igual.

Confira:

```
./confere.sh 01
```

Antes do conserto ele termina com `01 ainda quebrado`; depois, com `01 corrigido`. Se travar, o gabarito está em `solucoes/01.patch`.

## Comandos novos

| LLDB | GDB | O que faz |
|---|---|---|
| `b arquivo.rs:LINHA` | `break arquivo.rs:LINHA` | cria um breakpoint na linha |
| `run` | `run` | inicia o programa |
| `next` | `next` | anda uma linha, sem entrar em função |
| `step` | `step` | anda uma linha e entra na função chamada |
| `finish` | `finish` | roda até a função atual terminar |
| `continue` | `continue` | roda até o próximo breakpoint ou até o fim |
| `v nome` | `print nome` | mostra uma variável |
| `v` | `info locals` | mostra todas as variáveis da função |
| `bt` | `bt` | mostra a pilha de chamadas |
| `breakpoint disable N` | `disable N` | desliga o breakpoint N |
