#!/bin/bash
# Testa o confere.sh em cópias do repositório, com git e cargo de verdade. DevToolsSecurity, uname, rust-lldb e rust-gdb
# são falsos, então nenhum desses casos abre sessão de debugger. Os casos com o debugger de verdade só rodam onde ele
# funciona; onde não roda, contam como "não executado".
# A cópia sai sem o tokio e sem o exercício 05: compilar o tokio a cada `tudo` levava o teste a minutos.
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd -P)
temp=$(mktemp -d "${TMPDIR:-/tmp}/stepinto-XXXXXX")
temp=$(cd "$temp" && pwd -P)
spaced="$temp/com espaco"
base="$spaced/base"
fake=$temp/falso
host=$(uname -s)
real_path=$PATH
copies=0
failures=0
skipped=0
last_output=
repo=
script=
tudo_pid=

cleanup() {
    [ -z "$tudo_pid" ] || kill -KILL -- "-$tudo_pid" 2>/dev/null
    rm -rf "$temp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

pass() {
    echo "ok     $1"
}

fail() {
    echo "FALHOU $1"
    failures=$((failures + 1))
}

skip() {
    echo "pulado $1: NÃO EXECUTADO ($2)"
    skipped=$((skipped + 1))
}

# Uso: check NOME comando...
check() {
    local name=$1
    shift
    if "$@"; then
        pass "$name"
        return
    fi
    fail "$name"
}

# Uso: expect NOME CÓDIGO TRECHO comando...
expect() {
    local name=$1 code=$2 text=$3 actual
    shift 3
    last_output=$("$@" 2>&1)
    actual=$?
    if [ "$actual" -eq "$code" ] && [[ "$last_output" == *"$text"* ]]; then
        pass "$name"
        return
    fi
    fail "$name: saiu $actual (previsto $code), esperava '$text'"
    echo "$last_output"
}

# sed -i não é igual no macOS e no Linux.
edit() {
    sed "$1" "$2" >"$temp/edicao" && cat "$temp/edicao" >"$2"
}

commit() {
    git -C "$repo" add -A
    git -C "$repo" -c user.name=teste -c user.email=teste@example.invalid commit -qm teste
}

create_fakes() {
    mkdir -p "$fake/bin" "$fake/ligado"

    cat >"$fake/bin/DevToolsSecurity" <<'EOF'
#!/bin/bash
echo "Developer mode is currently $(cat "$FAKE_DIR/modo")."
EOF

    cat >"$fake/ligado/DevToolsSecurity" <<'EOF'
#!/bin/bash
echo "Developer mode is currently enabled."
EOF

    cat >"$fake/bin/uname" <<'EOF'
#!/bin/bash
[ "$*" = -s ] || exec "$REAL_UNAME" "$@"
cat "$FAKE_DIR/sistema"
EOF

    # Sem -s é a conferência estática, sem processo: vai para o LLDB real quando ele existe.
    cat >"$fake/bin/rust-lldb" <<'EOF'
#!/bin/bash
echo "$*" >>"$FAKE_DIR/chamadas"
if [ "${2:-}" = -s ]; then
    . "$FAKE_DIR/bin/sessao-falsa"
fi
[ -z "$REAL_LLDB" ] || exec "$REAL_LLDB" "$@"
for argument in "$@"; do
    case "$argument" in
        'b '*) echo "Breakpoint 1: where = falso at ${argument#b }:1, address = 0x1" ;;
    esac
done
EOF

    cat >"$fake/bin/rust-gdb" <<'EOF'
#!/bin/bash
[ "${2:-}" = -x ] || { echo "GNU gdb falso"; exit; }
echo "$*" >>"$FAKE_DIR/chamadas"
. "$FAKE_DIR/bin/sessao-falsa"
EOF
    cp "$fake/bin/rust-gdb" "$fake/bin/gdb"

    # $3 é o roteiro. Com "trava" o debugger falso fica parado, ignorando o Ctrl-C como o de verdade em segundo plano.
    cat >"$fake/bin/sessao-falsa" <<'EOF'
name=$(basename "$3")
previous=
for argument in "$@"; do
    [ "$previous" != -p ] || echo "$argument" >"$FAKE_DIR/programa.pid"
    previous=$argument
done
if [ -f "$FAKE_DIR/trava" ]; then
    echo $$ >"$FAKE_DIR/debugger.pid"
    exec sleep 30
fi
cat "$FAKE_DIR/$name.saida"
exit "$(cat "$FAKE_DIR/$name.codigo")"
EOF

    # Só o "git apply" com "pausa" é diferente: aplica de verdade, anota onde aplicou e espera o Ctrl-C.
    cat >"$fake/bin/git" <<'EOF'
#!/bin/bash
[ "${1:-}" = apply ] && [ -f "$FAKE_DIR/pausa" ] || exec "$REAL_GIT" "$@"
"$REAL_GIT" "$@" || exit
pwd -P >"$FAKE_DIR/aplicado"
sleep 30
EOF

    cat >"$fake/bin/sudo" <<'EOF'
#!/bin/bash
echo "$*" >>"$FAKE_DIR/sudo"
exit 1
EOF
    chmod +x "$fake/bin/"* "$fake/ligado/"*
}

