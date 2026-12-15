# FlowCheck IE

**Check the process plan before you optimize it.**

**New:** [Open Engineering Workbench](https://michaelgabrielwibowo.github.io/flowcheck-ie/workbench/) brings six physics and engineering labs together using Rust. [Source and CLI](workbench/README.md).

A manufacturing engineer or student can describe operations, prerequisites and single-capacity resources, then find errors before passing the model to a scheduler. With start times, FlowCheck also checks whether the proposed timeline obeys those rules.

## Try it in 60 seconds

1. Open `index.html` in a modern browser. No server, account or installation required.
2. The included assembly route passes. Click **Try broken example** to see an operation starting too early and two tasks colliding at the bench.
3. Edit the rows and click **Check plan**. Download the plan or findings as JSON when ready.

| Field | Example | Meaning |
|---|---|---|
| Operation ID | `deburr` | One unique ID per operation |
| Resource | `Bench` | One named person, station or machine from the list |
| Duration | `3` | Positive integer in the chosen unit |
| After | `drill` | Predecessor IDs; comma-separated in the browser |
| Start | `10` | Elapsed time from zero; give all starts or none |

Time slots are `[start, finish)`: a machine finishing at 10 is available for a new task at 10. A dependency-only pass doesn't check a schedule. The reported lower bound ignores resource conflicts; workload is total assigned time, not utilization.

## Use with scripts and agents

Requires Node.js 22+ for the CLI; no npm install.

```sh
node check.cjs examples/assembly.json
node check.cjs examples/broken.json
node check.cjs - < examples/assembly.json
```

Exit codes: **0** passes the checks it could perform; **1** has findings; **2** invalid JSON, input limit, or invocation failure (JSON on stderr). Look at `schedule_status` before concluding that a schedule was checked. See [input schema](plan.schema.json), [agent contract](AGENTS.md), and [working example](examples/assembly.json). The schema covers shape; the checker also covers references and graph/resource rules.

## Scope

This is a validator, not an optimizer or a safety certification. It does not model shift calendars, setup/changeovers, buffers, preemption, parallel capacity, travel times, deadlines, or alternate machines. Name individual resources separately when checking a fixed assignment. Use synthetic or sanitized data in public issues; the offline checker makes no network requests.

The distinction between precedence and exclusivity follows standard [job-shop constraints](https://developers.google.com/optimization/scheduling/job_shop). This implementation does not use OR-Tools.

## Assurance

Read the [security model and proofs](SECURITY.md). The release gates cover the schedule mathematics and offline input boundary, not a claim of an unbreakable browser or operating system.

## Develop

```sh
node build.cjs              # regenerate the portable browser file
node --test tests/*.test.cjs
```

- `flowcheck.js`: shared deterministic checker
- `page.html`, `ui.js`: browser source; `index.html` is generated
- `check.cjs`: command line interface
- `examples/`: original synthetic fixtures
- [Contributor guide](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [MIT license](LICENSE)
