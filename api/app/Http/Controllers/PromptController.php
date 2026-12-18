<?php

namespace App\Http\Controllers;

use App\AgentClient;
use App\Models\Project;
use App\Models\ProjectSession;
use App\Models\User;
use App\Studio;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Project-scoped prompt sessions for real accounts.
 *
 * Mirrors the browser demo contract (web/src/demoApi.mjs) so PromptConsole works
 * unchanged. Messages are only persisted after the agent layer accepts the turn;
 * the provider api_key is read from encrypted settings and never echoed.
 */
class PromptController extends Controller
{
    private const DEFAULT_TITLE = 'Untitled session';

    private const MAX_TEXT = 30000;

    private const MAX_TITLE = 120;

    private const MAX_ATTACHMENTS = 5;

    private const MAX_ATTACHMENT_BYTES = 10485760;

    private const DEFAULT_CONTEXT_CHARS = 4000;

    private const CONTEXT_BYTES_CAP = 15000;

    public function __construct(private AgentClient $agent) {}

    // ---------------------------------------------------------------- access

    private function member(): User
    {
        $user = Auth::user();
        abort_unless($user && $user->enabled, 403);

        return $user;
    }

    /** Same ownership rule as StudioController::own(): another member gets 404. */
    private function own(Project $project): User
    {
        $user = $this->member();
        abort_unless($user->id === $project->user_id, 404);

        return $user;
    }

    private function ownedSession(Project $project, ProjectSession $session): ProjectSession
    {
        abort_unless($session->project_id === $project->id, 404);

        return $session;
    }

    // ------------------------------------------------------- AI configuration

