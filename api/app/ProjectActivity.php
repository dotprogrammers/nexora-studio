<?php

namespace App;

use App\Models\Project;
use Closure;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/** Short-lived, revision-scoped presence. No prompts or connection details enter the cache. */
final class ProjectActivity
{
    private const JOBS = [
        'plan' => ['connector-agent', 'Connector', 'Preparing assignments', 80],
        'review' => ['software-architect-agent', 'Cindy reviewer', 'Reviewing assignments', 205],
        'starter' => ['software-engineer-agent', 'Software Engineer', 'Preparing the approved starter source', 75],
        'briefing' => ['presentation-creative-agent', 'Presentation & Creative', 'Rendering the narrated briefing', 235],
    ];

    private static function key(Project $project, string $job): string
    {
        return 'studio:working:'.$project->id.':'.$project->meta['revision'].':'.$job;
    }

    public static function during(Project $project, string $job, Closure $work): mixed
    {
        $key = self::key($project, $job);
        $marker = ['started_at' => now()->toISOString(), 'run' => bin2hex(random_bytes(12))];
        Cache::put($key, $marker, self::JOBS[$job][3]);
        try {
            return $work();
        } finally {
            if (Cache::get($key) === $marker) {
                Cache::forget($key);
            }
        }
    }

    /** Read markers only for eligible jobs on the member's current project revisions. */
    public static function attach(Collection $projects): void
    {
        $eligible = [];
        foreach ($projects as $project) {
            $project->active_workers = [];
            $meta = $project->meta;
            $jobs = [
                'plan' => $project->stage === 'planning',
                'review' => $project->stage === 'awaiting_harness' && ($meta['review_status'] ?? null) === 'queued',
                'starter' => ($meta['starter']['status'] ?? null) === 'running',
                'briefing' => ($meta['video'] ?? null) === 'queued',
            ];
            foreach (array_keys(array_filter($jobs)) as $job) {
                $eligible[self::key($project, $job)] = [$project, $job];
            }
        }
        if (! $eligible) {
            return;
        }
        foreach (Cache::many(array_keys($eligible)) as $key => $marker) {
            if (! isset($marker['started_at'])) {
                continue;
            }
            [$project, $job] = $eligible[$key];
            [$role, $name, $detail] = self::JOBS[$job];
            $project->active_workers = [...$project->active_workers, [
                'role' => $role, 'name' => $name, 'detail' => $detail,
                'job' => $job, 'started_at' => $marker['started_at'],
            ]];
        }
    }
}
