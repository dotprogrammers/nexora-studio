---
name: engineering-multi-os-matrix
description: Choose build and verification jobs for the actual service and client targets without assuming every stack runs on every target.
---

# Design a reproducible OS and architecture matrix

Choose build and verification jobs for the actual service and client targets without assuming every stack runs on every target.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. Classify each target as a build host, runtime, client, orchestration environment or processor architecture. Pair only plausible combinations and record the intended toolchain, dependency lock, OS version, ABI, native dependencies and packaging scheme.
2. Separate compile-only, emulator, native runner, browser, physical device and hosted environment results. Include case-sensitive paths, Unicode, line endings, permissions, clock and locale, signals or service shutdown, install and upgrade where applicable.
3. For a custom identifier, ask for the real toolchain, target constraints and maintainer evidence. Keep it as custom implementation. Never substitute a nearby language or interpolate an identifier into a command. Reconcile receipts against the normalized digest and exact artifact hash.

## Evidence and handoff

Use a CI matrix draft and per-job receipts. Record pass, fail, blocked or not run for each combination, with runner identity, version and evidence. A cross-compile or image manifest alone proves no native launch or device behavior.

## Upstream references

- [Running variations of jobs in a workflow - GitHub Docs](https://docs.github.com/en/actions/using-jobs/using-a-matrix-for-your-jobs)
- [Multi-platform builds | Docker Docs](https://docs.docker.com/build/building/multi-platform/)
