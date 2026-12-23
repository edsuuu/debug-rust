#!/bin/bash
# Bash 3.2, porque é o que vem no macOS: sem array associativo, mapfile nem timeout.
set -uo pipefail

WATCHDOG_SECONDS=60
PTRACE_SCOPE_FILE=/proc/sys/kernel/yama/ptrace_scope
debugger=
debugger_pid=
program_pid=
work_dir=
session_code=
skip_reason=

usage() {
    cat >&2 <<'EOF'
Uso:
  ./confere.sh ambiente            confere se dá para começar
  ./confere.sh NN                  confere se você consertou o exercício NN
  ./confere.sh NN resposta VALOR   confere a resposta da pergunta da lição NN
  ./confere.sh roteiro NN          roda a sessão de debugger da lição NN em lote
  ./confere.sh tudo [NN ...]       confere o último commit numa cópia temporária

Saída: 0 passou, 1 falhou, 2 uso errado ou ferramenta ausente, 3 sessão de debugger não executada.
EOF
    exit 2
}

die() {
    echo "$1" >&2
    exit 2
}

require() {
    command -v "$1" >/dev/null || die "$1 não encontrado. Rode ./confere.sh ambiente"
}

cleanup() {
    [ -z "$debugger_pid" ] || kill -KILL "$debugger_pid" 2>/dev/null
    [ -z "$program_pid" ] || kill -KILL "$program_pid" 2>/dev/null
    [ -z "$work_dir" ] || rm -rf "$work_dir"
}

create_work_dir() {
    trap cleanup EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM
    work_dir=$(mktemp -d "${TMPDIR:-/tmp}/debug-rust-XXXXXX") || die "não consegui criar a pasta temporária"
    work_dir=$(cd "$work_dir" && pwd -P)
}

exercise_name() {
    local file
    for file in src/bin/ex"$1"_*.rs; do
        [ -f "$file" ] || return 1
        basename "$file" .rs
        return 0
    done
}

developer_mode_is_on() {
    case "$(DevToolsSecurity -status 2>&1)" in
        *enabled*) return 0 ;;
    esac
    return 1
}

check_tool() {
    local version
    if command -v "$1" >/dev/null && version=$("$1" --version); then
        echo "OK     $1: ${version%%$'\n'*}"
        return 0
    fi
    echo "FALTA  $1: $2"
    return 1
}

# Só avisa: com root ou CAP_SYS_PTRACE anexar funciona mesmo assim.
warn_ptrace_scope() {
    local scope
    scope=$(cat "$PTRACE_SCOPE_FILE" 2>/dev/null || echo 0)
    if [ "$scope" = 0 ]; then
        return 1
    fi
    cat <<EOF
AVISO  ptrace_scope: $scope. O Linux não deixa o GDB anexar a um programa já aberto (lições 04 e 05). Duas saídas:
         sem mexer no sistema: rust-gdb target/debug/PROGRAMA, depois run e Ctrl-C quando ele travar
         liberando até reiniciar: sudo sysctl -w kernel.yama.ptrace_scope=0
EOF
}

check_environment() {
    local failed=0
    check_tool rustc "instale o Rust por https://rustup.rs" || failed=1
    check_tool cargo "instale o Rust por https://rustup.rs" || failed=1

    if [ "$debugger" = lldb ]; then
        check_tool rust-lldb "xcode-select --install" || failed=1
        if developer_mode_is_on; then
            echo "OK     modo desenvolvedor: ligado"
        else
            echo "FALTA  modo desenvolvedor: sudo DevToolsSecurity -enable"
            failed=1
        fi
        return "$failed"
    fi

    check_tool gdb "instale o pacote gdb da sua distribuição" || failed=1
    check_tool rust-gdb "instale o Rust por https://rustup.rs" || failed=1
    warn_ptrace_scope || echo "OK     ptrace_scope: 0"
    return "$failed"
}

