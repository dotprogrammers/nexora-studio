<?php

namespace App\Jobs;

use App\Engineering\StarterArchive;
use App\Models\Project;
use App\ProjectActivity;
use App\Models\User;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

final class GenerateStarter implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 60;

    public bool $failOnTimeout = true;

    public function __construct(
        public readonly string $id,
        public readonly int $owner,
        public readonly int $revision,
        public readonly string $digest,
        public readonly string $attempt,
    ) {}

    /** Always called inside a transaction. A delayed retry must never claim a newer attempt. */
    private function locked(array $statuses): ?Project
    {
        $project = Project::whereKey($this->id)->where('user_id', $this->owner)->lockForUpdate()->first();
        $starter = $project?->meta['starter'] ?? [];
        if (! $project || ! in_array($starter['status'] ?? null, $statuses, true)
            || ($starter['attempt'] ?? null) !== $this->attempt
            || ! StarterArchive::matches($starter, $this->revision, $this->digest)
            || StarterArchive::specification($project, $this->revision, $this->digest) === null) {
            return null;
        }

        return $project;
    }

    private function enabled(): bool
    {
        return User::whereKey($this->owner)->where('enabled', true)->sharedLock()->first(['id']) !== null;
    }

    private function record(Project $project, string $status, array $receipt = []): void
    {
        $meta = $project->meta;
        $meta['starter'] = ['status' => $status, 'revision' => $this->revision, 'digest' => $this->digest] + $receipt;
        $project->meta = $meta;
        if ($status === 'ready') {
            $project->logEvent('Software Engineer', 'Starter source prepared for revision '.$this->revision.'. The archive is verified. Application tests and deployment remain separate.');
        } elseif ($status === 'failed') {
            $project->logEvent('Software Engineer', 'Starter preparation failed. Review the current revision before retrying.');
        }
        $project->save();
    }

    public function handle(): void
    {
        try {
            $project = DB::transaction(function () {
                $project = $this->locked(['queued']);
                if (! $project) {
                    return null;
                }
                if (! $this->enabled()) {
                    $this->record($project, 'failed');

                    return null;
                }
                $this->record($project, 'running', ['attempt' => $this->attempt]);

                return $project;
            });
            if ($project) {
                ProjectActivity::during($project, 'starter', fn () => $this->generate($project));
            }
        } catch (Throwable $error) {
            // Do not serialize the original exception, process arguments, output or private paths.
            $this->failed($error);
            $this->fail(new RuntimeException('The private starter could not be generated.'));
        }
    }

    private function workspace(): string
    {
        return "projects/{$this->id}/artifacts/.starter-{$this->attempt}";
    }

    private function generate(Project $project): void
    {
        $start = hrtime(true);
        $disk = Storage::disk('local');
        $work = $this->workspace();
        $disk->makeDirectory($project->path('artifacts'));
        $dir = $disk->path($work);
        if (! mkdir($dir, 0700)) {
            throw new RuntimeException('Cannot create private starter workspace.');
        }
        try {
            $input = $dir.'/input.json';
            $output = $dir.'/starter.zip';
            $spec = $project->meta['blueprint']['spec'];
            $json = StarterArchive::encode($spec);
            if (file_put_contents($input, $json, LOCK_EX) !== strlen($json) || ! chmod($input, 0600)) {
                throw new RuntimeException('Cannot prepare the starter design.');
            }
            $result = Process::path($dir)->timeout(35)->quietly()
                ->env(['PYTHONNOUSERSITE' => '1', 'PYTHONPATH' => false, 'PYTHONHOME' => false])
                ->run(['python3', '-B', base_path('../delivery/blueprints/scaffold.py'), '--input', $input, '--output', $output]);
            if (! $result->successful()) {
                throw new RuntimeException('Starter generation failed.');
            }
            $receipt = StarterArchive::inspect($output, $spec, $this->digest);
            DB::transaction(function () use ($disk, $output, $receipt, $start) {
                $current = $this->locked(['running']);
                if (! $current) {
                    return;
                }
                if (! $this->enabled()) {
                    $this->record($current, 'failed');

                    return;
                }
                $destination = $disk->path(StarterArchive::path($current, $this->revision, $this->digest));
                if (! chmod($output, 0600) || ! rename($output, $destination)) {
                    throw new RuntimeException('Cannot publish the private starter.');
                }
                $current->duration_ms += max(1, (int) ((hrtime(true) - $start) / 1e6));
                $this->record($current, 'ready', $receipt);
            });
        } finally {
            $disk->deleteDirectory($work);
        }
    }

    public function failed(?Throwable $error): void
    {
        DB::transaction(function () {
            $project = $this->locked(['queued', 'running']);
            if ($project) {
                // A database failure can leave a renamed file without a ready
                // receipt. Only the still-current attempt may remove that file.
                try {
                    Storage::disk('local')->delete(StarterArchive::path($project, $this->revision, $this->digest));
                } catch (Throwable) {
                    // A storage outage must not prevent retry or expose the previous receipt.
                }
                $this->record($project, 'failed');
            }
        });
        // Also used by the queue timeout hook when normal finally blocks cannot run.
        try {
            Storage::disk('local')->deleteDirectory($this->workspace());
        } catch (Throwable) {
            // Never rethrow private filesystem diagnostics from a queue failure callback.
        }
    }
}
