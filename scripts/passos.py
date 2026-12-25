"""Grava em site/steps.js cada parada do GDB no exercício 01, para o depurador da página.

No Linux:
  cargo build --locked --bin ex01_orders
  rust-gdb --batch -x scripts/passos.py target/debug/ex01_orders
No Mac, pela VM:
  ./scripts/vm-linux.sh 'cargo build --locked --bin ex01_orders &&
      rust-gdb --batch -x scripts/passos.py target/debug/ex01_orders >&2 && cat site/steps.js' >steps.js
"""
import json
import tempfile

import gdb

CALL_LINE = 23
LAST_LINE = 35
CLOSING_BRACE = 29
VARIABLES = {
    "parse_line": ("line", "fields", "amount", "customer"),
    "group_by_customer": ("line", "parsed", "amount", "customer", "totals"),
    "main": ("totals", "ana"),
}


def call_stack(frame):
    stack = []
    while frame:
        name = frame.name().removeprefix("ex01_orders::")
        stack.append({"function": name, "line": frame.find_sal().line})
        if name == "main":
            return stack
        frame = frame.older()


def visible_variables(frame, function, line):
    # O GDB mostra lixo em variável que ainda não recebeu valor; só entra a declarada numa linha anterior.
    # O argumento é a exceção: já chega com valor, mas só depois do prólogo, onde o step para.
    variables = {}
    block = frame.block()
    while block:
        for symbol in block:
            if symbol.name in VARIABLES[function] and (symbol.line < line or symbol.is_argument):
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
            stack = call_stack(frame)
            line = stack[0]["line"]
            previous = stops[-1]["stack"][0]["line"] if stops else None
            # Não é execução nova: a chave que fecha a função, a volta à 23 no meio da linha e a volta
            # à 24 depois da 25, só para descartar o que o if criou.
            is_cleanup = line in (CLOSING_BRACE, previous) or (previous, line) in ((18, CALL_LINE), (25, 24))
            if not is_cleanup:
                variables = visible_variables(frame, stack[0]["function"], line)
                stops.append({"stack": stack, "variables": variables})
            if line >= LAST_LINE:
                stops[-1]["output"] = output.read().strip()
                return stops
            gdb.execute("step" if line == CALL_LINE and not is_cleanup else "next")


recorded = record()
gdb.execute("kill")
with open("site/steps.js", "w", encoding="utf-8") as file:
    file.write(f"// Gravado por scripts/passos.py no GDB {gdb.VERSION}. Não edite à mão.\n")
    file.write("const STEPS = [\n")
    file.writelines(f"  {json.dumps(stop, ensure_ascii=False)},\n" for stop in recorded)
    file.write("];\n")
