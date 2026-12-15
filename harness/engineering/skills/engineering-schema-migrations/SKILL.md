---
name: engineering-schema-migrations
description: Plan a schema change that supports overlapping service versions, resumable backfills and tested recovery.
---

# Sequence compatible migrations and recovery

Plan a schema change that supports overlapping service versions, resumable backfills and tested recovery.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. Inspect current and proposed schemas, writer and reader versions, migration history, constraints, table size and lock tolerance. Identify destructive operations, copying costs and the last safe rollback point.
2. Expand with backward-compatible fields first. Introduce compatible readers and writers, backfill in bounded restartable batches and compare data before switching reads. Remove old structures only when previous versions and delayed jobs no longer need them.
3. Rehearse from both an empty store and a representative older synthetic schema. Interrupt and resume a batch, compare row counts and business totals, verify constraints, and measure lock duration. Restore into a separate disposable target and check application reads.

## Evidence and handoff

Use the selected engine's migration, backup and integrity tools only in an authorized test environment. Return version order, timings, reconciliation differences, restore evidence and the point where a forward repair replaces rollback. Keep real data changes separately scoped.

## Upstream references

- [Expand-and-contract migrations](https://www.prisma.io/docs/guides/data-migration)
- [PostgreSQL: Documentation: 19: Chapter 25. Backup and Restore](https://www.postgresql.org/docs/current/backup.html)