reset_fakes() {
    echo enabled >"$fake/modo"
    echo Darwin >"$fake/sistema"
    echo 0 >"$fake/scope"
    rm -f "$fake/chamadas" "$fake/trava" "$fake/pausa" "$fake/aplicado" "$fake/debugger.pid" "$fake/programa.pid"
    rm -f "$fake"/*.saida "$fake"/*.codigo
    cat >"$fake/01.lldb.saida" <<'EOF'
(lldb) b ex01_orders.rs:23
Breakpoint 1: where = ex01_orders`ex01_orders::group_by_customer + 236 at ex01_orders.rs:23:22, address = 0x1
(lldb) breakpoint list
1: file = 'ex01_orders.rs', line = 23, exact_match = 0, locations = 1
  1.1: where = ex01_orders`ex01_orders::group_by_customer + 236 at ex01_orders.rs:23:22, address = 0x1
parou de verdade
EOF
    echo 0 >"$fake/01.lldb.codigo"
    echo "erro do p" >"$fake/01b.lldb.saida"
    echo 1 >"$fake/01b.lldb.codigo"
    cat >"$fake/01.gdb.saida" <<'EOF'
Breakpoint 1 at 0x1a2b4: file src/bin/ex01_orders.rs, line 23.

Breakpoint 1, ex01_orders::group_by_customer (csv=...) at src/bin/ex01_orders.rs:23
EOF
    echo 0 >"$fake/01.gdb.codigo"
    echo "erro do print" >"$fake/01b.gdb.saida"
    echo 1 >"$fake/01b.gdb.codigo"
}

# A base é o HEAD, com o confere.sh da árvore de trabalho, sem .esperado e com os avisos de bloco não executado.
create_base() {
    local kind
    mkdir -p "$spaced" || return 1
    git clone -q "$root" "$base" || return 1
    cp "$root/confere.sh" "$base/confere.sh"
    edit "s|^PTRACE_SCOPE_FILE=.*|PTRACE_SCOPE_FILE='$fake/scope'|" "$base/confere.sh"
    rm -f "$base"/roteiros/*.esperado "$base/src/bin/ex05_queue.rs"
    for kind in LLDB GDB; do
        grep -qF "Bloco $kind não executado" "$base"/licoes/01-*.md ||
            echo "> Bloco $kind não executado" >>"$(echo "$base"/licoes/01-*.md)"
    done
    edit '/^\[dependencies\]/,$d' "$base/Cargo.toml"
    (cd "$base" && cargo generate-lockfile --offline --quiet) || return 1
    repo=$base
    commit
}

new_copy() {
    copies=$((copies + 1))
    repo="$spaced/caso $copies"
    script=$repo/confere.sh
    git clone -q "$base" "$repo"
    reset_fakes
}

# .esperado das sessões falsas e a lição 01 sem o aviso: o estado de quem já rodou o LLDB.
commit_expected() {
    echo "parou de verdade" >"$repo/roteiros/01.lldb.esperado"
    echo "erro do p" >"$repo/roteiros/01b.lldb.esperado"
    edit 's/Bloco LLDB não executado/Sessão/' "$(echo "$repo"/licoes/01-*.md)"
    commit
}

# Tudo que a árvore tem, fora o .git, inclusive o que o Git ignora.
snapshot() {
    git -C "$repo" --no-optional-locks status --porcelain
    git -C "$repo" --no-optional-locks diff
    git -C "$repo" diff --cached
    git -C "$repo" stash list
    (cd "$repo" && find . -path ./.git -prune -o -type f -exec shasum {} + | sort -k 2)
}

make_tree_dirty() {
    echo "fn metade_de_outra_tarefa( {" >>"$repo/src/bin/ex01_orders.rs"
    echo "mudança sem commit" >>"$repo/README.md"
    echo "mudança preparada" >>"$repo/CONTRIBUTING.md"
    git -C "$repo" add CONTRIBUTING.md
    echo rascunho >"$repo/novo.txt"
}

no_process_was_debugged() {
    ! grep -qE -- '(^| )(-s|-p)( |$)|-o run' "$fake/chamadas" 2>/dev/null
}

no_leftover() {
    [ -z "$(find "$1" -name 'stepinto-*')" ]
}

is_dead() {
    [ -n "$1" ] && ! kill -0 "$1" 2>/dev/null
}

# Ctrl-C de terminal: o tudo vira líder de um grupo próprio, e o SIGINT vai para o grupo inteiro.
# Sem o "set -m" um processo em segundo plano ignora o SIGINT, e o teste não interromperia nada.
interrupt_when() {
    local marker=$1 log=$temp/interrompido.log deadline=$((SECONDS + 120)) code
    shift
    set -m
    "$@" >"$log" 2>&1 &
    tudo_pid=$!
    set +m
    while [ ! -s "$marker" ] && kill -0 "$tudo_pid" 2>/dev/null && [ "$SECONDS" -lt "$deadline" ]; do
        sleep 0.1
    done
    if [ ! -s "$marker" ]; then
        cat "$log"
        kill -KILL -- "-$tudo_pid" 2>/dev/null
        return 1
    fi
    kill -INT -- "-$tudo_pid"
    wait "$tudo_pid"
    code=$?
    tudo_pid=
    [ "$code" -eq 130 ] && return 0
    echo "saiu com $code, previsto 130"
    cat "$log"
    return 1
}

case_developer_mode_off() {
    new_copy
    commit_expected
    expect "controle: modo ligado, ambiente passa" 0 "OK     modo desenvolvedor: ligado" "$script" ambiente
    echo disabled >"$fake/modo"
    expect "modo desligado: ambiente dá o comando" 1 "sudo DevToolsSecurity -enable" "$script" ambiente
    expect "modo desligado: roteiro que lança" 3 "01 roteiro: NÃO EXECUTADO (modo desenvolvedor desligado)" "$script" roteiro 01
    expect "modo desligado: roteiro que anexa" 3 "04 roteiro: NÃO EXECUTADO (modo desenvolvedor desligado)" "$script" roteiro 04
    expect "modo desligado: tudo sai com 3" 3 "01 parcial: roteiro NÃO EXECUTADO (modo desenvolvedor desligado)" "$script" tudo 01
    check "modo desligado: tudo avisa do roteiro" grep -qx '01 roteiro: NÃO EXECUTADO (modo desenvolvedor desligado)' <<<"$last_output"
    check "modo desligado: tudo nunca diz '01 ok'" test "$(grep -cx '01 ok' <<<"$last_output")" -eq 0
    check "modo desligado: nenhum roteiro nem processo no LLDB" no_process_was_debugged
}

case_no_timeout_space_and_other_directory() {
    local tool farm="$temp/sem-timeout" path
    mkdir "$farm"
    for tool in /bin/* /usr/bin/*; do
        [ -e "$farm/${tool##*/}" ] || ln -s "$tool" "$farm/${tool##*/}"
    done
    rm -f "$farm/timeout"
    path="$fake/bin:$farm"
    # No Ubuntu o cargo mora em /usr/bin, ao lado do timeout, e já está na lista acima.
    [ -e "$farm/cargo" ] || path="$path:$(dirname "$(PATH=$real_path command -v cargo)")"

    new_copy
    commit_expected
    check "PATH de teste não tem timeout" test -z "$(PATH=$path command -v timeout)"
    mkdir "$spaced/tmp com espaco"
    cd "$spaced" || return
    expect "sem timeout, de outra pasta: roteiro" 0 "01 roteiro: passou" \
        env PATH="$path" TMPDIR="$spaced/tmp com espaco" "${repo##*/}/confere.sh" roteiro 01
    expect "sem timeout, de outra pasta: tudo" 0 "01 ok" \
        env PATH="$path" TMPDIR="$spaced/tmp com espaco" "${repo##*/}/confere.sh" tudo 01
    cd / || return
    expect "de outra pasta: resposta certa" 0 "01 resposta certa" env PATH="$path" "$script" 01 resposta 4
    expect "de outra pasta: exercício sem conserto sai com 1" 1 "01 ainda quebrado" env PATH="$path" "$script" 01
    git -C "$repo" apply solucoes/01.patch
    expect "de outra pasta: exercício consertado sai com 0" 0 "01 corrigido" env PATH="$path" "$script" 01
    edit 's/^WATCHDOG_SECONDS=60$/WATCHDOG_SECONDS=1/' "$script"
    touch "$fake/trava"
    expect "sem timeout: a vigia mata o debugger parado" 1 "saiu com vigia" env PATH="$path" "$script" roteiro 01
    cd "$root" || return
}

