<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\ProjectSession;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

final class PromptSessionTest extends TestCase
{
    use RefreshDatabase;

    private const AGENT_URL = 'https://agent.test/v1/prompt';

    private const AGENT_TOKEN = 'test-agent-token';

    private const PROVIDER_KEY = 'sk-synthetic-secret-value';

    private const UNAVAILABLE = 'The agent layer is unavailable right now. Your prompt was not sent. Try again.';

    private const SUMMARY_KEYS = [
        'id', 'project_id', 'title', 'model', 'created_at', 'updated_at', 'message_count', 'last_preview',
    ];

    private const MESSAGE_KEYS = ['role', 'text', 'attachments', 'model', 'usage', 'ts'];

    private ?string $originalAgentUrl = null;

    private ?string $originalAgentToken = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
        Http::preventStrayRequests();
        $this->originalAgentUrl = getenv('AGENT_URL') === false ? null : getenv('AGENT_URL');
        $this->originalAgentToken = getenv('AGENT_TOKEN') === false ? null : getenv('AGENT_TOKEN');
        $this->setAgentEnv('https://agent.test', self::AGENT_TOKEN);
        $this->setting('control.ai', $this->aiSettings());
        $this->setting('control.ai.key.openai', Crypt::encryptString(self::PROVIDER_KEY));
    }

    protected function tearDown(): void
    {
        $this->setAgentEnv($this->originalAgentUrl, $this->originalAgentToken);
        parent::tearDown();
    }

    // ------------------------------------------------------------- fixtures

    private function setAgentEnv(?string $url, ?string $token): void
    {
        foreach (['AGENT_URL' => $url, 'AGENT_TOKEN' => $token] as $name => $value) {
            if ($value === null) {
                putenv($name);
                unset($_ENV[$name], $_SERVER[$name]);
            } else {
                putenv("$name=$value");
                $_ENV[$name] = $value;
                $_SERVER[$name] = $value;
            }
        }
    }

    private function setting(string $name, mixed $value): void
    {
        DB::table('settings')->upsert(
            [['name' => $name, 'value' => json_encode($value, JSON_THROW_ON_ERROR)]],
            ['name'],
            ['value']
        );
    }

    private function aiSettings(): array
    {
        return [
            'default_provider' => 'cindy',
            'default_model' => 'demo-large',
            'providers' => [
                ['id' => 'cindy', 'label' => 'Cindy', 'kind' => 'cindy', 'base_url' => 'http://127.0.0.1:3456', 'enabled' => true, 'models' => [
                    ['id' => 'demo-large', 'label' => 'Demo Large', 'vision' => true, 'context_window' => 128000, 'max_output' => 8192, 'temperature' => 0.2, 'enabled' => true],
                    ['id' => 'demo-small', 'label' => 'Demo Small', 'vision' => false, 'context_window' => 32000, 'max_output' => 4096, 'temperature' => 0.2, 'enabled' => true],
                ]],
                ['id' => 'openai', 'label' => 'OpenAI', 'kind' => 'openai', 'base_url' => 'https://api.openai.example/v1', 'enabled' => true, 'models' => [
                    ['id' => 'gpt-demo', 'label' => 'GPT Demo', 'vision' => false, 'context_window' => 100000, 'max_output' => 8000, 'temperature' => 0.2, 'enabled' => true],
                    ['id' => 'gpt-off', 'label' => 'GPT Off', 'vision' => false, 'context_window' => 100000, 'max_output' => 8000, 'temperature' => 0.2, 'enabled' => false],
                ]],
                ['id' => 'disabled', 'label' => 'Disabled Provider', 'kind' => 'anthropic', 'base_url' => 'https://disabled.example.test', 'enabled' => false, 'models' => [
                    ['id' => 'claude-demo', 'label' => 'Claude Demo', 'vision' => false, 'context_window' => 100000, 'max_output' => 8000, 'temperature' => 0.2, 'enabled' => true],
                ]],
            ],
        ];
    }

    private function user(array $attributes = []): User
    {
        return User::factory()->create(array_replace([
            'enabled' => true,
            'admin' => false,
            'provider' => 'openai',
            'model' => 'gpt-demo',
        ], $attributes))->refresh();
    }

    private function project(User $owner, array $overrides = []): Project
    {
        return Project::create(array_replace([
            'user_id' => $owner->id,
            'name' => 'Synthetic Field App',
            'brief' => 'PRIVATE_FIXTURE_BRIEF',
            'stage' => 'scope_review',
            'provider' => 'openai',
            'model' => 'gpt-demo',
            'meta' => ['revision' => 1, 'events' => [], 'tasks' => [], 'feedback' => [], 'source' => null],
        ], $overrides));
    }

    private function rawSession(Project $project, array $messages = [], string $model = 'demo-large', string $title = 'Seeded session'): ProjectSession
    {
        $now = now();
        $session = new ProjectSession;
        $session->id = (string) Str::uuid();
        $session->project_id = $project->id;
        $session->title = $title;
        $session->model = $model;
        $session->messages = $messages;
        $session->created_at = $now;
        $session->updated_at = $now;
        $session->save();

        return $session->refresh();
    }

    private function base(Project $project): string
    {
        return '/api/projects/'.$project->id.'/sessions';
    }

    private function agentReplies(string $text, array $extra = [], int $status = 200): array
    {
        return [self::AGENT_URL => Http::response(['text' => $text] + $extra, $status)];
    }

    private function assertUnavailable($response): void
    {
        $response->assertStatus(503);
        $this->assertSame(['message' => self::UNAVAILABLE], $response->json());
    }

    private function assertOnlyKeys(array $expected, array $actual): void
    {
        $left = $expected;
        $right = array_keys($actual);
        sort($left);
        sort($right);
        $this->assertSame($left, $right);
    }

    // ----------------------------------------------------------- CRUD + list

    public function test_create_session_returns_summary_with_defaults_and_exact_shape(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);

        $response = $this->actingAs($owner)->postJson($this->base($project), []);
        $response->assertCreated();
        $json = $response->json();

        $this->assertSame(self::SUMMARY_KEYS, array_keys($json));
        $this->assertTrue(Str::isUuid($json['id']));
        $this->assertSame($project->id, $json['project_id']);
        $this->assertSame('Untitled session', $json['title']);
        $this->assertSame('gpt-demo', $json['model']);
        $this->assertSame(0, $json['message_count']);
        $this->assertSame('', $json['last_preview']);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $json['created_at']);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $json['updated_at']);
        $this->assertSame($json['created_at'], $json['updated_at']);
        $this->assertDatabaseHas('project_sessions', ['id' => $json['id'], 'project_id' => $project->id, 'title' => 'Untitled session']);
    }

    public function test_create_session_trims_title_and_accepts_explicit_model(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);

        $json = $this->actingAs($owner)->postJson($this->base($project), ['title' => '  Kickoff notes  ', 'model' => 'demo-small'])
            ->assertCreated()->json();

        $this->assertSame('Kickoff notes', $json['title']);
        $this->assertSame('demo-small', $json['model']);
    }

    public function test_list_orders_newest_updated_first_and_summarises_preview(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);

        $first = $this->actingAs($owner)->postJson($this->base($project), ['title' => 'First'])->json('id');
        $this->travel(2)->seconds();
        $second = $this->actingAs($owner)->postJson($this->base($project), ['title' => 'Second'])->json('id');

        $list = $this->actingAs($owner)->getJson($this->base($project))->assertOk()->json();
        $this->assertSame([$second, $first], array_column($list, 'id'));
        $this->assertSame(self::SUMMARY_KEYS, array_keys($list[0]));

        $this->travel(2)->seconds();
        $this->actingAs($owner)->patchJson($this->base($project).'/'.$first, ['title' => 'First updated'])
            ->assertOk()->assertJsonPath('title', 'First updated');

        $list = $this->actingAs($owner)->getJson($this->base($project))->json();
        $this->assertSame([$first, $second], array_column($list, 'id'));

        // last_preview is the last message truncated to 120 characters.
        $long = str_repeat('a', 150);
        $seeded = $this->rawSession($project, [
            ['role' => 'user', 'text' => $long, 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 38, 'tokens_out' => 0, 'image_tokens' => 0], 'ts' => now()->toISOString()],
        ]);
        $list = $this->actingAs($owner)->getJson($this->base($project))->json();
        $entry = collect($list)->firstWhere('id', $seeded->id);
        $this->assertSame(1, $entry['message_count']);
        $this->assertSame(str_repeat('a', 120), $entry['last_preview']);
    }

    public function test_show_returns_summary_and_messages_and_patch_updates_fields(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [
            ['role' => 'user', 'text' => 'Stored prompt', 'attachments' => [['name' => 'a.pdf', 'kind' => 'document', 'size' => 12]],
                'model' => 'demo-large', 'usage' => ['tokens_in' => 20, 'tokens_out' => 0, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:00.000000Z'],
            ['role' => 'assistant', 'text' => 'Stored reply', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 20, 'tokens_out' => 4, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:02.000000Z'],
        ]);

        $detail = $this->actingAs($owner)->getJson($this->base($project).'/'.$session->id)->assertOk()->json();
        $this->assertSame(self::SUMMARY_KEYS, array_slice(array_keys($detail), 0, 8));
        $this->assertSame('messages', array_key_last($detail));
        $this->assertCount(2, $detail['messages']);
        $this->assertSame(self::MESSAGE_KEYS, array_keys($detail['messages'][0]));
        $this->assertSame('user', $detail['messages'][0]['role']);
        $this->assertSame([['name' => 'a.pdf', 'kind' => 'document', 'size' => 12]], $detail['messages'][0]['attachments']);
        $this->assertSame(['tokens_in' => 20, 'tokens_out' => 0, 'image_tokens' => 0], $detail['messages'][0]['usage']);
        $this->assertSame('2026-12-18T10:00:00.000000Z', $detail['messages'][0]['ts']);
        $this->assertSame('assistant', $detail['messages'][1]['role']);
        $this->assertSame(2, $detail['message_count']);
        $this->assertSame('Stored reply', $detail['last_preview']);

        // PATCH title and model independently.
        $this->actingAs($owner)->patchJson($this->base($project).'/'.$session->id, ['title' => 'Renamed'])
            ->assertOk()->assertJsonPath('title', 'Renamed')->assertJsonPath('model', 'demo-large')->assertJsonPath('message_count', 2);
        $this->actingAs($owner)->patchJson($this->base($project).'/'.$session->id, ['model' => 'demo-small'])
            ->assertOk()->assertJsonPath('title', 'Renamed')->assertJsonPath('model', 'demo-small');
        $this->actingAs($owner)->patchJson($this->base($project).'/'.$session->id, ['title' => 'Both', 'model' => 'gpt-demo'])
            ->assertOk()->assertJsonPath('title', 'Both')->assertJsonPath('model', 'gpt-demo');

        $this->assertDatabaseHas('project_sessions', ['id' => $session->id, 'title' => 'Both', 'model' => 'gpt-demo']);
    }

    public function test_delete_returns_flag_and_removes_session(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project);

        $response = $this->actingAs($owner)->deleteJson($this->base($project).'/'.$session->id);
        $response->assertOk();
        $this->assertSame(['id' => $session->id, 'project_id' => $project->id, 'deleted' => true], $response->json());
        $this->assertDatabaseMissing('project_sessions', ['id' => $session->id]);
        $this->actingAs($owner)->getJson($this->base($project).'/'.$session->id)->assertNotFound();
        $this->actingAs($owner)->getJson($this->base($project))->assertOk()->assertExactJson([]);
        $this->actingAs($owner)->deleteJson($this->base($project).'/'.$session->id)->assertNotFound();
    }

    // ------------------------------------------------------------- ownership

    public function test_guests_are_unauthorized_on_every_session_endpoint(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project);
        $base = $this->base($project);

        Http::fake();
        $this->getJson($base)->assertUnauthorized();
        $this->postJson($base, [])->assertUnauthorized();
        $this->getJson($base.'/'.$session->id)->assertUnauthorized();
        $this->patchJson($base.'/'.$session->id, ['title' => 'x'])->assertUnauthorized();
        $this->deleteJson($base.'/'.$session->id)->assertUnauthorized();
        $this->postJson($base.'/'.$session->id.'/messages', ['text' => 'hello'])->assertUnauthorized();
        $this->postJson($base.'/'.$session->id.'/regenerate', [])->assertUnauthorized();
        Http::assertNothingSent();
        $this->assertDatabaseHas('project_sessions', ['id' => $session->id, 'title' => 'Seeded session']);
    }

    public function test_another_member_sees_404_for_every_session_endpoint(): void
    {
        $owner = $this->user();
        $other = $this->user(['email' => 'other@example.test']);
        $project = $this->project($owner);
        $session = $this->rawSession($project, [
            ['role' => 'user', 'text' => 'hi', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 1, 'tokens_out' => 0, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:00.000000Z'],
            ['role' => 'assistant', 'text' => 'hello', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 1, 'tokens_out' => 2, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:01.000000Z'],
        ]);
        $base = $this->base($project);

        Http::fake();
        $this->actingAs($other)->getJson($base)->assertNotFound();
        $this->actingAs($other)->postJson($base, ['title' => 'Intrusion'])->assertNotFound();
        $this->actingAs($other)->getJson($base.'/'.$session->id)->assertNotFound();
        $this->actingAs($other)->patchJson($base.'/'.$session->id, ['title' => 'Intrusion'])->assertNotFound();
        $this->actingAs($other)->deleteJson($base.'/'.$session->id)->assertNotFound();
        $this->actingAs($other)->postJson($base.'/'.$session->id.'/messages', ['text' => 'Intrusion'])->assertNotFound();
        $this->actingAs($other)->postJson($base.'/'.$session->id.'/regenerate', [])->assertNotFound();
        Http::assertNothingSent();

        $this->assertDatabaseHas('project_sessions', ['id' => $session->id, 'title' => 'Seeded session']);
        $this->assertSame(2, count($session->fresh()->messages));
    }

    public function test_session_of_another_project_is_404_even_for_the_same_owner(): void
    {
        $owner = $this->user();
        $projectA = $this->project($owner, ['name' => 'Project A']);
        $projectB = $this->project($owner, ['name' => 'Project B']);
        $sessionB = $this->rawSession($projectB);

        Http::fake();
        $this->actingAs($owner)->getJson($this->base($projectA).'/'.$sessionB->id)->assertNotFound();
        $this->actingAs($owner)->patchJson($this->base($projectA).'/'.$sessionB->id, ['title' => 'x'])->assertNotFound();
        $this->actingAs($owner)->deleteJson($this->base($projectA).'/'.$sessionB->id)->assertNotFound();
        $this->actingAs($owner)->postJson($this->base($projectA).'/'.$sessionB->id.'/messages', ['text' => 'x'])->assertNotFound();
        $this->actingAs($owner)->postJson($this->base($projectA).'/'.$sessionB->id.'/regenerate', [])->assertNotFound();
        Http::assertNothingSent();
        $this->assertDatabaseHas('project_sessions', ['id' => $sessionB->id]);
    }

    public function test_disabled_member_is_forbidden(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $owner->enabled = false;
        $owner->save();

        $this->actingAs($owner)->getJson($this->base($project))->assertForbidden();
    }

    // ------------------------------------------------- model settings / 422s

    public function test_model_defaults_follow_member_model_then_admin_default(): void
    {
        $enabledMember = $this->user(['model' => 'demo-small']);
        $projectA = $this->project($enabledMember);
        $this->actingAs($enabledMember)->postJson($this->base($projectA), [])
            ->assertCreated()->assertJsonPath('model', 'demo-small');

        // Member preference is not an enabled model -> admin default_model.
        $legacyPreference = $this->user(['email' => 'legacy@example.test', 'provider' => 'Local', 'model' => 'Workflow planner']);
        $projectB = $this->project($legacyPreference);
        $this->actingAs($legacyPreference)->postJson($this->base($projectB), [])
            ->assertCreated()->assertJsonPath('model', 'demo-large');

        // Disabled model falls back to the admin default too.
        $disabledPreference = $this->user(['email' => 'off@example.test', 'model' => 'gpt-off']);
        $projectC = $this->project($disabledPreference);
        $this->actingAs($disabledPreference)->postJson($this->base($projectC), [])
            ->assertCreated()->assertJsonPath('model', 'demo-large');
    }

    public function test_model_falls_back_to_first_enabled_when_admin_default_is_not_enabled(): void
    {
        $ai = $this->aiSettings();
        $ai['default_model'] = 'not-configured';
        $this->setting('control.ai', $ai);
        $owner = $this->user(['model' => 'not-enabled']);
        $project = $this->project($owner);

        $this->actingAs($owner)->postJson($this->base($project), [])
            ->assertCreated()->assertJsonPath('model', 'demo-large');
    }

    public function test_models_must_be_enabled_in_admin_ai_settings(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $base = $this->base($project);
        $session = $this->rawSession($project);

        foreach (['gpt-off', 'claude-demo', 'no-such-model', '', 123, null] as $bad) {
            $this->actingAs($owner)->postJson($base, ['model' => $bad])->assertStatus(422);
            $this->actingAs($owner)->patchJson($base.'/'.$session->id, ['model' => $bad])->assertStatus(422);
        }
        $this->assertDatabaseMissing('project_sessions', ['project_id' => $project->id, 'title' => 'Untitled session']);
        $this->assertSame('demo-large', $session->fresh()->model);
    }

    public function test_default_ai_catalog_applies_when_no_control_ai_row_exists(): void
    {
        DB::table('settings')->where('name', 'control.ai')->delete();
        $owner = $this->user(['provider' => 'Cindy', 'model' => 'openai/gpt-5.6-luna']);
        $project = $this->project($owner);
        $base = $this->base($project);

        $sessionId = $this->actingAs($owner)->postJson($base, [])
            ->assertCreated()->assertJsonPath('model', 'openai/gpt-5.6-luna')->json('id');

        Http::fake($this->agentReplies('Default catalog reply', ['usage' => ['tokens_in' => 5, 'tokens_out' => 2, 'image_tokens' => 0]]));
        $this->actingAs($owner)->postJson($base.'/'.$sessionId.'/messages', ['text' => 'Hello default catalog'])
            ->assertOk()->assertJsonPath('assistant.text', 'Default catalog reply');

        Http::assertSent(function (ClientRequest $request) {
            $data = $request->data();

            return $data['provider_id'] === 'cindy'
                && $data['provider_kind'] === 'cindy'
                && $data['base_url'] === 'http://127.0.0.1:3456'
                && $data['api_key'] === null;
        });
    }

    public function test_create_and_patch_reject_bad_titles_unknown_fields_and_empty_patch(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $base = $this->base($project);
        $session = $this->rawSession($project);

        // Bad create input.
        foreach ([
            ['title' => ''],
            ['title' => '   '],
            ['title' => str_repeat('t', 121)],
            ['title' => '<b>markup</b>'],
            ['title' => "line\nbreak"],
            ['title' => 'password: synthetic-value'],
            ['title' => ['not', 'a', 'string']],
            ['title' => null],
            ['extra' => 'field'],
            ['title' => 'ok', 'unknown' => true],
        ] as $payload) {
            $this->actingAs($owner)->postJson($base, $payload)->assertStatus(422);
        }

        // Bad patch input.
        $this->actingAs($owner)->patchJson($base.'/'.$session->id, [])->assertStatus(422);
        $this->actingAs($owner)->patchJson($base.'/'.$session->id, ['title' => ''])->assertStatus(422);
        $this->actingAs($owner)->patchJson($base.'/'.$session->id, ['title' => str_repeat('t', 121)])->assertStatus(422);
        $this->actingAs($owner)->patchJson($base.'/'.$session->id, ['title' => '<script>'])->assertStatus(422);
        $this->actingAs($owner)->patchJson($base.'/'.$session->id, ['extra' => 'x'])->assertStatus(422);
        $this->actingAs($owner)->patchJson($base.'/'.$session->id, ['title' => 'ok', 'extra' => 'x'])->assertStatus(422);

        $this->assertDatabaseHas('project_sessions', ['id' => $session->id, 'title' => 'Seeded session']);
        $this->assertDatabaseCount('project_sessions', 1);
    }

    // -------------------------------------------------------- messages: happy

    public function test_message_happy_path_sends_exact_agent_payload_and_returns_messages(): void
    {
        $owner = $this->user();
        $services = [];
        for ($i = 0; $i < 45; $i++) {
            $services[] = ['id' => 'svc-'.$i, 'stack' => $i % 2 === 0 ? 'php' : 'react', 'dependsOn' => $i > 0 ? ['svc-'.($i - 1)] : []];
        }
        $brief = str_repeat('Requirement notes. ', 240); // 4560 chars
        $project = $this->project($owner, [
            'brief' => $brief,
            'stage' => 'scope_review',
            'meta' => ['revision' => 3, 'events' => [], 'blueprint' => ['spec' => ['services' => $services, 'targets' => ['web']], 'digest' => 'fixture-digest']],
        ]);
        $session = $this->rawSession($project, [
            ['role' => 'user', 'text' => 'Earlier question', 'attachments' => [], 'model' => 'gpt-demo',
                'usage' => ['tokens_in' => 5, 'tokens_out' => 0, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:00.000000Z'],
            ['role' => 'assistant', 'text' => 'Earlier answer', 'attachments' => [], 'model' => 'gpt-demo',
                'usage' => ['tokens_in' => 5, 'tokens_out' => 5, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:05.000000Z'],
        ], 'gpt-demo');

        Http::fake($this->agentReplies('Reply from the agent layer.', [
            'usage' => ['tokens_in' => 42, 'tokens_out' => 7, 'image_tokens' => 256],
            'model' => 'gpt-demo',
        ]));

        $text = 'Explain the next step';
        $attachments = [['name' => 'wireframe.png', 'kind' => 'image', 'size' => 2048]];

        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', [
            'text' => '  '.$text.'  ',
            'attachments' => $attachments,
        ]);
        $response->assertOk();
        $json = $response->json();

        $this->assertSame(['user', 'assistant', 'usage'], array_keys($json));
        $this->assertSame(self::MESSAGE_KEYS, array_keys($json['user']));
        $this->assertSame(self::MESSAGE_KEYS, array_keys($json['assistant']));
        $this->assertSame('user', $json['user']['role']);
        $this->assertSame($text, $json['user']['text']);
        $this->assertSame($attachments, $json['user']['attachments']);
        $this->assertSame('gpt-demo', $json['user']['model']);
        $this->assertSame(['tokens_in' => 6 + 16, 'tokens_out' => 0, 'image_tokens' => 256], $json['user']['usage']);
        $this->assertSame('assistant', $json['assistant']['role']);
        $this->assertSame('Reply from the agent layer.', $json['assistant']['text']);
        $this->assertSame([], $json['assistant']['attachments']);
        $this->assertSame('gpt-demo', $json['assistant']['model']);
        $this->assertSame(['tokens_in' => 42, 'tokens_out' => 7, 'image_tokens' => 256], $json['assistant']['usage']);
        $this->assertSame($json['assistant']['usage'], $json['usage']);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $json['user']['ts']);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $json['assistant']['ts']);

        // The provider key travels to the agent but never appears in the response.
        $this->assertStringNotContainsString(self::PROVIDER_KEY, $response->getContent());

        $expectedServices = [];
        foreach (array_slice($services, 0, 40) as $service) {
            $expectedServices[] = ['name' => $service['id'], 'stack' => $service['stack'], 'dependsOn' => $service['dependsOn']];
        }
        $expectedContext = [
            'name' => 'Synthetic Field App',
            'stage' => 'scope_review',
            'brief' => mb_substr($brief, 0, 4000),
            'blueprint' => ['services' => $expectedServices],
            'revision' => 3,
        ];
        $this->assertLessThan(16384, strlen(json_encode($expectedContext)));

        Http::assertSentCount(1);
        Http::assertSent(function (ClientRequest $request) use ($project, $session, $expectedContext, $text, $attachments) {
            $body = json_decode($request->body(), true, 512, JSON_THROW_ON_ERROR);
            $expected = [
                'project_id' => $project->id,
                'project_name' => 'Synthetic Field App',
                'workspace_context' => $expectedContext,
                'session_id' => $session->id,
                'model' => 'gpt-demo',
                'provider_id' => 'openai',
                'provider_kind' => 'openai',
                'base_url' => 'https://api.openai.example/v1',
                'api_key' => self::PROVIDER_KEY,
                'messages' => [
                    ['role' => 'user', 'text' => 'Earlier question', 'attachments' => []],
                    ['role' => 'assistant', 'text' => 'Earlier answer', 'attachments' => []],
                    ['role' => 'user', 'text' => $text, 'attachments' => $attachments],
                ],
            ];

            return $request->url() === self::AGENT_URL
                && $request->method() === 'POST'
                && $request->hasHeader('Authorization', 'Bearer '.self::AGENT_TOKEN)
                && $request->hasHeader('Accept', 'application/json')
                && str_contains((string) ($request->header('Content-Type')[0] ?? ''), 'application/json')
                && $body === $expected;
        });

        // Stored messages match the public shape returned.
        $detail = $this->actingAs($owner)->getJson($this->base($project).'/'.$session->id)->assertOk()->json();
        $this->assertSame(4, $detail['message_count']);
        $this->assertSame($json['user']['ts'], $detail['messages'][2]['ts']);
        $this->assertSame('Reply from the agent layer.', $detail['messages'][3]['text']);
        $this->assertSame(['tokens_in' => 42, 'tokens_out' => 7, 'image_tokens' => 256], $detail['messages'][3]['usage']);
    }

    public function test_message_without_blueprint_sends_null_blueprint_and_agent_usage_falls_back_to_demo_formula(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');

        // Abcdefgh -> 8 chars -> ceil(8/4) = 2 output tokens; no usage in the reply.
        Http::fake($this->agentReplies('Abcdefgh'));

        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', [
            'text' => 'abcd',
            'attachments' => [['name' => 'notes.txt', 'kind' => 'document', 'size' => 10]],
        ]);
        $response->assertOk();
        $this->assertSame(['tokens_in' => 1 + 16, 'tokens_out' => 2, 'image_tokens' => 0], $response->json('usage'));
        $this->assertSame(['tokens_in' => 1 + 16, 'tokens_out' => 0, 'image_tokens' => 0], $response->json('user.usage'));

        Http::assertSent(function (ClientRequest $request) {
            $context = $request->data()['workspace_context'];

            return $context['blueprint'] === null
                && $context['revision'] === 1
                && $context['brief'] === 'PRIVATE_FIXTURE_BRIEF'
                && $context['name'] === 'Synthetic Field App'
                && $context['stage'] === 'scope_review'
                && $request->data()['model'] === 'gpt-demo';
        });
    }

    public function test_message_accepts_defensive_usage_names_and_reply_model(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');

        Http::fake($this->agentReplies('Answer text', [
            'usage' => ['promptTokens' => 11, 'completionTokens' => 4],
            'model' => 'gpt-demo-preview',
        ]));

        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', ['text' => 'Hello there']);
        $response->assertOk();
        $this->assertSame(['tokens_in' => 11, 'tokens_out' => 4, 'image_tokens' => 0], $response->json('usage'));
        $this->assertSame('gpt-demo-preview', $response->json('assistant.model'));
        $this->assertSame('gpt-demo', $session->fresh()->model);
    }

    public function test_message_history_sends_last_twenty_messages_then_the_new_prompt(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $history = [];
        for ($i = 0; $i < 24; $i++) {
            $history[] = [
                'role' => $i % 2 === 0 ? 'user' : 'assistant',
                'text' => 'message-'.$i,
                'attachments' => [],
                'model' => 'gpt-demo',
                'usage' => ['tokens_in' => 2, 'tokens_out' => 2, 'image_tokens' => 0],
                'ts' => '2026-12-18T10:00:00.000000Z',
            ];
        }
        $session = $this->rawSession($project, $history, 'gpt-demo');

        Http::fake($this->agentReplies('Cap reply', ['usage' => ['tokens_in' => 3, 'tokens_out' => 2, 'image_tokens' => 0]]));
        $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', ['text' => 'newest prompt'])
            ->assertOk();

        Http::assertSent(function (ClientRequest $request) {
            $messages = $request->data()['messages'];

            return count($messages) === 21
                && $messages[0]['text'] === 'message-4'
                && $messages[19]['text'] === 'message-23'
                && $messages[20] === ['role' => 'user', 'text' => 'newest prompt', 'attachments' => []];
        });
        $this->assertSame(26, count($session->fresh()->messages));
    }

    public function test_message_model_override_uses_that_provider_and_updates_session_model(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');

        Http::fake($this->agentReplies('Small model reply'));
        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', [
            'text' => 'Use the small model',
            'model' => 'demo-small',
        ]);
        $response->assertOk();
        $this->assertSame('demo-small', $response->json('assistant.model'));
        $this->assertSame('demo-small', $session->fresh()->model);

        Http::assertSent(function (ClientRequest $request) {
            $data = $request->data();

            return $data['model'] === 'demo-small'
                && $data['provider_id'] === 'cindy'
                && $data['provider_kind'] === 'cindy'
                && $data['base_url'] === 'http://127.0.0.1:3456'
                && $data['api_key'] === null;
        });
    }

    public function test_message_accepts_boundary_values(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');

        Http::fake($this->agentReplies('Boundary reply'));
        $longText = str_repeat('a', 30000);
        $attachments = [];
        for ($i = 0; $i < 5; $i++) {
            $attachments[] = ['name' => str_repeat('n', 120), 'kind' => $i === 0 ? 'image' : 'document', 'size' => $i === 0 ? 0 : 10485760];
        }
        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', [
            'text' => $longText,
            'attachments' => $attachments,
        ]);
        $response->assertOk();
        $this->assertSame(30000, strlen($response->json('user.text')));
        $this->assertCount(5, $response->json('user.attachments'));
        $this->assertSame(['tokens_in' => 7500 + 16 * 5, 'tokens_out' => 0, 'image_tokens' => 256], $response->json('user.usage'));
    }

    // --------------------------------------------------- messages: validation

    public function test_message_rejects_invalid_text_attachments_unknown_fields_and_models_without_calling_agent(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');
        $url = $this->base($project).'/'.$session->id.'/messages';
        Http::fake();

        $valid = ['name' => 'file.pdf', 'kind' => 'document', 'size' => 10];
        $bad = [
            [],
            ['text' => ''],
            ['text' => '   '],
            ['text' => " \n\t "],
            ['text' => ['array']],
            ['text' => 12345],
            ['text' => null],
            ['text' => str_repeat('a', 30001)],
            ['text' => 'api_key: synthetic-value'],
            ['text' => 'Use password=synthetic-secret to continue'],
            ['text' => 'token: ghp_1234567890abcdef123456'],
            ['text' => 'key is sk-abcdefghijklmnopqrstuvwx'],
            ['text' => 'normal', 'extra' => 'field'],
            ['text' => 'normal', 'attachments' => 'not-an-array'],
            ['text' => 'normal', 'attachments' => ['string-item']],
        ];

        foreach ($bad as $index => $payload) {
            $response = $this->actingAs($owner)->postJson($url, $payload);
            $this->assertSame(422, $response->status(), 'payload #'.$index.' should be rejected: '.json_encode($payload));
        }

        Http::assertNothingSent();
        $this->assertSame([], $session->fresh()->messages);
        $this->assertDatabaseCount('project_sessions', 1);
    }

    public function test_message_rejects_bad_attachments_and_disabled_models_without_calling_agent(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');
        $url = $this->base($project).'/'.$session->id.'/messages';
        Http::fake();

        $valid = ['name' => 'file.pdf', 'kind' => 'document', 'size' => 10];
        $bad = [
            ['text' => 'normal', 'attachments' => array_fill(0, 6, $valid)],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'video', 'size' => 10]]],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'image', 'size' => -1]]],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'image', 'size' => 10485761]]],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'image', 'size' => '10']]],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'image', 'size' => 1.5]]],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'image', 'size' => true]]],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'image', 'size' => 10, 'extra' => 'x']]],
            ['text' => 'normal', 'attachments' => [['name' => 'file.pdf', 'kind' => 'image']]],
            ['text' => 'normal', 'attachments' => [['name' => str_repeat('n', 121), 'kind' => 'image', 'size' => 10]]],
            ['text' => 'normal', 'attachments' => [['name' => '<script>.png', 'kind' => 'image', 'size' => 10]]],
            ['text' => 'normal', 'attachments' => [['name' => '', 'kind' => 'image', 'size' => 10]]],
            ['text' => 'normal', 'attachments' => [['name' => 'password: synthetic-value', 'kind' => 'image', 'size' => 10]]],
            ['text' => 'normal', 'model' => 'gpt-off'],
            ['text' => 'normal', 'model' => 'claude-demo'],
            ['text' => 'normal', 'model' => 'unknown-model'],
            ['text' => 'normal', 'model' => null],
            ['text' => 'normal', 'model' => 123],
        ];

        foreach ($bad as $index => $payload) {
            $response = $this->actingAs($owner)->postJson($url, $payload);
            $this->assertSame(422, $response->status(), 'payload #'.$index.' should be rejected: '.json_encode($payload));
        }

        Http::assertNothingSent();
        $this->assertSame([], $session->fresh()->messages);
        $this->assertDatabaseCount('project_sessions', 1);
    }

    // -------------------------------------------------------- agent failures

    public function test_agent_http_failure_returns_503_and_persists_nothing(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');

        Http::fake([self::AGENT_URL => Http::response(['message' => 'upstream exploded'], 500)]);
        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', ['text' => 'Will not persist']);
        $this->assertUnavailable($response);

        Http::assertSentCount(1);
        $this->assertSame([], $session->fresh()->messages);
        $this->assertSame(0, $this->actingAs($owner)->getJson($this->base($project).'/'.$session->id)->json('message_count'));
        $this->assertSame('', $this->actingAs($owner)->getJson($this->base($project))->json('0.last_preview'));
    }

    public function test_agent_malformed_body_returns_503_and_persists_nothing(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');
        $url = $this->base($project).'/'.$session->id.'/messages';

        $cases = [
            Http::response('this is not json', 200, ['Content-Type' => 'application/json']),
            Http::response(['usage' => ['tokens_in' => 1]], 200),
            Http::response(['text' => ['not', 'a', 'string']], 200),
            Http::response(['text' => '   '], 200),
            Http::response('<html>gateway page</html>', 502),
        ];

        foreach ($cases as $response) {
            Http::fake([self::AGENT_URL => $response]);
            $this->assertUnavailable($this->actingAs($owner)->postJson($url, ['text' => 'Still not persisted']));
            $this->assertSame([], $session->fresh()->messages);
            Http::assertSentCount(1);
        }
    }

    public function test_agent_connection_failure_returns_503_and_persists_nothing(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [], 'gpt-demo');

        Http::fake(function () {
            throw new ConnectionException('synthetic connection failure');
        });

        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/messages', ['text' => 'No connection']);
        $this->assertUnavailable($response);
        $this->assertStringNotContainsString('synthetic connection failure', $response->getContent());
        $this->assertSame([], $session->fresh()->messages);
    }

    // -------------------------------------------------------------- regenerate

    public function test_regenerate_replaces_the_last_assistant_message_in_place(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $priorAttachment = ['name' => 'screen.png', 'kind' => 'image', 'size' => 100];
        $session = $this->rawSession($project, [
            ['role' => 'user', 'text' => 'First prompt', 'attachments' => [$priorAttachment], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 19, 'tokens_out' => 0, 'image_tokens' => 256], 'ts' => '2026-12-18T10:00:00.000000Z'],
            ['role' => 'assistant', 'text' => 'Old reply', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 19, 'tokens_out' => 3, 'image_tokens' => 256], 'ts' => '2026-12-18T10:00:05.000000Z'],
        ], 'demo-large');

        Http::fake($this->agentReplies('Fresh reply', ['usage' => ['tokens_in' => 9, 'tokens_out' => 4, 'image_tokens' => 256]]));

        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/regenerate', ['model' => 'demo-small']);
        $response->assertOk();
        $json = $response->json();
        $this->assertSame(['assistant', 'usage'], array_keys($json));
        $this->assertSame(self::MESSAGE_KEYS, array_keys($json['assistant']));
        $this->assertSame('Fresh reply', $json['assistant']['text']);
        $this->assertSame('demo-small', $json['assistant']['model']);
        $this->assertSame(['tokens_in' => 9, 'tokens_out' => 4, 'image_tokens' => 256], $json['assistant']['usage']);
        $this->assertSame($json['assistant']['usage'], $json['usage']);

        Http::assertSentCount(1);
        Http::assertSent(function (ClientRequest $request) use ($session, $priorAttachment) {
            $data = $request->data();

            return $request->url() === self::AGENT_URL
                && $request->hasHeader('Authorization', 'Bearer '.self::AGENT_TOKEN)
                && $data['model'] === 'demo-small'
                && $data['provider_id'] === 'cindy'
                && $data['provider_kind'] === 'cindy'
                && $data['base_url'] === 'http://127.0.0.1:3456'
                && $data['api_key'] === null
                && $data['session_id'] === $session->id
                && $data['messages'] === [[
                    'role' => 'user',
                    'text' => 'First prompt',
                    'attachments' => [$priorAttachment],
                ]];
        });

        $fresh = $session->fresh();
        $this->assertSame('demo-small', $fresh->model);
        $this->assertCount(2, $fresh->messages);
        $this->assertSame('user', $fresh->messages[0]['role']);
        $this->assertSame('First prompt', $fresh->messages[0]['text']);
        $this->assertSame('assistant', $fresh->messages[1]['role']);
        $this->assertSame('Fresh reply', $fresh->messages[1]['text']);
        $this->assertSame([], $fresh->messages[1]['attachments']);
        $this->assertSame('2026-12-18T10:00:00.000000Z', $fresh->messages[0]['ts']);
        $this->assertSame(2, $this->actingAs($owner)->getJson($this->base($project).'/'.$session->id)->json('message_count'));
    }

    public function test_regenerate_without_usage_uses_demo_formula_from_the_prior_prompt(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $priorAttachment = ['name' => 'screen.png', 'kind' => 'image', 'size' => 100];
        $session = $this->rawSession($project, [
            ['role' => 'user', 'text' => 'First prompt', 'attachments' => [$priorAttachment], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 19, 'tokens_out' => 0, 'image_tokens' => 256], 'ts' => '2026-12-18T10:00:00.000000Z'],
            ['role' => 'assistant', 'text' => 'Old reply', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 19, 'tokens_out' => 3, 'image_tokens' => 256], 'ts' => '2026-12-18T10:00:05.000000Z'],
        ], 'demo-large');

        Http::fake($this->agentReplies('Fresh reply'));
        $response = $this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/regenerate', []);
        $response->assertOk();
        // 'First prompt' 12 chars -> 3 + 16 per attachment; 'Fresh reply' 11 chars -> 3; one image -> 256.
        $this->assertSame(['tokens_in' => 3 + 16, 'tokens_out' => 3, 'image_tokens' => 256], $response->json('usage'));
        $this->assertSame('demo-large', $response->json('assistant.model'));
        $this->assertSame('demo-large', $session->fresh()->model);
    }

    public function test_regenerate_returns_409_when_there_is_no_assistant_message(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $empty = $this->rawSession($project, [], 'demo-large');
        $userOnly = $this->rawSession($project, [
            ['role' => 'user', 'text' => 'Only a prompt', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 4, 'tokens_out' => 0, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:00.000000Z'],
        ], 'demo-large');
        Http::fake();

        $this->actingAs($owner)->postJson($this->base($project).'/'.$empty->id.'/regenerate', [])->assertStatus(409);
        $this->actingAs($owner)->postJson($this->base($project).'/'.$userOnly->id.'/regenerate', [])->assertStatus(409);
        Http::assertNothingSent();
        $this->assertSame([], $empty->fresh()->messages);
        $this->assertCount(1, $userOnly->fresh()->messages);
    }

    public function test_regenerate_failure_returns_503_and_leaves_messages_unchanged(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $messages = [
            ['role' => 'user', 'text' => 'Keep me', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 2, 'tokens_out' => 0, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:00.000000Z'],
            ['role' => 'assistant', 'text' => 'Old reply stays', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 2, 'tokens_out' => 2, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:05.000000Z'],
        ];
        $session = $this->rawSession($project, $messages, 'demo-large');

        Http::fake([self::AGENT_URL => Http::response('down', 500)]);
        $this->assertUnavailable($this->actingAs($owner)->postJson($this->base($project).'/'.$session->id.'/regenerate', []));

        Http::assertSentCount(1);
        $fresh = $session->fresh();
        $this->assertSame($messages, $fresh->messages);
        $this->assertSame('demo-large', $fresh->model);
    }

    public function test_regenerate_validates_model_and_unknown_fields(): void
    {
        $owner = $this->user();
        $project = $this->project($owner);
        $session = $this->rawSession($project, [
            ['role' => 'user', 'text' => 'Prompt', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 2, 'tokens_out' => 0, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:00.000000Z'],
            ['role' => 'assistant', 'text' => 'Reply', 'attachments' => [], 'model' => 'demo-large',
                'usage' => ['tokens_in' => 2, 'tokens_out' => 2, 'image_tokens' => 0], 'ts' => '2026-12-18T10:00:05.000000Z'],
        ], 'demo-large');
        $url = $this->base($project).'/'.$session->id.'/regenerate';
        Http::fake();

        $this->actingAs($owner)->postJson($url, ['model' => 'gpt-off'])->assertStatus(422);
        $this->actingAs($owner)->postJson($url, ['model' => 'missing'])->assertStatus(422);
        $this->actingAs($owner)->postJson($url, ['model' => null])->assertStatus(422);
        $this->actingAs($owner)->postJson($url, ['extra' => 'field'])->assertStatus(422);
        $this->actingAs($owner)->postJson($url, ['model' => 'demo-small', 'extra' => 'field'])->assertStatus(422);
        Http::assertNothingSent();
        $this->assertSame('Reply', $session->fresh()->messages[1]['text']);
    }
}
