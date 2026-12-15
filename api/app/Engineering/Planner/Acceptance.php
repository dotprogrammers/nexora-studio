<?php

namespace App\Engineering\Planner;

/** Proposed acceptance work only. Starter manifests and test receipts establish implementation support. */
final class Acceptance
{
    private const STACKS = [
        'node' => 'Pin Node and the dependency lockfile. Test a clean install and graceful request draining.',
        'python' => 'Pin Python and its locked environment. Verify native wheels and startup in a clean environment.',
        'php' => 'Pin PHP, required extensions and the Composer lockfile. Verify startup and worker recycling.',
        'go' => 'Pin Go and verify modules. Test the resulting binary and any native library dependencies on the target CPU.',
        'java' => 'Pin the JDK and build dependencies. Test the packaged application under the intended runtime and memory limits.',
        'dotnet' => 'Pin the .NET SDK and target framework. Test the published build with its chosen runtime and architecture.',
        'rust' => 'Pin the Rust toolchain and lockfile. Verify the target ABI and run tests against the release binary.',
        'ruby' => 'Pin Ruby and the gem lockfile. Test native extensions and graceful process shutdown.',
    ];

    private const TARGETS = [
        'linux' => 'Verify distribution, CPU, native libraries, file permissions and service restart after reboot.',
        'windows' => 'Test signed installation, service identity, paths, file locks and restart on supported Windows versions.',
        'macos' => 'Test signing, notarization, permission prompts and updates on each supported Mac architecture.',
        'android' => 'Test signed builds on the supported API and device range, including offline sync and background limits.',
        'ios' => 'Verify signing, entitlements and upgrade behavior on physical devices across supported iOS versions.',
        'web' => 'Verify browser compatibility, accessibility and cached clients using the old API during a new release.',
        'containers' => 'Pin the image digest and CPU architecture. Verify non-root startup, health probes and graceful termination.',
        'kubernetes' => 'Test readiness, disruption budgets, rolling updates and schema compatibility across old and new pods.',
    ];

    public static function warnings(array $spec, array $loops): array
    {
        $warnings = [];
        foreach (array_unique(array_column($spec['services'], 'stack')) as $stack) {
            if (! isset(self::STACKS[$stack])) {
                $warnings[] = "Custom stack $stack requires a toolchain, implementation owner and independent build tests.";
            }
        }
        foreach ($spec['targets'] as $target) {
            if (! isset(self::TARGETS[$target])) {
                $warnings[] = "Custom target $target requires a platform owner, packaging plan and native acceptance tests.";
            }
        }
        foreach ($loops as $loop) {
            $warnings[] = 'Event cycle involving '.implode(', ', $loop).'. Review loop termination, duplicate suppression and replay limits before enabling delivery.';
        }
        if ($spec['events']) {
            $warnings[] = 'Select an event transport and agree on delivery guarantees, retention and replay ownership.';
        }
        $stores = array_count_values(array_column($spec['services'], 'store'));
        unset($stores['none']);
        foreach ($stores as $store => $count) {
            if ($count > 1) {
                $warnings[] = "$count services name $store. Confirm separate data ownership and credentials before sharing infrastructure.";
            }
        }

        return $warnings;
    }

