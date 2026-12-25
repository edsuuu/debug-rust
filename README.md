# stepinto

[![CI](https://github.com/edsuuu/stepinto/actions/workflows/ci.yml/badge.svg)](https://github.com/edsuuu/stepinto/actions/workflows/ci.yml)

Tutorial para achar bug em Rust com debugger, sem espalhar `println!`. São cinco programas quebrados de propósito. Em cada um você para o programa, olha os valores, acha a causa, conserta e confere.

É para quem já escreve Rust e nunca se acertou com o debugger. Usa LLDB no macOS, GDB no Linux e o VS Code.

> As sessões das lições 01 a 05 rodaram no LLDB (macOS) e no GDB (Linux) e mostram a saída real. A lição do VS Code ainda não foi executada: traz os passos, sem print. Veja [Limites conhecidos](#limites-conhecidos).

[![Página do stepinto parada na linha 15, dentro de parse_line, com os valores ao lado da linha](docs/evidencias/design/dark-1440-inside.jpg)](https://edsuuu.github.io/stepinto/)

Na [página do projeto](https://edsuuu.github.io/stepinto/) dá para avançar o primeiro exercício linha a linha, sem instalar nada. Cada função chamada abre um degrau adentro. No celular, os valores descem para baixo da linha:

<img src="docs/evidencias/design/dark-375-inside.jpg" width="300" alt="A mesma parada em 375 px, com os quatro botões no rodapé">

Esta é a sessão de verdade, no GDB:

![GDB parado na linha 33: a Ana aparece duas vezes no mapa](site/img/01-totals.png)

## Como começar

```
git clone https://github.com/edsuuu/stepinto
cd stepinto
./confere.sh ambiente
```

Conserte o que aparecer como `FALTA` (a [lição 00](licoes/00-preparo.md) explica cada item). Depois abra a [lição 01](licoes/01-valor-errado.md) e siga:

1. Rode o programa quebrado e veja o sintoma.
2. Faça a sessão de debugger da lição.
3. Responda a pergunta: `./confere.sh 01 resposta VALOR`.
4. Conserte `src/bin/ex01_orders.rs` e confira: `./confere.sh 01`.

O gabarito de cada exercício está em `solucoes/`.

## Lições

| Lição | O que falha |
|---|---|
| [00](licoes/00-preparo.md) | preparo da máquina |
| [01](licoes/01-valor-errado.md) | valor errado |
| [02](licoes/02-no-meio-do-laco.md) | valor errado no meio de mil iterações |
| [03](licoes/03-panic.md) | panic |
| [04](licoes/04-travado.md) | programa travado |
| [05](licoes/05-async.md) | async que não termina |
| [06](licoes/06-vscode.md) | a 01, a 03 e a 04 no VS Code |

## Para quem mantém

`./confere.sh tudo` confere o último commit numa cópia temporária, sem tocar na sua pasta: cada exercício falha, a sessão de debugger da lição roda e a solução conserta. `./confere.sh tudo 01` confere só um.

| Código | Significado |
|---|---|
| 0 | passou |
| 1 | falhou |
| 2 | uso errado ou ferramenta ausente |
| 3 | nada falhou, mas alguma sessão de debugger não rodou |

O teste do próprio script é `bash tests/confere_test.sh`. Ele roda no macOS e no Linux. O da página é `npm test`, em `tests/`: o Playwright abre a página no Chromium, no Firefox e no WebKit, de 320 a 1920 px, nos dois temas. O [guia de contribuição](CONTRIBUTING.md) mostra como instalar.

No Mac, `scripts/vm-linux.sh` sobe uma VM Ubuntu 26.04 no QEMU para rodar o GDB. A imagem é baixada à mão: o primeiro `./scripts/vm-linux.sh sobe` mostra o comando.

```
./scripts/vm-linux.sh sobe
./scripts/vm-linux.sh './confere.sh tudo 01'
./scripts/vm-linux.sh para
```

A imagem tem 886 MB. O teste do script é `bash tests/vm_linux_test.sh`. A página usa valores gravados nessa VM por `scripts/passos.py`; o cabeçalho dele diz como gravar de novo. Com a VM no ar, `node scripts/midia.mjs` regrava os prints e o vídeo; precisa do Chrome e do ffmpeg.

## Limites conhecidos

O que ainda não foi testado. O comando e o resultado de cada item estão em [docs/validacao.md](docs/validacao.md).

- O LLDB da Apple só rodou em lote, no CI: `lldb-2100.0.17.203`, macOS 26 ARM64. Ninguém digitou a sessão num Mac, e Mac Intel não foi testado. Com o modo desenvolvedor desligado, `./confere.sh tudo` termina com 3.
- O GDB rodou no Ubuntu: 15.1 em x86_64 e 17.1 em ARM64, sempre em máquina virtual. Outras distribuições não foram testadas.
- A lição 06 e a coluna VS Code da cola não foram conferidas na tela. O CodeLLDB e o rust-analyzer não foram instalados.
- O vídeo e os prints da sessão de debugger são do GDB. Falta gravar o LLDB e a depuração pela interface do VS Code.
- A página passa no WebKit do Playwright, o motor do Safari, mas não foi aberta no Safari, num celular de verdade nem com leitor de tela.
- Ninguém que não conhecia o projeto seguiu este README do começo ao fim.
- Windows fica fora da primeira versão.

## Contribuir

[Como contribuir](CONTRIBUTING.md) · [primeiras tarefas](docs/primeiras-tarefas.md) · [código de conduta](CODE_OF_CONDUCT.md) · [segurança](SECURITY.md) · [licença MIT](LICENSE)