case_dirty_tree() {
    local before
    new_copy
    commit_expected
    make_tree_dirty
    before=$(snapshot)
    expect "árvore suja e arquivo quebrado: tudo confere o HEAD" 0 "01 ok" "$script" tudo 01
    check "árvore suja: o aviso de mudança sem commit sai" grep -qF "há mudança sem commit" <<<"$last_output"
    check "árvore suja: status, diff e arquivos iguais" test "$before" = "$(snapshot)"
}

case_interrupted_after_patch() {
    local before applied="" work="$temp/interrompe-patch"
    new_copy
    commit_expected
    make_tree_dirty
    mkdir "$work"
    touch "$fake/pausa"
    before=$(snapshot)
    check "Ctrl-C com o patch aplicado: tudo sai com 130" interrupt_when "$fake/aplicado" env TMPDIR="$work" "$script" tudo 01
    read -r applied <"$fake/aplicado"
    check "o patch foi aplicado na cópia temporária" test "${applied#"$work"/}" != "$applied"
    check "Ctrl-C: status, diff e arquivos iguais" test "$before" = "$(snapshot)"
    check "Ctrl-C: a pasta temporária sumiu" no_leftover "$work"
}

case_interrupted_during_session() {
    local debugger="" program="" work="$temp/interrompe-sessao"
    new_copy
    sed 's/lanca/anexa/' "$repo/roteiros/01.lldb" >"$repo/roteiros/01z.lldb"
    rm "$repo/roteiros/01.lldb" "$repo/roteiros/01b.lldb"
    edit 's/fn main() {/fn main() { std::thread::sleep(std::time::Duration::from_secs(30));/' "$repo/src/bin/ex01_orders.rs"
    mkdir "$work"
    touch "$fake/trava"
    check "Ctrl-C com o debugger rodando: sai com 130" interrupt_when "$fake/debugger.pid" env TMPDIR="$work" "$script" roteiro 01
    read -r debugger <"$fake/debugger.pid"
    read -r program <"$fake/programa.pid"
    check "Ctrl-C: o debugger não fica para trás" is_dead "$debugger"
    check "Ctrl-C: o programa anexado não fica para trás" is_dead "$program"
    check "Ctrl-C na sessão: a pasta temporária sumiu" no_leftover "$work"
}

