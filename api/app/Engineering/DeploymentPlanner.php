<?php

namespace App\Engineering;

use InvalidArgumentException;
use JsonException;

/**
 * Deterministic deployment plan for a normalized blueprint spec.
 *
 * Planning and verification only: this class never deploys, executes runner
 * commands, or fabricates receipts. Every receipt it emits is required and
 * pending. A service is artifact-ready only when the starter archive would
 * treat it as a starter (canonical stack, http protocol, a supported host
 * target, and every synchronous dependency already starter-ready); all other
 * services stay design-only and are never silently substituted. The Python
 * checker in delivery/pipeline/check.py recomputes the same plan and digest.
 */
final class DeploymentPlanner
{
    private const JSON = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;
    private const MAX_TARGETS = 12;
    private const MAX_SERVICES = 40;
    private const MAX_WAVES = 40;
    private const ENV_ORDER = ['development' => 0, 'staging' => 1, 'production' => 2];
    /** Canonical stacks with starter templates (mirrors Planner\\Acceptance). */
    private const STACKS = ['node', 'python', 'php', 'go', 'java', 'dotnet', 'rust', 'ruby'];
    /** Host targets a starter can run on (mirrors delivery/blueprints/scaffold.py HOSTS). */
    private const HOSTS = ['linux', 'macos', 'windows', 'containers'];

    /**
     * @param  array  $spec  Normalized blueprint: keys schema/targets/services (+events tolerated, ignored).
     * @param  array  $policy  Keys targets/require_approval_for_production/rollback_enabled.
     * @return array{digest:string,stages:array,blockers:array,receipts:array}
     */
    public static function plan(array $spec, array $policy): array
    {
        $normalized = self::normalizeSpec($spec);
        [$targets, $targetsById] = self::normalizePolicy($policy);

        $services = $normalized['services'];
        $dependencies = [];
        foreach ($services as $service) {
            $dependencies[$service['id']] = $service['dependsOn'];
        }
        $waves = self::waves($dependencies);
        $readiness = self::readiness($normalized, $waves);
        $serviceIds = array_column($services, 'id');

        $blockers = [];
        $hasHost = (bool) array_intersect($normalized['targets'], self::HOSTS);
        foreach ($services as $service) {
            if (! $readiness[$service['id']]['ready']) {
                $blockers[] = [
                    'code' => 'design-only-service',
                    'service' => $service['id'],
                    'detail' => $readiness[$service['id']]['reason'],
                ];
            }
        }
        if (! $hasHost) {
            $blockers[] = [
                'code' => 'no-supported-host-target',
                'service' => null,
                'detail' => 'No requested target is a supported starter host (linux, macos, windows, containers); every service lacks a runnable artifact.',
            ];
        }
        foreach ($normalized['targets'] as $target) {
            if (! isset($targetsById[$target])) {
                $blockers[] = [
                    'code' => 'unknown-target',
                    'service' => null,
                    'detail' => "Target $target is requested by the blueprint but has no environment in the deployment policy.",
                ];
            } elseif (! $targetsById[$target]['enabled']) {
                $blockers[] = [
                    'code' => 'disabled-target',
                    'service' => null,
                    'detail' => "Target $target is requested by the blueprint but its policy environment is disabled.",
                ];
            }
        }

        $artifactVerification = [];
        foreach ($services as $service) {
            $artifactVerification[] = [
                'service' => $service['id'],
                'mode' => $readiness[$service['id']]['mode'],
                'ready' => $readiness[$service['id']]['ready'],
            ];
        }

        $enabled = array_values(array_filter($targets, fn ($t) => $t['enabled']));
        usort($enabled, fn ($a, $b) => [self::ENV_ORDER[$a['environment']], $a['id']] <=> [self::ENV_ORDER[$b['environment']], $b['id']]);

        $productionApprovalRequired = $policy['require_approval_for_production'];
        $stages = [];
        $receipts = [];
        foreach ($enabled as $target) {
            $isProduction = $target['environment'] === 'production';
            $requiresApproval = $isProduction && $productionApprovalRequired;
            $stages[] = [
                'environment' => $target['environment'],
                'target' => $target['id'],
                'label' => $target['label'],
                'services' => $serviceIds,
                'waves' => $waves,
                'requires_approval' => $requiresApproval,
                'artifact_verification' => $artifactVerification,
                'rollback' => $policy['rollback_enabled'],
            ];
            if ($isProduction && ! $productionApprovalRequired) {
                $blockers[] = [
                    'code' => 'production-approval-policy-missing',
                    'service' => null,
                    'detail' => "Target {$target['id']} is a production environment but the policy does not require approval for production.",
                ];
            }
            $receipts[] = ['name' => "stage-{$target['environment']}-{$target['id']}-artifact-verification", 'required' => true, 'evidence' => 'pending'];
            $receipts[] = ['name' => "stage-{$target['environment']}-{$target['id']}-deployment", 'required' => true, 'evidence' => 'pending'];
            if ($requiresApproval) {
                $receipts[] = ['name' => "stage-production-{$target['id']}-approval", 'required' => true, 'evidence' => 'pending'];
            }
            if ($policy['rollback_enabled']) {
                $receipts[] = ['name' => "stage-{$target['environment']}-{$target['id']}-rollback-rehearsal", 'required' => true, 'evidence' => 'pending'];
            }
        }

        $plan = ['digest' => '', 'stages' => $stages, 'blockers' => $blockers, 'receipts' => $receipts];
        $plan['digest'] = hash('sha256', self::canonicalJson($plan, $normalized, $targets));

        return $plan;
    }

