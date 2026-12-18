<?php

namespace App;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class AdminControl
{
    public const CINDY = 'control.cindy';
    public const AI = 'control.ai';
    public const AI_KEY_PREFIX = 'control.ai.key.';
    public const AI_KINDS = ['cindy', 'openai', 'anthropic', 'google'];
    private const AI_PROVIDER_PATTERN = '/\A[A-Za-z0-9][A-Za-z0-9._-]{0,59}\z/';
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

    // Default AI catalog served until an administrator saves control.ai. The
    // cindy provider points at the local loopback review bridge.
    public const DEFAULT_AI = [
        'default_provider' => 'cindy',
        'default_model' => 'openai/gpt-5.6-luna',
        'providers' => [
            [
                'id' => 'cindy', 'label' => 'Cindy', 'kind' => 'cindy',
                'base_url' => 'http://127.0.0.1:3456', 'enabled' => true,
                'models' => [
                    ['id' => 'openai/gpt-5.6-luna', 'label' => 'GPT-5.6 Luna', 'vision' => false, 'context_window' => 128000, 'max_output' => 16000, 'temperature' => null, 'enabled' => true],
                    ['id' => 'google/gemini-3.6-flash', 'label' => 'Gemini 3.6 Flash', 'vision' => true, 'context_window' => 1000000, 'max_output' => 16000, 'temperature' => null, 'enabled' => true],
                    ['id' => 'deepseek/deepseek-v4-flash', 'label' => 'DeepSeek V4 Flash', 'vision' => false, 'context_window' => 128000, 'max_output' => 16000, 'temperature' => null, 'enabled' => true],
                ],
            ],
        ],
    ];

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

    /** A provider base URL. Cindy-kind providers are restricted to loopback http. */
    public static function validAiBaseUrl(mixed $value, mixed $kind): bool
    {
        if (! is_string($value) || $value === '' || mb_strlen($value) > 300
            || preg_match('~[<>]|[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\s]~', $value)) {
            return false;
        }
        try {
            Studio::note($value);
        } catch (\Throwable) {
            return false;
        }
        $parts = parse_url($value);
        if (! is_array($parts) || ! isset($parts['scheme'], $parts['host']) || $parts['host'] === ''
            || isset($parts['user']) || isset($parts['pass'])) {
            return false;
        }
        $scheme = strtolower($parts['scheme']);
        if ($scheme !== 'http' && $scheme !== 'https') {
            return false;
        }
        if ($kind === 'cindy') {
            return $scheme === 'http'
                && in_array(strtolower($parts['host']), ['127.0.0.1', 'localhost', '[::1]', '::1'], true);
        }

        return true;
    }

    private static function aiKeyIds(): array
    {
        $ids = [];
        foreach (DB::table('settings')->where('name', 'like', self::AI_KEY_PREFIX.'%')->pluck('name') as $name) {
            $ids[] = substr((string) $name, strlen(self::AI_KEY_PREFIX));
        }

        return $ids;
    }

    private static function aiShape(array $catalog, array $configured): array
    {
        $providers = [];
        foreach ($catalog['providers'] as $provider) {
            $providers[] = [
                'id' => $provider['id'], 'label' => $provider['label'], 'kind' => $provider['kind'],
                'base_url' => $provider['base_url'], 'enabled' => $provider['enabled'],
                'models' => $provider['models'],
                'configured' => in_array($provider['id'], $configured, true),
            ];
        }

        return [
            'default_provider' => $catalog['default_provider'],
            'default_model' => $catalog['default_model'],
            'providers' => $providers,
        ];
    }

