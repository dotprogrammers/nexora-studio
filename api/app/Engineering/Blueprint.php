<?php

namespace App\Engineering;

use App\Engineering\Planner\Acceptance;
use App\Studio;
use Illuminate\Validation\ValidationException;
use JsonException;
use stdClass;

/** Plan a design without running project code, resolving packages or contacting a provider. */
final class Blueprint
{
    private const MAX_BYTES = 65536;
    private const JSON = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;

    /** Use on the original nonempty multipart string before any associative JSON decoding. */
    public static function fromJson(string $json): array
    {
        if (strlen($json) > self::MAX_BYTES) {
            self::invalid('The blueprint must fit within 64 KiB.');
        }
        try {
            $root = json_decode($json, false, 8, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            self::invalid('The blueprint must be valid JSON in the Studio project format.');
        }
        if (! $root instanceof stdClass) {
            self::invalid('The blueprint must be a JSON object.');
        }
        // Preserve the difference between {} and [] even for empty or numeric-keyed collections.
        $spec = get_object_vars($root);
        foreach (['services', 'events'] as $key) {
            if (is_array($spec[$key] ?? null)) {
                foreach ($spec[$key] as $i => $entry) {
                    if (! $entry instanceof stdClass) {
                        self::invalid('Each service and event must be a JSON object.');
                    }
                    $spec[$key][$i] = get_object_vars($entry);
                }
            }
        }

        return self::analyze($spec);
    }

    public static function analyze(array $spec): array
    {
        self::object($spec, ['schema', 'targets', 'services'], ['events'], 'Blueprint');
        if ($spec['schema'] !== 'studio.project/v1') {
            self::invalid('Use schema studio.project/v1.');
        }
        $spec += ['events' => []];
        $targets = self::identifiers($spec['targets'], 1, 12, 'Targets');
        self::collection($spec['services'], 1, 40, 'Services');
        self::collection($spec['events'], 0, 100, 'Events');
        $services = $dependencies = $events = $edges = [];
        foreach ($spec['services'] as $i => $service) {
            $label = 'Service '.($i + 1);
            self::object($service, ['id', 'stack'], ['dependsOn', 'store', 'protocol'], $label);
            $service += ['dependsOn' => [], 'store' => 'none', 'protocol' => 'http'];
            $id = self::identifier($service['id'], "$label ID");
            if (preg_match('/\A(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\z/', $id)) {
                self::invalid("$label uses a reserved Windows device name.");
            }
            if (isset($dependencies[$id])) {
                self::invalid("$label repeats a service ID.");
            }
            if (! in_array($service['protocol'], ['http', 'grpc', 'worker'], true)) {
                self::invalid("$label protocol must be http, grpc or worker.");
            }
            $dependencies[$id] = self::identifiers($service['dependsOn'], 0, 39, "$label dependencies");
            $services[] = [
                'id' => $id,
                'stack' => self::identifier($service['stack'], "$label stack"),
                'dependsOn' => $dependencies[$id],
                'store' => self::identifier($service['store'], "$label store"),
                'protocol' => $service['protocol'],
            ];
        }
        foreach ($services as $i => $service) {
            foreach ($service['dependsOn'] as $dependency) {
                if ($dependency === $service['id'] || ! isset($dependencies[$dependency])) {
                    self::invalid('Service '.($i + 1).' must depend only on other declared services.');
                }
            }
        }
        foreach ($spec['events'] as $i => $event) {
            $label = 'Event '.($i + 1);
            self::object($event, ['from', 'to', 'topic'], [], $label);
            $from = self::identifier($event['from'], "$label source");
            $to = self::identifier($event['to'], "$label destination");
            $topic = self::identifier($event['topic'], "$label topic");
            if ($from === $to || ! isset($dependencies[$from], $dependencies[$to])) {
                self::invalid("$label must connect two different declared services.");
            }
            if (isset($edges[$from][$to][$topic])) {
                self::invalid("$label repeats a source, destination and topic.");
            }
            $edges[$from][$to][$topic] = true;
            $events[] = compact('from', 'to', 'topic');
        }
        // The input limit applies before adding defaults. fromJson also counts original whitespace.
        if (strlen(json_encode($spec, self::JSON)) > self::MAX_BYTES) {
            self::invalid('The blueprint must fit within 64 KiB.');
        }
        $normalized = ['schema' => $spec['schema'], 'targets' => $targets, 'services' => $services, 'events' => $events];
        $waves = self::waves($dependencies);
        $loops = self::eventLoops(array_keys($dependencies), $edges);

        return [
            'spec' => $normalized,
            'digest' => hash('sha256', json_encode($normalized, self::JSON)),
            'waves' => $waves,
            'warnings' => Acceptance::warnings($normalized, $loops),
            'checks' => Acceptance::checks($normalized),
        ];
    }

    private static function object(mixed $value, array $required, array $optional, string $label): void
    {
        if (! is_array($value) || array_diff_key($value, array_flip([...$required, ...$optional]))
            || array_diff_key(array_flip($required), $value)) {
            self::invalid("$label has missing or unexpected fields.");
        }
    }

    private static function collection(mixed $value, int $min, int $max, string $label): void
    {
        if (! is_array($value) || ! array_is_list($value) || count($value) < $min || count($value) > $max) {
            self::invalid("$label must be a list with $min to $max entries.");
        }
    }

    private static function identifiers(mixed $items, int $min, int $max, string $label): array
    {
        self::collection($items, $min, $max, $label);
        $seen = [];
        foreach ($items as $item) {
            $id = self::identifier($item, $label);
            if (isset($seen[$id])) {
                self::invalid("$label must contain unique identifiers.");
            }
            $seen[$id] = true;
        }

        return $items;
    }

    private static function identifier(mixed $value, string $label): string
    {
        if (! is_string($value) || ! preg_match('/\A[a-z][a-z0-9-]{0,39}\z/', $value)) {
            self::invalid("$label must start with a lowercase letter and use at most 40 lowercase letters, digits or hyphens.");
        }
        try {
            Studio::note($value);
        } catch (ValidationException) {
            self::invalid('Remove possible credentials from the blueprint.');
        }

        return $value;
    }

    /** Remove each whole wave at once so a later sibling cannot leap into its parent's wave. */
    private static function waves(array $remaining): array
    {
        $waves = [];
        while ($remaining) {
            $ready = array_filter($remaining, fn ($deps) => ! array_intersect_key($remaining, array_flip($deps)));
            if (! $ready) {
                self::invalid('Synchronous dependency cycle detected. Break the cycle in dependsOn before planning.');
            }
            $waves[] = array_keys($ready);
            $remaining = array_diff_key($remaining, $ready);
        }

        return $waves;
    }

    /** Mutually reachable services form one event loop group. Exclude downstream-only consumers. */
    private static function eventLoops(array $ids, array $edges): array
    {
        $reachable = $reported = $loops = [];
        foreach ($ids as $id) {
            $pending = array_keys($edges[$id] ?? []);
            while ($pending) {
                $next = array_pop($pending);
                if (! isset($reachable[$id][$next])) {
                    $reachable[$id][$next] = true;
                    array_push($pending, ...array_keys($edges[$next] ?? []));
                }
            }
        }
        foreach ($ids as $id) {
            if (! isset($reachable[$id][$id]) || isset($reported[$id])) {
                continue;
            }
            $loop = array_filter($ids, fn ($peer) => isset($reachable[$id][$peer], $reachable[$peer][$id]));
            $loops[] = array_values($loop);
            $reported += array_flip($loop);
        }

        return $loops;
    }

    private static function invalid(string $message): never
    {
        throw ValidationException::withMessages(['blueprint' => $message]);
    }
}
