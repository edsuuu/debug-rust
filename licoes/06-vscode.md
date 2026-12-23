# 06: VS Code

Você vai refazer pela interface três lições: a 01 (variáveis), a 03 (pilha no panic) e a 04 (anexar).

> **Bloco VS Code não executado.** Nada desta lição rodou no VS Code: a máquina em que ela foi escrita estava com o modo desenvolvedor do macOS desligado, e sem ele o CodeLLDB não controla o programa. Os passos usam os nomes dos menus em inglês e não foram conferidos na tela. As linhas e os nomes de função são os mesmos das lições 01, 03 e 04.

## Preparo

1. Faça a [lição 00](00-preparo.md). O VS Code precisa do mesmo Rust e, no macOS, do mesmo modo desenvolvedor.
2. Abra a pasta do tutorial (**File > Open Folder**), não um arquivo solto. O `.vscode/launch.json` só vale com a pasta aberta.
3. Aceite as duas extensões recomendadas: **CodeLLDB** (`vadimcn.vscode-lldb`) e **rust-analyzer** (`rust-lang.rust-analyzer`). Se o aviso não aparecer, procure por `@recommended` na aba Extensions. O tutorial foi planejado para o CodeLLDB 1.12.3.

No painel **Run and Debug** há uma configuração por exercício, com o nome do programa, e uma chamada `Anexar a processo`. Você escolhe na lista e aperta F5. O CodeLLDB compila antes de abrir, então não precisa rodar `cargo build`.

| Tecla | O que faz | No LLDB |
|---|---|---|
| F9 | liga ou desliga um breakpoint na linha do cursor | `b arquivo.rs:LINHA` |
| F5 | inicia ou continua | `run`, `continue` |
| F10 | anda uma linha, sem entrar em função | `next` |
| F11 | anda uma linha e entra na função | `step` |
| Shift+F11 | roda até a função atual terminar | `finish` |

## 01: olhar as variáveis

O sintoma e a pergunta estão na [lição 01](01-valor-errado.md).

1. Abra `src/bin/ex01_orders.rs` e ponha um breakpoint na linha 23.
2. Escolha `ex01_orders` e aperte F5.
3. Parado na linha 23, procure `line` no painel **Variables**.
4. F11 entra em `parse_line`. Dê F10 duas vezes e abra `fields`. O painel **Call Stack** mostra quem chamou quem.
5. Shift+F11 volta para `group_by_customer`. Um F10 termina a linha 23: abra `parsed`.
6. Desligue o breakpoint da linha 23, ponha um na linha 33 e aperte F5. Abra `totals` e compare as chaves com os clientes de `dados/orders.csv`, prestando atenção nas aspas.

## 03: parar no panic

O sintoma e a pergunta estão na [lição 03](03-panic.md).

1. No painel **Breakpoints**, clique no botão **+** (**Add Function Breakpoint**) e digite `rust_panic`.
2. Escolha `ex03_report` e aperte F5.
3. No painel **Call Stack**, desça pelos frames e clique no de `render`. Clicar num frame não anda o programa.
4. No painel **Variables**, abra `section` e leia o `name`.

Ao terminar, remova o breakpoint de função, para ele não valer nos outros exercícios.

## 04: anexar a um programa travado

O sintoma e a pergunta estão na [lição 04](04-travado.md).

1. Num terminal, deixe o programa travado e anote o número que ele imprimir:

   ```
   cargo build --bin ex04_transfer
   target/debug/ex04_transfer
   ```

2. Escolha `Anexar a processo`, aperte F5 e procure o processo pelo número ou por `ex04_transfer`.
3. Se o programa não parar sozinho, clique em **Pause**.
4. No painel **Call Stack**, abra as threads `ida` e `volta` e clique, em cada uma, no frame de `transfer`. Compare a linha do arquivo nas duas.
5. Em cada frame, abra `from` e `to` no painel **Variables**. O saldo, no campo `data` do `Mutex`, diz qual conta é qual.
6. Termine em **Disconnect** e encerre o programa com Ctrl-C no terminal.

## Se travar

A conferência e o conserto são os mesmos das lições originais: `./confere.sh 01`, `./confere.sh 03` e `./confere.sh 04`.

A tabela com os três debuggers lado a lado está na [cola](cola.md).
