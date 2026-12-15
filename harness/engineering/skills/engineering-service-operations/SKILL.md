---
name: engineering-service-operations
description: Prepare operational handover for a service revision with explicit observation, rollback and recovery decisions.
---

# Plan service rollout and incident recovery

Prepare operational handover for a service revision with explicit observation, rollback and recovery decisions.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. Map each service to its owner, runtime identity, configuration and secret references, health probes, trace context, request metrics and redacted logs. Distinguish readiness to receive traffic from process liveness and slow startup.
2. Record the actual artifact digest, affected clients and migration compatibility. Define a canary cohort, minimum observations, comparison window and service-specific stop conditions. Treat missing or delayed telemetry as unresolved.
3. Rehearse a failed dependency, a draining instance and an interrupted deployment in an isolated environment. Compare old and new error rates with denominators. If data has crossed an irreversible migration, plan forward repair or separately tested restoration before changing traffic.

## Evidence and handoff

Use sanitized telemetry snapshots, deployment history and a runbook rehearsal record. Return trigger, action owner, rollback or repair path and observed recovery checks. Live rollout, alert changes and external communication require matching project authorization. A plan does not activate monitoring.

## Upstream references

- [Signals | OpenTelemetry](https://opentelemetry.io/docs/concepts/signals/)
- [Deployments | Kubernetes](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [Google SRE - Canary Release: Deployment Safety and Efficiency](https://sre.google/workbook/canarying-releases/)
