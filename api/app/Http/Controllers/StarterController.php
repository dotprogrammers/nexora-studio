<?php

namespace App\Http\Controllers;

use App\Engineering\StarterArchive;
use App\Jobs\GenerateStarter;
use App\Models\Project;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Throwable;

final class StarterController extends Controller
{
    private function owner(Request $request, Project $project): int
    {
        $user = $request->user();
        abort_unless($user, 401);
        abort_unless($user->enabled, 403);
        abort_unless($project->user_id === $user->id, 404);

        return $user->id;
    }

    private function current(Project $project, int $owner, int $revision, string $digest): Project
    {
        $locked = Project::whereKey($project->id)->where('user_id', $owner)->lockForUpdate()->firstOrFail();
        abort_unless(User::whereKey($owner)->where('enabled', true)->sharedLock()->first(['id']), 403);
        abort_unless(StarterArchive::specification($locked, $revision, $digest) !== null, 409,
            'This design is unavailable or has changed. Refresh the project.');

        return $locked;
    }

    public function request(Request $request, Project $project): JsonResponse
    {
        $owner = $this->owner($request, $project);
        abort_unless($request->isJson() && ! $request->query(), 422);
        // Validate the original JSON rather than Laravel's trimmed, merged form/query input.
        $raw = $request->getContent();
        $data = json_decode($raw, true, 8);
        $revision = $data['revision'] ?? null;
        $digest = $data['digest'] ?? null;
        // This flat payload permits no colons within keys or scalar values.
        // Count separators as well, so duplicate JSON keys cannot override consent.
        abort_unless(is_array($data) && count($data) === 3 && substr_count($raw, ':') === 3 && ($data['confirm'] ?? null) === true
            && is_int($revision) && $revision > 0 && is_string($digest) && preg_match('/\A[a-f0-9]{64}\z/', $digest),
            422, 'Confirm the current project revision and design digest.');

        return DB::transaction(function () use ($project, $owner, $revision, $digest) {
            $current = $this->current($project, $owner, $revision, $digest);
            $meta = $current->meta;
            $existing = $meta['starter'] ?? [];
            if (StarterArchive::matches($existing, $revision, $digest)) {
                if (in_array($existing['status'] ?? null, ['queued', 'running'], true)) {
                    return response()->json(['status' => 'queued'], 202, ['Cache-Control' => 'private, no-store']);
                }
                if (StarterArchive::contents($current, $revision, $digest) !== null) {
                    return response()->json(['status' => 'ready'], 200, ['Cache-Control' => 'private, no-store']);
                }
            }
            $attempt = bin2hex(random_bytes(16));
            $meta['starter'] = ['status' => 'queued', 'revision' => $revision, 'digest' => $digest, 'attempt' => $attempt];
            $current->meta = $meta;
            $current->save();
            $job = new GenerateStarter($current->id, $owner, $revision, $digest, $attempt);
            DB::afterCommit(static function () use ($job) {
                try {
                    Bus::dispatch($job);
                } catch (Throwable $error) {
                    $job->failed($error);
                    abort(503, 'The starter could not be queued. Retry from the project.');
                }
            });

            return response()->json(['status' => 'queued'], 202, ['Cache-Control' => 'private, no-store']);
        });
    }

    public function download(Request $request, Project $project): Response
    {
        $owner = $this->owner($request, $project);
        $rawQuery = (string) $request->server->get('QUERY_STRING');
        parse_str($rawQuery, $query);
        $revision = $query['revision'] ?? null;
        $digest = $query['digest'] ?? null;
        abort_unless(substr_count($rawQuery, '&') === 1 && count($query) === 2 && is_string($revision) && preg_match('/\A[1-9][0-9]*\z/', $revision)
            && (string) (int) $revision === $revision && is_string($digest) && preg_match('/\A[a-f0-9]{64}\z/', $digest),
            422, 'Provide the project revision and design digest.');

        return DB::transaction(function () use ($project, $owner, $revision, $digest) {
            $current = $this->current($project, $owner, (int) $revision, $digest);
            $bytes = StarterArchive::contents($current, (int) $revision, $digest);
            abort_if($bytes === null, 409, 'The current starter is not ready. Request it again if necessary.');

            return response($bytes, 200, [
                'Content-Type' => 'application/zip',
                'Content-Disposition' => 'attachment; filename="studio-starter-v'.$revision.'.zip"',
                'Content-Length' => (string) strlen($bytes),
                'Cache-Control' => 'private, no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        });
    }
}
