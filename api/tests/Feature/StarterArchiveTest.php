<?php

namespace Tests\Feature;

use App\Engineering\StarterArchive;
use App\Jobs\GenerateStarter;
use App\Models\Project;
use App\Models\User;
use Illuminate\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Process\Factory;
use Illuminate\Process\PendingProcess;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;
use ZipArchive;

final class StarterArchiveTest extends TestCase
{
    use RefreshDatabase;

    private const DIGEST = '678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503';

    private const BODY = ['revision' => 2, 'digest' => self::DIGEST, 'confirm' => true];

    private Project $project;

    private User $owner;

    private array $spec;

    private string $url;

    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
        Http::preventStrayRequests();
        Queue::fake();
        Process::fake(fn () => 99)->preventStrayProcesses();
        $this->root = sys_get_temp_dir().'/studio-starter-test-'.bin2hex(random_bytes(12));
        Storage::set('local', Storage::build(['driver' => 'local', 'root' => $this->root, 'throw' => true, 'serve' => false]));
        $this->spec = json_decode(file_get_contents(base_path('../web/public/examples/fieldwork-blueprint.json')), true, 16, JSON_THROW_ON_ERROR);
        $this->assertSame(self::DIGEST, hash('sha256', StarterArchive::encode($this->spec)));
        $this->owner = User::factory()->create(['enabled' => true])->refresh();
        $this->project = Project::create([
            'name' => 'Synthetic project', 'brief' => 'PRIVATE_FIXTURE_BRIEF', 'user_id' => $this->owner->id,
            'stage' => 'awaiting_harness', 'provider' => 'Local', 'model' => 'Offline design',
            'meta' => ['revision' => 2, 'events' => [],
                'approved_design' => ['revision' => 2, 'digest' => self::DIGEST, 'owner' => $this->owner->id],
                'blueprint' => ['spec' => $this->spec, 'digest' => self::DIGEST]],
        ]);
        $this->url = '/api/projects/'.$this->project->id.'/starter';
    }

    protected function tearDown(): void
    {
        if (isset($this->root)) {
            (new Filesystem)->deleteDirectory($this->root);
        }
        parent::tearDown();
    }

    private function downloadUrl(array $changes = []): string
    {
        return $this->url.'?'.http_build_query(array_replace(['revision' => 2, 'digest' => self::DIGEST], $changes));
    }

    private function enqueue(): GenerateStarter
    {
        $this->actingAs($this->owner)->postJson($this->url, self::BODY)
            ->assertStatus(202)->assertExactJson(['status' => 'queued']);

        return Queue::pushed(GenerateStarter::class)->last();
    }

    private function starter(): array
    {
        return $this->project->fresh()->meta['starter'] ?? [];
    }

    private function archivePath(): string
    {
        return StarterArchive::path($this->project, 2, self::DIGEST);
    }

    /** Synthetic inert ZIP. The PHP test never executes its contents. */
    private function fixture(PendingProcess $process, string $fault = ''): void
    {
        $output = $process->command[6];
        if ($fault === 'corrupt') {
            file_put_contents($output, 'not a zip');

            return;
        }
        $files = ['blueprint.json' => StarterArchive::encode($this->spec), 'README.md' => 'Synthetic starter'];
        $services = [];
        foreach ($this->spec['services'] as $service) {
            $id = $service['id'];
            $services[] = ['id' => $id, 'stack' => $service['stack'], 'mode' => $id === 'identity' ? 'starter' : 'design-only'];
            $files["services/{$id}/README.md"] = 'Synthetic service design';
        }
        $files['services/identity/router.php'] = '<?php // Inert fixture';
        if ($fault === 'no code') {
            unset($files['services/identity/router.php']);
        }
        if ($fault === 'wrong source') {
            $files['services/identity/server.js'] = 'fixture';
        }
        if ($fault === 'undeclared service') {
            $files['services/unknown/README.md'] = 'not requested';
        }
        if ($fault === 'no readme') {
            unset($files['services/reporting/README.md']);
        }
        if ($fault === 'wrong blueprint') {
            $files['blueprint.json'] = str_replace('"windows"', 'true', $files['blueprint.json']);
        }
        if ($fault === 'traversal') {
            $files['../escape'] = 'fixture';
        }
        if ($fault === 'case collision') {
            $files['readme.md'] = 'conflicting name';
        }
        if ($fault === 'oversize') {
            $files['big.txt'] = str_repeat('a', 2 * 1024 * 1024 + 1);
        }
        $manifest = ['schema' => 'studio.starter/v1', 'digest' => self::DIGEST,
            'services' => $services, 'files' => array_map(fn ($bytes) => hash('sha256', $bytes), $files)];
        switch ($fault) {
            case 'hash': $manifest['files']['README.md'] = str_repeat('0', 64);
                break;
            case 'digest': $manifest['digest'] = str_repeat('0', 64);
                break;
            case 'stack': $manifest['services'][0]['stack'] = 'node';
                break;
            case 'mode': $manifest['services'][0]['mode'] = 'deployed';
                break;
            case 'extra file': $files['hidden.txt'] = 'unlisted';
                break;
            case 'missing file': $manifest['files']['absent'] = str_repeat('1', 64);
                break;
            case 'duplicate service': $manifest['services'][1] = $services[0];
                break;
        }
        $files['manifest.json'] = $fault === 'json' ? '{' : json_encode($manifest, JSON_THROW_ON_ERROR);
        $zip = new ZipArchive;
        $zip->open($output, ZipArchive::CREATE | ZipArchive::EXCL);
        foreach ($files as $name => $bytes) {
            $zip->addFromString($name, $bytes);
        }
        if ($fault === 'symlink') {
            $zip->setExternalAttributesName('README.md', ZipArchive::OPSYS_UNIX, 0120777 << 16);
        }
        $zip->close();
    }

    public function test_only_the_enabled_owner_can_access_both_endpoints(): void
    {
        $this->postJson($this->url, self::BODY)->assertUnauthorized();
        $this->getJson($this->downloadUrl())->assertUnauthorized();
        $this->actingAs(User::factory()->create(['admin' => true])->refresh());
        $this->postJson($this->url, self::BODY)->assertNotFound();
        $this->getJson($this->downloadUrl())->assertNotFound();
        $this->owner->forceFill(['enabled' => false])->save();
        $this->actingAs($this->owner);
        $this->postJson($this->url, self::BODY)->assertForbidden();
        $this->getJson($this->downloadUrl())->assertForbidden();
        Queue::assertNothingPushed();
    }

    public function test_requires_exact_json_consent_and_canonical_identifiers_without_echoing_input(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class); // Exercise more invalid bodies than the six/minute route limit.
        $this->actingAs($this->owner);
        foreach ([['confirm' => false], ['confirm' => 'true'], ['confirm' => 1], ['revision' => '2'], ['revision' => 2.5],
            ['digest' => strtoupper(self::DIGEST)], ['digest' => 'PRIVATE_FIXTURE'], ['digest' => self::DIGEST.' '],
            ['source' => 'PRIVATE_FIXTURE'], ['revision' => -1]] as $change) {
            $this->postJson($this->url, array_replace(self::BODY, $change))->assertUnprocessable()->assertDontSee('PRIVATE_FIXTURE');
        }
        $this->postJson($this->url, ['revision' => 2, 'digest' => self::DIGEST])->assertUnprocessable();
        $this->call('POST', $this->url, [], [], [], ['CONTENT_TYPE' => 'application/json'],
            '{"revision":2,"digest":"'.self::DIGEST.'","confirm":false,"confirm":true}')->assertUnprocessable();
        $this->postJson($this->url.'?confirm=1', self::BODY)->assertUnprocessable();
        $this->post($this->url, self::BODY)->assertUnprocessable();
        $this->getJson($this->url)->assertUnprocessable();
        $this->getJson($this->downloadUrl(['revision' => '02']))->assertUnprocessable();
        $this->getJson($this->downloadUrl(['revision' => ' 2 ']))->assertUnprocessable();
        $this->getJson($this->downloadUrl().'&revision=2')->assertUnprocessable();
        $this->getJson($this->downloadUrl(['digest' => 'not-a-digest']))->assertUnprocessable();
        Queue::assertNothingPushed();
    }

    public function test_stale_unapproved_or_mismatched_design_is_never_queued_or_served(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actingAs($this->owner);
        foreach ([['revision' => 1], ['digest' => str_repeat('0', 64)]] as $change) {
            $this->postJson($this->url, array_replace(self::BODY, $change))->assertConflict();
            $this->getJson($this->downloadUrl($change))->assertConflict();
        }
        foreach (['scope_review', 'planning', 'held', 'sensitive_hold'] as $stage) {
            $this->project->update(['stage' => $stage]);
            $this->postJson($this->url, self::BODY)->assertConflict();
            $this->getJson($this->downloadUrl())->assertConflict();
        }
        $meta = $this->project->meta;
        foreach ([null, ['owner' => -1], ['revision' => 1], ['digest' => str_repeat('f', 64)]] as $change) {
            $approval = $change ? array_replace($meta['approved_design'], $change) : null;
            $this->project->update(['stage' => 'awaiting_harness', 'meta' => [...$meta, 'approved_design' => $approval]]);
            $this->postJson($this->url, self::BODY)->assertConflict();
            $this->getJson($this->downloadUrl())->assertConflict();
        }
        $meta['blueprint']['spec']['services'][0]['stack'] = 'node';
        $this->project->update(['stage' => 'awaiting_harness', 'meta' => $meta]);
        $this->postJson($this->url, self::BODY)->assertConflict();
        $this->project->update(['meta' => ['revision' => 2]]);
        $this->postJson($this->url, self::BODY)->assertConflict();
        Queue::assertNothingPushed();
    }

    public function test_rollback_never_enqueues_and_dispatch_failure_is_retryable(): void
    {
        DB::beginTransaction();
        $this->actingAs($this->owner)->postJson($this->url, self::BODY)->assertStatus(202);
        Queue::assertNothingPushed();
        DB::rollBack();
        $this->assertSame([], $this->starter());
        Bus::shouldReceive('dispatch')->once()->andThrow(new RuntimeException('PRIVATE_FIXTURE_QUEUE'));
        $this->postJson($this->url, self::BODY)->assertStatus(503)->assertDontSee('PRIVATE_FIXTURE_QUEUE');
        $this->assertSame('failed', $this->starter()['status']);
    }

    public function test_approved_archive_is_private_idempotent_and_bound_to_verified_bytes(): void
    {
        $this->project->update(['stage' => 'handoff_review']);
        $job = $this->enqueue();
        $this->enqueue();
        $this->getJson($this->downloadUrl())->assertConflict();
        $captured = [];
        Process::fake(function (PendingProcess $process) use (&$captured, $job) {
            $captured = [$this->starter()['status'], $process->command, $process->timeout, $process->quietly,
                file_get_contents($process->command[4]), is_file($process->command[6]), fileperms($process->path) & 0777];
            $this->enqueue();
            $job->handle();
            $this->fixture($process);

            return 0;
        });
        unserialize(serialize($job))->handle();
        $this->assertSame('ready', $this->starter()['status']);
        [$status, $cmd, $timeout, $quiet, $input, $existed, $mode] = $captured;
        $this->assertSame(['running', 35, true, false, 0700], [$status, $timeout, $quiet, $existed, $mode]);
        $this->assertSame(['python3', '-B', base_path('../delivery/blueprints/scaffold.py'), '--input', $cmd[4], '--output', $cmd[6]], $cmd);
        $this->assertSame(StarterArchive::encode($this->spec), $input);
        $this->assertDirectoryDoesNotExist(dirname($cmd[4]));
        $disk = Storage::disk('local');
        $bytes = $disk->get($this->archivePath());
        $this->assertSame(0600, fileperms($disk->path($this->archivePath())) & 0777);
        $this->assertSame(['status' => 'ready', 'revision' => 2, 'digest' => self::DIGEST,
            'sha256' => hash('sha256', $bytes), 'bytes' => strlen($bytes)], $this->starter());
        $response = $this->get($this->downloadUrl())->assertOk()->assertDownload('studio-starter-v2.zip')
            ->assertHeader('Content-Type', 'application/zip')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        $this->assertSame($bytes, $response->getContent());
        $this->postJson($this->url, self::BODY)->assertOk()->assertExactJson(['status' => 'ready']);
        $job->handle();
        $job->failed(new RuntimeException('late failure'));
        Queue::assertPushed(GenerateStarter::class, 1);
        Process::assertRanTimes(fn () => true, 1);
        $this->assertSame('ready', $this->starter()['status']);
        $disk->put($this->archivePath(), str_repeat('x', strlen($bytes)));
        $this->getJson($this->downloadUrl())->assertConflict();
        $this->enqueue();
        Queue::assertPushed(GenerateStarter::class, 2);
    }

    public function test_real_offline_generator_round_trip_after_scope_approval_and_supersession(): void
    {
        $meta = $this->project->meta;
        unset($meta['approved_design']);
        $this->project->update(['stage' => 'scope_review', 'meta' => [
            ...$meta, 'revision' => 1, 'tasks' => [], 'feedback' => [], 'requires_review' => false,
        ]]);
        $this->actingAs($this->owner)->postJson('/api/projects/'.$this->project->id.'/decision',
            ['choice' => 'approve', 'revision' => 1])->assertOk();
        $this->assertSame(2, $this->project->fresh()->meta['approved_design']['revision']);
        $job = $this->enqueue();
        // The repository's deterministic ZIP writer is the only real process.
        // No generated source, package manager, daemon or provider is invoked.
        Process::swap(new Factory);
        $job->handle();
        $this->assertSame('ready', $this->starter()['status']);
        $download = $this->get($this->downloadUrl())->assertOk()->assertDownload('studio-starter-v2.zip');
        $this->assertSame($this->starter()['sha256'], hash('sha256', $download->getContent()));
        $zip = new ZipArchive;
        $this->assertTrue($zip->open(Storage::disk('local')->path($this->archivePath()), ZipArchive::RDONLY));
        $manifest = json_decode($zip->getFromName('manifest.json'), true, 16, JSON_THROW_ON_ERROR);
        $this->assertSame(self::DIGEST, $manifest['digest']);
        $this->assertCount(6, $manifest['services']);
        $this->assertSame(5, count(array_filter($manifest['services'], fn ($row) => $row['mode'] === 'starter')));
        $this->assertSame('design-only', array_column($manifest['services'], 'mode', 'id')['reporting']);
        $this->assertSame($zip->numFiles - 1, count($manifest['files']));
        $zip->close();
        $this->postJson('/api/projects/'.$this->project->id.'/feedback', ['text' => 'Revise the synthetic project scope.'])->assertOk();
        $this->getJson($this->downloadUrl())->assertConflict();
        $this->postJson($this->url, self::BODY)->assertConflict();
        $this->assertSame([], $this->starter());
    }

    public function test_stale_jobs_discard_output_before_start_and_at_publication(): void
    {
        $job = $this->enqueue();
        $meta = $this->project->fresh()->meta;
        $this->project->update(['meta' => [...$meta, 'revision' => 3]]);
        $job->handle();
        Process::assertNothingRan();
        $this->project->update(['meta' => $meta]);
        Process::fake(function (PendingProcess $process) {
            $this->fixture($process);
            $this->project->update(['meta' => ['revision' => 3, 'starter' => ['status' => 'queued', 'revision' => 3]]]);

            return 0;
        });
        $job->handle();
        $job->failed(new RuntimeException('stale timeout'));
        Process::assertRanTimes(fn () => true, 1);
        $this->assertSame(['status' => 'queued', 'revision' => 3], $this->starter());
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->getJson($this->downloadUrl())->assertConflict();
    }

    public function test_real_generator_distinguishes_eight_http_entry_points_from_design_only_targets(): void
    {
        Process::swap(new Factory);
        $services = [];
        foreach (['node', 'python', 'php', 'go', 'java', 'dotnet', 'rust', 'ruby', 'custom'] as $stack) {
            $services[] = ['id' => 'sample-'.$stack, 'stack' => $stack, 'dependsOn' => [], 'store' => 'none', 'protocol' => 'http'];
        }
        foreach ([['linux', 'macos', 'windows'], ['ios', 'android']] as $index => $targets) {
            $spec = ['schema' => 'studio.project/v1', 'targets' => $targets, 'services' => $services, 'events' => []];
            $digest = hash('sha256', StarterArchive::encode($spec));
            $revision = 3 + $index;
            $this->project->update(['meta' => ['revision' => $revision,
                'approved_design' => ['revision' => $revision, 'digest' => $digest, 'owner' => $this->owner->id],
                'blueprint' => ['digest' => $digest, 'spec' => $spec]]]);
            $this->actingAs($this->owner)->postJson($this->url, compact('revision', 'digest') + ['confirm' => true])->assertStatus(202);
            Queue::pushed(GenerateStarter::class)->last()->handle();
            $this->assertSame('ready', $this->starter()['status']);
            $zip = new ZipArchive;
            $path = StarterArchive::path($this->project, $revision, $digest);
            $this->assertTrue($zip->open(Storage::disk('local')->path($path), ZipArchive::RDONLY));
            $manifest = json_decode($zip->getFromName('manifest.json'), true, 16, JSON_THROW_ON_ERROR);
            $modes = array_column($manifest['services'], 'mode', 'id');
            $this->assertCount(9, $modes);
            $this->assertSame('design-only', $modes['sample-custom']);
            $this->assertSame($index === 0 ? 8 : 0, count(array_filter($modes, fn ($mode) => $mode === 'starter')));
            $zip->close();
            $this->get($this->downloadUrl(compact('revision', 'digest')))->assertOk();
        }
    }

    public function test_timeout_cleanup_removes_only_the_current_attempts_unpublished_files(): void
    {
        $job = $this->enqueue();
        $disk = Storage::disk('local');
        $disk->put($this->project->path('artifacts/.starter-'.$job->attempt.'/input.json'), 'partial input');
        $disk->put($this->archivePath(), 'uncommitted bytes');
        $disk->put($this->project->path('artifacts/other.txt'), 'unrelated');
        $job->failed(new RuntimeException('PRIVATE_FIXTURE_TIMEOUT'));
        $this->assertSame(['status' => 'failed', 'revision' => 2, 'digest' => self::DIGEST], $this->starter());
        $this->assertSame([$this->project->path('artifacts/other.txt')], $disk->allFiles());
        $this->getJson($this->downloadUrl())->assertConflict();
    }

    public function test_disabling_an_owner_before_or_during_generation_blocks_publication(): void
    {
        $job = $this->enqueue();
        $this->owner->forceFill(['enabled' => false])->save();
        $job->handle();
        Process::assertNothingRan();
        $this->assertSame('failed', $this->starter()['status']);
        $this->owner->forceFill(['enabled' => true])->save();
        $retry = $this->enqueue();
        Process::fake(function (PendingProcess $process) {
            $this->fixture($process);
            $this->owner->forceFill(['enabled' => false])->save();

            return 0;
        });
        $retry->handle();
        Process::assertRanTimes(fn () => true, 1);
        $this->assertSame('failed', $this->starter()['status']);
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_nonzero_exit_is_redacted_and_old_delivery_cannot_claim_or_fail_retry(): void
    {
        $first = $this->enqueue();
        Process::fake(fn () => Process::result('PRIVATE_FIXTURE_OUT', '/private/path/PRIVATE_FIXTURE_ERR', 9));
        $first->handle();
        $this->assertSame(['status' => 'failed', 'revision' => 2, 'digest' => self::DIGEST], $this->starter());
        $this->getJson($this->downloadUrl())->assertConflict()->assertDontSee('PRIVATE_FIXTURE');
        $this->assertSame([], Storage::disk('local')->allFiles());
        $retry = $this->enqueue();
        $this->assertNotSame($first->attempt, $retry->attempt);
        $first->handle();
        $first->failed(new RuntimeException('PRIVATE_FIXTURE'));
        $this->assertSame('queued', $this->starter()['status']);
        Process::fake(function (PendingProcess $process) {
            $this->fixture($process);

            return 0;
        });
        $retry->handle();
        $this->assertSame('ready', $this->starter()['status']);
        $this->get($this->downloadUrl())->assertOk();
    }

    public static function faults(): array
    {
        $faults = ['corrupt', 'json', 'digest', 'hash', 'wrong blueprint', 'stack', 'mode', 'duplicate service',
            'no code', 'wrong source', 'undeclared service', 'no readme', 'traversal', 'symlink', 'case collision', 'extra file', 'missing file', 'oversize'];

        return array_combine($faults, array_map(fn ($fault) => [$fault], $faults));
    }

    #[DataProvider('faults')]
    public function test_malformed_archives_are_never_published(string $fault): void
    {
        $job = $this->enqueue();
        $created = false;
        Process::fake(function (PendingProcess $process) use ($fault, &$created) {
            $this->fixture($process, $fault);
            $created = is_file($process->command[6]);

            return 0;
        });
        $job->handle();
        $this->assertTrue($created);
        $this->assertSame(['status' => 'failed', 'revision' => 2, 'digest' => self::DIGEST], $this->starter());
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->getJson($this->downloadUrl())->assertConflict();
    }
}
