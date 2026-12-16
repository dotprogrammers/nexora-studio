<?php

namespace App;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class AdminControl
{
    public const CINDY = 'control.cindy';
    private const SITE = 'control.site';
    private const REVISION = 'control.revision';
    private const INTEGRATIONS = 'control.integrations';
    private const AUDIT = 'control.audit';
    private const GRANTS = 'control.grants';
    private const LIMITS = 'control.limits';
    private const DEPLOYMENT = 'control.deployment';
    private const COPY = 'control.copy';

    public const DEFAULT_SITE = [
        'brand' => 'Nexora Studio',
        'hero' => 'Virtual office',
        'intro' => 'Follow projects and the people working on them.',
        'accent' => '#7C3AED',
        'backgroundMotion' => true,
        'showArchitecture' => true,
        'showAgents' => true,
        'showTour' => true,
        'showRuns' => true,
        'defaultOffice' => 'full',
    ];

    public const CONNECTORS = [
        'github' => 'GitHub',
        'figma' => 'Figma',
        'apifox' => 'Apifox',
        'google-drive' => 'Google Drive',
        'google-sheets' => 'Google Sheets',
        'gmail' => 'Gmail',
        'google-play' => 'Google Play',
        'app-store' => 'App Store',
        'elevenlabs' => 'ElevenLabs',
        'device-simulator' => 'Device Simulator',
    ];

    // Legacy public strings. `/api/site` gains `copy` with these defaults so
    // existing embeds keep rendering the same text until an admin edits it.
    public const DEFAULT_COPY = [
        'hero_subtitle' => 'Follow projects and the people working on them.',
        'demo_notice' => 'Only sample data is used. Keep real data out.',
        'empty_projects' => 'No projects yet',
        'footer_note' => 'Delivery report',
    ];

    public const DEFAULT_ROLES = [
        ['id' => 'admin', 'label' => 'Administrator', 'enabled' => true],
        ['id' => 'member', 'label' => 'Member', 'enabled' => true],
        ['id' => 'viewer', 'label' => 'Viewer', 'enabled' => true],
    ];

    public const DEFAULT_LIMITS = [
        'spend_cap_usd_per_project' => null,
        'spend_cap_usd_per_month' => null,
        'max_concurrent_jobs' => 10,
    ];

    // Empty targets are a valid stored policy (nothing deployable). Feed a
    // deployment with at least one target to DeploymentPlanner::plan().
    public const DEFAULT_DEPLOYMENT = [
        'targets' => [],
        'require_approval_for_production' => true,
        'rollback_enabled' => true,
    ];

    private const ENVIRONMENTS = ['development', 'staging', 'production'];

    // Preserve the pre-existing verified route on first install. Invalid stored policy fails closed.
    public static function enabled(?string $value): bool
    {
        return $value === null || json_decode($value, true) === true;
    }

    private static function save(string $key, mixed $value): void
    {
        DB::table('settings')->upsert([
            ['name' => $key, 'value' => json_encode($value, JSON_THROW_ON_ERROR)],
        ], ['name'], ['value']);
    }

    private static function siteFields(array $stored): array
    {
        return array_replace(self::DEFAULT_SITE, array_intersect_key($stored, self::DEFAULT_SITE), ['defaultOffice' => 'full']);
    }

    public function site(): array
    {
        $rows = DB::table('settings')->whereIn('name', [self::SITE, self::COPY])->pluck('value', 'name');

        return [
            ...self::siteFields(json_decode($rows[self::SITE] ?? '{}', true, flags: JSON_THROW_ON_ERROR)),
            'copy' => self::copyFields(json_decode($rows[self::COPY] ?? '{}', true, flags: JSON_THROW_ON_ERROR)),
        ];
    }

    private static function visibleText(mixed $value, int $max): bool
    {
        return is_string($value) && mb_strlen($value) <= $max
            && ! preg_match('~[<>]|[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]|//~', $value);
    }

    private static function identifier(mixed $value): ?string
    {
        return is_string($value) && mb_strlen($value) <= 120
            && preg_match('/\A[A-Za-z0-9][A-Za-z0-9._-]*\z/', $value) ? $value : null;
    }

    private static function copyFields(array $stored): array
    {
        $copy = self::DEFAULT_COPY;
        foreach ($copy as $key => $fallback) {
            if (isset($stored[$key]) && self::visibleText($stored[$key], 260)) {
                $copy[$key] = $stored[$key];
            }
        }

        return $copy;
    }