check_exercise() {
    local name
    require cargo
    name=$(exercise_name "$1") || die "não existe exercício $1"
    if cargo test --locked --bin "$name"; then
        echo "$1 corrigido"
        return 0
    fi
    echo "$1 ainda quebrado"
    return 1
}

check_answer() {
    local answer hash
    require shasum
    [ -f "roteiros/$1.resposta.sha256" ] || die "não existe pergunta para o exercício $1"
    answer=$(printf '%s' "$2" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')
    [ -n "$answer" ] || usage
    hash=$(printf '%s' "$answer" | shasum -a 256 | cut -d' ' -f1)
    if [ "$hash" = "$(cat "roteiros/$1.resposta.sha256")" ]; then
        echo "$1 resposta certa"
        return 0
    fi
    echo "$1 resposta errada"
    return 1
}

# Roda um roteiro em lote e deixa o código do debugger em session_code ("vigia" se passou do tempo).
run_session() {
    local script=$1 binary=$2 output=$3 deadline
    session_code=
    case "$(sed -n 's/^# modo: *//p' "$script")" in
        lanca) set -- "$binary" ;;
        anexa)
            [ "$debugger" = lldb ] || warn_ptrace_scope
            "$binary" >/dev/null 2>&1 &
            program_pid=$!
            sleep 1
            set -- -p "$program_pid"
            ;;
        *)
            echo "$script: falta a linha '# modo: lanca' ou '# modo: anexa'"
            return 1
            ;;
    esac

    if [ "$debugger" = lldb ]; then
        set -- rust-lldb --batch -s "$script" "$@"
    else
        set -- rust-gdb --batch -x "$script" "$@"
    fi
    "$@" >"$output" 2>&1 &
    debugger_pid=$!

    deadline=$((SECONDS + WATCHDOG_SECONDS))
    while kill -0 "$debugger_pid" 2>/dev/null; do
        if [ "$SECONDS" -ge "$deadline" ]; then
            session_code=vigia
            kill -TERM "$debugger_pid" 2>/dev/null
            sleep 1
            kill -KILL "$debugger_pid" 2>/dev/null
            break
        fi
        sleep 0.2
    done
    wait "$debugger_pid" 2>/dev/null
    session_code=${session_code:-$?}
    debugger_pid=

    if [ -n "$program_pid" ]; then
        kill -KILL "$program_pid" 2>/dev/null
        wait "$program_pid" 2>/dev/null
        program_pid=
    fi
    return 0
}

# O eco dos comandos e as linhas de breakpoint saem antes da busca: elas aparecem mesmo se o programa nunca parar.
check_output() {
    local output=$1 expected=$2 visible=$1.visivel line found=0 failed=0
    grep -vE '^\((lldb|gdb)\) |^Breakpoint [0-9]+(: | at )|^ *[0-9]+: (file|name|regex) = |^ *[0-9]+\.[0-9]+: where = ' "$output" >"$visible"
    while IFS= read -r line || [ -n "$line" ]; do
        case "$line" in
            '') ;;
            '!'*)
                if grep -qF -- "${line#!}" "$visible"; then
                    echo "apareceu e não podia: ${line#!}"
                    failed=1
                fi
                ;;
            *)
                found=1
                if ! grep -qF -- "$line" "$visible"; then
                    echo "não apareceu: $line"
                    failed=1
                fi
                ;;
        esac
    done <"$expected"
    if [ "$found" -eq 0 ]; then
        echo "$expected não exige nenhuma linha"
        failed=1
    fi
    return "$failed"
}

