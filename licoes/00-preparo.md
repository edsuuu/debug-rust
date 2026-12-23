# 00: preparo

Ao fim desta lição `./confere.sh ambiente` sai sem nenhuma linha `FALTA`.

## macOS

1. Instale as ferramentas de linha de comando da Apple. Elas trazem o `git` e o LLDB.

   ```
   xcode-select --install
   ```

2. Instale o Rust por <https://rustup.rs>. A versão usada aqui está em `rust-toolchain.toml`; o `rustup` baixa essa versão no primeiro comando que você rodar na pasta. As outras versões que você tem continuam iguais.

3. Ligue o modo desenvolvedor. Sem ele o macOS pede a senha de administrador quando o debugger tenta controlar um programa.

   ```
   sudo DevToolsSecurity -enable
   ```

   Isso muda um ajuste do sistema: quem está no grupo de desenvolvedores passa a depurar os próprios programas sem digitar senha. Para voltar ao que era: `sudo DevToolsSecurity -disable`. O `confere.sh` nunca roda esse comando por você.

4. Confira.

   ```
   ./confere.sh ambiente
   ```

   Cada linha começa com `OK` ou `FALTA`. A linha `FALTA` traz o comando que resolve.

## Linux

> Os passos do Linux rodaram numa máquina virtual com Ubuntu 26.04 ARM64, com o Rust instalado pelo pacote `rustup` do Ubuntu.

1. Instale o GDB, o Git e um compilador C, que o Rust usa para ligar o programa. No Debian e no Ubuntu:

   ```
   sudo apt install gdb git gcc libc6-dev
   ```

   O tutorial conta com o GDB 14 ou mais novo. Veja o seu com `gdb --version`.

2. Instale o Rust por <https://rustup.rs>. O `rust-gdb` vem junto.

3. Confira.

   ```
   ./confere.sh ambiente
   ```

### Se aparecer `AVISO  ptrace_scope: 1`

Muitas distribuições, o Ubuntu entre elas, só deixam o debugger controlar um programa que ele mesmo abriu. Isso protege você: um programa invadido não consegue ler a memória dos outros. As lições 01, 02 e 03 funcionam assim mesmo. As lições 04 e 05 anexam a um programa já aberto e precisam de uma destas saídas:

- Sem mexer no sistema: abra o programa por dentro do GDB (`rust-gdb target/debug/PROGRAMA`), digite `run` e, quando ele travar, aperte Ctrl-C.
- Liberando para todos os seus programas, até reiniciar a máquina:

  ```
  sudo sysctl -w kernel.yama.ptrace_scope=0
  ```

  Ao terminar, volte ao que era com `sudo sysctl -w kernel.yama.ptrace_scope=1`.

O `confere.sh` nunca roda esses comandos por você.

## Por que `rust-lldb` e não `lldb`

O `rust-lldb` vem com o Rust. Ele abre o mesmo LLDB já com os formatadores que mostram `String`, `Vec`, `HashMap` e `Option` como você os escreve. No `lldb` puro você vê ponteiros e capacidades. No Linux o motivo é o mesmo: use `rust-gdb`, não `gdb`.

## Dois comandos para ver valores no LLDB

- `v nome` lê a variável direto da memória. É o que você usa quase sempre.
- `p expressão` avalia uma expressão. O LLDB da Apple não entende Rust e roda a expressão como Objective C++: conta com inteiro, comparação e campo de struct funcionam; método (`.len()`), trait e macro não.

No GDB um comando só, `print expressão`, faz os dois papéis.

Próxima: [01, valor errado](01-valor-errado.md).
