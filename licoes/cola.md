# Cola: LLDB, GDB e VS Code

Os comandos de LLDB e GDB são os dos roteiros em `roteiros/`, com os nomes dos exercícios como exemplo. A coluna do LLDB rodou no macOS 26 ARM64 (`lldb-2100.0.17.203`) e a do GDB no Linux (GDB 15.1 x86_64 e 17.1 ARM64). A do VS Code não foi conferida na tela.

| Ação | LLDB (`rust-lldb`) | GDB (`rust-gdb`) | VS Code (CodeLLDB) |
|---|---|---|---|
| Parar numa linha | `b ex01_orders.rs:23` | `break ex01_orders.rs:23` | F9 na linha |
| Iniciar | `run` | `run` | F5 |
| Continuar | `continue` | `continue` | F5 |
| Andar sem entrar | `next` | `next` | F10 |
| Entrar na função | `step` | `step` | F11 |
| Sair da função | `finish` | `finish` | Shift+F11 |
| Ver um valor | `v line` | `print line` | painel Variables |
| Condicional | `breakpoint modify -c 'movement.id == 251' 1` | `condition 1 movement.id == 251` | botão direito no breakpoint, **Edit Breakpoint**: `movement.id == 251` |
| Watchpoint | `watchpoint set variable balance` | `watch -l balance` | botão direito na variável em Variables, **Break on Value Change** |
| Pilha | `bt` | `bt` | painel Call Stack |
| Ver outro frame | `frame select 10` | `frame function ex03_report::render` | clique no frame em Call Stack |
| Todas as threads | `thread backtrace all` | `thread apply all bt` | painel Call Stack |
| Trocar de thread | `thread select 2` | `thread 2` | clique na thread em Call Stack |
| Anexar | `rust-lldb -p PID` | `rust-gdb -p PID` | configuração `Anexar a processo` |
| Parar no panic | `breakpoint set --name rust_panic` | `break std::panicking::rust_panic` | **Add Function Breakpoint**: `rust_panic` |
