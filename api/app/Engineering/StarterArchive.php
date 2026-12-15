<?php

namespace App\Engineering;

use App\Models\Project;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;
use ZipArchive;

/** Private, revision-bound source artifacts. Never extract or run their contents. */
final class StarterArchive
{
    private const MAX_BYTES = 16 * 1024 * 1024;

    private const MAX_EXPANDED = 32 * 1024 * 1024;

    private const MAX_ENTRY = 2 * 1024 * 1024;

    private const MAX_FILES = 1024;

    // Match the fixed entry points in the offline scaffolder. In particular,
    // check_http.py is a helper, never evidence of a Python service.
    private const ENTRY_POINTS = [
        'node' => 'server.js', 'python' => 'server.py', 'php' => 'router.php', 'go' => 'main.go',
        'java' => 'Main.java', 'dotnet' => 'Program.cs', 'rust' => 'main.rs', 'ruby' => 'server.rb',
    ];

    /** Return only the approved, normalized spec. No brief, account, source or task metadata. */
    public static function specification(Project $project, int $revision, string $digest): ?array
    {
        $meta = $project->meta;
        $blueprint = $meta['blueprint'] ?? null;
        $approval = $meta['approved_design'] ?? [];
        $spec = $blueprint['spec'] ?? null;
        if (! in_array($project->stage, ['awaiting_harness', 'handoff_review'], true)
            || ($approval['owner'] ?? null) !== $project->user_id || ($approval['revision'] ?? null) !== $revision
            || ($approval['digest'] ?? null) !== $digest
            || ($meta['revision'] ?? null) !== $revision || ($blueprint['digest'] ?? null) !== $digest
            || ! is_array($spec) || ! hash_equals(hash('sha256', self::encode($spec)), $digest)) {
            return null;
        }
        try {
            $analysis = Blueprint::analyze($spec);
        } catch (ValidationException) {
            return null;
        }

        return $analysis['spec'] === $spec && $analysis['digest'] === $digest ? $spec : null;
    }

