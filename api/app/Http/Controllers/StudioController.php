<?php

namespace App\Http\Controllers;

use App\Engineering\ProjectDesign;
use App\Jobs\PlanProject;
use App\Jobs\RenderBriefing;
use App\Jobs\ReviewPlan;
use App\Models\Project;
use App\Models\User;
use App\ProjectActivity;
use App\Studio;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Process\Process;

class StudioController extends Controller
{
    private function member(bool $admin = false): User
    {
        $user = Auth::user();
        abort_unless($user && $user->enabled && (! $admin || $user->admin), 403);

        return $user;
    }

    private function own(Project $project): void
    {
        abort_unless($this->member()->id === $project->user_id, 404);
    }

    public function session(Request $r)
    {
        if ($r->user() && ! $r->user()->enabled) {
            return $this->logout($r);
        }

        return response()->json(['csrf' => csrf_token(), 'user' => $r->user(), 'settings' => $r->user() ? Studio::settings() : null])->header('Cache-Control', 'no-store');
    }

    public function login(Request $r)
    {
        $d = $r->validate(['email' => 'required|email|max:190', 'password' => 'required|string|max:200']);
        $d['email'] = strtolower($d['email']);
        $d['enabled'] = true;
        if (! Auth::attempt($d)) {
            throw ValidationException::withMessages(['email' => 'Check the account details or ask your administrator for access.']);
        }
        $r->session()->regenerate();

        return $this->session($r);
    }

    public function logout(Request $r)
    {
        Auth::logout();
        $r->session()->invalidate();
        $r->session()->regenerateToken();

        return $this->session($r);
    }

    public function profile(Request $r)
    {
        $u = $this->member();
        $d = $r->validate(['name' => 'required|string|max:90', 'title' => 'nullable|string|max:100', 'provider' => 'required|string', 'model' => 'required|string', 'password' => 'nullable|string|min:14|max:72|confirmed', 'current_password' => 'required_with:password|nullable|current_password']);
        abort_unless(in_array($d['model'], Studio::settings()['providers'][$d['provider']] ?? [], true), 422, 'Select an available model.');
        $u->name = $d['name'];
        $u->title = $d['title'] ?? null;
        $u->provider = $d['provider'];
        $u->model = $d['model'];
        if (! empty($d['password'])) {
            $u->password = $d['password'];
            DB::table('sessions')->where('user_id', $u->id)->where('id', '!=', $r->session()->getId())->delete();
        }
        $u->save();

        return $this->session($r);
    }

    public function index(Request $request)
    {
        $id = $this->member()->id;
        $query = Project::whereUserId($id)->latest('updated_at')->orderByDesc('id');
        if ($request->query('view') === 'directory') {
            // Send only summary fields to the project picker. Load one private revision per refresh.
            $directory = (clone $query)->get(['id', 'name', 'stage', 'model', 'provider', 'duration_ms', 'tokens', 'updated_at']);
            $chosen = $request->query('selected');
            $index = $directory->search(fn (Project $p) => $p->id === $chosen);
            if ($index === false) {
                $index = 0;
            }
            $projects = $directory->isEmpty() ? collect() : $query->whereKey($directory[$index]->id)->get();
        } else {
            $projects = $query->limit(100)->get();
        }
        $labels = DB::table('vault')->whereIn('project_id', $projects->pluck('id'))->get(['project_id', 'label'])->groupBy('project_id');
        foreach ($projects as $p) {
            $p->vault_labels = ($labels[$p->id] ?? collect())->pluck('label');
        }
        ProjectActivity::attach($projects);
        if (isset($directory)) {
            if ($projects->isNotEmpty()) {
                $directory[$index] = $projects->first();
            }

            return response()->json($directory)->header('Cache-Control', 'private, no-store');
        }

        return response()->json($projects)->header('Cache-Control', 'private, no-store');
    }