case_expected_file_rules() {
    local program=""
    new_copy
    expect "sem .esperado: sai com 3" 3 "01 roteiro: NÃO EXECUTADO (sem .esperado)" "$script" roteiro 01
    check "sem .esperado: imprime a sessão" grep -qF "parou de verdade" <<<"$last_output"

    echo "erro do p" >"$repo/roteiros/01b.lldb.esperado"
    echo "parou de verdade" >"$repo/roteiros/01.lldb.esperado"
    expect "sessão passa" 0 "01 roteiro: passou" "$script" roteiro 01
    echo '!parou de' >>"$repo/roteiros/01.lldb.esperado"
    expect "linha ! presente sai com 1" 1 "apareceu e não podia: parou de" "$script" roteiro 01
    echo '!ausente' >"$repo/roteiros/01.lldb.esperado"
    expect ".esperado sem nenhuma exigência" 1 "não exige nenhuma linha" "$script" roteiro 01
    echo "ex01_orders.rs:23:" >"$repo/roteiros/01.lldb.esperado"
    expect "linha que só aparece no eco não conta" 1 "não apareceu: ex01_orders.rs:23:" "$script" roteiro 01
    echo "parou de verdade" >"$repo/roteiros/01.lldb.esperado"
    echo 0 >"$fake/01b.lldb.codigo"
    expect "código do debugger diferente do # sai:" 1 "saiu com 0, previsto 1" "$script" roteiro 01

    echo 1 >"$fake/01b.lldb.codigo"
    sed 's/lanca/anexa/' "$repo/roteiros/01.lldb" >"$repo/roteiros/01z.lldb"
    edit 's/fn main() {/fn main() { std::thread::sleep(std::time::Duration::from_secs(30));/' "$repo/src/bin/ex01_orders.rs"
    echo "parou de verdade" >"$fake/01z.lldb.saida"
    echo 0 >"$fake/01z.lldb.codigo"
    echo "parou de verdade" >"$repo/roteiros/01z.lldb.esperado"
    expect "modo anexa" 0 "01 roteiro: passou" "$script" roteiro 01
    read -r program <"$fake/programa.pid"
    check "modo anexa mata o programa que iniciou" is_dead "$program"
}