    /**
     * Sanitize a stored control.ai row into the view-shaped catalog. Tampered
     * rows degrade to safe defaults or drop invalid entries. `$present` is
     * true only when a valid stored catalog was accepted (not the defaults).
     */
    public static function aiCatalog(?string $raw, &$present = null): array
    {
        $present = false;
        $configured = self::aiKeyIds();
        $stored = is_string($raw) ? json_decode($raw, true) : null;
        if (! is_array($stored)) {
            return self::aiShape(self::DEFAULT_AI, $configured);
        }
        $providers = [];
        $seen = [];
        foreach (is_array($stored['providers'] ?? null) ? $stored['providers'] : [] as $row) {
            if (! is_array($row) || count($providers) >= 20) {
                continue;
            }
            $id = $row['id'] ?? null;
            $label = $row['label'] ?? null;
            $kind = $row['kind'] ?? null;
            if (! is_string($id) || ! preg_match(self::AI_PROVIDER_PATTERN, $id) || isset($seen[$id])
                || ! self::visibleText($label, 80) || ! is_string($kind) || ! in_array($kind, self::AI_KINDS, true)
                || ! self::validAiBaseUrl($row['base_url'] ?? null, $kind)) {
                continue;
            }
            $models = [];
            $seenModels = [];
            foreach (is_array($row['models'] ?? null) ? $row['models'] : [] as $model) {
                if (! is_array($model) || count($models) >= 80) {
                    continue;
                }
                $mid = $model['id'] ?? null;
                $mlabel = $model['label'] ?? null;
                $vision = $model['vision'] ?? null;
                $enabled = $model['enabled'] ?? null;
                $context = $model['context_window'] ?? null;
                $output = $model['max_output'] ?? null;
                if (! is_string($mid) || $mid === '' || mb_strlen($mid) > 120 || ! preg_match('/\S/u', $mid)
                    || ! self::visibleText($mid, 120) || isset($seenModels[$mid])
                    || ! self::visibleText($mlabel, 120) || ! is_bool($vision) || ! is_bool($enabled)
                    || ! is_int($context) || $context < 0 || $context > 2000000
                    || ! is_int($output) || $output < 0 || $output > 500000) {
                    continue;
                }
                $temperature = $model['temperature'] ?? null;
                if ($temperature !== null) {
                    if (! is_numeric($temperature) || ! is_finite((float) $temperature)
                        || (float) $temperature < 0 || (float) $temperature > 2) {
                        continue;
                    }
                    $temperature = (float) $temperature;
                }
                $seenModels[$mid] = true;
                $models[] = [
                    'id' => $mid, 'label' => $mlabel, 'vision' => $vision,
                    'context_window' => $context, 'max_output' => $output,
                    'temperature' => $temperature, 'enabled' => $enabled,
                ];
            }
            $seen[$id] = true;
            $providers[] = [
                'id' => $id, 'label' => $label, 'kind' => $kind, 'base_url' => $row['base_url'],
                'enabled' => ($row['enabled'] ?? false) === true, 'models' => $models,
            ];
        }
        if ($providers === []) {
            return self::aiShape(self::DEFAULT_AI, $configured);
        }
        $defaultProvider = $stored['default_provider'] ?? null;
        $defaultModel = $stored['default_model'] ?? null;
        $selected = null;
        if (is_string($defaultProvider)) {
            foreach ($providers as $candidate) {
                if ($candidate['id'] === $defaultProvider) {
                    $selected = $candidate;
                    break;
                }
            }
        }
        if ($selected === null) {
            $defaultProvider = null;
            $defaultModel = null;
        } else {
            $defaultProvider = $selected['id'];
            $enabled = false;
            if (is_string($defaultModel)) {
                foreach ($selected['models'] as $model) {
                    if ($model['id'] === $defaultModel && $model['enabled'] === true) {
                        $enabled = true;
                        break;
                    }
                }
            }
            if (! $enabled) {
                $defaultModel = null;
            }
        }
        $present = true;

        return self::aiShape([
            'default_provider' => $defaultProvider, 'default_model' => $defaultModel, 'providers' => $providers,
        ], $configured);
    }

    public function ai(): array
    {
        $raw = DB::table('settings')->where('name', self::AI)->value('value');

        return self::aiCatalog($raw === null ? null : (string) $raw);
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
            'ai' => $settings['ai'],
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
            if (isset($patch['ai'])) {
                $ai = $current['ai'];
                if (array_key_exists('default_provider', $patch['ai'])) {
                    $ai['default_provider'] = $patch['ai']['default_provider'];
                }
                if (array_key_exists('default_model', $patch['ai'])) {
                    $ai['default_model'] = $patch['ai']['default_model'];
                }
                $providers = [];
                foreach ($ai['providers'] as $provider) {
                    unset($provider['configured']);
                    $providers[$provider['id']] = $provider;
                }
                if (isset($patch['ai']['providers'])) {
                    $providers = [];
                    $kept = [];
                    foreach ($patch['ai']['providers'] as $provider) {
                        $id = $provider['id'];
                        $kept[] = $id;
                        if (($provider['clear_key'] ?? false) === true) {
                            DB::table('settings')->where('name', self::AI_KEY_PREFIX.$id)->delete();
                        } elseif (isset($provider['api_key'])) {
                            self::save(self::AI_KEY_PREFIX.$id, Crypt::encryptString($provider['api_key']));
                        }
                        $models = [];
                        foreach ($provider['models'] as $model) {
                            $models[] = [
                                'id' => $model['id'], 'label' => $model['label'], 'vision' => $model['vision'],
                                'context_window' => $model['context_window'], 'max_output' => $model['max_output'],
                                'temperature' => $model['temperature'] === null ? null : (float) $model['temperature'],
                                'enabled' => $model['enabled'],
                            ];
                        }
                        $providers[] = [
                            'id' => $id, 'label' => $provider['label'], 'kind' => $provider['kind'],
                            'base_url' => $provider['base_url'], 'enabled' => $provider['enabled'],
                            'models' => $models,
                        ];
                    }
                    // Removing a provider also removes its sealed key so a later re-add starts clean.
                    foreach (self::aiKeyIds() as $existing) {
                        if (! in_array($existing, $kept, true)) {
                            DB::table('settings')->where('name', self::AI_KEY_PREFIX.$existing)->delete();
                        }
                    }
                } else {
                    $providers = array_values($providers);
                }
                self::save(self::AI, [
                    'default_provider' => $ai['default_provider'],
                    'default_model' => $ai['default_model'],
                    'providers' => $providers,
                ]);
                $actions[] = 'AI providers and models updated';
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