    public function create(Request $r)
    {
        $u = $this->member();
        $config = Studio::settings();
        abort_unless($config['intake'], 423, 'Project intake is paused.');
        $d = $r->validate(['name' => 'required|string|max:100', 'brief' => 'nullable|string|max:30000|required_without:source', 'source' => 'nullable|file|extensions:txt,md,csv,pdf,docx,fig,json,png,jpg,jpeg,webp|max:'.($config['max_mb'] * 1024)]);
        $design = ProjectDesign::read($r);
        $brief = Studio::note($d['brief'] ?? '');
        $file = $r->file('source');
        $ext = $file ? strtolower($file->getClientOriginalExtension()) : null;
        if ($file && in_array($ext, ['txt', 'md', 'csv', 'json'])) {
            Studio::note($file->get());
        }
        // Legacy account rows may still carry a provider/model from the old fixed list.
        $provider = $u->provider;
        $model = $u->model;
        $catalog = $config['providers'];
        if (! isset($catalog[$provider]) || ! in_array($model, $catalog[$provider], true)) {
            $preferred = $config['ai']['default_provider'] ?? null;
            $preferredModel = $config['ai']['default_model'] ?? null;
            if ($preferred && in_array($preferredModel, $catalog[$preferred] ?? [], true)) {
                $provider = $preferred;
                $model = $preferredModel;
            } else {
                foreach ($catalog as $id => $models) {
                    if (! empty($models)) { $provider = $id; $model = $models[0]; break; }
                }
            }
        }
        $p = new Project(['user_id' => $u->id, 'name' => Studio::note($d['name']), 'brief' => $brief, 'stage' => 'planning', 'provider' => $provider, 'model' => $model, 'meta' => ['source' => $ext, 'tasks' => [], 'events' => [], 'feedback' => [], 'revision' => 1]]);
        if ($design !== null) {
            $p->meta = $p->meta + ['blueprint' => $design];
        }
        $p->id = (string) Str::uuid();
        $fs = Storage::disk('local');
        try {
            foreach (['input', 'memory', 'skills', 'tasks', 'artifacts', 'source'] as $sub) {
                $fs->makeDirectory($p->path($sub));
            }
            if ($file) {
                $fs->put($p->path('input/source.enc'), Crypt::encryptString($file->get()));
            }
            $fs->put($p->path('memory/PROJECT.md'), "# Project memory\n\nOnly use this project's approved sources. Credentials are opaque vault references.\n");
            // A project only receives its selected registry after intake screening.
            $fs->put($p->path('skills/REVIEW.md'), "# Skill proposals\n\nVerify source, license and safety before enabling a skill.\n");
            $p->logEvent('Connector', 'Private workspace created. Intake queued.');
            $p->save();
        } catch (\Throwable $e) {
            $fs->deleteDirectory($p->path());
            throw $e;
        }
        PlanProject::dispatch($p->id);

        return response()->json($p, 201);
    }

    public function decision(Request $r, Project $project)
    {
        $this->own($project);
        $d = $r->validate(['choice' => 'required|in:approve,hold,resume', 'revision' => 'required|integer']);

        return DB::transaction(function () use ($project, $d) {
            $p = Project::lockForUpdate()->findOrFail($project->id);
            $m = $p->meta;
            abort_unless($m['revision'] === $d['revision'], 409, 'This plan has changed. Refresh before deciding.');
            if ($d['choice'] === 'resume') {
                abort_unless($p->stage === 'held', 409);
                $p->stage = 'scope_review';
            } else {
                abort_unless($p->stage === 'scope_review', 409, 'Awaiting a different action.');
                if ($d['choice'] === 'hold') {
                    $p->stage = 'held';
                } else {
                    abort_if($m['requires_review'], 422, 'Describe the attachment in feedback before approving.');
                    $p->stage = 'awaiting_harness';
                    $fs = Storage::disk('local');
                    $fs->put($p->path('tasks/dispatch-'.$m['revision'].'.json'), json_encode(['id' => $p->id, 'revision' => $m['revision'], 'provider' => $p->provider, 'model' => $p->model, 'tasks' => $m['tasks'], 'permission' => 'scope only', 'allowDeployment' => false], JSON_PRETTY_PRINT));
                }
            }
            $m['revision']++;
            unset($m['starter']);
            if ($d['choice'] === 'approve' && isset($m['blueprint'])) {
                $m['approved_design'] = ['digest'=>$m['blueprint']['digest'], 'revision'=>$m['revision'], 'owner'=>$p->user_id];
            } else {
                unset($m['approved_design']);
            }
            $m['video'] = $d['choice'] === 'approve' ? 'queued' : null;
            if ($m['video'] === 'queued') {
                RenderBriefing::dispatch($p->id, $m['revision'])->afterCommit();
            }
            if ($p->stage === 'awaiting_harness') {
                $settings = Studio::settings();
                if (in_array($p->provider, Studio::cindyProviderIds($settings), true) && $settings['allow_ai'] && $settings['verified_model'] === $p->model) {
                    $m['review_status'] = 'queued';
                    ReviewPlan::dispatch($p->id, $m['revision'])->afterCommit();
                }
            }
            $p->meta = $m;
            $p->logEvent('Owner', match ($d['choice']) {
                'approve' => 'Scope approved. Only a role-level review may run. Project sources and deployment remain private.','hold' => 'Project placed on hold.',default => 'Returned to scope review.'
            });
            $p->save();

            return $p;
        });
    }