    /**
     * Resolve the admin AI configuration.
     *
     * Prefers the stored control.ai row (authoritative provider/model/secret
     * contract). Falls back to Studio::settings()['ai'] when present, then to
     * the legacy providers map so existing installs keep working.
     *
     * @return array{default_model: ?string, providers: array<int, array>, source: string}
     */
    private function aiConfig(): array
    {
        $settings = Studio::settings();

        // Studio::settings() exposes the sanitized admin catalog as `ai`; when it
        // is present it is authoritative (raw rows may be tampered). Otherwise
        // read the control.ai row directly, then fall back to the legacy map.
        $candidates = [];
        if (is_array($settings['ai'] ?? null)) {
            $candidates[] = $settings['ai'];
        }
        $raw = DB::table('settings')->where('name', 'control.ai')->value('value');
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                $candidates[] = $decoded;
            }
        }

        foreach ($candidates as $ai) {
            $normalized = $this->normalizeAi($ai);
            if ($normalized !== null) {
                return $normalized;
            }
        }

        return $this->legacyAi($settings);
    }

    private function enabledFlag(mixed $value): bool
    {
        if ($value === null) {
            return true;
        }
        if (is_bool($value)) {
            return $value;
        }
        if (is_int($value) || is_float($value)) {
            return $value != 0;
        }
        if (is_string($value)) {
            return ! in_array(strtolower(trim($value)), ['', '0', 'false', 'off', 'no'], true);
        }

        return true;
    }

    private function normalizeAi(array $ai): ?array
    {
        if (! isset($ai['providers']) || ! is_array($ai['providers']) || $ai['providers'] === []) {
            return null;
        }

        $list = $ai['providers'];
        if (! array_is_list($list)) {
            $mapped = [];
            foreach ($list as $key => $provider) {
                if (is_array($provider)) {
                    $provider['id'] = $provider['id'] ?? (is_string($key) ? $key : null);
                    $mapped[] = $provider;
                }
            }
            $list = $mapped;
        }

        $providers = [];
        foreach ($list as $provider) {
            if (! is_array($provider)) {
                continue;
            }
            $id = $provider['id'] ?? null;
            if (! is_string($id) || trim($id) === '') {
                continue;
            }
            $models = [];
            foreach ((array) ($provider['models'] ?? []) as $model) {
                if (is_string($model)) {
                    $model = ['id' => $model];
                }
                if (! is_array($model)) {
                    continue;
                }
                $modelId = $model['id'] ?? $model['name'] ?? null;
                if (! is_string($modelId) || trim($modelId) === '') {
                    continue;
                }
                $models[] = [
                    'id' => $modelId,
                    'label' => is_string($model['label'] ?? null) ? $model['label'] : $modelId,
                    'vision' => (bool) ($model['vision'] ?? false),
                    'enabled' => $this->enabledFlag($model['enabled'] ?? null),
                ];
            }
            $providers[] = [
                'id' => $id,
                'label' => is_string($provider['label'] ?? null) ? $provider['label'] : $id,
                'kind' => is_string($provider['kind'] ?? null) && $provider['kind'] !== '' ? $provider['kind'] : 'cindy',
                'base_url' => is_string($provider['base_url'] ?? null) && trim($provider['base_url']) !== '' ? $provider['base_url'] : null,
                'enabled' => $this->enabledFlag($provider['enabled'] ?? null),
                'models' => $models,
            ];
        }

        if ($providers === []) {
            return null;
        }

        return [
            'default_model' => is_string($ai['default_model'] ?? null) && $ai['default_model'] !== '' ? $ai['default_model'] : null,
            'providers' => $providers,
            'source' => 'ai',
        ];
    }

    private function legacyAi(array $settings): array
    {
        $map = is_array($settings['providers'] ?? null) ? $settings['providers'] : [];
        $providers = [];
        foreach ($map as $name => $models) {
            if (! is_string($name) || trim($name) === '' || ! is_array($models)) {
                continue;
            }
            $list = [];
            foreach ($models as $model) {
                if (! is_string($model) || trim($model) === '') {
                    continue;
                }
                $list[] = ['id' => $model, 'label' => $model, 'vision' => false, 'enabled' => true];
            }
            if ($list === []) {
                continue;
            }
            $providers[] = [
                'id' => $name,
                'label' => $name,
                'kind' => 'cindy',
                'base_url' => null,
                'enabled' => true,
                'models' => $list,
            ];
        }

        return ['default_model' => null, 'providers' => $providers, 'source' => 'legacy'];
    }

    /**
     * Enabled models keyed by model id, each with the provider that serves it.
     *
     * @return array<string, array{id: string, kind: string, base_url: ?string}>
     */
    private function enabledModels(array $ai): array
    {
        $enabled = [];
        foreach ($ai['providers'] as $provider) {
            if (! $provider['enabled']) {
                continue;
            }
            foreach ($provider['models'] as $model) {
                if (! $model['enabled'] || isset($enabled[$model['id']])) {
                    continue;
                }
                $enabled[$model['id']] = [
                    'id' => $provider['id'],
                    'kind' => $provider['kind'],
                    'base_url' => $provider['base_url'],
                ];
            }
        }

        return $enabled;
    }

    private function assertEnabledModel(mixed $value, array $enabled): string
    {
        if (! is_string($value) || $value === '' || ! isset($enabled[$value])) {
            throw ValidationException::withMessages(['model' => 'Select an available model.']);
        }

        return $value;
    }

    /**
     * Choose the model for this request: explicit choice must be enabled; otherwise
     * the session/message preference, the member's current model, then the admin
     * default model, then the first enabled model.
     */
    private function resolveModel(array $ai, array $enabled, User $user, bool $hasModel, mixed $requested, array $preferred = []): string
    {
        if ($hasModel) {
            return $this->assertEnabledModel($requested, $enabled);
        }
        $candidates = [];
        foreach ($preferred as $candidate) {
            $candidates[] = $candidate;
        }
        $candidates[] = $user->model;
        $candidates[] = $ai['default_model'];
        foreach ($candidates as $candidate) {
            if (is_string($candidate) && $candidate !== '' && isset($enabled[$candidate])) {
                return $candidate;
            }
        }
        if ($enabled !== []) {
            return (string) array_key_first($enabled);
        }

        throw ValidationException::withMessages(['model' => 'No model is available. Ask an administrator to enable one.']);
    }

    /** Decrypted provider secret, or null. Never returned to the client or logged. */
    private function providerKey(string $providerId): ?string
    {
        $raw = DB::table('settings')->where('name', 'control.ai.key.'.$providerId)->value('value');
        if (! is_string($raw) || $raw === '') {
            return null;
        }
        $decoded = json_decode($raw, true);
        $cipher = is_string($decoded) ? $decoded : $raw;
        try {
            $plain = Crypt::decryptString($cipher);

            return is_string($plain) ? $plain : null;
        } catch (\Throwable) {
            return null;
        }
    }

    // --------------------------------------------------------------- payloads

    private function summary(ProjectSession $session): array
    {
        $messages = is_array($session->messages) ? $session->messages : [];
        $last = $messages === [] ? null : $messages[count($messages) - 1];
        $text = is_array($last) && is_string($last['text'] ?? null) ? $last['text'] : '';

        return [
            'id' => $session->id,
            'project_id' => $session->project_id,
            'title' => $session->title,
            'model' => $session->model,
            'created_at' => $session->created_at?->toISOString(),
            'updated_at' => $session->updated_at?->toISOString(),
            'message_count' => count($messages),
            'last_preview' => mb_substr($text, 0, 120),
        ];
    }

    private function publicMessage(array $message): array
    {
        $usage = is_array($message['usage'] ?? null) ? $message['usage'] : [];
        $attachments = [];
        foreach ((array) ($message['attachments'] ?? []) as $item) {
            if (! is_array($item)) {
                continue;
            }
            $attachments[] = [
                'name' => is_string($item['name'] ?? null) ? $item['name'] : '',
                'kind' => is_string($item['kind'] ?? null) ? $item['kind'] : 'document',
                'size' => is_int($item['size'] ?? null) ? $item['size'] : 0,
            ];
        }

        return [
            'role' => ($message['role'] ?? 'user') === 'assistant' ? 'assistant' : 'user',
            'text' => is_string($message['text'] ?? null) ? $message['text'] : '',
            'attachments' => $attachments,
            'model' => is_string($message['model'] ?? null) ? $message['model'] : '',
            'usage' => [
                'tokens_in' => is_int($usage['tokens_in'] ?? null) ? $usage['tokens_in'] : (int) ($usage['tokens_in'] ?? 0),
                'tokens_out' => is_int($usage['tokens_out'] ?? null) ? $usage['tokens_out'] : (int) ($usage['tokens_out'] ?? 0),
                'image_tokens' => is_int($usage['image_tokens'] ?? null) ? $usage['image_tokens'] : (int) ($usage['image_tokens'] ?? 0),
            ],
            'ts' => is_string($message['ts'] ?? null) ? $message['ts'] : '',
        ];
    }

    /** @return array<int, array{role: string, text: string, attachments: array}> */
    private function wireMessages(array $messages): array
    {
        $wire = [];
        foreach ($messages as $message) {
            if (! is_array($message)) {
                continue;
            }
            $attachments = [];
            foreach ((array) ($message['attachments'] ?? []) as $item) {
                if (is_array($item)) {
                    $attachments[] = [
                        'name' => is_string($item['name'] ?? null) ? $item['name'] : '',
                        'kind' => is_string($item['kind'] ?? null) ? $item['kind'] : 'document',
                        'size' => is_int($item['size'] ?? null) ? $item['size'] : 0,
                    ];
                }
            }
            $wire[] = [
                'role' => ($message['role'] ?? 'user') === 'assistant' ? 'assistant' : 'user',
                'text' => mb_substr(is_string($message['text'] ?? null) ? $message['text'] : '', 0, self::MAX_TEXT),
                'attachments' => $attachments,
            ];
        }

        return $wire;
    }

    private function blueprintSummary(mixed $blueprint): ?array
    {
        if (! is_array($blueprint)) {
            return null;
        }
        $spec = isset($blueprint['spec']) && is_array($blueprint['spec']) ? $blueprint['spec'] : $blueprint;
        $raw = isset($spec['services']) && is_array($spec['services']) ? $spec['services'] : [];
        $services = [];
        foreach ($raw as $service) {
            if (count($services) >= 40) {
                break;
            }
            if (! is_array($service)) {
                continue;
            }
            $name = $service['name'] ?? $service['id'] ?? null;
            if (! is_string($name) || trim($name) === '') {
                continue;
            }
            $entry = [
                'name' => $name,
                'stack' => is_string($service['stack'] ?? null) ? $service['stack'] : null,
            ];
            if (array_key_exists('dependsOn', $service)) {
                $deps = is_array($service['dependsOn']) ? $service['dependsOn'] : [];
                $entry['dependsOn'] = array_values(array_map(
                    fn ($item) => is_string($item) ? $item : (is_scalar($item) ? (string) $item : ''),
                    $deps
                ));
            }
            $services[] = $entry;
        }

        return ['services' => $services];
    }

    /** Bounded workspace context: name, stage, brief (first 4000 chars), blueprint summary, revision. */
    private function workspaceContext(Project $project): array
    {
        $brief = $project->brief;
        try {
            $disk = Storage::disk('local');
            $path = $project->path('memory/brief.enc');
            if ($disk->exists($path)) {
                $decoded = Crypt::decryptString($disk->get($path));
                if (is_string($decoded) && trim($decoded) !== '') {
                    $brief = $decoded;
                }
            }
        } catch (\Throwable) {
            // Missing or undecryptable brief file: keep the project's own brief.
        }
        if (! is_string($brief)) {
            $brief = '';
        }
        $brief = mb_scrub($brief, 'UTF-8');

        try {
            $meta = $project->meta;
        } catch (\Throwable) {
            $meta = [];
        }

        $context = [
            'name' => $project->name,
            'stage' => $project->stage,
            'brief' => mb_substr($brief, 0, self::DEFAULT_CONTEXT_CHARS),
            'blueprint' => isset($meta['blueprint']) ? $this->blueprintSummary($meta['blueprint']) : null,
            'revision' => is_int($meta['revision'] ?? null) ? $meta['revision'] : null,
        ];

        // Hard bound: keep the serialized context below 16KB even with dense UTF-8.
        while (mb_strlen($context['brief']) > 0
            && strlen((string) json_encode($context, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE)) > self::CONTEXT_BYTES_CAP) {
            $context['brief'] = mb_substr($context['brief'], 0, max(0, mb_strlen($context['brief']) - 500));
        }

        return $context;
    }

    private function agentPayload(Project $project, ProjectSession $session, string $model, array $provider, array $wireMessages): array
    {
        return [
            'project_id' => $project->id,
            'project_name' => $project->name,
            'workspace_context' => $this->workspaceContext($project),
            'session_id' => $session->id,
            'model' => $model,
            'provider_id' => $provider['id'],
            'provider_kind' => $provider['kind'],
            'base_url' => $provider['base_url'],
            'api_key' => $this->providerKey($provider['id']),
            'messages' => $wireMessages,
        ];
    }

    // -------------------------------------------------------------- validation

    /** Reject unknown top-level fields with 422. */
    private function only(Request $r, array $allowed): array
    {
        $input = $r->all();
        $unknown = array_diff(array_keys($input), $allowed);
        if ($unknown !== []) {
            throw ValidationException::withMessages([
                'request' => 'Use only these fields: '.implode(', ', $allowed).'.',
            ]);
        }

        return $input;
    }

    private function plainTitle(mixed $value): string
    {
        if (! is_string($value)) {
            throw ValidationException::withMessages(['title' => 'Use a plain title of up to 120 characters.']);
        }
        $title = trim($value);
        if ($title === '' || mb_strlen($title) > self::MAX_TITLE || preg_match('/[<>]|[\x00-\x1F\x7F]/', $title)) {
            throw ValidationException::withMessages(['title' => 'Use a plain title of up to 120 characters without markup or control characters.']);
        }

        return Studio::note($title);
    }

    private function attachmentName(mixed $value): string
    {
        if (! is_string($value)) {
            throw ValidationException::withMessages(['attachments' => 'Attach files by name, kind and size.']);
        }
        $name = trim($value);
        if ($name === '' || mb_strlen($name) > 120 || preg_match('/[<>]|[\x00-\x1F\x7F]/', $name)) {
            throw ValidationException::withMessages(['attachments' => 'Each attachment name must be plain text of up to 120 characters.']);
        }

        return Studio::note($name);
    }

    /** @return array<int, array{name: string, kind: string, size: int}> */
    private function parseAttachments(mixed $value): array
    {
        if ($value === null) {
            return [];
        }
        if (! is_array($value) || ! array_is_list($value) || count($value) > self::MAX_ATTACHMENTS) {
            throw ValidationException::withMessages(['attachments' => 'Attach up to five files by name, kind and size.']);
        }
        $result = [];
        foreach ($value as $item) {
            if (! is_array($item) || array_is_list($item)) {
                throw ValidationException::withMessages(['attachments' => 'Each attachment must contain only name, kind and size.']);
            }
            if (array_diff(array_keys($item), ['name', 'kind', 'size']) !== [] || count($item) !== 3) {
                throw ValidationException::withMessages(['attachments' => 'Each attachment must contain only name, kind and size.']);
            }
            $name = $this->attachmentName($item['name']);
            $kind = $item['kind'];
            if (! is_string($kind) || ! in_array($kind, ['image', 'document'], true)) {
                throw ValidationException::withMessages(['attachments' => 'Attachment kind must be image or document.']);
            }
            $size = $item['size'];
            if (! is_int($size) || $size < 0 || $size > self::MAX_ATTACHMENT_BYTES) {
                throw ValidationException::withMessages(['attachments' => 'Attachment size must be an integer from 0 to 10485760 bytes.']);
            }
            $result[] = ['name' => $name, 'kind' => $kind, 'size' => $size];
        }

        return $result;
    }

    private function parseText(mixed $value): string
    {
        if (! is_string($value)) {
            throw ValidationException::withMessages(['text' => 'Write a prompt of 1 to 30000 characters.']);
        }
        $text = trim($value);
        if ($text === '' || mb_strlen($text) > self::MAX_TEXT) {
            throw ValidationException::withMessages(['text' => 'Write a prompt of 1 to 30000 characters.']);
        }

        return Studio::note($text);
    }

    // ------------------------------------------------------------------ usage

    private function estimateTokens(string $text): int
    {
        return max(1, (int) ceil(mb_strlen(trim($text)) / 4));
    }

    private function imageTokens(array $attachments): int
    {
        $images = 0;
        foreach ($attachments as $item) {
            if (($item['kind'] ?? null) === 'image') {
                $images++;
            }
        }

        return $images * 256;
    }

    private function pickNumber(array $usage, array $keys): ?int
    {
        foreach ($keys as $key) {
            if (isset($usage[$key]) && is_numeric($usage[$key]) && (float) $usage[$key] >= 0) {
                return (int) round((float) $usage[$key]);
            }
        }

        return null;
    }

    /**
     * Usage: numbers reported by the agent win; any absent field falls back to the
     * demo formula (ceil(chars/4), 16 tokens per attachment, 256 per image).
     */
    private function usage(array $replyUsage, string $promptText, array $promptAttachments, string $replyText): array
    {
        $images = $this->imageTokens($promptAttachments);
        $estimateIn = $this->estimateTokens($promptText) + 16 * count($promptAttachments);
        $estimateOut = $this->estimateTokens($replyText);

        $tokensIn = $this->pickNumber($replyUsage, ['tokens_in', 'promptTokens', 'prompt_tokens']);
        $tokensOut = $this->pickNumber($replyUsage, ['tokens_out', 'completionTokens', 'completion_tokens']);
        $imageTokens = $this->pickNumber($replyUsage, ['image_tokens', 'imageTokens']);

        return [
            'tokens_in' => $tokensIn ?? $estimateIn,
            'tokens_out' => $tokensOut ?? $estimateOut,
            'image_tokens' => $imageTokens ?? $images,
        ];
    }

    // --------------------------------------------------------------- endpoints

    public function index(Project $project)
    {
        $this->own($project);
        $sessions = ProjectSession::where('project_id', $project->id)
            ->orderByDesc('updated_at')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return response()->json($sessions->map(fn (ProjectSession $s) => $this->summary($s))->values())
            ->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $r, Project $project)
    {
        $user = $this->own($project);
        $input = $this->only($r, ['title', 'model']);

        $title = array_key_exists('title', $input) ? $this->plainTitle($input['title']) : self::DEFAULT_TITLE;

        $ai = $this->aiConfig();
        $enabled = $this->enabledModels($ai);
        $model = $this->resolveModel($ai, $enabled, $user, array_key_exists('model', $input), $input['model'] ?? null);

        $now = now();
        $session = new ProjectSession;
        $session->id = (string) Str::uuid();
        $session->project_id = $project->id;
        $session->title = $title;
        $session->model = $model;
        $session->messages = [];
        $session->created_at = $now;
        $session->updated_at = $now;
        $session->save();

        return response()->json($this->summary($session->refresh()), 201)
            ->header('Cache-Control', 'private, no-store');
    }

    public function show(Project $project, ProjectSession $session)
    {
        $this->own($project);
        $this->ownedSession($project, $session);
        $detail = $this->summary($session);
        $detail['messages'] = array_values(array_map(
            fn ($message) => $this->publicMessage(is_array($message) ? $message : []),
            is_array($session->messages) ? $session->messages : []
        ));

        return response()->json($detail)->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $r, Project $project, ProjectSession $session)
    {
        $user = $this->own($project);
        $this->ownedSession($project, $session);
        $input = $this->only($r, ['title', 'model']);
        if (! array_key_exists('title', $input) && ! array_key_exists('model', $input)) {
            throw ValidationException::withMessages(['request' => 'Choose a title or a model to update.']);
        }

        if (array_key_exists('title', $input)) {
            $session->title = $this->plainTitle($input['title']);
        }
        if (array_key_exists('model', $input)) {
            $ai = $this->aiConfig();
            $enabled = $this->enabledModels($ai);
            $session->model = $this->resolveModel($ai, $enabled, $user, true, $input['model']);
        }
        $session->updated_at = now();
        $session->save();

        return response()->json($this->summary($session->refresh()))
            ->header('Cache-Control', 'private, no-store');
    }

    public function destroy(Project $project, ProjectSession $session)
    {
        $this->own($project);
        $this->ownedSession($project, $session);
        $payload = ['id' => $session->id, 'project_id' => $session->project_id, 'deleted' => true];
        $session->delete();

        return response()->json($payload)->header('Cache-Control', 'private, no-store');
    }

    public function message(Request $r, Project $project, ProjectSession $session)
    {
        $user = $this->own($project);
        $this->ownedSession($project, $session);
        $input = $this->only($r, ['text', 'attachments', 'model']);

        $text = $this->parseText($input['text'] ?? null);
        $attachments = $this->parseAttachments($input['attachments'] ?? null);

        $ai = $this->aiConfig();
        $enabled = $this->enabledModels($ai);
        $model = $this->resolveModel($ai, $enabled, $user, array_key_exists('model', $input), $input['model'] ?? null, [$session->model]);

        $existing = is_array($session->messages) ? $session->messages : [];
        $messages = array_values($existing);

        $now = now();
        $userMessage = [
            'role' => 'user',
            'text' => $text,
            'attachments' => $attachments,
            'model' => $model,
            'usage' => [
                'tokens_in' => $this->estimateTokens($text) + 16 * count($attachments),
                'tokens_out' => 0,
                'image_tokens' => $this->imageTokens($attachments),
            ],
            'ts' => $now->toISOString(),
        ];

        // Last 20 messages before this one, then the new user message as the last entry.
        $history = array_slice($messages, -20);
        $history[] = $userMessage;
        $payload = $this->agentPayload($project, $session, $model, $enabled[$model], $this->wireMessages($history));

        $reply = $this->agent->prompt($payload);
        if ($reply === null) {
            return response()->json(['message' => AgentClient::UNAVAILABLE], 503)
                ->header('Cache-Control', 'private, no-store');
        }

        $assistantUsage = $this->usage($reply['usage'], $text, $attachments, $reply['text']);
        $assistantMessage = [
            'role' => 'assistant',
            'text' => $reply['text'],
            'attachments' => [],
            'model' => $reply['model'] ?? $model,
            'usage' => $assistantUsage,
            'ts' => now()->toISOString(),
        ];

        return DB::transaction(function () use ($session, $project, $userMessage, $assistantMessage, $assistantUsage, $model) {
            $fresh = ProjectSession::whereKey($session->id)->lockForUpdate()->first();
            abort_unless($fresh && $fresh->project_id === $project->id, 404);
            $messages = is_array($fresh->messages) ? array_values($fresh->messages) : [];
            $messages[] = $userMessage;
            $messages[] = $assistantMessage;
            $fresh->messages = $messages;
            $fresh->model = $model;
            $fresh->updated_at = now();
            $fresh->save();

            return response()->json([
                'user' => $this->publicMessage($userMessage),
                'assistant' => $this->publicMessage($assistantMessage),
                'usage' => $assistantUsage,
            ])->header('Cache-Control', 'private, no-store');
        });
    }

    public function regenerate(Request $r, Project $project, ProjectSession $session)
    {
        $user = $this->own($project);
        $this->ownedSession($project, $session);
        $input = $this->only($r, ['model']);

        $messages = is_array($session->messages) ? array_values($session->messages) : [];
        $index = null;
        for ($i = count($messages) - 1; $i >= 0; $i--) {
            if (($messages[$i]['role'] ?? null) === 'assistant') {
                $index = $i;
                break;
            }
        }
        if ($index === null) {
            abort(409, 'There is no assistant reply to regenerate yet.');
        }

        $lastAssistant = is_array($messages[$index]) ? $messages[$index] : [];
        $priorUser = null;
        for ($i = $index - 1; $i >= 0; $i--) {
            if (($messages[$i]['role'] ?? null) === 'user') {
                $priorUser = $messages[$i];
                break;
            }
        }
        if ($priorUser === null) {
            abort(409, 'There is no earlier prompt to regenerate.');
        }

        $ai = $this->aiConfig();
        $enabled = $this->enabledModels($ai);
        $model = $this->resolveModel(
            $ai,
            $enabled,
            $user,
            array_key_exists('model', $input),
            $input['model'] ?? null,
            [$lastAssistant['model'] ?? null, $session->model]
        );

        // History up to before the last assistant message (the prior prompt comes last).
        $history = array_slice(array_slice($messages, 0, $index), -20);
        $payload = $this->agentPayload($project, $session, $model, $enabled[$model], $this->wireMessages($history));

        $reply = $this->agent->prompt($payload);
        if ($reply === null) {
            return response()->json(['message' => AgentClient::UNAVAILABLE], 503)
                ->header('Cache-Control', 'private, no-store');
        }

        $priorText = is_string($priorUser['text'] ?? null) ? $priorUser['text'] : '';
        $priorAttachments = [];
        foreach ((array) ($priorUser['attachments'] ?? []) as $item) {
            if (is_array($item)) {
                $priorAttachments[] = $item;
            }
        }
        $assistantUsage = $this->usage($reply['usage'], $priorText, $priorAttachments, $reply['text']);
        $assistantMessage = [
            'role' => 'assistant',
            'text' => $reply['text'],
            'attachments' => [],
            'model' => $reply['model'] ?? $model,
            'usage' => $assistantUsage,
            'ts' => now()->toISOString(),
        ];

        return DB::transaction(function () use ($session, $project, $assistantMessage, $assistantUsage, $model) {
            $fresh = ProjectSession::whereKey($session->id)->lockForUpdate()->first();
            abort_unless($fresh && $fresh->project_id === $project->id, 404);
            $messages = is_array($fresh->messages) ? array_values($fresh->messages) : [];
            $target = null;
            for ($i = count($messages) - 1; $i >= 0; $i--) {
                if (($messages[$i]['role'] ?? null) === 'assistant') {
                    $target = $i;
                    break;
                }
            }
            abort_if($target === null, 409, 'There is no assistant reply to regenerate yet.');
            $messages[$target] = $assistantMessage;
            $fresh->messages = $messages;
            $fresh->model = $model;
            $fresh->updated_at = now();
            $fresh->save();

            return response()->json([
                'assistant' => $this->publicMessage($assistantMessage),
                'usage' => $assistantUsage,
            ])->header('Cache-Control', 'private, no-store');
        });
    }
}
