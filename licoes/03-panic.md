# 03: panic

Você vai parar o programa no instante do panic, ler a pilha e subir até a função que sabe o que quebrou.

## Sintoma

`src/bin/ex03_report.rs` monta um relatório com o maior valor de cada uma de seis seções. Rode o programa:

```
cargo run --bin ex03_report
```

Saída (o número entre parênteses muda a cada execução):

```
thread 'main' (5143285) panicked at src/bin/ex03_report.rs:24:26:
called `Option::unwrap()` on a `None` value
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
```

A mensagem diz a linha, mas não qual seção. `RUST_BACKTRACE=1` mostra as funções, não os valores. Neste programa pequeno dá para achar a seção lendo o código; num relatório de verdade elas vêm de fora, e só o programa parado diz qual chegou vazia.

## Sessão no LLDB

A saída abaixo veio do `lldb-2100.0.17.203`, num Mac ARM64 do GitHub Actions (`macos-26`).

```
cargo build --bin ex03_report
rust-lldb target/debug/ex03_report
```

### Parar no panic

```
(lldb) breakpoint set --name rust_panic
(lldb) run
(lldb) bt
```

Trecho do `bt`, sem os endereços:

```
  * frame #0: __rustc::rust_panic at panicking.rs:883:16
    ...
    frame #7: core::option::unwrap_failed at option.rs:2253:5
    frame #8: <core::option::Option<&u32>>::unwrap(self=None) at option.rs:1016:21
    frame #9: ex03_report::peak(values=size=0) at ex03_report.rs:24:26
    frame #10: ex03_report::render(section=...) at ex03_report.rs:28:42
    frame #11: ex03_report::build(sections=size=6) at ex03_report.rs:34:26
    frame #12: ex03_report::main at ex03_report.rs:41:18
```

`rust_panic` é uma função da biblioteca padrão por onde o panic passa, feita para receber breakpoint. Parado nela, nada foi desmontado: a pilha inteira ainda está lá. Leia o `bt` de cima para baixo: primeiro o maquinário do panic, depois `peak`, `render`, `build` e `main`.

### Subir até quem tem o nome

`peak` só recebe os números. Quem tem a seção é `render`.

```
(lldb) frame select 10
(lldb) v *section
```

`frame select` troca o frame que você está olhando, sem andar o programa. O 10 é o número ao lado de `render` no `bt` acima; se no seu for outro, use o seu. `section` é uma referência, e o `*` mostra a struct para onde ela aponta, com o `name` que a pergunta quer. Para sair do LLDB, digite `quit`.

## Sessão no GDB

A saída abaixo veio do GDB 17.1, no Ubuntu 26.04 ARM64.

```
cargo build --bin ex03_report
rust-gdb target/debug/ex03_report
```

```
(gdb) break std::panicking::rust_panic
(gdb) run
(gdb) bt
(gdb) frame function ex03_report::render
(gdb) print *section
```

Trecho do `bt`, sem os endereços:

```
#0  std::panicking::rust_panic () at library/std/src/panicking.rs:883
...
#7  core::option::unwrap_failed () at library/core/src/option.rs:2253
#8  core::option::Option<&u32>::unwrap<&u32> (self=...)
#9  ex03_report::peak (values=&[u32](size=0)) at src/bin/ex03_report.rs:24
#10 ex03_report::render (section=...) at src/bin/ex03_report.rs:28
#11 ex03_report::build (sections=...) at src/bin/ex03_report.rs:34
#12 ex03_report::main () at src/bin/ex03_report.rs:41
```

O `print` mostra a struct inteira, com o `name` que a pergunta quer. O aviso `No such file or directory` para `panicking.rs` é normal: o código da biblioteca padrão não vem com o Rust.

No GDB o nome vai completo, como está nas informações de depuração da biblioteca padrão. `frame function` escolhe o frame pelo nome da função, sem contar números.

## Pergunta

Qual o `name` da seção que chegou vazia?

```
./confere.sh 03 resposta VALOR
```

## Conserto

Uma lista vazia não tem maior valor. Faça o tipo que `peak` devolve dizer isso e deixe `render` escrever `NOME: sem dados` para a seção sem valores. O relatório tem que sair até o fim.

Confira:

```
./confere.sh 03
```

Antes do conserto ele termina com `03 ainda quebrado`; depois, com `03 corrigido`. Se travar, o gabarito está em `solucoes/03.patch`.

## Comandos novos

| LLDB | GDB | O que faz |
|---|---|---|
| `breakpoint set --name FUNÇÃO` | `break FUNÇÃO` | para na entrada de uma função |
| `frame select N` | `frame N` | olha o frame N da pilha |
| sem equivalente curto | `frame function NOME` | olha o frame da função NOME |
| `v *referência` | `print *referência` | mostra o valor apontado |
