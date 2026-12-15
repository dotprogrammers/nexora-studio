<?php

namespace App\Jobs;

use App\Models\Project;
use App\ProjectActivity;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

final class RenderBriefing implements ShouldQueue
{
    use Queueable;

    public int $timeout = 230;

    public int $tries = 1;

    public function __construct(public string $id, public int $revision)
    {
        $this->onQueue('media');
    }

    private function finish(string $status, int $elapsed = 0): void
    {
        DB::transaction(function () use ($status, $elapsed) {
            $p = Project::lockForUpdate()->find($this->id);
            if (! $p || $p->meta['revision'] !== $this->revision) {
                return;
            }
            $m = $p->meta;
            $m['video'] = $status;
            $p->meta = $m;
            $p->duration_ms += $elapsed;
            $p->logEvent('Presentation & Creative', $status === 'ready' ? 'Narrated project briefing and synchronized captions are ready.' : 'Briefing could not be generated. Retry from project documents.');
            $p->save();
        });
    }

    public function handle(): void
    {
        $p = Project::find($this->id);
        if (! $p || $p->meta['revision'] !== $this->revision || ($p->meta['video'] ?? null) !== 'queued') {
            return;
        }
        ProjectActivity::during($p, 'briefing', fn () => $this->render($p));
    }

    private function render(Project $p): void
    {
        $fs = Storage::disk('local');
        $folder = $p->path('artifacts/media-'.$this->revision);
        $fs->makeDirectory($folder);
        $start = hrtime(true);
        $process = new Process([env('STUDIO_MEDIA_PYTHON', '/opt/rulstudio-deploy/media/bin/python'), base_path('../delivery/briefing.py'), $fs->path($folder)]);
        $process->setInput(json_encode(['name' => $p->name, 'brief' => $p->brief, 'stage' => $p->stage, 'tasks' => $p->meta['tasks'], 'events' => $p->meta['events']], JSON_THROW_ON_ERROR));
        $process->setTimeout(210);
        $process->disableOutput();
        if ($process->run() !== 0) {
            throw new \RuntimeException('Media worker did not produce a verified briefing');
        }
        foreach (['briefing.mp4', 'briefing.vtt'] as $file) {
            if (! $fs->exists($folder.'/'.$file)) {
                throw new \RuntimeException('Missing media artifact');
            }
        }
        $this->finish('ready', (int) ((hrtime(true) - $start) / 1e6));
    }

    public function failed(\Throwable $error): void
    {
        $this->finish('failed');
    }
}
