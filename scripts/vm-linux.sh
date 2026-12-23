#!/bin/bash
# VM Ubuntu arm64 no QEMU, para rodar o GDB a partir do Mac. É de quem mantém o tutorial, não do leitor.
set -uo pipefail

IMAGE=ubuntu-26.04-server-cloudimg-arm64.img
IMAGE_URL=https://cloud-images.ubuntu.com/releases/resolute/release-20261212
IMAGE_SHA256=7fd0f52ad740e2ab1b174b3019eded655ed9334a5815098eb0e8c0056b9ee950
PACKAGES="gdb git gcc libc6-dev rustup ca-certificates"
PORT=4100
BOOT_SECONDS=180
POWEROFF_SECONDS=30

usage() {
    cat >&2 <<'USO'
Uso:
  ./scripts/vm-linux.sh sobe          inicia a VM e instala o que falta nela
  ./scripts/vm-linux.sh '<comando>'   roda o comando numa cópia da árvore dentro da VM
  ./scripts/vm-linux.sh para          desliga a VM

VM_ACCEL=tcg troca a virtualização (hvf) por emulação, mais lenta.
USO
    exit 2
}

die() {
    echo "$2" >&2
    exit "$1"
}

running_pid() {
    local pid
    pid=$(cat .vm/qemu.pid 2>/dev/null) || return 1
    case "$(ps -p "$pid" -o command= 2>/dev/null)" in
        *qemu-system-aarch64*.vm/disco.qcow2*) echo "$pid" ;;
        *) return 1 ;;
    esac
}

remote() {
    ssh -F /dev/null -p "$PORT" -i .vm/chave -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=5 \
        -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=.vm/known_hosts -o LogLevel=ERROR \
        ubuntu@127.0.0.1 "$@"
}

# O disco é o último a nascer: se algo falhar antes, o próximo sobe refaz tudo.
create_disk() {
    rm -rf .vm/chave .vm/chave.pub .vm/known_hosts .vm/semente
    mkdir .vm/semente &&
        ssh-keygen -q -t ed25519 -N '' -C debug-rust-vm -f .vm/chave &&
        printf 'instance-id: debug-rust\nlocal-hostname: debug-rust\n' >.vm/semente/meta-data &&
        printf '#cloud-config\nssh_authorized_keys:\n  - %s\n' "$(cat .vm/chave.pub)" >.vm/semente/user-data &&
        hdiutil makehybrid -quiet -ov -iso -joliet -default-volume-name cidata -o .vm/semente.iso .vm/semente &&
        qemu-img create -q -f qcow2 -b "$IMAGE" -F qcow2 .vm/disco.qcow2 12G
}

launch_qemu() {
    # Com a porta ocupada por outra VM, a tentativa anterior pode ter guardado a chave do servidor errado.
    rm -f .vm/known_hosts
    nohup qemu-system-aarch64 -machine virt -accel "${VM_ACCEL:-hvf}" -cpu max -smp 2 -m 2048 \
        -bios edk2-aarch64-code.fd -display none -monitor none -serial file:.vm/serial.log \
        -drive if=virtio,format=qcow2,file=.vm/disco.qcow2 \
        -drive if=virtio,format=raw,readonly=on,file=.vm/semente.iso \
        -netdev "user,id=rede,hostfwd=tcp:127.0.0.1:$PORT-:22" -device virtio-net-pci,netdev=rede \
        -device virtio-rng-pci -pidfile .vm/qemu.pid </dev/null >.vm/qemu.log 2>&1 &
}

# O QEMU só repassa DNS ao primeiro servidor do Mac; se esse não responde, a VM fica sem nome nenhum.
prepare_guest() {
    local toolchain
    toolchain=$(sed -n 's/^channel = "\(.*\)"/\1/p' rust-toolchain.toml)
    remote "cloud-init status --wait
        sudo mkdir -p /etc/systemd/resolved.conf.d &&
            echo '[Resolve]
DNS=1.1.1.1' | sudo tee /etc/systemd/resolved.conf.d/reserva.conf && sudo systemctl restart systemd-resolved || exit 1
        sudo sysctl -w kernel.yama.ptrace_scope=0 || exit 1
        dpkg -s $PACKAGES >/dev/null 2>&1 || {
            sudo apt-get update && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y $PACKAGES
        } || exit 1
        rustup run $toolchain rustc --version || rustup toolchain install $toolchain --profile minimal" \
        </dev/null >.vm/preparo.log 2>&1
}

start_vm() {
    local pid deadline
    [ -f ".vm/$IMAGE" ] || die 2 "imagem ausente. São 886 MB, do site do Ubuntu:
  mkdir -p .vm && curl -fL -o .vm/$IMAGE $IMAGE_URL/$IMAGE"
    command -v qemu-system-aarch64 >/dev/null || die 2 "qemu-system-aarch64 não encontrado"

    if ! pid=$(running_pid); then
        echo "$IMAGE_SHA256  .vm/$IMAGE" | shasum -a 256 -c - >/dev/null 2>&1 ||
            die 1 "sha256 não confere: apague .vm/$IMAGE e baixe de novo"
        [ -f .vm/disco.qcow2 ] || create_disk || die 1 "não consegui criar o disco da VM"
        launch_qemu
        pid=$!
    fi

    deadline=$((SECONDS + BOOT_SECONDS))
    until remote true </dev/null 2>/dev/null; do
        if ! kill -0 "$pid" 2>/dev/null; then
            cat .vm/qemu.log >&2
            die 1 "o QEMU parou"
        fi
        [ "$SECONDS" -lt "$deadline" ] ||
            die 1 "a VM não respondeu por SSH em $BOOT_SECONDS s. Veja .vm/serial.log; para desligar, use para"
        sleep 1
    done
    if ! prepare_guest; then
        cat .vm/preparo.log >&2
        die 1 "o preparo da VM falhou"
    fi
    echo "VM no ar em 127.0.0.1:$PORT"
}

stop_vm() {
    local pid deadline
    if ! pid=$(running_pid); then
        echo "a VM já está parada"
        return 0
    fi
    remote 'sudo poweroff' </dev/null >/dev/null 2>&1
    deadline=$((SECONDS + POWEROFF_SECONDS))
    while kill -0 "$pid" 2>/dev/null; do
        if [ "$SECONDS" -ge "$deadline" ]; then
            kill -TERM "$pid"
            deadline=$((SECONDS + POWEROFF_SECONDS))
        fi
        sleep 0.5
    done
    echo "VM parada"
}

# A pasta fica no home porque o /tmp do Ubuntu mora na memória, e o target/ não cabe com folga em 2 GB.
run_in_vm() {
    running_pid >/dev/null || die 2 "a VM não está no ar. Rode ./scripts/vm-linux.sh sobe"
    COPYFILE_DISABLE=1 tar --no-xattrs --exclude '^./target' --exclude '^./.vm' -cf - . | remote "
        dir=\$(mktemp -d \"\$HOME/debug-rust-XXXXXX\") || exit 1
        trap 'rm -rf \"\$dir\"' EXIT
        mkdir \"\$dir/arvore\" \"\$dir/tmp\" && tar -xf - -C \"\$dir/arvore\" && cd \"\$dir/arvore\" || exit 1
        export TMPDIR=\"\$dir/tmp\"
        bash -c $(printf '%q' "$1")"
}

main() {
    cd "$(dirname "$0")/.." >/dev/null || exit 2
    [ $# -eq 1 ] || usage
    case "$1" in
        '' | -*) usage ;;
        sobe) start_vm ;;
        para) stop_vm ;;
        *) run_in_vm "$1" ;;
    esac
}

main "$@"