    public function feedback(Request $r, Project $project)
    {
        $this->own($project);
        $text = Studio::note($r->validate(['text' => 'required|string|min:5|max:4000'])['text']);

        $design = ProjectDesign::read($r);
        $revision = $design ? $r->validate(['revision'=>'required|integer|min:1'])['revision'] : null;

        return DB::transaction(function () use ($project, $text, $design, $revision) {
            $p = Project::lockForUpdate()->findOrFail($project->id);
            abort_if(in_array($p->stage, ['planning', 'sensitive_hold']), 409);
            abort_if($design !== null && $p->meta['revision'] !== (int) $revision, 409, 'The project changed. Refresh before replacing its design.');
            $m = $p->meta;
            $fs = Storage::disk('local');
            foreach ($fs->files($p->path('tasks')) as $packet) {
                if (str_starts_with(basename($packet), 'dispatch-')) {
                    $fs->move($packet, $p->path('tasks/superseded/'.basename($packet)));
                }
            }
            unset($m['review'],$m['review_receipt'],$m['review_status'],$m['starter'],$m['approved_design']);
            if ($design !== null) {
                $m['blueprint'] = $design;
            }
            $m['video'] = null;
            $m['feedback'][] = $text;
            $m['revision']++;
            $m['requires_review'] = false;
            $p->brief = mb_substr($p->brief."\nRevision request: ".$text, -60000);
            $p->meta = $m;
            $p->stage = 'planning';
            $p->logEvent('Feedback Agent', 'Change request recorded. Prior approval superseded.');
            $p->save();
            PlanProject::dispatch($p->id)->afterCommit();

            return $p;
        });
    }

    public function vault(Request $r, Project $project)
    {
        $this->own($project);
        $d = $r->validate(['label' => 'required|regex:/^[A-Za-z0-9 _.-]{2,48}$/', 'value' => 'required|string|max:12000']);
        DB::table('vault')->upsert([['project_id' => $project->id, 'label' => Studio::note($d['label']), 'sealed' => Crypt::encryptString($d['value']), 'updated_at' => now(), 'created_at' => now()]], ['project_id', 'label'], ['sealed', 'updated_at']);

        return ['stored' => true];
    }

    public function review(Request $r, Project $project)
    {
        $this->own($project);
        $rev = $r->validate(['revision' => 'required|integer'])['revision'];

        return DB::transaction(function () use ($project, $rev) {
            $p = Project::lockForUpdate()->findOrFail($project->id);
            $m = $p->meta;
            $s = Studio::settings();
            abort_unless($s['allow_ai'] && in_array($p->provider, Studio::cindyProviderIds($s), true) && $s['verified_model'] === $p->model, 409, 'This route has not passed a provider check.');
            abort_unless($p->stage === 'awaiting_harness' && $rev === $m['revision'] && ($m['review_status'] ?? null) !== 'queued', 409);
            $m['review_status'] = 'queued';
            $p->meta = $m;
            $p->save();
            ReviewPlan::dispatch($p->id, $rev)->afterCommit();

            return response()->json($p, 202);
        });
    }

    public function video(Request $r, Project $project)
    {
        $this->own($project);
        $rev = $r->validate(['revision' => 'required|integer'])['revision'];

        return DB::transaction(function () use ($project, $rev) {
            $p = Project::lockForUpdate()->findOrFail($project->id);
            $m = $p->meta;
            abort_if(! in_array($p->stage, ['scope_review', 'held', 'awaiting_harness']) || $m['revision'] !== $rev || in_array($m['video'] ?? null, ['ready', 'queued']), 409);
            $m['video'] = 'queued';
            $p->meta = $m;
            $p->save();
            RenderBriefing::dispatch($p->id, $rev)->afterCommit();

            return response()->json($p, 202);
        });
    }

