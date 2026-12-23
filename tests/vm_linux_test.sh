#!/bin/bash
# Testa o vm-linux.sh numa cópia, sem baixar imagem: o QEMU é o real, com um disco vazio, na porta 4599.
# O ssh é falso e roda o comando aqui mesmo. Boot do Ubuntu, preparo da VM e GDB não são testados.
set -uo pipefail

[ "$(uname -s)" = Darwin ] || { echo "NÃO EXECUTADO: a VM sobe a partir do macOS"; exit 3; }

root=$(cd "$(dirname "$0")/.." && pwd -P)
temp=$(mktemp -d "${TMPDIR:-/tmp}/stepinto-XXXXXX")
repo="$temp/com espaco/copia"
script=$repo/scripts/vm-linux.sh
failures=0

cleanup() {
    [ ! -f "$repo/.vm/qemu.pid" ] || kill -KILL "$(cat "$repo/.vm/qemu.pid")" 2>/dev/null
    rm -rf "$temp"
}
trap cleanup EXIT

mkdir -p "$temp/com espaco" "$temp/bin" "$temp/casa"
git clone -q "$root" "$repo"
mkdir -p "$repo/scripts" "$repo/target" "$repo/site/target"
cp "$root/scripts/vm-linux.sh" "$script"
sed -i '' -e 's/^PORT=.*/PORT=4599/' -e 's/^BOOT_SECONDS=.*/BOOT_SECONDS=5/' -e 's/^POWEROFF_SECONDS=.*/POWEROFF_SECONDS=1/' "$script"
touch "$repo/target/pesado" "$repo/site/target/fica"

export FAKE_DIR=$temp
cat >"$temp/bin/ssh" <<'EOS'
#!/bin/bash
[ ! -f "$FAKE_DIR/sem-ssh" ] || exit 255
while [ "$1" != ubuntu@127.0.0.1 ]; do shift; done
shift
export HOME=$FAKE_DIR/casa PATH=$FAKE_DIR/remoto:$PATH
exec bash -c "$*"
EOS
mkdir "$temp/remoto"
for command in sudo cloud-init dpkg rustup; do
    printf '#!/bin/bash\necho "%s $*" >>"$FAKE_DIR/preparo"\n' "$command" >"$temp/remoto/$command"
done
chmod +x "$temp/bin/ssh" "$temp/remoto/"*
export PATH="$temp/bin:$PATH"

# Uso: expect NOME CÓDIGO TRECHO comando...
expect() {
    local name=$1 code=$2 text=$3 output actual
    shift 3
    output=$("$@" 2>&1)
    actual=$?
    if [ "$actual" -eq "$code" ] && [[ "$output" == *"$text"* ]]; then
        echo "ok     $name"
        return
    fi
    echo "FALHOU $name: saiu $actual (previsto $code), esperava '$text'"
    echo "$output"
    failures=$((failures + 1))
}

expect "sem argumento" 2 "Uso:" "$script"
expect "sem imagem" 2 "imagem ausente" "$script" sobe
expect "sem imagem não cria nada" 1 "" test -e "$repo/.vm"
expect "comando com a VM parada" 2 "a VM não está no ar" "$script" true

image=$repo/.vm/$(sed -n 's/^IMAGE=//p' "$script")
mkdir "$repo/.vm"
qemu-img create -q -f qcow2 "$image" 1G
expect "imagem com sha256 errado" 1 "sha256 não confere" "$script" sobe
expect "sha256 errado não cria disco" 1 "" test -e "$repo/.vm/disco.qcow2"

hash=$(shasum -a 256 "$image" | cut -d' ' -f1)
sed -i '' "s/^IMAGE_SHA256=.*/IMAGE_SHA256=$hash/" "$script"

touch "$temp/sem-ssh"
nc -l 127.0.0.1 4599 >/dev/null 2>&1 &
busy_pid=$!
sleep 1
expect "porta ocupada" 1 "o QEMU parou" "$script" sobe
kill "$busy_pid" 2>/dev/null
wait "$busy_pid" 2>/dev/null

expect "convidado que não responde" 1 "não respondeu por SSH" "$script" sobe
rm "$temp/sem-ssh"
pid=$(cat "$repo/.vm/qemu.pid")
expect "o firmware executou" 0 "" grep -qa UEFI "$repo/.vm/serial.log"
expect "sobe com a VM no ar aproveita a mesma" 0 "VM no ar" "$script" sobe
expect "o pid não mudou" 0 "$pid" cat "$repo/.vm/qemu.pid"
expect "toolchain do projeto foi pedido" 0 "rustup run $(sed -n 's/^channel = "\(.*\)"/\1/p' "$repo/rust-toolchain.toml")" cat "$temp/preparo"
expect "escuta só em 127.0.0.1" 0 "$pid 127.0.0.1:4599" bash -c \
    'lsof -nP -iTCP:4599 -sTCP:LISTEN | awk "NR > 1 { print \$2, \$9 }" | tr "\n" ";" | grep -x "[0-9]* 127.0.0.1:4599;"'
expect "semente do cloud-init" 0 "user-data" tar -tf "$repo/.vm/semente.iso"

expect "código de saída do comando" 7 "" "$script" 'exit 7'
expect "aspas, acento e operadores" 0 "é 'um' 2" "$script" "echo \"é 'um'\" \$((1 + 1)) && true"
expect "leva o .git" 0 "$(git -C "$repo" rev-parse HEAD)" "$script" 'git rev-parse HEAD'
expect "não leva target nem .vm" 1 "" "$script" 'test -e target || test -e .vm'
expect "só o target da raiz fica de fora" 0 "" "$script" 'test -e site/target/fica'
expect "sem arquivo de metadado do macOS" 0 "" "$script" 'test -z "$(find . -name "._*")"'
expect "temporário no disco, fora da árvore" 0 "$temp/casa/" "$script" 'echo "$TMPDIR" && case "$TMPDIR" in "$PWD"*) exit 1 ;; esac'

"$script" 'touch marca && sleep 2 && test ! -e outra' &
first=$!
"$script" 'touch outra && sleep 2 && test ! -e marca'
second_code=$?
wait "$first"
expect "duas chamadas ao mesmo tempo não se enxergam" 0 "0 0" echo "$? $second_code"
expect "apaga a pasta no fim" 0 "" test -z "$(ls "$temp/casa")"

expect "para" 0 "VM parada" "$script" para
expect "o QEMU terminou" 1 "" kill -0 "$pid"
expect "para de novo" 0 "a VM já está parada" "$script" para
sleep 60 &
other_pid=$!
echo "$other_pid" >"$repo/.vm/qemu.pid"
expect "pid reaproveitado por outro programa" 0 "a VM já está parada" "$script" para
expect "não mata o que não é a VM" 0 "" kill -0 "$other_pid"
kill "$other_pid"
wait "$other_pid" 2>/dev/null
rm "$repo/.vm/qemu.pid"

[ "$failures" -eq 0 ] || { echo "$failures caso(s) falharam"; exit 1; }
echo "todos passaram"