    private static function grantsFields(array $stored): array
    {
        $roles = [];
        $seen = [];
        foreach (is_array($stored['roles'] ?? null) ? $stored['roles'] : [] as $row) {
            $id = is_array($row) ? self::identifier($row['id'] ?? null) : null;
            if ($id === null || isset($seen[$id]) || ! self::visibleText($row['label'] ?? null, 120)) {
                continue;
            }
            $seen[$id] = true;
            $roles[] = ['id' => $id, 'label' => $row['label'], 'enabled' => ($row['enabled'] ?? false) === true];
            if (count($roles) >= 64) {
                break;
            }
        }
        $connectors = [];
        $storedConnectors = is_array($stored['connectors'] ?? null) ? $stored['connectors'] : [];
        foreach (self::CONNECTORS as $id => $label) {
            $row = collect($storedConnectors)->first(fn ($item) => is_array($item) && ($item['id'] ?? null) === $id) ?? [];
            $connectors[] = [
                'id' => $id, 'enabled' => ($row['enabled'] ?? false) === true,
                'scope' => self::visibleText($row['scope'] ?? null, 120) ? $row['scope'] : '',
            ];
        }

        return ['roles' => $roles ?: self::DEFAULT_ROLES, 'connectors' => $connectors];
    }

    private static function limitsFields(array $stored): array
    {
        $limits = self::DEFAULT_LIMITS;
        foreach (['spend_cap_usd_per_project', 'spend_cap_usd_per_month'] as $key) {
            $value = $stored[$key] ?? null;
            $limits[$key] = is_numeric($value) && is_finite((float) $value) && (float) $value >= 0 ? (float) $value : null;
        }
        $jobs = $stored['max_concurrent_jobs'] ?? null;
        $limits['max_concurrent_jobs'] = is_int($jobs) && $jobs >= 1 && $jobs <= 100 ? $jobs : self::DEFAULT_LIMITS['max_concurrent_jobs'];

        return $limits;
    }

    private static function deploymentFields(array $stored): array
    {
        $targets = [];
        $seen = [];
        foreach (is_array($stored['targets'] ?? null) ? $stored['targets'] : [] as $row) {
            $id = is_array($row) ? self::identifier($row['id'] ?? null) : null;
            if ($id === null || isset($seen[$id]) || ! self::visibleText($row['label'] ?? null, 120)
                || ! in_array($row['environment'] ?? null, self::ENVIRONMENTS, true)) {
                continue;
            }
            $seen[$id] = true;
            $targets[] = [
                'id' => $id, 'label' => $row['label'], 'environment' => $row['environment'],
                'enabled' => ($row['enabled'] ?? false) === true,
            ];
            if (count($targets) >= 16) {
                break;
            }
        }

        return [
            'targets' => $targets,
            'require_approval_for_production' => array_key_exists('require_approval_for_production', $stored)
                ? $stored['require_approval_for_production'] === true : self::DEFAULT_DEPLOYMENT['require_approval_for_production'],
            'rollback_enabled' => array_key_exists('rollback_enabled', $stored)
                ? $stored['rollback_enabled'] === true : self::DEFAULT_DEPLOYMENT['rollback_enabled'],
        ];
    }

    // Read policy metadata only. Account identifiers and credentials have distinct sealed rows.
    public function view(): array
    {
        $rows = DB::table('settings')->whereIn('name', [
            self::REVISION, self::SITE, self::INTEGRATIONS, self::AUDIT, self::CINDY,
            self::GRANTS, self::LIMITS, self::DEPLOYMENT, self::COPY,
        ])->pluck('value', 'name')->map(fn ($raw) => json_decode($raw, true, flags: JSON_THROW_ON_ERROR));
        $settings = Studio::settings();
        $verified = $settings['verified_model'];
        $available = ReviewHeartbeat::available();
        $enabled = $rows->get(self::CINDY, true) === true;
        $integrations = [];
        foreach (self::CONNECTORS as $id => $label) {
            $policy = $rows[self::INTEGRATIONS][$id] ?? [];
            $integrations[] = [
                'id' => $id, 'label' => $label, 'enabled' => $policy['enabled'] ?? false,
                'account' => '', 'scope' => $policy['scope'] ?? '',
                'configured' => $policy['configured'] ?? false,
                'updatedAt' => $policy['updatedAt'] ?? null,
            ];
        }

        return [
            'revision' => $rows[self::REVISION] ?? 0,
            'site' => self::siteFields($rows[self::SITE] ?? []),
            'copy' => self::copyFields($rows[self::COPY] ?? []),
            'grants' => self::grantsFields($rows[self::GRANTS] ?? []),
            'limits' => self::limitsFields($rows[self::LIMITS] ?? []),
            'deployment' => self::deploymentFields($rows[self::DEPLOYMENT] ?? []),
            'cindy' => [
                'enabled' => $enabled, 'verifiedModel' => $verified,
                'available' => $available, 'reviewReady' => $enabled && $available && $settings['allow_ai'],
            ],
            'integrations' => $integrations,
            'audit' => array_map(fn ($event) => [
                'at' => $event['at'], 'actor' => $event['actor'], 'action' => $event['action'],
            ], $rows[self::AUDIT] ?? []),
        ];
    }

