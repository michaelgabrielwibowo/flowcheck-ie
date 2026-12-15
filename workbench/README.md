# Open Engineering Workbench

Six teaching labs in one browser workbench. All unit conversions, physical calculations, schedule constraints, and acceptance decisions run in Rust. The WebAssembly and native CLI compile the same library. HTML/CSS is presentation; a small JavaScript layer binds controls and downloads, with no solver implementation or runtime packages.

- **Industrial:** Process feasibility and dependency-only lower bound.
- **Mechanical/civil:** Euler–Bernoulli cantilever with a tip force.
- **Electrical:** Unloaded DC voltage divider.
- **Fluid/environmental:** Static gauge pressure under constant gravity.
- **Thermal/chemical:** Sensible heating or cooling; no phase change.
- **Materials/structures:** Average elastic axial stress and strain.

Open `index.html` directly or use the [public workbench](https://michaelgabrielwibowo.github.io/flowcheck-ie/workbench/). No input leaves the page by design. These are limited models that make their assumptions visible, not professional design verification. The original FlowCheck stays at the parent website; this scheduling lab is a smaller Rust port with its own interface.

## Recreate a scene

[Scene Recreator](recreate/README.md) accepts measured dimensions, a versioned JSON scene or a local OBJ wireframe. The first replay is an analytical ramp/contact model.

## Agent interface

Toolchain: Rust 1.85.1 or compatible. No Cargo dependencies. From this directory:

```sh
cargo run --offline -- catalog
cargo run --offline -- eval 2 12:40 2:51 1:51
printf '0 4 0 0\n1 6 4 1\n2 3 10 2\n2 2 13 4\n' | cargo run --offline -- schedule
```

`catalog` prints the machine-readable [catalog](catalog.json) with stable lab and unit codes. `eval` takes `value:unit-code` in the field order listed there. It emits a JSON report (`outputs_si` always has three slots; lab 3/4 reserve the third). Invalid input exits 2 with an error on stderr. `schedule` accepts up to 32 lines: resource (0–31), positive integer duration, nonnegative start, unsigned predecessor bitmask. Bit j means dependency on zero-based row j. Durations/starts are minutes and each at most 1,000,000. Conflicts are `[kind, task, other]` (1 = task starts too early relative to other; 2 = overlap); cycle or conflicts exit 1, invalid inputs exit 2. Browser editing uses one-based numbers; its download uses the CLI representation.

## Rebuild and verify

```sh
rustup toolchain install 1.85.1 --profile minimal --target wasm32-unknown-unknown
cargo +1.85.1 test --locked
cargo +1.85.1 build --locked
cargo +1.85.1 build --locked --release --lib --target wasm32-unknown-unknown
node build.cjs
node verify.cjs
```

The standalone browser file embeds Wasm with no network imports. Its content security policy disallows network connections and authorizes the exact glue script by hash; Wasm execution requires `wasm-unsafe-eval`. See [assurance and limits](ASSURANCE.md). For unit definitions, see the [NIST SI guide](https://www.nist.gov/pml/special-publication-811/nist-guide-si-chapter-4-two-classes-si-units-and-si-prefixes).
