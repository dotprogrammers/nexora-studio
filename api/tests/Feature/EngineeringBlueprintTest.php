<?php

namespace Tests\Feature;

use App\Engineering\Blueprint;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

final class EngineeringBlueprintTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
    }

    private function minimal(): array
    {
        return [
            'schema' => 'studio.project/v1',
            'targets' => ['linux'],
            'services' => [['id' => 'catalog', 'stack' => 'go']],
        ];
    }

    private function rejected(array|string $input, ?string $reason = null): void
    {
        try {
            is_string($input) ? Blueprint::fromJson($input) : Blueprint::analyze($input);
            $this->fail('An invalid design was accepted.');
        } catch (ValidationException $exception) {
            $this->assertSame(422, $exception->status);
            $this->assertSame(['blueprint'], array_keys($exception->errors()));
            $this->assertStringNotContainsString('synthetic-marker', $exception->getMessage());
            if ($reason !== null) {
                $this->assertStringContainsString($reason, $exception->getMessage());
            }
        }
    }

    public function test_shared_sample_has_exact_digest_waves_and_service_specific_acceptance_work(): void
    {
        $json = file_get_contents(base_path('../web/public/examples/fieldwork-blueprint.json'));
        $result = Blueprint::fromJson($json);
        $this->assertSame(['spec', 'digest', 'waves', 'warnings', 'checks'], array_keys($result));
        $this->assertSame('678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503', $result['digest']);
        $this->assertSame([
            ['identity', 'reporting'], ['observations', 'media'], ['synchronization'], ['field-gateway'],
        ], $result['waves']);
        $this->assertSame($result, Blueprint::analyze($result['spec']));
        $this->assertSame($result['spec'], json_decode($json, true));
        $ids = array_column($result['checks'], 'id');
        $this->assertCount(count($ids), array_unique($ids));
        $byService = [];
        foreach ($result['checks'] as $check) {
            $this->assertSame(['id', 'title', 'detail', 'service'], array_keys($check));
            $byService[$check['service'] ?? 'project'][] = $check['title'].' '.$check['detail'];
        }
        foreach ($result['spec']['services'] as $service) {
            $this->assertArrayHasKey($service['id'], $byService);
        }
        $project = implode(' ', $byService['project']);
        foreach (['contracts', 'versioning', 'boundaries', 'retries', 'idempotency', 'migrations', 'backups',
            'observability', 'rollout', 'rollback', 'android', 'ios', 'windows'] as $criterion) {
            $this->assertStringContainsString($criterion, $project);
        }
        $this->assertStringContainsString('photo-processed', implode(' ', $byService['reporting']));
        $this->assertStringContainsString('worker contract', implode(' ', $byService['reporting']));
        $this->assertStringContainsString('redis migration', implode(' ', $byService['synchronization']));
        $this->assertStringContainsString('observations, media', implode(' ', $byService['synchronization']));
        Http::assertNothingSent();
    }

    public function test_normalization_is_ordered_and_preserves_declared_peers_and_forward_references(): void
    {
        $spec = $this->minimal();
        $spec['services'] = [
            ['stack' => 'node', 'dependsOn' => ['z', 'a'], 'id' => 'client'],
            ['stack' => 'python', 'id' => 'z'], ['stack' => 'php', 'id' => 'a'],
        ];
        $result = Blueprint::analyze(array_reverse($spec, true));
        $this->assertSame(['schema', 'targets', 'services', 'events'], array_keys($result['spec']));
        $this->assertSame(['id' => 'client', 'stack' => 'node', 'dependsOn' => ['z', 'a'],
            'store' => 'none', 'protocol' => 'http'], $result['spec']['services'][0]);
        $this->assertSame([], $result['spec']['events']);
        $this->assertSame([['z', 'a'], ['client']], $result['waves']);
        $this->assertSame($result, Blueprint::analyze($result['spec']));
        $this->assertSame($result, Blueprint::fromJson(json_encode($spec, JSON_PRETTY_PRINT)));
        $spec['services'][0]['protocol'] = 'grpc';
        $changed = Blueprint::analyze($spec);
        $this->assertNotSame($result['digest'], $changed['digest']);
        $this->assertStringContainsString('protobuf', implode(' ', array_column($changed['checks'], 'detail')));
    }

    public function test_event_loops_are_grouped_without_blocking_builds_or_mislabeling_downstream_consumers(): void
    {
        $spec = $this->minimal();
        $spec['services'] = array_map(fn ($id) => ['id' => $id, 'stack' => 'go'], ['a', 'b', 'c', 'd', 'sink']);
        $spec['services'][1]['dependsOn'] = ['a'];
        $spec['events'] = [
            ['topic' => 'first', 'to' => 'b', 'from' => 'a'],
            ['from' => 'b', 'to' => 'a', 'topic' => 'reply'],
            ['from' => 'b', 'to' => 'c', 'topic' => 'reply'],
            ['from' => 'c', 'to' => 'd', 'topic' => 'other'],
            ['from' => 'd', 'to' => 'c', 'topic' => 'return'],
            ['from' => 'd', 'to' => 'sink', 'topic' => 'return'],
            ['from' => 'a', 'to' => 'b', 'topic' => 'second'],
        ];
        $result = Blueprint::analyze($spec);
        $this->assertSame([['a', 'c', 'd', 'sink'], ['b']], $result['waves']);
        $this->assertSame(['from', 'to', 'topic'], array_keys($result['spec']['events'][0]));
        $cycles = array_values(array_filter($result['warnings'], fn ($warning) => str_contains($warning, 'Event cycle')));
        $this->assertCount(2, $cycles);
        $this->assertStringContainsString('a, b.', $cycles[0]);
        $this->assertStringContainsString('c, d.', $cycles[1]);
        $this->assertStringNotContainsString('sink', implode(' ', $cycles));
        $spec['services'][0]['dependsOn'] = ['b'];
        $this->rejected($spec, 'dependency cycle');
    }

    public function test_all_canonical_identifiers_and_custom_implementations_are_preserved(): void
    {
        $spec = $this->minimal();
        $spec['targets'] = ['linux', 'windows', 'macos', 'android', 'ios', 'web', 'containers', 'kubernetes'];
        $stacks = ['node', 'python', 'php', 'go', 'java', 'dotnet', 'rust', 'ruby'];
        $spec['services'] = array_map(fn ($stack) => ['id' => $stack.'-service', 'stack' => $stack], $stacks);
        $this->assertSame([], Blueprint::analyze($spec)['warnings']);
        $custom = str_repeat('a', 40);
        $spec['targets'][] = 'embedded-rtos';
        $spec['services'][] = ['id' => $custom, 'stack' => 'zig', 'store' => 'key-value'];
        $spec['services'][] = ['id' => 'second-custom', 'stack' => 'zig'];
        $result = Blueprint::analyze($spec);
        $this->assertSame('zig', $result['spec']['services'][8]['stack']);
        $this->assertSame($custom, $result['spec']['services'][8]['id']);
        $this->assertSame($spec['targets'], $result['spec']['targets']);
        $this->assertCount(2, $result['warnings']);
        $this->assertStringContainsString('Custom stack zig', $result['warnings'][0]);
        $this->assertStringContainsString('Custom target embedded-rtos', $result['warnings'][1]);
    }

    public function test_maximum_size_graph_and_each_collection_limit(): void
    {
        $spec = $this->minimal();
        $spec['targets'] = array_map(fn ($i) => "os-$i", range(1, 12));
        $ids = array_map(fn ($i) => "svc-$i", range(1, 40));
        $spec['services'] = [];
        foreach ($ids as $i => $id) {
            $spec['services'][] = ['id' => $id, 'stack' => 'go', 'dependsOn' => array_slice($ids, 0, $i)];
        }
        $spec['events'] = array_map(fn ($i) => ['from' => 'svc-1', 'to' => 'svc-40', 'topic' => "topic-$i"], range(1, 100));
        $result = Blueprint::analyze($spec);
        $this->assertSame(array_map(fn ($id) => [$id], $ids), $result['waves']);
        $this->assertCount(100, $result['spec']['events']);
        $this->assertCount(39, $result['spec']['services'][39]['dependsOn']);
        foreach (['targets' => 'extra', 'services' => ['id' => 'extra', 'stack' => 'go'],
            'events' => ['from' => 'svc-1', 'to' => 'svc-2', 'topic' => 'extra']] as $key => $item) {
            $tooMany = $spec;
            $tooMany[$key][] = $item;
            $this->rejected($tooMany, 'list');
        }
        $spec['services'][39]['dependsOn'][] = 'extra';
        $this->rejected($spec, 'list');
    }

    public function test_json_transport_rejects_malformed_or_oversized_fields_and_distinguishes_objects_from_lists(): void
    {
        $json = json_encode($this->minimal());
        $this->assertSame(Blueprint::analyze($this->minimal()), Blueprint::fromJson(str_pad($json, 65536)));
        $this->rejected(str_pad($json, 65537), '64 KiB');
        foreach (['', '[]', 'null', '{synthetic-marker', '{"x":"'.chr(255).'"}',
            '{"schema":"studio.project/v1","services":[{}],"targets":["linux"]}',
            '{"schema":"studio.project/v1","targets":["linux"],"services":{"0":{"id":"a","stack":"go"}}}',
            '{"schema":"studio.project/v1","targets":{"0":"linux"},"services":[{"id":"a","stack":"go"}]}',
            '{"schema":"studio.project/v1","targets":["linux"],"services":[{"id":"a","stack":"go","dependsOn":{}}]}',
            '{"schema":"studio.project/v1","targets":["linux"],"services":[{"id":"a","stack":"go"}],"events":{}}',
        ] as $input) {
            $this->rejected($input);
        }
    }

    public function test_invalid_schema_fields_unsafe_identifiers_and_reserved_filenames_are_rejected_without_echo(): void
    {
        $spec = $this->minimal();
        foreach ([[], ['schema' => 'studio.project/v2'], ['services' => []], ['targets' => []],
            ['targets' => ['linux', 'linux']], ['targets' => ['a' => 'linux']], ['targets' => ['linux', null]],
            ['targets' => 'linux'], ['services' => [null]], ['services' => [['stack' => 'php']]],
            ['services' => [['id' => 'missing-stack']]], ['events' => null], ['events' => [false]],
            ['secret' => 'synthetic-marker'], ['command' => 'synthetic-marker']] as $patch) {
            $this->rejected($patch === [] ? [] : array_replace($spec, $patch));
        }
        foreach (['con', 'prn', 'aux', 'nul', 'com1', 'com9', 'lpt1', 'lpt9', 'Upper', 'no spaces',
            'file.php', '../file', 'file\\path', 'a@1.2', '0service', 'a'."\n", '', 'a_b', '💾',
            str_repeat('a', 41), 'sk-synthetic-marker', 'https://synthetic-marker.invalid', 1, false, null, []] as $id) {
            $this->rejected(array_replace($spec, ['services' => [['id' => $id, 'stack' => 'go']]]));
        }
        foreach ([['stack' => 'go@1'], ['protocol' => 'tcp'], ['store' => null], ['dependsOn' => null],
            ['dependsOn' => ['key' => 'catalog']], ['stack' => ['go']], ['store' => 'a/b'],
            ['password' => 'synthetic-marker'], ['endpoint' => 'synthetic-marker'], ['file' => 'synthetic-marker']] as $patch) {
            $this->rejected(array_replace($spec, ['services' => [array_replace($spec['services'][0], $patch)]]));
        }
    }

    public function test_graph_rejects_duplicate_self_dangling_and_incomplete_edges(): void
    {
        $spec = $this->minimal();
        $spec['services'][] = ['id' => 'order', 'stack' => 'ruby'];
        $duplicate = $spec;
        $duplicate['services'][] = $spec['services'][0];
        $this->rejected($duplicate);
        foreach ([['catalog'], ['order', 'order'], ['missing'], [null], [['order']]] as $deps) {
            $invalid = $spec;
            $invalid['services'][0]['dependsOn'] = $deps;
            $this->rejected($invalid);
        }
        $edge = ['from' => 'catalog', 'to' => 'order', 'topic' => 'sale'];
        foreach ([[$edge, $edge], [['from' => 'catalog', 'topic' => 'sale']], [$edge + ['password' => 'synthetic-marker']],
            [['from' => 'order'] + $edge], [['to' => 'missing'] + $edge], [['from' => 'missing'] + $edge],
            [['topic' => 'bad.topic'] + $edge], [['topic' => null] + $edge], [['to' => 0] + $edge]] as $events) {
            $this->rejected($spec + ['events' => $events]);
        }
    }
}