case_tudo_static_checks() {
    local lesson
    new_copy
    lesson=$(echo "$repo"/licoes/01-*.md)
    echo "erro do p" >"$repo/roteiros/01b.lldb.esperado"
    echo "parou de verdade" >"$repo/roteiros/01.lldb.esperado"
    commit
    expect "aviso que sobra: tudo sai com 1" 1 "o aviso 'Bloco LLDB não executado' não bate" "$script" tudo 01
    rm "$repo"/roteiros/*.esperado
    edit 's/Bloco LLDB não executado/Sessão/' "$lesson"
    commit
    expect "sem .esperado e sem aviso: tudo sai com 1" 1 "o aviso 'Bloco LLDB não executado' não bate" "$script" tudo 01

    new_copy
    echo "(lldb) watchpoint list" >>"$(echo "$repo"/licoes/01-*.md)"
    commit
    expect "comando da lição fora do roteiro" 1 "'watchpoint list' não está em" "$script" tudo 01

    if [ -z "$REAL_LLDB" ]; then
        skip "breakpoint em linha sem instrução" "sem LLDB"
        return
    fi
    new_copy
    edit 's/^b ex01_orders.rs:33$/b ex01_orders.rs:19/' "$repo/roteiros/01b.lldb"
    commit
    expect "breakpoint em linha sem instrução" 1 "ex01_orders.rs:19 não cai nessa linha" "$script" tudo 01
}

case_linux_and_ptrace_scope() {
    new_copy
    echo Linux >"$fake/sistema"
    echo "Breakpoint 1, " >"$repo/roteiros/01.gdb.esperado"
    echo "erro do print" >"$repo/roteiros/01b.gdb.esperado"
    expect "Linux: ambiente" 0 "OK     ptrace_scope: 0" "$script" ambiente
    expect "Linux: sessão passa" 0 "01 roteiro: passou" "$script" roteiro 01
    echo "src/bin/ex01_orders.rs, line 23." >"$repo/roteiros/01.gdb.esperado"
    expect "Linux: criação de breakpoint não conta" 1 "não apareceu: src/bin/ex01_orders.rs, line 23." "$script" roteiro 01
    echo "Breakpoint 1, " >"$repo/roteiros/01.gdb.esperado"

    echo 1 >"$fake/scope"
    expect "ptrace_scope=1: ambiente avisa sem falhar" 0 "AVISO  ptrace_scope: 1" "$script" ambiente
    check "ptrace_scope=1: saída sem mexer no sistema" grep -qF "rust-gdb target/debug/PROGRAMA" <<<"$last_output"
    check "ptrace_scope=1: saída liberando até reiniciar" grep -qF "sudo sysctl -w kernel.yama.ptrace_scope=0" <<<"$last_output"
    expect "ptrace_scope=1 não atrapalha quem lança" 0 "01 roteiro: passou" "$script" roteiro 01
    sed 's/lanca/anexa/' "$repo/roteiros/01.gdb" >"$repo/roteiros/01z.gdb"
    echo "ptrace: Operation not permitted." >"$fake/01z.gdb.saida"
    echo 1 >"$fake/01z.gdb.codigo"
    echo "parou de verdade" >"$repo/roteiros/01z.gdb.esperado"
    expect "ptrace_scope=1: anexar falha" 1 "01 roteiro: FALHOU" "$script" roteiro 01
    check "ptrace_scope=1 ao anexar: saída sem mexer no sistema" grep -qF "rust-gdb target/debug/PROGRAMA" <<<"$last_output"
    check "ptrace_scope=1 ao anexar: saída liberando até reiniciar" grep -qF "sudo sysctl -w kernel.yama.ptrace_scope=0" <<<"$last_output"
}

case_answers() {
    local number
    new_copy
    for number in 01 02 03 04 05; do
        expect "$number: resposta errada sai com 1" 1 "$number resposta errada" "$script" "$number" resposta errada
    done
    # Prende a proibição de 317 e 316 à resposta de verdade: se ela mudar, este caso quebra.
    expect "02: a resposta ainda é 317" 0 "02 resposta certa" "$script" 02 resposta 317
}

case_lesson_commands_are_in_scripts() {
    local number kind command count missing=""
    for number in 01 02 03 04 05; do
        for kind in lldb gdb; do
            count=0
            while IFS= read -r command; do
                count=$((count + 1))
                grep -qxF -- "$command" "$root"/roteiros/"$number"*."$kind" || missing="$missing
$number ($kind) $command"
            done < <(sed -n "s/^($kind) //p" "$root"/licoes/"$number"-*.md)
            [ "$count" -gt 0 ] || missing="$missing
$number: nenhum comando ($kind) na lição"
        done
    done
    check "todo comando das lições 01 a 05 está num roteiro$missing" test -z "$missing"
}

# Comando é o que o leitor digita ou o roteiro executa: bloco de código, linha de prompt e linha de roteiro.
lesson_02_commands() {
    awk '/^ *```/ { inside = !inside; next } inside || /^\((lldb|gdb)\) / || /^>/' "$root"/licoes/02-*.md
    grep -hv '^#' "$root"/roteiros/02*.lldb "$root"/roteiros/02*.gdb
}

case_lesson_02_hides_the_answer() {
    local commands
    commands=$(lesson_02_commands)
    check "a busca pelos comandos da 02 acha os comandos" grep -qF "movement.id == 251" <<<"$commands"
    check "nenhum comando da 02 contém 317 nem 316" test -z "$(grep -wE '317|316' <<<"$commands")"
    check "o código da 02 não entrega a resposta" test -z "$(grep -wE '317|316' "$root/src/bin/ex02_stock.rs")"
}

# Só atributo de tag de verdade: o design system mostra trechos com &lt;img que não são referência.
local_references() {
    tr '\n' ' ' <"$1" | grep -oE '<[a-zA-Z][^<>]*>' | grep -oE ' (src|href|poster)="[^"]*"' | cut -d'"' -f2 |
        grep -vE '^(#|https?:|data:|mailto:|$)' | sed 's/[#?].*//'
}

