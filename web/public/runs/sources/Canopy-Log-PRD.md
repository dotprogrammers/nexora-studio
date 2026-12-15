# Canopy Log

**Product requirements document · Pilot 1.0 · Riseup Labs Studio**

## The problem

Volunteers caring for a community orchard record observations on paper. Two people may inspect the same tree during an offline shift. Once they return, coordinators cannot tell which notes arrived or whether an earlier observation was overwritten.

## Outcome

A volunteer can record a tree visit in under a minute without connectivity. A coordinator can reconcile overlapping observations without losing either original. This fictional pilot covers two orchards, 120 trees and 18 invited volunteers.

## Users and boundaries

- Volunteers can see trees in their assigned orchard, add observations and view the sync state of their own drafts.
- Coordinators can compare conflicting visits and annotate the outcome. They cannot alter the original visit.
- Collect the tree identifier, observation category, note and optional photo. Omit precise device location and strip photo metadata. Do not track volunteers between visits.

## Must-have behavior

1. Cache the assigned roster on Android and iOS. Display a last-updated time. A missing tree code must open a manual lookup.
2. Save a note, category and one optional image locally even in airplane mode. Use a stable visit ID and retain drafts through an app restart.
3. Show three distinct states on the mobile screen. Label them Saved offline, Sending and Synced. Do not rely on color alone.
4. When connectivity returns, retry the same visit ID against a Laravel API. Enforce uniqueness in PostgreSQL. A timeout after a successful write must not produce another visit.
5. If two different visits concern the same tree and day, keep both. A coordinator chooses whether to link the observations and records a reason.
6. A removed volunteer must lose access to newly synced data. Preserve unsent drafts in protected storage until an authorized coordinator resolves them.

## Acceptance tests

| ID | Scenario | Expected result |
| --- | --- | --- |
| CL-01 | Save 20 visits offline, quit, reopen and reconnect | All 20 survive and sync exactly once |
| CL-02 | Deliver the same request three times | One stored visit and one stable receipt |
| CL-03 | Two volunteers visit tree T-042 on the same day | Two originals appear in a comparison view |
| CL-04 | A volunteer switches to an unassigned orchard | No roster or photos are returned |
| CL-05 | Use the interface with large text and a screen reader | Every status and retry action has a spoken label |

## Release decision

The pilot owner reviews the test log before inviting volunteers. Stop the rollout if any original is overwritten, a duplicate persists or a cross-orchard record becomes visible. Automated diagnosis, public maps and payments are outside this pilot.
