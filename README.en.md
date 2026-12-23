# debug-rust

A hands-on tutorial for finding bugs in Rust with a debugger instead of sprinkling `println!`. You get programs that are broken on purpose: stop them, inspect the values, find the cause, fix it and check.

It targets LLDB on macOS, GDB on Linux and VS Code. **The lessons are written in Brazilian Portuguese.**

> The GDB sessions of lessons 01 to 05 were run on Linux (GDB 17.1, Ubuntu 26.04 ARM64 in a VM) and show real output. The LLDB sessions on macOS and the VS Code lesson have not been run yet, so they list the commands without output.

```
./confere.sh ambiente   # check your setup
./confere.sh 01         # check your fix for exercise 01
```

Then open [lesson 01](licoes/01-valor-errado.md). See [CONTRIBUTING.md](CONTRIBUTING.md) (Portuguese; issues and pull requests in English are welcome). MIT licensed.