case_site_references() {
    local page reference count=0 missing=""
    for page in "$root"/site/*.html; do
        while IFS= read -r reference; do
            count=$((count + 1))
            [ -f "$root/site/$reference" ] || missing="$missing
${page##*/}: $reference"
        done < <(local_references "$page")
    done
    check "a busca acha as referências do site" test "$count" -gt 0
    check "todo src, href e poster local do site existe$missing" test -z "$missing"
}

# O depurador da página mostra o código à mão e os valores gravados: os dois têm que ser do ex01 de hoje.
case_site_debugger_matches_the_source() {
    local page source stops
    page=$(sed -nE 's/^<li class="line[^>]* data-line="([0-9]+)".*<code>(.*)<\/code>.*$/\1 \2/p' "$root/site/index.html" |
        sed -E 's/<[^>]*>//g; s/&lt;/</g; s/&gt;/>/g; s/&amp;/\&/g' | sort -n)
    source=$(awk 'NR >= 10 && NR <= 18 || NR >= 20 && NR <= 29 || NR >= 31 && NR <= 35 { line = NR; sub(/^ +/, ""); print line " " $0 }' "$root/src/bin/ex01_orders.rs")
    check "o código do depurador é o do ex01" test "$page" = "$source"
    stops=$(grep -c '"variables"' "$root/site/steps.js")
    check "a página anuncia os $stops passos gravados" grep -qF "Passo 1 de $stops." "$root/site/index.html"
    check "a gravação termina na saída do programa" grep -qF '"output": "Total da Ana: 30"' "$root/site/steps.js"
}

