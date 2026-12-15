---
name: engineering-reliability-budgets
description: Translate a user-facing reliability objective into request budgets and observable failure behavior.
---

# Set latency budgets and bound retries

Translate a user-facing reliability objective into request budgets and observable failure behavior.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. Identify the successful user outcome, denominator, observation window and latency target. Separate observed baselines from proposed thresholds. Allocate the request deadline across downstream calls, queue waits, retries and response work.
2. Choose one retry owner per operation. Retry transient failures only when safe, with bounded backoff, jitter and an attempt limit inside the remaining deadline. Resolve ambiguous writes by operation identity before retrying.
3. Model a slow dependency, saturation and recovery using an isolated fault fixture. Check cancellation, bounded queue growth, concurrency limits, degraded responses and alarm behavior. Stop a test if it exceeds the approved scope.

## Evidence and handoff

Use a trace viewer, metrics export and synthetic timing fixtures. Return the deadline calculation, failure matrix, observed sample sizes, proposed stop criteria and missing telemetry. Route unresolved objective tradeoffs to the service owner.

## Upstream references

- [Timeouts, retries, and backoff with jitter | AWS Builder Center](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [Google SRE - Defining slo: service level objective meaning](https://sre.google/sre-book/service-level-objectives/)
