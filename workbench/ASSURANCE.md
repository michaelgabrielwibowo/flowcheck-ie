# Assurance and model boundaries

A lab does not ship merely because a simulator runs. Record assumptions, equations with dimensions, a domain check, at least one physical invariant or limiting case, an external or closed-form comparison, and a path to rerun them from both surfaces.

| Model | Domain and mathematical check | Not covered |
|---|---|---|
| Schedule | The processed mask always contains only tasks whose predecessors were processed first. An unprocessed acyclic graph has a source; if no task is eligible, the residual graph contains a cycle. Earliest finish follows the max-predecessor recurrence. Pairwise overlap is exactly max(start) < min(finish) on the same resource. Thus an accepted complete schedule respects precisely these rules. Integer sums are bounded: a chain is no longer than 32 million minutes and each scheduled end is at most 2 million. | Multi-capacity resources, variable durations, calendars, real process feasibility. |
| Cantilever | F≥0 and L,E,I>0. Dimensions: FL³/(EI) has length and FL has moment. At fixed F,E,I, doubling L multiplies deflection by 8. The calculation uses the linear, ideal cantilever solution. | Large deflection, stress sign-off, non-ideal supports, beam slenderness assessment. |
| DC divider | R₁,R₂>0. With I=V/(R₁+R₂), IR₁+IR₂=V. The ratio R₂/(R₁+R₂) lies strictly between 0 and 1. Total power = I²(R₁+R₂) ≥ 0. | Tolerances, loaded outputs, thermal/electrical safety. |
| Hydrostatics | ρ,g>0 and h≥0. Constant dp/dh=ρg implies pressure starts at zero gauge and never decreases with depth. Units are Pa. | Moving fluids, density variation, pressure vessel certification. |
| Sensible heat | m,c>0. Heat sign equals temperature-change sign. A Fahrenheit *difference* scales by 5/9 without an offset. | Phase change, heat losses, time dynamics and reactions. |
| Axial specimen | Positive dimensions and elastic modulus. Stress has force/area units. Strain is dimensionless and reverses sign with force. | Buckling, yield, failure, stress concentration, nonuniform cross sections. |

The Rust type/validation boundary rejects mismatched unit families, non-finite inputs, improper signs, and out-of-range normalized magnitudes. Physical outputs use IEEE-754 arithmetic, not exact symbolic reals; tests allow rounding. No formulas have been certified outside their stated model. The schedule check is exhaustively compared with independent reachability for all directed graphs with four labeled nodes and no self edges. This is not a mechanized proof of the entire Rust/Wasm/host stack, or a claim of immunity from a compromised browser, build system or account.

## Adding disciplines

Use the existing catalog, validate units and input bounds in Rust, return a stable report, and add a closed-form or reference solution for the implemented regime. Practical next slices: building heat loss (thermal/civil), pump-and-pipe continuity (fluids), and first-order step response (control). Later modules should cover geotechnical, manufacturing, robotics, environmental, transportation, aerospace and biomedical fundamentals only where the assumptions can be checked. High-consequence design and regulated decisions stay outside the initial workbench.
