---
name: engineering-event-contracts
description: Review asynchronous edges, broker responsibilities and versioned message formats for this project.
---

# Specify delivery, replay and event evolution

Review asynchronous edges, broker responsibilities and versioned message formats for this project.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. Describe channel, publisher, subscriber, payload schema, message identity, source, correlation, event time and schema revision. Document retention and partition ordering needs. A topic in a blueprint does not provision a broker.
2. Define acknowledgement after durable processing, deduplication scope, handling of late messages and replay checkpoints. Document allowed reprocessing and who owns quarantined messages. Bound event loops and keep event flow separate from startup dependencies.
3. Plan fixture deliveries for duplicates, reordered updates, unsupported schema versions, poison messages, delayed consumers and replay after a process crash. Compare business effects and checkpoints against a clean single-delivery run.

## Evidence and handoff

Use an AsyncAPI or envelope schema validator and an isolated broker fixture where available. Return the versioned contract, compatibility cases, redrive limits and evidence by consumer. Escalate ambiguous ownership or unbounded replay.

## Upstream references

- [3.1.0 | AsyncAPI Initiative for event-driven APIs](https://www.asyncapi.com/docs/reference/specification/latest)
- [cloudevents/spec](https://github.com/cloudevents/spec)
