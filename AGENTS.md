# Agent interface

Use `node check.cjs plan.json` or pass JSON to `node check.cjs -` on stdin.
Input: [plan schema](plan.schema.json), then checker-specific semantic rules.
Maximum CLI input: 2 MiB. IDs are case-sensitive.

Output fields: `report_version`, `ok`, `unit`, `operations` (count), `schedule_status`, `precedence_lower_bound`, `workloads`, `issue_count`, `issues`.
The report includes the first 1,000 findings; `issue_count` counts all findings detected in the reported validation stage. Each issue has `code`, `path` (RFC 6901 JSON Pointer; empty = document root), `message`, `operations` (IDs).
Branch on codes, not prose. Exit 0 does not imply schedule feasibility unless `schedule_status` is `valid`.
Schedule states: `not_checked` (input/graph invalid), `not_provided`, `invalid`, `valid`.
Overlap reporting gives evidence of conflicts, not every overlapping pair.
Never auto-correct constraints without human confirmation. When source values are missing, ask or record the gap, don't invent them.
