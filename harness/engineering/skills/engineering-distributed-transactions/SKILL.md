---
name: engineering-distributed-transactions
description: Design recovery for a workflow that must change records owned by more than one service.
---

# Plan sagas and transactional delivery

Design recovery for a workflow that must change records owned by more than one service.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. State the invariant and decide if a single authoritative local transaction can maintain it. For cross-service work, name each local commit, operation ID, durable state, timeout, compensation and point beyond which reversal is unavailable.
2. Commit the business change and outbox record together. Have a relay publish with stable identity and track progress. Make each consumer atomically record deduplication and the local effect where supported. Document reconciliation for external effects with ambiguous outcomes.
3. Use synthetic workflows to interrupt execution before commit, after publication but before acknowledgement and during compensation. Replay each step and verify the final records, duplicate count and reconciliation queue. Do not assume universal exactly-once delivery.

## Evidence and handoff

Use a disposable transaction store, event fixtures and a state-transition table. Return recovery traces and owners for failed compensation or irreversible steps. Escalate manual corrections through the project's normal authorization process.

## Upstream references

- [Transactional outbox pattern - AWS Prescriptive Guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- [Saga Design Pattern - Azure Architecture Center | Microsoft Learn](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga)
