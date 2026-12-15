<?php

namespace App\Jobs;

use App\Models\Project;
use App\ProjectActivity;
use App\Studio;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class PlanProject implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public function __construct(public string $id) {}

    public function handle(): void
    {
        $candidate = Project::find($this->id);
        if (! $candidate || $candidate->stage !== 'planning') {
            return;
        }
        ProjectActivity::during($candidate, 'plan', fn () => \DB::transaction(function () use ($candidate) {
            $p = Project::lockForUpdate()->findOrFail($this->id);
            if ($p->stage === 'planning' && $p->meta['revision'] === $candidate->meta['revision']) {
                Studio::work($p);
            }
        }));
    }

    public function failed(\Throwable $e): void
    {
        $p = Project::find($this->id);
        if ($p && $p->stage === 'planning') {
            $p->stage = 'intake_error';
            $p->logEvent('Intake', 'Unable to parse source. Supply a plain-text brief.');
            $p->save();
        }
    }
}