    public static function checks(array $spec): array
    {
        $checks = [];
        $add = static function (string $id, string $title, string $detail, ?string $service = null) use (&$checks): void {
            $checks[] = compact('id', 'title', 'detail', 'service');
        };
        $add('project-compatibility', 'Review contracts and versioning',
            'Identify producers and consumers. Run compatibility tests against current and previous schemas, including errors, before retiring a version.');
        $add('project-boundaries', 'Approve service and data boundaries',
            'Assign owners and least-privilege identities. Verify that requests cannot cross tenant boundaries or write directly to another service’s data.');
        $add('project-reliability', 'Exercise retries and idempotency',
            'Set deadlines and bounded retries with backoff and jitter. Simulate timeouts and duplicate delivery, then verify each operation commits once.');
        $add('project-recovery', 'Rehearse migrations and backups',
            'Set recovery time and data-loss objectives. Restore an encrypted backup in isolation, rehearse schema changes and verify recovery with both application versions.');
        $add('project-observability', 'Verify observability across services',
            'Trace a request across boundaries. Correlate redacted logs, latency, failures and saturation with an alert, owner and recovery procedure.');
        $add('project-release', 'Gate rollout and rollback on evidence',
            'Map each target to its client or service, runtime version and CPU. Attach reproducible build and test receipts for each supported combination. Define staged rollout, stop criteria and a tested rollback.');
        foreach ($spec['targets'] as $i => $target) {
            $detail = self::TARGETS[$target] ?? 'Document the OS, toolchain, hardware and distribution path. Validate a native build on the intended platform.';
            $add('target-'.($i + 1), "Validate $target rollout and rollback",
                $detail.' Rehearse the update and recovery path with the previous release and user data.');
        }
        $incoming = $outgoing = [];
        if ($spec['events']) {
            $add('project-events', 'Test event delivery and replay',
                'Version each topic schema. Test publication after commit, redelivery, out-of-order messages, poison-message isolation, dead-letter recovery and bounded replay.');
            foreach ($spec['events'] as $event) {
                $outgoing[$event['from']][$event['topic']] = true;
                $incoming[$event['to']][$event['topic']] = true;
            }
        }
        foreach ($spec['services'] as $i => $service) {
            ['id' => $id, 'stack' => $stack, 'protocol' => $protocol, 'store' => $store, 'dependsOn' => $deps] = $service;
            $prefix = 'service-'.($i + 1).'-';
            $add($prefix.'build', "Prove the $stack build",
                self::STACKS[$stack] ?? 'Select and pin a custom toolchain. Provide a clean build, automated tests and evidence from the intended target.', $id);
            $contract = match ($protocol) {
                'http' => 'Version the OpenAPI contract. Test authentication, request validation, response schemas and error status codes against consumers.',
                'grpc' => 'Version the protobuf contract. Reserve removed field numbers and test old clients, deadlines and status mapping.',
                'worker' => 'Version the job envelope. Test acknowledgements, lease expiry, failed jobs and safe replay after a worker restart.',
            };
            $add($prefix.'contract', "Test the $protocol contract", $contract, $id);
            $add($prefix.'data', 'Check data ownership', $store === 'none'
                ? 'Demonstrate that a restart loses no required state. Document where durable results and idempotency keys live.'
                : "Define the $store data boundary, access policy and retention. Reject cross-service writes and verify data deletion.", $id);
            if ($store !== 'none') {
                $add($prefix.'migration', "Rehearse $store migration and recovery",
                    'Test an additive migration with old and new clients. Restore a backup or rebuild disposable state, verify integrity and document the rollback point.', $id);
            }
            $boundary = $deps ? 'Simulate an outage of each dependency ('.implode(', ', $deps).').' : 'Simulate a restart during an in-flight operation.';
            $add($prefix.'failure', 'Test retry and idempotency limits',
                $boundary.' Verify deadlines, bounded retry backoff and deduplication after partial success.', $id);
            if (isset($outgoing[$id])) {
                $add($prefix.'publish', 'Verify published events',
                    'Publish only committed changes for '.implode(', ', array_keys($outgoing[$id])).'. Test a publishing failure and replay with stable event IDs.', $id);
            }
            if (isset($incoming[$id])) {
                $add($prefix.'consume', 'Verify event consumption',
                    'Replay '.implode(', ', array_keys($incoming[$id])).' with duplicates and old schema versions. Verify idempotent effects, lag alarms and failed-message recovery.', $id);
            }
            $add($prefix.'telemetry', 'Check service observability',
                'Exercise readiness, failure and recovery. Verify correlation IDs, redacted logs, latency and error metrics, and the on-call alert.', $id);
        }

        return $checks;
    }
}