    /**
     * Canonical JSON bound to the output and its inputs, matching
     * delivery/pipeline/check.py: the normalized spec (key order schema,
     * targets, services, events; service keys id, stack, dependsOn, store,
     * protocol), the policy targets in declaration order, and the unsigned
     * plan with an empty digest. Reordering policy targets keeps the same
     * stages but changes the digest, as does any stack/store/protocol edit.
     */
    public static function canonicalJson(array $plan, ?array $spec = null, ?array $policyTargets = null): string
    {
        $unsigned = $plan;
        $unsigned['digest'] = '';

        return json_encode(['spec' => $spec, 'policy_targets' => $policyTargets, 'plan' => $unsigned], self::JSON);
    }

    private static function normalizeSpec(array $spec): array
    {
        self::exactKeys($spec, ['schema', 'targets', 'services'], ['events'], 'Blueprint spec');
        if ($spec['schema'] !== 'studio.project/v1') {
            self::invalid('Use schema studio.project/v1.');
        }
        $targets = self::identifiers($spec['targets'], 1, self::MAX_TARGETS, 'Blueprint targets');
        if (! is_array($spec['services']) || ! array_is_list($spec['services'])
            || count($spec['services']) < 1 || count($spec['services']) > self::MAX_SERVICES) {
            self::invalid('Blueprint services must be a list with 1 to '.self::MAX_SERVICES.' entries.');
        }
        if (array_key_exists('events', $spec) && $spec['events'] !== []
            && (! is_array($spec['events']) || ! array_is_list($spec['events']) || count($spec['events']) > 100)) {
            self::invalid('Blueprint events must be a list with 0 to 100 entries when present.');
        }

        $services = [];
        $seen = [];
        foreach ($spec['services'] as $i => $service) {
            $label = 'Service '.($i + 1);
            if (! is_array($service)) {
                self::invalid("$label must be an object.");
            }
            self::exactKeys($service, ['id', 'stack'], ['dependsOn', 'store', 'protocol'], $label);
            $service += ['dependsOn' => [], 'store' => 'none', 'protocol' => 'http'];
            $id = self::identifier($service['id'], "$label ID");
            if (preg_match('/\A(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\z/', $id)) {
                self::invalid("$label uses a reserved Windows device name.");
            }
            if (isset($seen[$id])) {
                self::invalid("$label repeats a service ID.");
            }
            $seen[$id] = true;
            if (! in_array($service['protocol'], ['http', 'grpc', 'worker'], true)) {
                self::invalid("$label protocol must be http, grpc or worker.");
            }
            $services[] = [
                'id' => $id,
                'stack' => self::identifier($service['stack'], "$label stack"),
                'dependsOn' => self::identifiers($service['dependsOn'], 0, 39, "$label dependencies"),
                'store' => self::identifier($service['store'], "$label store"),
                'protocol' => $service['protocol'],
            ];
        }
        foreach ($services as $service) {
            foreach ($service['dependsOn'] as $dependency) {
                if ($dependency === $service['id'] || ! isset($seen[$dependency])) {
                    self::invalid("Service {$service['id']} must depend only on other declared services.");
                }
            }
        }

        return ['schema' => 'studio.project/v1', 'targets' => $targets, 'services' => $services, 'events' => []];
    }