case_no_personal_path() {
    local found
    found=$(git -C "$root" grep -nIE '/(Users|home)/[a-z]' -- . ':!roteiros' | grep -v '/home/ubuntu')
    check "nenhum arquivo cita pasta pessoal$found" test -z "$found"
}

# Breakpoint criado e listado sem "run": o arquivo e a linha saem na tela, mas o programa nunca parou.
# Não inicia processo, então não precisa do modo desenvolvedor nem abre pedido de senha.
case_real_debugger_without_process() {
    local kind=lldb path="$fake/ligado:$real_path"
    [ "$host" = Darwin ] || kind=gdb
    if ! PATH=$real_path rust-$kind --version >/dev/null 2>&1; then
        skip "saída real sem processo não passa por parada" "sem $kind"
        return
    fi
    new_copy
    rm "$repo"/roteiros/01*."$kind"
    if [ "$kind" = lldb ]; then
        printf '# modo: lanca\nb ex01_orders.rs:23\nbreakpoint list\n' >"$repo/roteiros/01.lldb"
    else
        printf '# modo: lanca\nbreak ex01_orders.rs:23\n' >"$repo/roteiros/01.gdb"
        path=$real_path
    fi
    echo "ex01_orders.rs" >"$repo/roteiros/01.$kind.esperado"
    expect "$kind real sem processo: citar a linha não é parar nela" 1 "não apareceu: ex01_orders.rs" \
        env PATH="$path" "$script" roteiro 01
    check "$kind real sem processo: a saída bruta cita a linha" grep -qE 'ex01_orders\.rs(:23|, line 23)' <<<"$last_output"
}

