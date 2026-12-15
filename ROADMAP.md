# Roadmap: engineering before optimization

1. **Process readiness (0.1):** catch invalid routes and draft schedules in an offline tool. Keep deterministic reports reusable by people and agents.
2. **Make the model easier to assemble:** time-study CSV import with explicit mapping and unit checks. Add duplicate/omitted-operation review. Preserve source values and provenance. Validate against anonymized examples before adding more features.
3. **Model the actual constraints:** add resources' calendars, transport or setup times one at a time, with fixtures showing the real error each feature catches. Only propose scheduling/optimization once inputs are credible.
4. **Expand out of IE:** pilot independent engineering utilities, e.g. a BOM completeness and unit consistency checker for mechanical/electrical handoffs. Reuse the design pattern (browser demo, CLI, schema, fixtures), not one oversized model.

Adopt a new tool only when it replaces a repeated manual check and can show which input triggered each finding. Start with synthetic cases and then measure time saved and false flags on consented, anonymized cases. Treat voluntary one-time and monthly support as optional, never a feature gate. No funding button until a verified maintainer payout is in place; the minimum depends on the provider.
