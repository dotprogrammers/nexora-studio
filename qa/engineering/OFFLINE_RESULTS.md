# Local acceptance observations

These observations cover synthetic designs in the shared working tree based on checkpoint `f797b09`, including the concurrent planner and generator changes present during the run. They are not evidence for the unmodified checkpoint or a deployed environment. The [run guide](README.md) gives the exact commands to regenerate the results.

| Test | Observed result |
| --- | --- |
| Python 3.9.6 independent oracle | Seven valid inputs accepted. All 45 malformed inputs, 12 invalid planner responses and 25 faulty ZIP variants rejected. |
| Synthetic generator CLI | 53/53 cases passed using inert file markers. |
| Actual local PHP 8.5.9 planner | Seven designs analyzed twice each. All 14 normalized results passed, with identical ordered waves on repeat. The event-loop design produced a cycle warning. |
| Actual local Python generator | 53/53 cases passed. Seven pairs of ZIPs had byte-identical SHA-256 values within each pair. All 45 invalid requests returned nonzero with no output. The existing-output sentinel survived. |

The fieldwork planner and manifest digest was `678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503`. The ZIP itself had SHA-256 `62d37c66a59511ffc0f5ee9ab93ec32cbcaf4933582985fdc260e211c78464dc`. These hashes identify different things. Packaging changes can alter the ZIP hash for the same specification.

| Local design | Build waves | Planning checks | Warnings | Starter services | Design-only services | Hashed files per ZIP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fieldwork | 4 | 52 | 2 | 5 | 1 | 36 |
| Custom | 2 | 19 | 2 | 0 | 2 | 5 |
| Event loop | 2 | 41 | 2 | 2 | 2 | 19 |
| Forty services | 8 | 244 | 5 | 40 | 0 | 255 |
| Mobile and web only | 2 | 19 | 0 | 0 | 2 | 5 |
| Single | 1 | 12 | 0 | 1 | 0 | 11 |
| Eight stacks | 1 | 49 | 0 | 8 | 0 | 55 |

The generator provided matching Compose graphs for the five designs with starter services and event-design files for all seven. All eight canonical stacks had starter source in the HTTP fixture. Scope ends at packaging and static inspection. No archive was extracted, built or executed. No runtime, native OS, event transport, external store, invitation, HTTP authorization or production result is inferred. See the [pending integration plan](LIVE_TEST_PLAN.md).