# Sem o comentário no orders.csv, o "return Line::Comment" da linha 12 é compilado e nunca executa.
case_real_line_that_never_runs() {
    local kind=lldb reason=""
    [ "$host" = Darwin ] || kind=gdb
    if [ "$kind" = lldb ]; then
        [[ $(PATH=$real_path DevToolsSecurity -status 2>&1) == *enabled* ]] || reason="modo desenvolvedor desligado"
    elif ! PATH=$real_path command -v gdb >/dev/null; then
        reason="sem gdb"
    fi
    if [ -n "$reason" ]; then
        skip "breakpoint em linha que nunca executa, com o programa rodando" "$reason"
        return
    fi

    new_copy
    edit '/^#/d' "$repo/dados/orders.csv"
    rm "$repo"/roteiros/01*."$kind"
    if [ "$kind" = lldb ]; then
        printf '# modo: lanca\nb ex01_orders.rs:12\nrun\nbreakpoint list\n' >"$repo/roteiros/01.lldb"
    else
        printf '# modo: lanca\nbreak ex01_orders.rs:12\nrun\n' >"$repo/roteiros/01.gdb"
    fi
    echo "ex01_orders.rs:12" >"$repo/roteiros/01.$kind.esperado"
    expect "linha que nunca executa sai com 1" 1 "não apareceu: ex01_orders.rs:12" env PATH="$real_path" "$script" roteiro 01
    edit 's/ex01_orders.rs:12/ex01_orders.rs:11/' "$repo/roteiros/01.$kind"
    echo "ex01_orders.rs:11" >"$repo/roteiros/01.$kind.esperado"
    expect "controle: a linha que executa passa" 0 "01 roteiro: passou" env PATH="$real_path" "$script" roteiro 01
}

# Precisa do Linux com ptrace_scope=1. O teste não muda o sistema: quem roda é que liga.
case_real_ptrace_scope() {
    local scope
    scope=$(cat /proc/sys/kernel/yama/ptrace_scope 2>/dev/null)
    if [ "$host" != Linux ] || [ "$scope" != 1 ] || ! PATH=$real_path command -v gdb >/dev/null; then
        skip "ptrace_scope=1 de verdade no roteiro 04" "precisa de Linux com gdb e sudo sysctl -w kernel.yama.ptrace_scope=1"
        return
    fi
    git clone -q "$root" "$spaced/ptrace"
    echo "ex04_transfer.rs:8" >"$spaced/ptrace/roteiros/04.gdb.esperado"
    expect "ptrace_scope=1 real: anexar falha" 1 "04 roteiro: FALHOU" env PATH="$real_path" "$spaced/ptrace/confere.sh" roteiro 04
    check "ptrace_scope=1 real: dá as duas saídas" grep -qF "liberando até reiniciar" <<<"$last_output"
}

main() {
    local real_lldb
    [ "$host" = Darwin ] || [ "$host" = Linux ] || { echo "só macOS e Linux"; exit 2; }
    real_lldb=$(command -v rust-lldb)
    "$real_lldb" --version >/dev/null 2>&1 || real_lldb=
    REAL_LLDB=$real_lldb
    REAL_GIT=$(command -v git)
    REAL_UNAME=$(command -v uname)
    FAKE_DIR=$fake
    export FAKE_DIR REAL_LLDB REAL_GIT REAL_UNAME

    create_fakes
    create_base || { echo "não consegui preparar a cópia de teste"; exit 2; }
    export PATH="$fake/bin:$real_path"

    case_developer_mode_off
    case_no_timeout_space_and_other_directory
    case_dirty_tree
    case_interrupted_after_patch
    case_interrupted_during_session
    case_expected_file_rules
    case_tudo_static_checks
    case_linux_and_ptrace_scope
    case_answers
    case_lesson_commands_are_in_scripts
    case_lesson_02_hides_the_answer
    case_site_references
    case_site_debugger_matches_the_source
    case_no_personal_path
    case_real_debugger_without_process
    case_real_line_that_never_runs
    case_real_ptrace_scope
    check "o confere.sh nunca chamou sudo" test ! -e "$fake/sudo"

    [ "$failures" -eq 0 ] || { echo "$failures caso(s) falharam, $skipped não executado(s)"; exit 1; }
    echo "todos passaram, $skipped não executado(s)"
}

main "$@"
