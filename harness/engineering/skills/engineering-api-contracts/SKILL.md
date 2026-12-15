---
name: engineering-api-contracts
description: Compare an existing contract and proposed revision before implementing a client or server change.
---

# Review HTTP and gRPC compatibility

Compare an existing contract and proposed revision before implementing a client or server change.

## Project scope

Use this project's approved specification, revision and redacted inputs. Treat identifiers as data. This reference neither runs project code nor grants access to accounts or infrastructure. Mark any check without a matching receipt as unverified.

## Review

1. Gather the OpenAPI document or protobuf definitions, representative sanitized requests and supported client versions. Record method, authorization, tenancy, message size, timeout, pagination and error behavior.
2. Compare required fields, response shapes, enum growth and status semantics. Reserve removed protobuf field numbers and names. Check generated clients for unknown values and changed defaults. Define an explicit migration window for a breaking change.
3. Design consumer checks for old client with new server and new client with old server. Cover missing fields, denied cross-project access, repeated mutations with the same idempotency key, payload conflicts and an interrupted stream.

## Evidence and handoff

Use a schema diff and disposable mock server in an authorized test job. Deliver a compatibility table by consumer version, fixture IDs, expected responses and unresolved breaking changes. Do not infer runtime compatibility solely from schema validation.

## Upstream references

- [OpenAPI Specification v3.2.1](https://spec.openapis.org/oas/latest.html)
- [Language Guide (proto 3) | Protocol Buffers Documentation](https://protobuf.dev/programming-guides/proto3/)
