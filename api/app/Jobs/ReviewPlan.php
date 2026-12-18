<?php

namespace App\Jobs;

use App\Models\Project;
use App\Models\User;
use App\ProjectActivity;
use App\Studio;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

final class ReviewPlan implements ShouldQueue
{
    use Queueable;

    public const QUEUE = 'media';

    public int $timeout = 200;

    public int $tries = 1;

    public function __construct(public string $id, public int $revision)
    {
        $this->onQueue(self::QUEUE);
    }

    public function handle(): void
    {
        $p = Project::find($this->id);
        if (! $p || $p->stage !== 'awaiting_harness' || $p->meta['revision'] !== $this->revision || ($p->meta['review_status'] ?? null) !== 'queued') {
            return;
        }
        $s = Studio::settings();
        if (! $s['allow_ai'] || ! in_array($p->provider, Studio::cindyProviderIds($s), true) || $s['verified_model'] !== $p->model || ! User::whereKey($p->user_id)->where('enabled', true)->exists()) {
            $this->complete(null);

            return;
        }
        $start = hrtime(true);
        $packet = ['model' => $p->model, 'roles' => array_column($p->meta['tasks'], 'role')];
        if (isset($p->meta['blueprint'])) {
            // The receiving bridge resolves its own reviewed names. No design or user text crosses this boundary.
            $packet['engineering'] = true;
        }
        $reply = ProjectActivity::during($p, 'review', fn () => Studio::review($packet));
        $this->complete($reply, (int) ((hrtime(true) - $start) / 1e6));
    }

    private function complete(?array $receipt, int $ms = 0): void
    {
        DB::transaction(function () use ($receipt, $ms) {
            $p = Project::lockForUpdate()->find($this->id);
            if (! $p) {
                return;
            }
            $m = $p->meta;
            $p->duration_ms += $ms;
            $ok = ($receipt['ok'] ?? false) === true && ($receipt['model'] ?? null) === $p->model;
            if ($ok && is_int($receipt['tokens'] ?? null)) {
                $p->tokens = ($p->tokens ?? 0) + $receipt['tokens'];
            }
            if ($m['revision'] !== $this->revision || $p->stage !== 'awaiting_harness') {
                $p->save();

                return;
            }
            $m['review_status'] = $ok ? 'complete' : 'blocked';
            if ($ok) {
                $m['review'] = $receipt['answer'];
                $m['review_receipt'] = $receipt['session'];
                $p->stage = 'handoff_review';
            }
            $p->meta = $m;
            $p->logEvent('Cindy', $ok ? 'The assignment review is ready for the owner. No code or deployment was authorized.' : 'No completed model response. Check route access and budget before retrying.');
            $p->save();
        });
    }

    public function failed(\Throwable $error): void
    {
        $this->complete(null);
    }
}
