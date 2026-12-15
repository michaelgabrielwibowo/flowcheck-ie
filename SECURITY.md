# Verification and security boundary

## What the checker guarantees

The statement concerns a **parsed version-1 plan** with finite lists, unique operation and resource IDs, integer durations in one declared unit, valid predecessor IDs and one exclusive resource per operation. An interval is half-open: [start, start + duration). Resources have no calendars or downtime in this model.

**Claim A.** A structurally valid plan with a complete set of starts returns `ok: true` and `schedule_status: "valid"` if and only if every edge obeys finish-before-start and no two operations on the same resource overlap. A plan without starts is never marked as a valid schedule. This is not a statement about the real factory.

- The predecessor loop checks exactly the inequality for every edge. A valid assigned schedule cannot contain a directed cycle: finish time strictly increases along each edge because the successor has positive duration. A cycle would imply a finish time is strictly less than itself.
- For a resource, sort by start. Before processing interval j, the running witness has the maximum end M among earlier intervals. Initially the first interval establishes that invariant. The update retains whichever actual interval has the larger end, so induction maintains both maximality and an actual witness. Since all earlier starts are at most start(j) and durations are positive, an earlier interval overlaps j exactly when its end is greater than start(j). This is true for at least one earlier interval exactly when M is greater than start(j). Therefore the sweep neither misses the existence of conflicts nor invents one. It deliberately does not enumerate every conflicting pair.
- Findings can be truncated, but the acceptance decision cannot: the count is incremented before capping the stored array.

**Claim B.** The graph pass processes every operation if and only if the dependencies are acyclic. At each step the stored incoming count equals the number of still-unprocessed predecessors. An unprocessed acyclic finite subgraph has a source, so it cannot stall. Conversely, no node in a directed cycle can be first in that cycle to reach zero. Nodes left unprocessed may be downstream of a cycle, so they are labeled blocked, not all cycle members.

**Claim C.** If acyclic, the reported dependency-only lower bound is exact for the relaxed problem with unlimited resources, and is a lower bound for the actual single-capacity problem. In topological order, an operation's earliest start is the maximum finish of its predecessors, or zero at a source. By induction any feasible starts are at least those starts. Those earliest starts also satisfy every edge by construction. The maximum earliest finish thus yields the optimum for the relaxed problem. At most 1,000 positive durations of at most 1 billion units can contribute to a path or resource total; 1 trillion is comfortably below JavaScript's safe integer limit.

## Security properties and limits

| Boundary | Design | What is not established |
|---|---|---|
| JSON and form input | Data is parsed, never evaluated. Input-derived UI strings are assigned through textContent or input.value. IDs index Maps/Sets, not object prototypes. | No proof of the JavaScript engine or DOM; a modified build can behave differently. |
| Offline browser | No backend, third-party traffic, storage, external code, or telemetry. The generated HTML pins both inline scripts by SHA-256; its CSP blocks connections and other undeclared resource types. | A trusted browser enforcing CSP is assumed. Browser extensions, compromised hosts and modified HTML are outside the model. |
| Input workload | CLI and browser import limit files to 2 MiB. The model bounds resources and operations at 1,000 each, with at most 64 predecessors per operation. Reports retain at most 1,000 findings. | Not a wall-clock or availability guarantee; direct library calls bypass the file-byte limit and expect already-parsed ordinary JSON data. Not for an unauthenticated network endpoint. |
| Distribution | Runtime has no package dependencies. CI rebuilds the HTML and checks that the tracked artifact matches the source. | No immunity from account, CI, browser, dependency of the verifier, or GitHub infrastructure compromise. |

Input limits apply after normal JSON parsing. Duplicate keys within a JSON object follow the parser's last-value-wins behavior; use unique keys in upstream interchange. The checker does not claim to authenticate source data, sign releases, sandbox itself from the local operating system, or certify physical or operational safety.

## Reproduce

- `python3 proofs/check_smt.py` uses the Z3 shared library (on Debian/Ubuntu, package `libz3-4`). Its nine results prove small, quantified-by-counterexample integer obligations: it asks whether any integer counterexample satisfies the assumptions. The inductive arguments above connect them to the algorithms.
- `node --test tests/*.test.cjs` checks implementation behavior. It includes exhaustive enumeration of distinct-node directed graphs on four labeled operations, generated schedules compared with a separate pairwise checker, and build/integration checks.
- These are mathematical arguments, solver-checked arithmetic lemmas, and executable conformance tests, **not** a mechanized proof of the complete JavaScript program or every system layer.

Please report suspected security issues privately through the repository owner's preferred channel. If no private channel is available, open an issue requesting contact without posting payloads, credentials, or operational data.
