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

    public const DEFAULT_SITE = [
        'brand' => 'Studio',
        'hero' => 'Virtual office',
        'intro' => 'Follow projects and the people working on them.',
        'accent' => '#ff792f',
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
        $raw = DB::table('settings')->where('name', self::SITE)->value('value');

        return self::siteFields(json_decode($raw ?? '{}', true, flags: JSON_THROW_ON_ERROR));
    }

    // Read policy metadata only. Account identifiers and credentials have distinct sealed rows.
    public function view(): array
    {
        $rows = DB::table('settings')->whereIn('name', [
            self::REVISION, self::SITE, self::INTEGRATIONS, self::AUDIT, self::CINDY,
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
            $event = ['at' => $at, 'actor' => 'Administrator #'.$actor, 'action' => implode(' · ', $actions)];
            self::save(self::AUDIT, array_slice([$event, ...$current['audit']], 0, 50));
            self::save(self::REVISION, $patch['revision'] + 1);

            return $this->view();
        });
    }
}
