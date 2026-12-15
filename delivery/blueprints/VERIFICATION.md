# Local verification · 15 December 2026

The baseline was Studio checkpoint `f797b09` on macOS arm64. All generated service execution used the fixed synthetic fixture in `smoke.py`. The shared fieldwork example was used for archive checks only.

## Measured results

| Check | Result |
| --- | --- |
| Python 3.9.6 standard-library suite | 15/15 passed |
| Python 3.12.14 standard-library suite | 15/15 passed |
| PHP CLI 8.5.9 | 17/17 HTTP checks passed |
| Python 3.9.6 HTTP server | 17/17 HTTP checks passed |
| Node.js 26.10.0 | 17/17 HTTP checks passed |
| Ruby 2.6.10 with WEBrick 1.9.1 | 17/17 HTTP checks passed |
| Cross-service integration | Three dependency handoffs passed |
| Process cleanup | All four temporary loopback ports closed |
| Fieldwork ZIP | 37 entries and 85,786 bytes, identical SHA-256 on both Python versions |

The smoke fixture declares services in reverse order. Observed readiness order was PHP → Python → Node → Ruby. The final run used ports 61947, 61946, 61945 and 61944 respectively. The checker verified 68 HTTP cases plus three handoffs. Its requests cover health, readiness, collection and item reads, query handling, missing items, invalid IDs, unknown paths, incorrect methods, valid calculations, bounds, malformed input and incorrect media types.

The normalized fieldwork digest was `678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503`. The complete fieldwork archive digest was `876823a7f18e86c4452bdef86061fca66bd2678ff4e2ef24911cccb0668ca912`. The five HTTP services receive starters. The reporting service requests a Java worker and is design-only. Its proposed incoming events remain in the event contract.

The suite exercises the upper bounds of 40 services, 12 targets and 100 events, duplicate and malformed fields, unsafe names, service and event graphs, design-only handling, all eight HTTP templates, OpenAPI routes, manifest integrity, deterministic archive bytes, no-overwrite behavior, symlinks and cleanup on failed verification. Python source files emitted into the all-stacks archive compiled successfully. Generation was also exercised with socket creation and child-process launches disabled.

## Limits

Go, a JDK, Rust and a .NET SDK were unavailable on this host. The corresponding HTTP source, tests and container recipes were generated and checked for archive structure only. The system Java launcher reported no runtime. An embedded .NET runtime without an SDK cannot build the project. No alternate OS, container daemon, image build, external package registry, hosted project, uploaded code, credential, external store or broker was used. No release or deployment was attempted.

Only macOS loopback behavior is established for the four tested runtimes. The optional container files and Linux/Windows commands still need execution in their target environments. Rerun the [verification commands](README.md#verification) after changing templates.