    /** @return array{0:array,1:array} normalized targets and an id-keyed lookup */
    private static function normalizePolicy(array $policy): array
    {
        self::exactKeys($policy, ['targets', 'require_approval_for_production', 'rollback_enabled'], [], 'Deployment policy');
        if (! is_array($policy['targets']) || ! array_is_list($policy['targets'])
            || count($policy['targets']) < 1 || count($policy['targets']) > self::MAX_TARGETS) {
            self::invalid('Deployment policy targets must be a list with 1 to '.self::MAX_TARGETS.' entries.');
        }
        if (! is_bool($policy['require_approval_for_production']) || ! is_bool($policy['rollback_enabled'])) {
            self::invalid('Deployment policy approval and rollback settings must be booleans.');
        }

        $targets = [];
        $byId = [];
        foreach ($policy['targets'] as $i => $target) {
            $label = 'Policy target '.($i + 1);
            if (! is_array($target)) {
                self::invalid("$label must be an object.");
            }
            self::exactKeys($target, ['id', 'label', 'environment', 'enabled'], [], $label);
            $id = self::identifier($target['id'], "$label ID");
            if (isset($byId[$id])) {
                self::invalid("$label repeats a target ID.");
            }
            if (! is_string($target['label']) || $target['label'] === '' || mb_strlen($target['label']) > 80
                || preg_match('/[\x00-\x1F\x7F]/', $target['label'])) {
                self::invalid("$label label must be visible text of at most 80 characters.");
            }
            if (! isset(self::ENV_ORDER[$target['environment']]) || ! is_string($target['environment'])) {
                self::invalid("$label environment must be development, staging or production.");
            }
            if (! is_bool($target['enabled'])) {
                self::invalid("$label enabled must be a boolean.");
            }
            $entry = ['id' => $id, 'label' => $target['label'], 'environment' => $target['environment'], 'enabled' => $target['enabled']];
            $targets[] = $entry;
            $byId[$id] = $entry;
        }

        return [$targets, $byId];
    }

    /** Wave-ordered readiness: a service is ready only if every synchronous dependency is ready. */
    private static function readiness(array $spec, array $waves): array
    {
        $hasHost = (bool) array_intersect($spec['targets'], self::HOSTS);
        $byId = [];
        foreach ($spec['services'] as $service) {
            $byId[$service['id']] = $service;
        }
        $ready = [];
        $readiness = [];
        foreach ($waves as $wave) {
            foreach ($wave as $id) {
                $service = $byId[$id];
                $reason = null;
                if (! $hasHost) {
                    $reason = 'No requested target is a supported starter host (linux, macos, windows, containers).';
                } elseif (! in_array($service['stack'], self::STACKS, true)) {
                    $reason = "Custom stack {$service['stack']} has no starter implementation and is never substituted.";
                } elseif ($service['protocol'] !== 'http') {
                    $reason = "Protocol {$service['protocol']} needs a separate implementation; only http starters exist.";
                } else {
                    foreach ($service['dependsOn'] as $dependency) {
                        if (! ($ready[$dependency] ?? false)) {
                            $reason = "Required dependency $dependency is design-only, so this service has no runnable artifact.";
                            break;
                        }
                    }
                }
                $ready[$id] = $reason === null;
                $readiness[$id] = [
                    'mode' => $reason === null ? 'starter' : 'design-only',
                    'ready' => $reason === null,
                    'reason' => $reason,
                ];
            }
        }

        return $readiness;
    }

    /** Remove each whole wave at once, mirroring Blueprint::waves ordering. */
    private static function waves(array $remaining): array
    {
        $waves = [];
        while ($remaining) {
            $ready = array_filter($remaining, fn ($deps) => ! array_intersect_key($remaining, array_flip($deps)));
            if (! $ready || count($waves) >= self::MAX_WAVES) {
                self::invalid('Synchronous dependency cycle detected. Break the cycle in dependsOn before planning.');
            }
            $waves[] = array_keys($ready);
            $remaining = array_diff_key($remaining, $ready);
        }

        return $waves;
    }

    private static function exactKeys(array $value, array $required, array $optional, string $label): void
    {
        if (array_diff_key($value, array_flip([...$required, ...$optional]))
            || array_diff_key(array_flip($required), $value)) {
            self::invalid("$label has missing or unexpected fields.");
        }
    }

    private static function identifiers(mixed $items, int $min, int $max, string $label): array
    {
        if (! is_array($items) || ! array_is_list($items) || count($items) < $min || count($items) > $max) {
            self::invalid("$label must be a list with $min to $max entries.");
        }
        $seen = [];
        $identifiers = [];
        foreach ($items as $item) {
            $id = self::identifier($item, $label);
            if (isset($seen[$id])) {
                self::invalid("$label must contain unique identifiers.");
            }
            $seen[$id] = true;
            $identifiers[] = $id;
        }

        return $identifiers;
    }

    private static function identifier(mixed $value, string $label): string
    {
        if (! is_string($value) || ! preg_match('/\A[a-z][a-z0-9-]{0,39}\z/', $value)) {
            self::invalid("$label must start with a lowercase letter and use at most 40 lowercase letters, digits or hyphens.");
        }
        if (preg_match('/(?:gh[pousr]_[\w-]{12,}|github_pat_|sk-[a-zA-Z0-9_-]{12,}|AKIA[A-Z0-9]{16}|BEGIN .*PRIVATE KEY|(?:password|passwd|secret|api[ _-]?key|authorization|access[ _-]?token)\s*[:=]\s*\S+|:\/\/[^\s\/]+:[^\s\/]+@)/i', $value)) {
            self::invalid('Remove possible credentials from the deployment input.');
        }

        return $value;
    }

    private static function invalid(string $message): never
    {
        throw new InvalidArgumentException($message);
    }
}
