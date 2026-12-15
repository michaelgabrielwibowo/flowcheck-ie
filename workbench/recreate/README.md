# Scene Recreator

[Open the live lab](https://michaelgabrielwibowo.github.io/flowcheck-ie/workbench/recreate/). Start with measured values or import the [versioned JSON example](ramp-example.json). Repeated playback and CSV export sample the same Rust solution. A [mesh example](reference.obj) and an [editable Sculta model](reference.sculta) are included. The default display mesh was generated with Sculta 0.4.7 in strict mode (0.60 × 0.40 × 0.25 m; watertight). The current OBJ adapter supports polygon geometry, not materials, animation, automatic units, arbitrary meshes as collision bodies, or USD/glTF directly. It caps input at 256 KiB, 4,096 vertices, and 8,192 drawn edge segments. A source mesh is a normalized Z-up wireframe in the preview; it does not define scale, inertia, collision, or friction.

## Native / agent entry point

From `workbench`:

```sh
cargo run --offline -- ramp 4 30 2 9.81 0.30 0.20 1
```

Arguments are length (m), angle (degrees), mass (kg), gravity (m/s²), static friction coefficient, kinetic friction coefficient, and time (s). Output is JSON. For invalid domain input it exits 2. `end_time_s: null` means static contact, not an infinite timestep. The GUI caps playback at 120 seconds for slow scenes; CLI samples up to 3,600 seconds. Neither advances beyond the exit as if simulating an impact.

## Choosing a solver instead of just choosing an engine

**This experiment:** use mechanics before simulation. With N=mg cosθ, static friction balances gravity if sinθ≤μs cosθ (using a 1e−12 numerical tolerance). Otherwise the downhill acceleration is a=g(sinθ−μk cosθ), which is strictly positive because μk≤μs. From rest, s=at²/2 and v=at. The last in-model sample is the exact boundary event at sqrt(2L/a). No numerical time stepping, broad phase collision approximation, or frame-dependent contacts are needed.

**Evidence:** direct Rust tests establish the static threshold, velocity at the exit, invalid input rejection and the energy relation mg sinθ·s = ½mv² + μkNs across a grid. The Rust and browser-Wasm implementations agree across reference cases; both call the same kernel. A real sliding block should still be compared with measured ramp angle, friction, timing and uncertainty. It can tip, spin, slide unevenly or bounce; this model cannot.

**Future multiple rigid bodies:** [Rapier's Rust rigid-body and continuous collision detection APIs](https://rapier.rs/docs/user_guides/rust/rigid_bodies/) are the first candidate, not a dependency in this release. Use primitive/fitted convex collision geometry and a fixed timestep, enable CCD where appropriate, and compare against the analytic ramp and collision benchmarks. Gate the release on step refinement, reasonable penetration and energy error, and repeatable input ordering. [Rapier determinism guidance](https://rapier.rs/docs/user_guides/templates/determinism/) explains its additional conditions. No contact engine automatically validates measured parameters.

**Different physics need different solvers.** Flexible or thermally stressed parts need a verified FEM model and mesh/solver convergence. Flow may need a reduced-order network or validated CFD. For any of them, establish analytical limits, convergence and measured reference cases before treating a result as predictive.

## Asset workflow

- [Sculta reference](https://github.com/wrong-nebula/sculta/blob/main/docs/reference/language-and-formats.md): use parametric dimensions to create a part and export OBJ. This repo includes the editable source, an independently authored parser fixture, and the [actual Sculta export](sculta-block.obj). The command was `sculta eval --strict --unit m --pivot base --out recreate/sculta-block.obj recreate/reference.sculta`.
- [NVIDIA downloadable Omniverse asset packs](https://docs.omniverse.nvidia.com/usd/latest/usd_content_samples/downloadable_packs.html) and [Khronos sample assets](https://github.khronos.org/glTF-Assets/): use as discovery catalogs. No third-party geometry is bundled. Check the individual license and format, convert authorized geometry in a modeling tool, recheck units and orientation, and validate physics values independently. For a future bundled asset, keep source URL, version/hash, license, attribution, units, axis and conversion notes.
- Photos, drawings and free-form descriptions can inform **measurements** and hypotheses; they are not automatically reconstructed here. A future adapter should ask for or clearly mark missing dimensions and properties rather than invent them.
