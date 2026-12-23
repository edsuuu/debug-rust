# debug-rust: objetivo

## Para quem

Quem já escreve Rust (sabe `cargo`, ownership básico e testes) e acha bug espalhando `println!` e `dbg!`. Nunca usou debugger, ou usou em outra linguagem e travou no Rust.

Não é para quem está aprendendo Rust do zero (isso é o `mapa-do-rust`).

## O que a pessoa consegue no final

Abre um programa Rust que ela não escreveu e que falha de um destes jeitos, e acha a causa no debugger, sem mexer no código para imprimir nada:

| Falha | Exercício | O que usa |
|---|---|---|
| Valor errado | 01 `ex01_orders` | breakpoint, passo a passo, inspecionar `String`, `Vec`, `HashMap`, `Option`, enum |
| Valor errado no meio de mil iterações | 02 `ex02_stock` | tirar a condição do que o programa imprime, breakpoint condicional, contagem, watchpoint |
| Panic | 03 `ex03_report` | parar no panic, ler a pilha, subir de frame |
| Programa travado | 04 `ex04_transfer` | anexar a processo vivo, pilha de todas as threads |
| Async que não termina | 05 `ex05_queue` | o que o debugger mostra e o que não mostra de uma task, breakpoint em `async fn` |

Faz isso em LLDB no macOS, em GDB no Linux e no VS Code (CodeLLDB).

## Como ela usa

1. Clona, roda `./confere.sh ambiente` e conserta o que faltar.
2. Abre `licoes/01-valor-errado.md`, roda o programa quebrado, segue a sessão de debugger.
3. Responde a pergunta da lição com um valor que só aparece no debugger: `./confere.sh 01 resposta 4`.
4. Conserta o bug e confere: `./confere.sh 01`.
5. Repete até a 05. A 06 refaz a 01, a 03 e a 04 no VS Code.

## Critérios de aceite

Cada um é sim ou não. O comando roda na raiz do repositório.

1. `./confere.sh ambiente` sai com 0 num macOS preparado e lista `rustc`, `cargo`, `rust-lldb` e modo desenvolvedor como OK. Com o modo desenvolvedor desligado sai com 1 e imprime `sudo DevToolsSecurity -enable`.
2. `cargo build` compila os 5 exercícios sem erro e sem aviso com o toolchain fixado em `rust-toolchain.toml`.
3. Para cada exercício 01 a 05: `./confere.sh NN` sai com 1 no código original e com 0 depois de `git apply solucoes/NN.patch`.
4. Para cada exercício: `./confere.sh NN resposta <certa>` sai com 0 e `./confere.sh NN resposta errada` sai com 1.
5. `./confere.sh roteiro NN` sai com 0 no macOS para os 5 exercícios: a sessão de LLDB em lote roda, o debugger sai com o código previsto e todas as linhas esperadas aparecem fora do eco dos comandos. Uma linha esperada só passa se o programa parou: um roteiro com breakpoint numa linha que nunca executa sai com 1. Com o modo desenvolvedor desligado o comando sai com 3, imprime `NÃO EXECUTADO (modo desenvolvedor desligado)` e não abre o pedido de senha; nesse caso o critério fica "não executado" em `docs/validacao.md` e no README.
6. O mesmo no Linux com GDB. Se não rodou em Linux de verdade, está escrito "não executado" em `docs/validacao.md` e no README.
7. Todo comando `(lldb)` e `(gdb)` mostrado nas lições 01 a 05 existe em algum roteiro do mesmo número. Bloco de lição cuja sessão nunca rodou mostra só os comandos, debaixo do aviso `Bloco LLDB não executado` ou `Bloco GDB não executado`; nenhuma saída de debugger é escrita de cabeça. `./confere.sh tudo` falha se um comando faltar ou se o aviso não bater com o estado do roteiro.
8. `./confere.sh tudo` confere o commit HEAD numa cópia temporária e não altera a árvore de quem chama: `git status --porcelain` e `git diff` saem iguais ao que entraram, com árvore limpa, com árvore suja e quando o comando é interrompido no meio. Sai com 0 só se a sessão de debugger de todos os exercícios rodou e passou; com 3 se nada falhou mas alguma sessão não rodou, e aí nenhuma linha diz `ok` para esse exercício; com 1 se algo falhou. `./confere.sh tudo NN` confere só os exercícios pedidos.
9. Nenhuma solução acha o bug imprimindo: `grep -E '^\+.*(println!|dbg!)' solucoes/*.patch` não devolve nada.
10. VS Code: com CodeLLDB e rust-analyzer, a configuração `ex01_orders` para no breakpoint e o painel Variables mostra o nome do cliente com o espaço no fim. Evidência: `site/img/vscode-01.png`.
11. Uma pessoa (ou agente) que não viu o projeto segue só o README e a lição 01 e termina o exercício 01. O passo a passo e o tempo ficam em `docs/validacao.md`.
12. `site/index.html` abre por `file://` sem build, sem rolagem horizontal em 1440 px e 375 px, em claro e escuro, navegável por teclado, com `prefers-reduced-motion` respeitado, e mostra pelo menos 6 prints e 1 vídeo gravados do tutorial rodando. Todo arquivo que a página referencia existe. Com menos de 6 prints ou sem vídeo, o critério fica "não executado", não aprovado.
13. O repositório tem `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, modelos de issue e PR, `README.md`, `README.en.md`, `.github/workflows/ci.yml` e `docs/primeiras-tarefas.md` com pelo menos 5 tarefas.
14. O CI tem um job em `macos-26` (LLDB) e um em `ubuntu-24.04` (GDB), os dois rodando `./confere.sh tudo`. Até o primeiro push está registrado como "não executado".
15. O README tem a seção "Limites conhecidos" com tudo que ficou sem testar.
16. Na lição 02 o leitor chega ao movimento errado partindo só do que o programa imprime. Nenhum comando da lição nem dos roteiros 02 contém a resposta da pergunta nem a resposta menos 1: `grep -nwE '317|316' roteiros/02*.lldb roteiros/02*.gdb` não devolve nada.

## Fora da v1

- Windows (WinDbg, MSVC, `cppvsdbg`).
- Core dump e análise pós-morte. Funciona no macOS só com o binário assinado com `get-task-allow` e gera 6,7 GB por dump (medido aqui).
- `rr` e depuração reversa.
- `tokio-console` e outras ferramentas de async fora do debugger.
- Zed, RustRover, Neovim (DAP), Emacs.
- Depurar build `--release`, FFI com C, `unsafe`, Miri e sanitizers.
- Depuração remota e embarcada.
- Tradução completa para inglês (só o `README.en.md` curto).
- Site com as lições renderizadas, busca ou exercícios no navegador. As lições são Markdown no repositório.
- Profiling e desempenho.
- GDB nativo no macOS. O Homebrew instala o GDB no Mac ARM, mas a fórmula mira x86_64 e exige assinatura do binário; não foi testado. No macOS o tutorial usa LLDB.
