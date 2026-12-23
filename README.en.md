# stepinto

A hands-on tutorial for finding bugs in Rust with a debugger instead of sprinkling `println!`. You get programs that are broken on purpose: stop them, inspect the values, find the cause, fix it and check.

It targets LLDB on macOS, GDB on Linux and VS Code. **The lessons are written in Brazilian Portuguese.**

> The sessions of lessons 01 to 05 were run on macOS (`lldb-2100.0.17.203`, macOS 26 ARM64, GitHub Actions) and on Linux (GDB 17.1, Ubuntu 26.04 ARM64 in a VM; GDB 15.1, x86_64, in CI) and show real output. The VS Code lesson has not been run yet.

```
git clone https://github.com/edsuuu/stepinto
cd stepinto
./confere.sh ambiente   # check your setup
./confere.sh 01         # check your fix for exercise 01
```

Then open [lesson 01](licoes/01-valor-errado.md). See [CONTRIBUTING.md](CONTRIBUTING.md) (Portuguese; issues and pull requests in English are welcome). MIT licensed.
