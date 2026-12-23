"""Grava em site/passos.js cada parada do GDB no exercício 01, para o depurador da página.

No Linux:
  cargo build --locked --bin ex01_orders
  rust-gdb --batch -x scripts/passos.py target/debug/ex01_orders
No Mac, pela VM:
  ./scripts/vm-linux.sh 'cargo build --locked --bin ex01_orders &&
      rust-gdb --batch -x scripts/passos.py target/debug/ex01_orders >&2 && cat site/passos.js' >passos.js
"""
import json
import tempfile

import gdb

LAST_LINE = 35
CLOSING_BRACE = 29
VARIABLES = ("line", "parsed", "amount", "customer", "totals", "ana")


def visible_variables(frame, line):
    # O GDB mostra lixo em variável que ainda não recebeu valor; só entra a declarada numa linha anterior.
    variables = {}
    block = frame.block()
    while block:
        for symbol in block:
            if symbol.name in VARIABLES and symbol.line < line:
                variables.setdefault(symbol.name, frame.read_var(symbol).format_string(max_elements=0))
        if block.function:
            break
        block = block.superblock
    return variables


def record():
    stops = []
    with tempfile.NamedTemporaryFile("r") as output:
        gdb.execute("break ex01_orders.rs:23")
        gdb.execute(f"run >{output.name}")
        while True:
            frame = gdb.selected_frame()
            line = frame.find_sal().line
            # Depois da 25 o GDB volta à 24 só para descartar o que o if criou: não é execução nova.
            is_cleanup = line == CLOSING_BRACE or (stops and (stops[-1]["linha"], line) in ((25, 24), (line, line)))
            if not is_cleanup:
                stops.append({"linha": line, "variaveis": visible_variables(frame, line)})
            if line >= LAST_LINE:
                stops[-1]["saida"] = output.read().strip()
                return stops
            gdb.execute("next")


recorded = record()
gdb.execute("kill")
with open("site/passos.js", "w", encoding="utf-8") as file:
    file.write(f"// Gravado por scripts/passos.py no GDB {gdb.VERSION}. Não edite à mão.\n")
    file.write("const PASSOS = [\n")
    file.writelines(f"  {json.dumps(stop, ensure_ascii=False)},\n" for stop in recorded)
    file.write("];\n")