    public function download(Project $project, string $file)
    {
        if (in_array($file, ['briefing.mp4', 'briefing.vtt'])) {
            $this->own($project);
            abort_unless(($project->meta['video'] ?? null) === 'ready', 404);
            $path = Storage::disk('local')->path($project->path('artifacts/media-'.$project->meta['revision'].'/'.$file));

            return response()->file($path, ['Cache-Control' => 'private, no-store', 'Content-Type' => $file === 'briefing.mp4' ? 'video/mp4' : 'text/vtt']);
        }
        $this->own($project);
        abort_unless(in_array($file, ['project-brief.pdf', 'api-reference.pdf', 'user-guide.pdf', 'qa-security-compliance.pdf', 'presentation.html', 'narration.vtt', 'manifest.json']), 404);
        abort_if(in_array($project->stage, ['planning', 'sensitive_hold']), 409);
        $fs = Storage::disk('local');
        $dir = $fs->path($project->path('artifacts/v'.$project->meta['revision']));
        if (! is_file($dir.'/'.$file)) {
            $fs->makeDirectory($project->path('artifacts'));
            $temp = $fs->path($project->path('artifacts/')).bin2hex(random_bytes(10));
            mkdir($temp, 0700);
            try {
                file_put_contents($temp.'/data.json', json_encode(['name' => $project->name, 'brief' => $project->brief, 'stage' => $project->stage, 'tasks' => $project->meta['tasks'], 'events' => $project->meta['events'], 'feedback' => $project->meta['feedback'], 'usage' => ['model' => $project->model, 'provider' => $project->provider, 'tokens' => $project->tokens, 'duration_seconds' => $project->duration_ms / 1000], 'openapi' => (object) []]));
                $process = new Process([env('STUDIO_PYTHON', 'python3'), base_path('../delivery/render.py'), $temp.'/data.json', $temp.'/out']);
                $process->setTimeout(45);
                $process->mustRun();
                if (! is_dir($dir)) {
                    rename($temp.'/out', $dir);
                }
            } finally {
                File::deleteDirectory($temp);
            }
        }

        return response()->download($dir.'/'.$file, $file, ['Cache-Control' => 'private, no-store']);
    }

    public function admin(Request $request)
    {
        $this->member(true);
        $projects = Project::select('id', 'name', 'user_id', 'stage', 'model', 'provider', 'duration_ms', 'tokens', 'updated_at')->latest('updated_at')->orderByDesc('id');
        if ($request->query('view') !== 'directory') {
            $projects->limit(500);
        }

        return response()->json(['users' => User::orderBy('id')->get(), 'projects' => $projects->get(), 'settings' => Studio::settings()])->header('Cache-Control', 'private, no-store');
    }

    public function invite(Request $r)
    {
        $this->member(true);
        $r->merge(['email' => strtolower((string) $r->input('email'))]);
        $d = $r->validate(['name' => 'required|string|max:90', 'email' => 'required|email|max:190|unique:users', 'password' => 'required|string|min:14|max:72']);
        $u = User::create($d);
        $settings = Studio::settings();
        $providers = array_filter($settings['providers'], fn ($models) => $models !== []);
        if ($providers) {
            $preferred = $settings['ai']['default_provider'];
            $u->provider = $preferred !== null && isset($providers[$preferred]) ? $preferred : array_key_first($providers);
            $u->model = $providers[$u->provider][0];
        }
        $u->save();
        $u->refresh();

        return response()->json($u, 201);
    }

    public function access(Request $r, User $user)
    {
        $this->member(true);
        abort_if($user->admin, 403);
        $user->enabled = $r->validate(['enabled' => 'required|boolean'])['enabled'];
        $user->save();
        if (! $user->enabled) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }

return $user;
    }

    public function settings(Request $r)
    {
        $this->member(true);
        $d = $r->validate(['intake' => 'required|boolean', 'max_mb' => 'required|integer|min:1|max:20', 'providers' => 'required|array|min:1|max:12', 'providers.*' => 'required|array|min:1|max:20', 'providers.*.*' => 'required|string|max:100']);
        foreach ($d['providers'] as $key => $models) {
            abort_unless(is_string($key) && preg_match('/^[\w .-]{1,50}$/',$key),422,'Invalid provider name.');
        }
        $d['allow_ai'] = false;
        DB::table('settings')->updateOrInsert(['name' => 'studio'],['value' => json_encode($d)]);

        return $d;
    }
}
