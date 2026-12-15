---
name: engineering-service-boundaries
description: Use the normalized service map, change history and business invariants to decide which modules need independent service boundaries.
---

# Define service ownership and failure boundaries

Use the normalized service map, change history and business invariants to decide which modules need independent service boundaries.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. List each capability, its accountable owner, authoritative records, consistency requirements and independent scaling or release needs. Prefer a module when splitting would create chatty calls or require shared writes.
2. Draw synchronous dependencies separately from event subscriptions. Group startup waves by prerequisites. For a startup cycle, identify the dependency to remove or replace with deferred initialization. For an event loop, document a terminating condition, correlation key and maximum replay exposure.
3. Map every cross-boundary read to a versioned contract or projection. If two services must commit an invariant atomically, revisit ownership before adding distributed coordination.

## Evidence and handoff

Walk through an unavailable dependency and a delayed event with synthetic requests. Record which user actions stop or degrade. Hand the service map, ownership table, rejected splits and remaining decisions to the architect and service owners.

## Upstream references

- [Use Domain Analysis to Model Microservices - Azure Architecture Center | Microsoft Learn](https://learn.microsoft.com/en-us/azure/architecture/microservices/model/domain-analysis)
- [Identify microservice boundaries - Azure Architecture Center | Microsoft Learn](https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries)