    public static function encode(array $spec): string
    {
        return json_encode($spec, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    public static function path(Project $project, int $revision, string $digest): string
    {
        return $project->path("artifacts/starter-v{$revision}-{$digest}.zip");
    }

    public static function matches(array $starter, int $revision, string $digest): bool
    {
        return ($starter['revision'] ?? null) === $revision && ($starter['digest'] ?? null) === $digest;
    }

    /** Verify the exact bounded bytes that will be sent, without reopening a path after the lock. */
    public static function contents(Project $project, int $revision, string $digest): ?string
    {
        $starter = $project->meta['starter'] ?? [];
        if (($starter['status'] ?? null) !== 'ready' || ! self::matches($starter, $revision, $digest)
            || ! is_int($starter['bytes'] ?? null) || $starter['bytes'] < 1 || $starter['bytes'] > self::MAX_BYTES
            || ! is_string($starter['sha256'] ?? null)) {
            return null;
        }
        try {
            $file = Storage::disk('local')->path(self::path($project, $revision, $digest));
            if (! is_file($file) || is_link($file)) {
                return null;
            }
            $bytes = file_get_contents($file, false, null, 0, $starter['bytes'] + 1);

            return is_string($bytes) && strlen($bytes) === $starter['bytes']
                && hash_equals($starter['sha256'], hash('sha256', $bytes)) ? $bytes : null;
        } catch (Throwable) {
            return null;
        }
    }

    private static function requireValid(bool $valid): void
    {
        if (! $valid) {
            throw new RuntimeException('Invalid starter archive.');
        }
    }

    private static function safeName(string $name): bool
    {
        if (strlen($name) > 240 || ! preg_match('~\A[A-Za-z0-9._+@-]+(?:/[A-Za-z0-9._+@-]+)*\z~', $name)) {
            return false;
        }
        foreach (explode('/', $name) as $part) {
            if (str_ends_with($part, '.') || preg_match('/\A(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|\z)/i', $part)) {
                return false;
            }
        }

        return true;
    }

    /** Ignore JSON object key order, preserving every scalar type and list order. */
    private static function sorted(mixed $value): mixed
    {
        if (is_object($value)) {
            $fields = (array) $value;
            ksort($fields);

            return (object) array_map(self::sorted(...), $fields);
        }

        return is_array($value) ? array_map(self::sorted(...), $value) : $value;
    }

    /** Validate every ZIP member and its receipt before any ready state is written. */
    public static function inspect(string $path, array $spec, string $digest): array
    {
        clearstatcache(true, $path);
        self::requireValid(is_file($path) && ! is_link($path) && filesize($path) > 0 && filesize($path) <= self::MAX_BYTES);
        $zip = new ZipArchive;
        self::requireValid($zip->open($path, ZipArchive::RDONLY | ZipArchive::CHECKCONS) === true);
        try {
            self::requireValid($zip->numFiles >= 4 && $zip->numFiles <= self::MAX_FILES);
            $hashes = $seen = $sources = [];
            $expected = array_column($spec['services'], 'stack', 'id');
            $total = 0;
            $manifest = $blueprint = null;
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $entry = $zip->statIndex($i);
                $name = $entry['name'] ?? '';
                $size = $entry['size'] ?? -1;
                $key = strtolower($name);
                self::requireValid(self::safeName($name) && ! isset($seen[$key])
                    && $size >= 0 && $size <= self::MAX_ENTRY && ($total += $size) <= self::MAX_EXPANDED
                    && ($entry['encryption_method'] ?? 0) === 0
                    && in_array($entry['comp_method'], [ZipArchive::CM_STORE, ZipArchive::CM_DEFLATE], true));
                $seen[$key] = true;
                self::requireValid($zip->getExternalAttributesIndex($i, $os, $attributes));
                // Reject symbolic links, special files and explicit directory entries.
                self::requireValid(in_array(($attributes >> 16) & 0170000, [0, 0100000], true));
                $bytes = $zip->getFromIndex($i, self::MAX_ENTRY + 1);
                self::requireValid(is_string($bytes) && strlen($bytes) === $size && crc32($bytes) === $entry['crc']);
                if ($name === 'manifest.json') {
                    $manifest = json_decode($bytes, true, 32, JSON_THROW_ON_ERROR);

                    continue;
                }
                if ($name === 'blueprint.json') {
                    $blueprint = json_decode($bytes, false, 32, JSON_THROW_ON_ERROR);
                }
                if (str_ends_with($name, 'README.md')) {
                    self::requireValid(trim($bytes) !== '');
                }
                if (str_starts_with($name, 'services/')) {
                    $parts = explode('/', $name, 3);
                    self::requireValid(count($parts) === 3 && isset($expected[$parts[1]]));
                    if (in_array($parts[2], self::ENTRY_POINTS, true)) {
                        self::requireValid($parts[2] === (self::ENTRY_POINTS[$expected[$parts[1]]] ?? null) && trim($bytes) !== '');
                        $sources[$parts[1]] = true;
                    }
                }
                $hashes[$name] = hash('sha256', $bytes);
            }
            $expectedBlueprint = json_decode(self::encode($spec), false, 32, JSON_THROW_ON_ERROR);
            self::requireValid(is_object($blueprint)
                && json_encode(self::sorted($blueprint), JSON_THROW_ON_ERROR) === json_encode(self::sorted($expectedBlueprint), JSON_THROW_ON_ERROR)
                && isset($hashes['README.md']) && ($manifest['schema'] ?? null) === 'studio.starter/v1'
                && ($manifest['digest'] ?? null) === $digest && is_array($manifest['files'] ?? null)
                && count($hashes) === count($manifest['files']) && is_array($manifest['services'] ?? null)
                && array_is_list($manifest['services']) && count($spec['services']) === count($manifest['services']));
            foreach ($hashes as $name => $hash) {
                self::requireValid(($manifest['files'][$name] ?? null) === $hash);
            }
            foreach ($manifest['services'] as $service) {
                $id = $service['id'] ?? null;
                self::requireValid(is_string($id) && isset($expected[$id], $hashes["services/{$id}/README.md"])
                    && ($service['stack'] ?? null) === $expected[$id]
                    && in_array($service['mode'] ?? null, ['starter', 'design-only'], true));
                self::requireValid(($service['mode'] === 'starter') === isset($sources[$id]));
                unset($expected[$id]);
            }
            self::requireValid(! $expected);

            return ['sha256' => hash_file('sha256', $path), 'bytes' => filesize($path)];
        } finally {
            $zip->close();
        }
    }
}
