# Como contribuir

Toda ajuda serve: erro numa lição, comando que não funcionou na sua máquina, exercício novo. Para escolher o que fazer, veja [docs/primeiras-tarefas.md](docs/primeiras-tarefas.md).

## Antes de abrir um PR

```
./confere.sh tudo
bash tests/confere_test.sh   # só no macOS

# só se mexeu em site/
cd tests
npm ci
npx playwright install
npm test
```

`tudo` confere o último commit, então faça o commit antes. Saída 0 passou; 3 quer dizer que alguma sessão de debugger não rodou na sua máquina (diga isso no PR); 1 é falha.

## Regras que o `confere.sh` cobra

- Um exercício é um arquivo `src/bin/exNN_nome.rs`, com um teste que falha por causa do bug e um `solucoes/NN.patch` que conserta.
- Todo comando `(lldb)` e `(gdb)` mostrado numa lição existe num roteiro em `roteiros/`.
- Saída de debugger na lição é copiada de uma execução real. Sessão que você não rodou fica sem `.esperado` e com o aviso `Bloco LLDB não executado` (ou GDB).
- Nenhuma lição acha o bug com `println!` ou `dbg!`.

## Estilo

Código com identificadores em inglês; lições, mensagens e comentários em português do Brasil. Sem dependência nova. Commits curtos, um assunto cada (`feat: ...`, `fix: ...`, `docs: ...`).

Ao contribuir você concorda em licenciar o que enviou sob a [licença MIT](LICENSE) e em seguir o [código de conduta](CODE_OF_CONDUCT.md).
