# Engineering planning directory

[catalog.json](catalog.json) implements the [Studio blueprint contract](../../docs/engineering-blueprints.md). Only that file is intended for the public catalog projection. It contains 77 stack entries and 28 target entries, with two original review checks per entry. The directory includes the eight canonical service IDs and eight common targets. Other IDs provide additional planning guidance.

## Reading the directory

1. Look up a service's `stack` in `stacks` and each project target in `targets` using exact identifiers. Keep these namespaces separate. Render names and checks as plain text.
2. Decide which targets are clients, servers, build hosts, deployment environments and processor architectures. The project list alone does not imply a Cartesian product. An iOS client can consume a Linux service without the service ever running on iOS.
3. Use each matched entry to propose checks. A valid custom ID without an entry needs a maintainer, tooling references and a separate implementation plan. Preserve its exact spelling. Never substitute a related stack. Even a documented framework such as Spring Boot can need custom implementation.
4. Record generated code only from a matching archive manifest and report actual execution only with a receipt that identifies the project revision, normalized digest, service, artifact hash, toolchain, OS, architecture, runner type and outcome. Retain separate results for compilation, emulation, real hardware, cloud and production. A build on one runner cannot establish behavior on another.

The directory has no executable templates, commands, package coordinates or account settings. Identifiers must never be interpolated into tooling, URLs or paths. Links are optional references for human review. The offline helper in [catalog_review.py](catalog_review.py) loads trusted catalog data and demonstrates exact lookups with three results, `planning-reference`, `custom-implementation` and `invalid`. It does not validate whole blueprints, produce starters or decide eligibility. Applications should preserve their existing blueprint and archive contracts.

## Project skills

[skills.json](skills.json) maps eight reference guides to 12 existing Studio role IDs. Mapping paths are relative to this directory. Each guide has a sibling source record. Use the service boundaries guide before splitting ownership, then choose HTTP/gRPC or event contracts as appropriate. Use the transaction and migration guides for data changes. Reliability, multi-OS and operations guides define the evidence needed for handover. These references do not alter role assignments or grant execution permissions.

## Provenance and extension

[sources.json](sources.json) records 122 distinct primary reference URLs, their upstream titles or repository names, and the review date. On 2026-12-15 the cited public pages were opened to check the topic and identify relevant tools. For Apple documentation requiring JavaScript, the ledger also lists the readable official Markdown page. Rolling documentation can change. Match documentation to the actual project version before implementation.

The review checks and skills are original project guidance. The [MIT license](LICENSE) covers the original material in this directory. References remain subject to their upstream terms. The directory redistributes no upstream implementation, tool, binary or documentation body. Inclusion does not imply every linked product has an open-source license or that any stack has run successfully.

To extend the directory, add a unique lowercase identifier in the intended list, a display name and family, at least two concrete build or compatibility checks, and public HTTPS source links. Review the upstream pages and add the matching ledger entries. Keep new skills under `skills/<id>/` with `SKILL.md` and `source.json`, then map only existing owner IDs in `skills.json`. Update the snapshot counts in this document when changing coverage. The checker allows new entries and rejects missing canonical identifiers.

## Offline verification

From the repository root using Python 3.9 or newer and the standard library, run

~~~sh
python3 -B harness/engineering/catalog_review.py
python3 -B harness/engineering/tests/test_catalog.py
~~~

The checker reads the base registry to resolve agent IDs. The tests also read the shared Fieldwork example and compare its compact UTF-8 JSON digest with the agreed normalized digest. Synthetic cases exercise unknown names, malformed identifiers, source drift, incorrect mappings and unsafe extra fields. No project inputs are executed, no dependencies are installed and no live targets are contacted. Offline tests cannot check future URL availability or replace independent build receipts.