run_scripts() {
    local number=$1 name script output expected_code failed=0
    skip_reason=
    name=$(exercise_name "$number") || die "não existe exercício $number"
    set -- roteiros/"$number"*."$debugger"
    if [ ! -f "$1" ]; then
        echo "$number roteiro: FALHOU (não existe roteiros/$number*.$debugger)"
        return 1
    fi
    if [ "$debugger" = lldb ] && ! developer_mode_is_on; then
        skip_reason="modo desenvolvedor desligado"
        echo "$number roteiro: NÃO EXECUTADO ($skip_reason)"
        return 3
    fi
    require cargo
    require "rust-$debugger"
    if ! cargo build --locked --quiet --bin "$name"; then
        echo "$number roteiro: FALHOU (não compila)"
        return 1
    fi

    for script in "$@"; do
        output=$work_dir/$(basename "$script").saida
        if ! run_session "$script" "target/debug/$name" "$output"; then
            failed=1
            continue
        fi
        expected_code=$(sed -n 's/^# sai: *//p' "$script")
        expected_code=${expected_code:-0}
        if [ ! -f "$script.esperado" ]; then
            skip_reason="sem .esperado"
            echo "--- $script: o debugger saiu com $session_code (previsto $expected_code)"
            cat "$output"
            echo "--- fim de $script"
            continue
        fi
        if [ "$session_code" != "$expected_code" ]; then
            echo "$script: o debugger saiu com $session_code, previsto $expected_code"
            cat "$output"
            failed=1
            continue
        fi
        if ! check_output "$output" "$script.esperado"; then
            echo "--- saída de $script"
            cat "$output"
            failed=1
        fi
    done

    if [ "$failed" -ne 0 ]; then
        echo "$number roteiro: FALHOU"
        return 1
    fi
    if [ -n "$skip_reason" ]; then
        echo "$number roteiro: NÃO EXECUTADO ($skip_reason)"
        return 3
    fi
    echo "$number roteiro: passou"
}

# O LLDB não reclama de breakpoint em linha sem instrução: muda de linha ou fica pendente, e sai com 0.
check_breakpoints() {
    local number=$1 name=$2 targets target output failed=0
    targets=$(sed -nE \
        -e 's/^b ([^ ]+\.rs:[0-9]+)$/\1/p' \
        -e 's/^breakpoint set (.* )?(-f|--file) ([^ ]+) (.* )?(-l|--line) ([0-9]+)( .*)?$/\3:\6/p' \
        roteiros/"$number"*.lldb | sort -u)
    [ -n "$targets" ] || return 0
    cargo build --locked --bin "$name" || return 1
    set --
    for target in $targets; do
        set -- "$@" -o "b $target"
    done
    output=$(rust-lldb --batch "$@" -o "breakpoint list" "target/debug/$name" 2>&1)
    for target in $targets; do
        case "$output" in
            *" at $target:"*) ;;
            *)
                echo "o breakpoint $target não cai nessa linha"
                failed=1
                ;;
        esac
    done
    [ "$failed" -eq 0 ] || echo "$output"
    return "$failed"
}

check_lesson() {
    local number=$1 lesson kind command script label pending warned failed=0
    set -- licoes/"$number"-*.md
    lesson=$1
    if [ ! -f "$lesson" ]; then
        echo "não existe licoes/$number-*.md"
        return 1
    fi
    for kind in lldb gdb; do
        while IFS= read -r command; do
            if ! grep -qxF -- "$command" roteiros/"$number"*."$kind" 2>/dev/null; then
                echo "$lesson: '$command' não está em roteiros/$number*.$kind"
                failed=1
            fi
        done < <(sed -n "s/^($kind) //p" "$lesson")

        pending=0
        for script in roteiros/"$number"*."$kind"; do
            if [ -f "$script" ] && [ ! -f "$script.esperado" ]; then
                pending=1
            fi
        done
        label="Bloco $(echo "$kind" | tr '[:lower:]' '[:upper:]') não executado"
        warned=0
        ! grep -qF "$label" "$lesson" || warned=1
        if [ "$pending" -ne "$warned" ]; then
            echo "$lesson: o aviso '$label' não bate com os .esperado de roteiros/$number*.$kind"
            failed=1
        fi
    done
    return "$failed"
}

