# Primeiras tarefas

Pequenas, independentes e sem precisar conhecer o projeto todo. Abra uma issue avisando qual vai pegar.

| # | Tarefa | Onde mexer | Pronto quando |
|---|---|---|---|
| 1 | Lição sobre valor compartilhado: achar quem alterou um `Rc<RefCell<_>>` | novo `src/bin/exNN_*.rs`, lição, roteiros, patch | `./confere.sh tudo NN` não sai com 1 |
| 2 | Coluna do Zed na cola de comandos | `licoes/cola.md` | cada linha foi executada no Zed, ou marcada como não executada |
| 3 | Revisar o inglês do resumo | `README.en.md` | um falante fluente leu e ajustou |
| 4 | Preparo para Fedora: pacotes do GDB e `ptrace_scope` | `licoes/00-preparo.md` | `./confere.sh ambiente` sai sem `FALTA` num Fedora limpo |
| 5 | Rodar o tutorial num Mac Intel e registrar o que muda | issue com a saída de `./confere.sh tudo` | a saída está na issue, com versão do macOS e do LLDB |
| 6 | Tema claro e escuro por botão na página, sem perder o funcionamento sem JavaScript | `site/` | abre por `file://` sem erro no console e o botão funciona pelo teclado |