    public function update(array $patch, int $actor): array
    {
        return DB::transaction(function () use ($patch, $actor) {
            // The primary key also serializes simultaneous first writes on a fresh database.
            DB::table('settings')->insertOrIgnore(['name' => self::REVISION, 'value' => '0']);
            $revision = DB::table('settings')->where('name', self::REVISION)->lockForUpdate()->value('value');
            abort_unless(json_decode($revision, true, flags: JSON_THROW_ON_ERROR) === $patch['revision'],
                409, 'Controls changed. Refresh before saving.');

            $current = $this->view();
            $at = now()->toISOString();
            $actions = [];
            if (isset($patch['site'])) {
                self::save(self::SITE, array_replace($current['site'], $patch['site']));
                $actions[] = 'Site controls updated';
            }
            if (isset($patch['cindy'])) {
                self::save(self::CINDY, $patch['cindy']['enabled']);
                $actions[] = $patch['cindy']['enabled'] ? 'Cindy reviews enabled' : 'Cindy reviews paused';
            }
            if (isset($patch['integrations'])) {
                $policies = [];
                foreach ($current['integrations'] as $item) {
                    $policies[$item['id']] = array_intersect_key($item, array_flip(['enabled', 'scope', 'configured', 'updatedAt']));
                }
                foreach ($patch['integrations'] as $item) {
                    $id = $item['id'];
                    $accountKey = 'control.account.'.$id;
                    $secretKey = 'control.secret.'.$id;
                    $configured = $policies[$id]['configured'];
                    $action = 'policy updated';
                    if ($item['clearSecret'] ?? false) {
                        DB::table('settings')->whereIn('name', [$secretKey, $accountKey])->delete();
                        $configured = false;
                        $action = 'credential cleared';
                    } elseif (isset($item['secret'])) {
                        self::save($secretKey, Crypt::encryptString($item['secret']));
                        $action = $configured ? 'credential rotated' : 'credential stored';
                        $configured = true;
                    }
                    // Blank is the write-only placeholder on subsequent policy-only edits.
                    if (empty($item['clearSecret']) && ($item['account'] ?? '') !== '') {
                        self::save($accountKey, Crypt::encryptString($item['account']));
                    }
                    $policies[$id] = [
                        'enabled' => $item['enabled'], 'scope' => $item['scope'] ?? '',
                        'configured' => $configured, 'updatedAt' => $at,
                    ];
                    $actions[] = self::CONNECTORS[$id].' '.$action;
                }
                self::save(self::INTEGRATIONS, $policies);
            }
            if (isset($patch['grants'])) {
                $grants = $current['grants'];
                if (isset($patch['grants']['roles'])) {
                    $grants['roles'] = $patch['grants']['roles'];
                }
                foreach ($patch['grants']['connectors'] ?? [] as $item) {
                    foreach ($grants['connectors'] as $index => $row) {
                        if ($row['id'] === $item['id']) {
                            $grants['connectors'][$index] = [
                                'id' => $item['id'], 'enabled' => $item['enabled'],
                                'scope' => $item['scope'] ?? $row['scope'],
                            ];
                        }
                    }
                }
                self::save(self::GRANTS, $grants);
                $actions[] = 'Access grants updated';
            }
            if (isset($patch['limits'])) {
                self::save(self::LIMITS, array_replace($current['limits'], $patch['limits']));
                $actions[] = 'Spending limits updated';
            }
            if (isset($patch['deployment'])) {
                self::save(self::DEPLOYMENT, array_replace($current['deployment'], $patch['deployment']));
                $actions[] = 'Deployment policy updated';
            }
            if (isset($patch['copy'])) {
                self::save(self::COPY, array_replace($current['copy'], $patch['copy']));
                $actions[] = 'Homepage copy updated';
            }
            $event = ['at' => $at, 'actor' => 'Administrator #'.$actor, 'action' => implode(' · ', $actions)];
            self::save(self::AUDIT, array_slice([$event, ...$current['audit']], 0, 500));
            self::save(self::REVISION, $patch['revision'] + 1);

            return $this->view();
        });
    }

    /** Latest 500 audit rows, re-sanitized. Anything credential-shaped is dropped, never echoed. */
    public function auditExport(): array
    {
        $raw = DB::table('settings')->where('name', self::AUDIT)->value('value');
        $rows = json_decode($raw ?? '[]', true, flags: JSON_THROW_ON_ERROR);
        $safe = [];
        foreach (is_array($rows) ? $rows : [] as $event) {
            if (! is_array($event) || ! self::visibleText($event['at'] ?? null, 64)
                || ! self::visibleText($event['actor'] ?? null, 120) || ! self::visibleText($event['action'] ?? null, 500)) {
                continue;
            }
            try {
                Studio::note($event['actor']);
                Studio::note($event['action']);
            } catch (\Throwable) {
                continue;
            }
            $safe[] = ['at' => $event['at'], 'actor' => $event['actor'], 'action' => $event['action']];
            if (count($safe) >= 500) {
                break;
            }
        }

        return $safe;
    }
}