fails_before_the_fix() {
    if cargo test --locked --bin "$1"; then
        echo "o teste passa sem o conserto"
        return 1
    fi
}

step() {
    local number=$1 label=$2 log=$work_dir/passo.log
    shift 2
    "$@" >"$log" 2>&1 && return 0
    cat "$log"
    echo "$number FALHOU: $label"
    return 1
}

verify_exercise() {
    local number=$1 name live
    name=$(exercise_name "$number")
    step "$number" "compilar" cargo test --locked --no-run --bin "$name" || return 1
    step "$number" "o exercício tem que falhar antes do conserto" fails_before_the_fix "$name" || return 1
    step "$number" "lição e roteiros" check_lesson "$number" || return 1
    if [ "$debugger" = lldb ]; then
        step "$number" "breakpoints do roteiro" check_breakpoints "$number" "$name" || return 1
    fi

    run_scripts "$number"
    live=$?
    if [ "$live" -eq 1 ]; then
        echo "$number FALHOU: roteiro"
        return 1
    fi

    step "$number" "aplicar solucoes/$number.patch" git apply "solucoes/$number.patch" || return 1
    step "$number" "teste depois do conserto" cargo test --locked --bin "$name" || return 1
    if [ "$live" -eq 3 ]; then
        echo "$number parcial: roteiro NÃO EXECUTADO ($skip_reason)"
        return 3
    fi
    echo "$number ok"
}

verify_all() {
    local number file code worst=0
    require git
    require cargo
    require "rust-$debugger"
    git rev-parse -q --verify HEAD >/dev/null 2>&1 || die "tudo confere um commit: rode num clone com pelo menos um commit"
    if [ -n "$(git --no-optional-locks status --porcelain)" ]; then
        echo "aviso: há mudança sem commit; ela não entra nesta conferência" >&2
    fi

    mkdir "$work_dir/copia"
    git archive HEAD | tar -x -C "$work_dir/copia" || die "não consegui copiar o commit HEAD"
    cd "$work_dir/copia" || die "não consegui entrar na cópia"
    export CARGO_TARGET_DIR=$PWD/target
    export GIT_CEILING_DIRECTORIES=$work_dir

    if [ $# -eq 0 ]; then
        for file in src/bin/ex??_*.rs; do
            number=${file#src/bin/ex}
            set -- "$@" "${number%%_*}"
        done
    fi
    for number in "$@"; do
        exercise_name "$number" >/dev/null || die "não existe exercício $number no commit HEAD"
    done
    for number in "$@"; do
        echo "conferindo $number numa cópia do HEAD" >&2
        verify_exercise "$number"
        code=$?
        if [ "$code" -eq 1 ] || [ "$worst" -eq 0 ]; then
            worst=$code
        fi
    done
    return "$worst"
}

check_numbers() {
    local number
    for number in "$@"; do
        case "$number" in
            [0-9][0-9]) ;;
            *) usage ;;
        esac
    done
}

main() {
    cd "$(dirname "$0")" >/dev/null || exit 2
    export CARGO_TARGET_DIR=$PWD/target
    case "$(uname -s)" in
        Darwin) debugger=lldb ;;
        Linux) debugger=gdb ;;
        *) die "só macOS e Linux" ;;
    esac

    case "${1:-}" in
        ambiente)
            [ $# -eq 1 ] || usage
            check_environment
            ;;
        roteiro)
            [ $# -eq 2 ] || usage
            check_numbers "$2"
            create_work_dir
            run_scripts "$2"
            ;;
        tudo)
            shift
            check_numbers "$@"
            create_work_dir
            verify_all "$@"
            ;;
        [0-9][0-9])
            if [ $# -eq 1 ]; then
                check_exercise "$1"
            elif [ $# -eq 3 ] && [ "$2" = resposta ]; then
                check_answer "$1" "$3"
            else
                usage
            fi
            ;;
        *) usage ;;
    esac
    exit $?
}

main "$@"
