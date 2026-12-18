<?php

namespace Tests\Feature;

use App\AdminControl;
use App\Jobs\ReviewPlan;
use App\Models\Project;
use App\Models\User;
use App\Studio;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Synthetic review socket: never contacts the real local bridge. */
final class SyntheticAiReviewStudio extends Studio
{
    public static int $opens = 0;

    protected static function openReviewSocket()
    {
        self::$opens++;
        $stream = fopen('php://memory', 'w+');
        fwrite($stream, str_repeat(' ', 256).'{"ok":true}'."\n");
        rewind($stream);

        return $stream;
    }
}

final class AiControlTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/admin/control';
    private const MODEL = 'openai/gpt-5.6-luna';
    private const GEMINI = 'google/gemini-3.6-flash';
    private const DEEPSEEK = 'deepseek/deepseek-v4-flash';

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        SyntheticAiReviewStudio::$opens = 0;
    }

    private function administrator(): User
    {
        $admin = User::factory()->create(['admin' => true, 'enabled' => true])->refresh();
        $this->actingAs($admin);

        return $admin;
    }

    private function setting(string $name): mixed
    {
        $raw = DB::table('settings')->where('name', $name)->value('value');

        return $raw === null ? null : json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
    }

    private function model(string $id, array $overrides = []): array
    {
        return array_replace([
            'id' => $id, 'label' => ucfirst($id), 'vision' => false,
            'context_window' => 128000, 'max_output' => 16000, 'temperature' => null, 'enabled' => true,
        ], $overrides);
    }

    private function provider(array $cindyOverrides = []): array
    {
        return array_replace([
            'id' => 'cindy', 'label' => 'Cindy', 'kind' => 'cindy',
            'base_url' => 'http://127.0.0.1:3456', 'enabled' => true,
            'models' => [
                $this->model(self::MODEL, ['label' => 'GPT-5.6 Luna']),
                $this->model(self::GEMINI, ['label' => 'Gemini 3.6 Flash', 'vision' => true, 'context_window' => 1000000]),
                $this->model(self::DEEPSEEK, ['label' => 'DeepSeek V4 Flash']),
            ],
        ], $cindyOverrides);
    }

    private function expectedDefaults(): array
    {
        return [
            'default_provider' => 'cindy',
            'default_model' => self::MODEL,
            'providers' => [[
                'id' => 'cindy', 'label' => 'Cindy', 'kind' => 'cindy',
                'base_url' => 'http://127.0.0.1:3456', 'enabled' => true,
                'models' => [
                    ['id' => self::MODEL, 'label' => 'GPT-5.6 Luna', 'vision' => false, 'context_window' => 128000, 'max_output' => 16000, 'temperature' => null, 'enabled' => true],
                    ['id' => self::GEMINI, 'label' => 'Gemini 3.6 Flash', 'vision' => true, 'context_window' => 1000000, 'max_output' => 16000, 'temperature' => null, 'enabled' => true],
                    ['id' => self::DEEPSEEK, 'label' => 'DeepSeek V4 Flash', 'vision' => false, 'context_window' => 128000, 'max_output' => 16000, 'temperature' => null, 'enabled' => true],
                ],
                'configured' => false,
            ]],
        ];
    }

    private function patchAi(array $ai, int $revision, array $extra = []): \Illuminate\Testing\TestResponse
    {
        return $this->patchJson(self::URL, ['revision' => $revision, 'ai' => $ai] + $extra);
    }

    public function test_control_view_serves_the_ai_defaults_right_after_cindy_and_site_omits_them(): void
    {
        $this->administrator();
        $view = $this->getJson(self::URL)->assertOk()
            ->assertJsonPath('ai', $this->expectedDefaults());
        $this->assertSame(
            ['revision', 'site', 'copy', 'grants', 'limits', 'deployment', 'cindy', 'ai', 'integrations', 'audit'],
            array_keys($view->json())
        );
        $this->assertDatabaseCount('settings', 0);

        $this->getJson('/api/site')->assertOk()
            ->assertJsonMissingPath('ai')->assertJsonMissingPath('providers');

        // Signed-in members receive the view-shaped catalog without secrets.
        $member = User::factory()->create(['enabled' => true, 'admin' => false])->refresh();
        $this->actingAs($member);
        $session = $this->getJson('/api/session')->assertOk();
        $session->assertJsonPath('settings.ai', $this->expectedDefaults());
        $session->assertJsonPath('settings.providers', ['cindy' => [self::MODEL, self::GEMINI, self::DEEPSEEK]]);
        $session->assertJsonPath('settings.verified_model', null);
        $session->assertJsonPath('settings.allow_ai', false);
        $session->assertJsonPath('settings.cindy_enabled', true);
        $session->assertJsonPath('settings.intake', true);
        $session->assertJsonPath('settings.max_mb', 16);
        $this->assertSame($this->expectedDefaults(), Studio::settings()['ai']);
        $this->assertSame(['cindy' => [self::MODEL, self::GEMINI, self::DEEPSEEK]], Studio::settings()['providers']);
    }

    public function test_non_admins_cannot_read_or_patch_ai_controls(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
        $this->patchJson(self::URL, ['revision' => 0, 'ai' => ['default_provider' => null]])->assertUnauthorized();
        $this->actingAs(User::factory()->create(['admin' => false, 'enabled' => true])->refresh());
        $this->getJson(self::URL)->assertForbidden();
        $this->patchJson(self::URL, ['revision' => 0, 'ai' => ['default_provider' => null]])->assertForbidden();
        $this->actingAs(User::factory()->create(['admin' => true, 'enabled' => false])->refresh());
        $this->getJson(self::URL)->assertForbidden();
        $this->patchJson(self::URL, ['revision' => 0, 'ai' => ['default_provider' => null]])->assertForbidden();
        $this->assertDatabaseCount('settings', 0);
    }

    public function test_read_sanitizer_drops_tampered_ai_entries_and_never_returns_keys(): void
    {
        $tampered = [
            'default_provider' => 'cindy',
            'default_model' => self::MODEL,
            'providers' => [
                ['id' => 'bad id!', 'label' => 'Bad', 'kind' => 'cindy', 'base_url' => 'http://127.0.0.1:1', 'enabled' => true, 'models' => []],
                ['id' => 'bad-kind', 'label' => 'Bad kind', 'kind' => 'other', 'base_url' => 'https://example.invalid', 'enabled' => true, 'models' => []],
                ['id' => 'bad-url', 'label' => 'Bad URL', 'kind' => 'cindy', 'base_url' => 'http://example.invalid', 'enabled' => true, 'models' => []],
                ['id' => 'cindy', 'label' => 'Cindy', 'kind' => 'cindy', 'base_url' => 'http://127.0.0.1:3456', 'enabled' => 'yes',
                    'api_key' => 'synthetic-tampered-key', 'configured' => true,
                    'models' => [
                        ['id' => self::MODEL, 'label' => 'GPT-5.6 Luna', 'vision' => false, 'context_window' => 128000, 'max_output' => 16000, 'temperature' => 0.7, 'enabled' => true],
                        ['id' => self::MODEL, 'label' => 'Duplicate id', 'vision' => false, 'context_window' => 1, 'max_output' => 1, 'temperature' => null, 'enabled' => true],
                        ['id' => 'bad-context', 'label' => 'Too big', 'vision' => false, 'context_window' => 2000001, 'max_output' => 16000, 'temperature' => null, 'enabled' => true],
                        ['id' => 'bad-temp', 'label' => 'Hot', 'vision' => false, 'context_window' => 1, 'max_output' => 1, 'temperature' => 2.5, 'enabled' => true],
                        ['id' => 'bad-vision', 'label' => 'Loose', 'vision' => 'true', 'context_window' => 1, 'max_output' => 1, 'temperature' => null, 'enabled' => true],
                        ['id' => 'bad-key', 'label' => 'Extra', 'vision' => false, 'context_window' => 1, 'max_output' => 1, 'temperature' => null, 'enabled' => true, 'api_key' => 'synthetic-nested-key'],
                    ]],
                ['id' => 'cindy', 'label' => 'Duplicate provider', 'kind' => 'cindy', 'base_url' => 'http://127.0.0.1:3456', 'enabled' => true, 'models' => []],
            ],
        ];
        DB::table('settings')->insert(['name' => AdminControl::AI, 'value' => json_encode($tampered)]);
        $this->administrator();
        $ai = $this->getJson(self::URL)->assertOk()->assertDontSee('synthetic-tampered-key')->json('ai');
        $this->assertSame('cindy', $ai['default_provider']);
        $this->assertSame(self::MODEL, $ai['default_model']);
        $this->assertCount(1, $ai['providers']);
        $this->assertSame('cindy', $ai['providers'][0]['id']);
        $this->assertFalse($ai['providers'][0]['enabled']);
        $this->assertFalse($ai['providers'][0]['configured']);
        $this->assertSame([[self::MODEL, 0.7], ['bad-key', null]], array_map(fn ($m) => [$m['id'], $m['temperature']], $ai['providers'][0]['models']));
        $this->assertSame(
            ['id', 'label', 'vision', 'context_window', 'max_output', 'temperature', 'enabled'],
            array_keys($ai['providers'][0]['models'][1])
        );
        $this->assertStringNotContainsString('synthetic-nested-key', json_encode($ai));

        // A row with no valid provider degrades to the defaults; invalid JSON too.
        foreach (['{"default_provider":"ghost","providers":[{"id":"!"}]}', '{broken json'] as $raw) {
            DB::table('settings')->where('name', AdminControl::AI)->update(['value' => $raw]);
            $this->getJson(self::URL)->assertOk()->assertJsonPath('ai', $this->expectedDefaults());
            $this->assertSame(['cindy' => [self::MODEL, self::GEMINI, self::DEEPSEEK]], Studio::settings()['providers']);
        }
    }

    public function test_patch_round_trip_adds_edits_and_removes_providers_models_and_defaults(): void
    {
        $actor = $this->administrator();
        $openai = [
            'id' => 'openai', 'label' => 'OpenAI', 'kind' => 'openai',
            'base_url' => 'https://api.openai.example/v1', 'enabled' => true,
            'models' => [
                $this->model('gpt-x', ['label' => 'GPT X', 'context_window' => 200000, 'temperature' => 0.7]),
                $this->model('gpt-off', ['label' => 'GPT Off', 'enabled' => false]),
            ],
        ];
        $cindy = $this->provider(['label' => 'Cindy Local', 'models' => [
            $this->model(self::MODEL, ['label' => 'GPT-5.6 Luna', 'temperature' => 0.5]),
            $this->model(self::GEMINI, ['label' => 'Gemini 3.6 Flash', 'vision' => true, 'context_window' => 1000000]),
        ]]);
        $saved = $this->patchAi([
            'default_provider' => 'cindy', 'default_model' => self::MODEL,
            'providers' => [$cindy, $openai],
        ], 0)->assertOk()
            ->assertJsonPath('revision', 1)
            ->assertJsonPath('ai.default_provider', 'cindy')
            ->assertJsonPath('ai.default_model', self::MODEL)
            ->assertJsonPath('ai.providers.0.label', 'Cindy Local')
            ->assertJsonPath('ai.providers.0.models.0.temperature', 0.5)
            ->assertJsonPath('ai.providers.1.base_url', 'https://api.openai.example/v1')
            ->assertJsonPath('ai.providers.1.models.1.enabled', false)
            ->assertJsonPath('ai.providers.1.configured', false)
            ->assertJsonMissingPath('ai.providers.1.api_key')
            ->assertJsonPath('audit.0.actor', 'Administrator #'.$actor->id)
            ->assertJsonPath('audit.0.action', 'AI providers and models updated');
        $this->assertSame([self::MODEL, self::GEMINI], $saved->json('ai.providers.0.models.*.id'));
        $this->assertSame(
            ['id', 'label', 'kind', 'base_url', 'enabled', 'models', 'configured'],
            array_keys($saved->json('ai.providers.0'))
        );
        $this->assertSame(
            ['id', 'label', 'vision', 'context_window', 'max_output', 'temperature', 'enabled'],
            array_keys($saved->json('ai.providers.0.models.0'))
        );
        $this->assertSame(
            ['cindy' => [self::MODEL, self::GEMINI], 'openai' => ['gpt-x']],
            Studio::settings()['providers']
        );

        // Add a provider and change defaults in the same wholesale edit.
        $anthropic = [
            'id' => 'anthropic', 'label' => 'Anthropic', 'kind' => 'anthropic',
            'base_url' => 'https://api.anthropic.example', 'enabled' => true,
            'models' => [$this->model('claude-x', ['label' => 'Claude X'])],
        ];
        $this->patchAi([
            'default_provider' => 'openai', 'default_model' => 'gpt-x',
            'providers' => [$cindy, $openai, $anthropic],
        ], 1)->assertOk()
            ->assertJsonPath('revision', 2)
            ->assertJsonPath('ai.default_provider', 'openai')
            ->assertJsonPath('ai.default_model', 'gpt-x')
            ->assertJsonCount(3, 'ai.providers');

        // Partial default-only edit preserves providers.
        $this->patchAi(['default_provider' => 'cindy', 'default_model' => self::GEMINI], 2)->assertOk()
            ->assertJsonPath('revision', 3)
            ->assertJsonPath('ai.default_provider', 'cindy')
            ->assertJsonPath('ai.default_model', self::GEMINI)
            ->assertJsonCount(3, 'ai.providers')
            ->assertJsonPath('ai.providers.2.id', 'anthropic');

        // Remove a provider, disable a model and clear defaults in one edit.
        $cindy['models'][1]['enabled'] = false;
        $this->patchAi([
            'default_provider' => null, 'default_model' => null,
            'providers' => [$cindy, $openai],
        ], 3)->assertOk()
            ->assertJsonPath('revision', 4)
            ->assertJsonPath('ai.default_provider', null)
            ->assertJsonPath('ai.default_model', null)
            ->assertJsonCount(2, 'ai.providers')
            ->assertJsonPath('ai.providers.0.models.1.enabled', false);
        $view = $this->getJson(self::URL)->assertOk();
        $this->assertSame(['cindy', 'openai'], array_column($view->json('ai.providers'), 'id'));
        $this->assertSame(['cindy', 'openai'], array_keys(Studio::settings()['providers']));
        $this->assertSame([self::MODEL], Studio::settings()['providers']['cindy']);
        $this->assertStringContainsString('AI providers and models updated', $view->json('audit.0.action'));
        Http::assertNothingSent();
    }

    public function test_ai_keys_are_encrypted_write_only_rotated_cleared_and_removed_with_their_provider(): void
    {
        $this->administrator();
        $one = 'synthetic-ai-key-one';
        $two = ' synthetic-ai-key-two ';
        $cindy = $this->provider(['api_key' => $one]);
        $openai = [
            'id' => 'openai', 'label' => 'OpenAI', 'kind' => 'openai', 'base_url' => 'https://api.openai.example/v1',
            'enabled' => true, 'models' => [$this->model('gpt-x')], 'api_key' => 'synthetic-ai-key-openai',
        ];
        $this->patchAi(['providers' => [$cindy, $openai]], 0)->assertOk()
            ->assertJsonPath('ai.providers.0.configured', true)
            ->assertJsonPath('ai.providers.1.configured', true)
            ->assertJsonMissingPath('ai.providers.0.api_key')
            ->assertDontSee($one)->assertDontSee('synthetic-ai-key-openai');
        $sealed = $this->setting('control.ai.key.cindy');
        $this->assertSame($one, Crypt::decryptString($sealed));
        $this->assertSame('synthetic-ai-key-openai', Crypt::decryptString($this->setting('control.ai.key.openai')));

        // Policy-only edit keeps the stored keys and does not need api_key resent.
        $cindy2 = $this->provider(['enabled' => false]);
        $openai2 = $openai;
        unset($openai2['api_key']);
        $this->patchAi(['providers' => [$cindy2, $openai2]], 1)->assertOk()
            ->assertJsonPath('ai.providers.0.configured', true)
            ->assertJsonPath('ai.providers.0.enabled', false);
        $this->assertSame($sealed, $this->setting('control.ai.key.cindy'));

        // Rotation preserves raw whitespace and never echoes the value.
        $cindy3 = $this->provider(['api_key' => $two]);
        $this->patchAi(['providers' => [$cindy3, $openai2]], 2)->assertOk()
            ->assertJsonPath('ai.providers.0.configured', true)
            ->assertDontSee($two)->assertDontSee($one);
        $this->assertSame($two, Crypt::decryptString($this->setting('control.ai.key.cindy')));

        // Clearing removes both the configured flag and the sealed row.
        $cindy4 = $this->provider(['clear_key' => true]);
        $this->patchAi(['providers' => [$cindy4, $openai2]], 3)->assertOk()
            ->assertJsonPath('ai.providers.0.configured', false);
        $this->assertNull($this->setting('control.ai.key.cindy'));
        $this->assertNotNull($this->setting('control.ai.key.openai'));

        // Removing a provider deletes its key; re-adding it starts unconfigured.
        $this->patchAi(['providers' => [$this->provider()]], 4)->assertOk()
            ->assertJsonCount(1, 'ai.providers')
            ->assertJsonPath('ai.providers.0.configured', false);
        $this->assertNull($this->setting('control.ai.key.openai'));
        $this->assertDatabaseMissing('settings', ['name' => 'control.ai.key.openai']);
        $this->patchAi(['providers' => [$this->provider(), $openai2]], 5)->assertOk()
            ->assertJsonPath('ai.providers.1.configured', false);

        // Keys never leave the admin control, session, admin or audit views.
        $this->patchAi(['providers' => [$this->provider(['api_key' => 'synthetic-ai-final-key']), $openai2]], 6)->assertOk();
        foreach ([self::URL, '/api/session', '/api/admin', '/api/admin/control/audit', '/api/admin/control/audit?format=csv'] as $path) {
            $this->getJson($path)->assertOk()->assertDontSee('synthetic-ai-final-key')->assertDontSee($one);
        }
        $values = DB::table('settings')->pluck('value')->implode(' ');
        foreach ([$one, $two, 'synthetic-ai-key-openai', 'synthetic-ai-final-key'] as $secret) {
            $this->assertStringNotContainsString($secret, $values);
        }
        // Both replacement and clearing in one payload are refused.
        $this->patchAi(['providers' => [$this->provider(['api_key' => 'x-key', 'clear_key' => true])]], 7)
            ->assertUnprocessable()->assertDontSee('x-key');
        Http::assertNothingSent();
    }

    public function test_invalid_ai_payloads_are_422_without_echo_or_writes(): void
    {
        $this->administrator();
        $base = $this->provider();
        $withProvider = fn (array $overrides = []) => ['ai' => ['providers' => [$this->provider($overrides)]]];
        $withModel = fn (array $model) => ['ai' => ['providers' => [$this->provider(['models' => [$this->model('x', $model)]])]]];
        $bad = [
            ['ai' => []], ['ai' => ['bogus' => true]], ['ai' => ['providers' => []]],
            ['ai' => ['providers' => 'cindy']], ['ai' => ['providers' => ['key' => $base]]],
            ['ai' => ['default_provider' => 'ghost']], ['ai' => ['default_provider' => 'bad id']],
            ['ai' => ['default_provider' => 5]], ['ai' => ['default_provider' => null, 'default_model' => self::MODEL]],
            ['ai' => ['default_model' => 'missing-model']], ['ai' => ['default_model' => 'gpt-off']],
            ['ai' => ['default_provider' => 'cindy', 'providers' => [$this->provider(['models' => [
                $this->model(self::MODEL, ['enabled' => false]), $this->model('gpt-off', ['enabled' => false]),
            ]])]]],
            // Provider field validation.
            $withProvider(['id' => '']),
            $withProvider(['id' => '-leading']),
            $withProvider(['id' => 'has space']),
            $withProvider(['id' => str_repeat('a', 61)]),
            ['ai' => ['providers' => [$this->provider(), $this->provider()]]],
            $withProvider(['label' => str_repeat('a', 81)]),
            $withProvider(['label' => '<b>x</b>']),
            $withProvider(['label' => 'password=synthetic-secret']),
            $withProvider(['kind' => 'other']),
            $withProvider(['kind' => 'openai', 'base_url' => 'ftp://example.invalid']),
            $withProvider(['base_url' => 'not-a-url']),
            $withProvider(['base_url' => 'https://user:pass@example.invalid']),
            $withProvider(['base_url' => 'http://example.invalid']),
            $withProvider(['base_url' => 'https://127.0.0.1:3456']),
            $withProvider(['base_url' => 'http://127.0.0.1:3456/?api_key=synthetic-secret']),
            $withProvider(['base_url' => 'http://127.0.0.1:3456/'.str_repeat('a', 300)]),
            $withProvider(['enabled' => 'true']),
            $withProvider(['models' => 'none']),
            $withProvider(['configured' => true]),
            $withProvider(['url' => 'https://example.invalid']),
            $withProvider(['api_key' => '   ']),
            $withProvider(['api_key' => str_repeat('k', 12001)]),
            $withProvider(['clear_key' => false]),
            // Model field validation.
            $withModel(['id' => '']),
            $withModel(['id' => str_repeat('m', 121)]),
            ['ai' => ['providers' => [$this->provider(['models' => [$this->model(self::MODEL), $this->model(self::MODEL)]])]]],
            $withModel(['label' => str_repeat('a', 121)]),
            $withModel(['label' => '<i>x</i>']),
            $withModel(['vision' => 'true']),
            $withModel(['context_window' => -1]),
            $withModel(['context_window' => 2000001]),
            $withModel(['context_window' => 1.5]),
            $withModel(['context_window' => '128000']),
            $withModel(['max_output' => -1]),
            $withModel(['max_output' => 500001]),
            $withModel(['max_output' => '16000']),
            $withModel(['temperature' => -0.1]),
            $withModel(['temperature' => 2.1]),
            $withModel(['temperature' => 'warm']),
            $withModel(['temperature' => true]),
            $withModel(['enabled' => 'true']),
            $withModel(['secret' => 'synthetic-secret']),
        ];
        $incomplete = $this->model('x');
        unset($incomplete['vision']);
        $bad[] = ['ai' => ['providers' => [$this->provider(['models' => [$incomplete]])]]];
        $bad[] = ['ai' => ['providers' => [$this->provider(['models' => [['id' => 'x']]])]]];
        foreach ($bad as $payload) {
            $this->patchJson(self::URL, ['revision' => 0] + $payload)->assertUnprocessable()
                ->assertDontSee('synthetic-secret');
        }
        // Oversized provider and model lists are rejected before storage.
        $many = array_map(fn ($i) => $this->provider(['id' => 'p'.$i, 'label' => 'P'.$i]), range(1, 21));
        $this->patchJson(self::URL, ['revision' => 0, 'ai' => ['providers' => $many]])->assertUnprocessable();
        $models = array_map(fn ($i) => $this->model('m'.$i), range(1, 81));
        $this->patchJson(self::URL, ['revision' => 0, 'ai' => ['providers' => [$this->provider(['models' => $models])]]])->assertUnprocessable();
        $this->assertDatabaseCount('settings', 0);
    }

    public function test_stale_ai_patch_is_409_and_writes_nothing(): void
    {
        $this->administrator();
        $this->patchAi(['providers' => [$this->provider(['api_key' => 'synthetic-current-key'])]], 0)->assertOk()
            ->assertJsonPath('revision', 1);
        $before = $this->getJson(self::URL)->assertOk()->json();
        $this->patchAi([
            'default_provider' => null, 'default_model' => null,
            'providers' => [[
                'id' => 'other', 'label' => 'Other', 'kind' => 'openai', 'base_url' => 'https://other.example/v1',
                'enabled' => true, 'models' => [$this->model('other-model')], 'api_key' => 'synthetic-stale-key',
            ]],
        ], 0)->assertConflict()->assertDontSee('synthetic-stale-key');
        $this->assertSame($before, $this->getJson(self::URL)->assertOk()->json());
        $this->assertSame(1, $this->setting('control.revision'));
        $this->assertNull($this->setting('control.ai.key.other'));
        $this->assertSame('synthetic-current-key', Crypt::decryptString($this->setting('control.ai.key.cindy')));
    }

    public function test_studio_settings_derivation_for_providers_ai_verified_and_allow_ai(): void
    {
        // Defaults without any stored row: unverified and paused.
        $settings = Studio::settings();
        $this->assertSame(['cindy' => [self::MODEL, self::GEMINI, self::DEEPSEEK]], $settings['providers']);
        $this->assertSame($this->expectedDefaults(), $settings['ai']);
        $this->assertNull($settings['verified_model']);
        $this->assertTrue($settings['cindy_enabled']);
        $this->assertFalse($settings['allow_ai']);
        $this->assertNull(SyntheticAiReviewStudio::review(['model' => self::MODEL, 'roles' => []]));
        $this->assertSame(0, SyntheticAiReviewStudio::$opens);

        // Operator-verified legacy row enables the default cindy route.
        DB::table('settings')->insert(['name' => 'verified_model', 'value' => json_encode(self::MODEL)]);
        $settings = Studio::settings();
        $this->assertSame(self::MODEL, $settings['verified_model']);
        $this->assertTrue($settings['allow_ai']);
        $this->assertSame(['ok' => true], SyntheticAiReviewStudio::review(['model' => self::MODEL, 'roles' => []]));
        $this->assertSame(1, SyntheticAiReviewStudio::$opens);
        $this->assertNull(SyntheticAiReviewStudio::review(['model' => 'unknown-model', 'roles' => []]));
        $this->assertSame(1, SyntheticAiReviewStudio::$opens);
        DB::table('settings')->where('name', 'verified_model')->delete();

        // Admin default model (stored control.ai row) becomes the verified cindy route.
        $this->administrator();
        $this->patchAi(['default_provider' => 'cindy', 'default_model' => self::GEMINI], 0)->assertOk();
        $settings = Studio::settings();
        $this->assertSame(self::GEMINI, $settings['verified_model']);
        $this->assertTrue($settings['allow_ai']);
        $this->assertSame(['ok' => true], SyntheticAiReviewStudio::review(['model' => self::GEMINI, 'roles' => []]));
        $this->assertNull(SyntheticAiReviewStudio::review(['model' => self::MODEL, 'roles' => []]));

        // Disabling the model and nulling the admin default falls back to the legacy row.
        DB::table('settings')->insert(['name' => 'verified_model', 'value' => json_encode(self::MODEL)]);
        $cindy = $this->provider();
        $cindy['models'][1]['enabled'] = false;
        $this->patchAi(['default_provider' => 'cindy', 'default_model' => null, 'providers' => [$cindy]], 1)->assertOk();
        $settings = Studio::settings();
        $this->assertSame([self::MODEL, self::DEEPSEEK], $settings['providers']['cindy']);
        $this->assertSame(self::MODEL, $settings['verified_model']);
        $this->assertTrue($settings['allow_ai']);

        // Without a usable legacy row, adding a non-cindy provider cannot verify a route.
        DB::table('settings')->where('name', 'verified_model')->delete();
        $openai = [
            'id' => 'openai', 'label' => 'OpenAI', 'kind' => 'openai', 'base_url' => 'https://api.openai.example/v1',
            'enabled' => true, 'models' => [$this->model('gpt-x')],
        ];
        $this->patchAi(['default_provider' => 'openai', 'default_model' => 'gpt-x', 'providers' => [$cindy, $openai]], 2)->assertOk();
        $settings = Studio::settings();
        $this->assertSame(['cindy' => [self::MODEL, self::DEEPSEEK], 'openai' => ['gpt-x']], $settings['providers']);
        $this->assertSame('openai', $settings['ai']['default_provider']);
        $this->assertNull($settings['verified_model']);
        $this->assertFalse($settings['allow_ai']);
        $this->assertNull(SyntheticAiReviewStudio::review(['model' => 'gpt-x', 'roles' => []]));

        // Disabling the cindy provider removes its models and pauses even a set verified model.
        DB::table('settings')->insert(['name' => 'verified_model', 'value' => json_encode(self::MODEL)]);
        $cindyDisabled = $this->provider(['enabled' => false]);
        $this->patchAi(['default_provider' => 'openai', 'default_model' => 'gpt-x', 'providers' => [$cindyDisabled, $openai]], 3)->assertOk();
        $settings = Studio::settings();
        $this->assertSame(['openai' => ['gpt-x']], $settings['providers']);
        $this->assertNull($settings['verified_model']);
        $this->assertFalse($settings['allow_ai']);

        // Pausing Cindy reviews blocks the gate regardless of the verified model.
        $this->patchAi(['default_provider' => 'cindy', 'default_model' => self::MODEL, 'providers' => [$this->provider(), $openai]], 4)->assertOk();
        $this->assertTrue(Studio::settings()['allow_ai']);
        $this->patchJson(self::URL, ['revision' => 5, 'cindy' => ['enabled' => false]])->assertOk()
            ->assertJsonPath('cindy.reviewReady', false)
            ->assertJsonPath('cindy.verifiedModel', self::MODEL);
        $settings = Studio::settings();
        $this->assertSame(self::MODEL, $settings['verified_model']);
        $this->assertFalse($settings['cindy_enabled']);
        $this->assertFalse($settings['allow_ai']);
        $this->assertNull(SyntheticAiReviewStudio::review(['model' => self::MODEL, 'roles' => []]));
    }

    public function test_profile_accepts_ai_catalog_models_and_rejects_unknown_or_disabled_ones(): void
    {
        $this->administrator();
        $cindy = $this->provider(['models' => [
            $this->model(self::MODEL, ['label' => 'GPT-5.6 Luna']),
            $this->model('custom/model-beta', ['label' => 'Model Beta']),
            $this->model('custom/model-off', ['label' => 'Model Off', 'enabled' => false]),
        ]]);
        $proxy = [
            'id' => 'proxy', 'label' => 'Proxy', 'kind' => 'openai', 'base_url' => 'https://proxy.example/v1',
            'enabled' => true, 'models' => [$this->model('proxy-1', ['label' => 'Proxy One'])],
        ];
        $disabled = [
            'id' => 'paused', 'label' => 'Paused', 'kind' => 'openai', 'base_url' => 'https://paused.example/v1',
            'enabled' => false, 'models' => [$this->model('paused-1')],
        ];
        $this->patchAi(['default_provider' => 'cindy', 'default_model' => self::MODEL, 'providers' => [$cindy, $proxy, $disabled]], 0)->assertOk();

        $member = User::factory()->create(['enabled' => true, 'admin' => false])->refresh();
        $this->actingAs($member)->patchJson('/api/profile', [
            'name' => 'Dana Member', 'title' => 'Planner', 'provider' => 'cindy', 'model' => 'custom/model-beta',
        ])->assertOk()->assertJsonPath('user.provider', 'cindy')->assertJsonPath('user.model', 'custom/model-beta')
            ->assertJsonPath('settings.providers', [
                'cindy' => [self::MODEL, 'custom/model-beta'], 'proxy' => ['proxy-1'],
            ]);
        $this->actingAs($member)->patchJson('/api/profile', [
            'name' => 'Dana Member', 'provider' => 'proxy', 'model' => 'proxy-1',
        ])->assertOk()->assertJsonPath('user.model', 'proxy-1');

        foreach ([
            ['provider' => 'cindy', 'model' => 'missing-model'],
            ['provider' => 'cindy', 'model' => 'custom/model-off'],
            ['provider' => 'cindy', 'model' => 'proxy-1'],
            ['provider' => 'proxy', 'model' => 'custom/model-beta'],
            ['provider' => 'proxy', 'model' => 'paused-1'],
            ['provider' => 'paused', 'model' => 'paused-1'],
            ['provider' => 'unknown', 'model' => self::MODEL],
        ] as $attempt) {
            $this->actingAs($member)->patchJson('/api/profile', ['name' => 'Dana Member'] + $attempt)
                ->assertUnprocessable()->assertJsonPath('message', 'Select an available model.');
        }
        $this->assertSame('proxy-1', $member->fresh()->model);
    }

    public function test_review_gate_accepts_enabled_cindy_kind_providers_and_blocks_others(): void
    {
        // The review route has its own throttle; this test exercises the provider gate.
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        Storage::fake('local');
        Queue::fake();
        $admin = $this->administrator();
        // Legacy operator-verified row: the default cindy provider has this model enabled.
        DB::table('settings')->insert(['name' => 'verified_model', 'value' => json_encode(self::MODEL)]);
        $openai = [
            'id' => 'openai', 'label' => 'OpenAI', 'kind' => 'openai', 'base_url' => 'https://api.openai.example/v1',
            'enabled' => true, 'models' => [$this->model('gpt-x')],
        ];
        $this->patchAi(['default_provider' => 'cindy', 'default_model' => self::MODEL,
            'providers' => [$this->provider(), $openai]], 0)->assertOk();

        $owner = User::factory()->create(['enabled' => true, 'admin' => false])->refresh();
        $make = function (string $provider, string $model, int $revision = 1, string $stage = 'scope_review') use ($owner): Project {
            return Project::create([
                'user_id' => $owner->id, 'name' => 'Gate '.$provider, 'brief' => 'Synthetic scope',
                'stage' => $stage, 'provider' => $provider, 'model' => $model,
                'meta' => ['revision' => $revision, 'tasks' => [], 'events' => [], 'feedback' => [],
                    'requires_review' => false, 'video' => null],
            ]);
        };

        // Approval queues a review for an enabled cindy-kind provider id.
        $good = $make('cindy', self::MODEL);
        $this->actingAs($owner)->postJson('/api/projects/'.$good->id.'/decision', ['choice' => 'approve', 'revision' => 1])
            ->assertOk();
        $this->assertSame('awaiting_harness', $good->fresh()->stage);
        $this->assertSame('queued', $good->fresh()->meta['review_status']);
        Queue::assertPushed(ReviewPlan::class, 1);

        // The explicit review route accepts the same cindy-kind provider.
        $ready = $make('cindy', self::MODEL, 2, 'awaiting_harness');
        $this->actingAs($owner)->postJson('/api/projects/'.$ready->id.'/review', ['revision' => 2])
            ->assertStatus(202);
        $this->assertSame('queued', $ready->fresh()->meta['review_status']);

        // Non-cindy kinds, unknown ids and the legacy capitalised id are refused.
        foreach ([['openai', 'gpt-x'], ['Cindy', self::MODEL], ['ghost', self::MODEL]] as [$provider, $model]) {
            $project = $make($provider, $model);
            $this->actingAs($owner)->postJson('/api/projects/'.$project->id.'/decision', ['choice' => 'approve', 'revision' => 1])
                ->assertOk();
            $this->assertSame('awaiting_harness', $project->fresh()->stage);
            $this->assertNotSame('queued', $project->fresh()->meta['review_status'] ?? null, $provider.' must not queue a review');
            $this->actingAs($owner)->postJson('/api/projects/'.$project->id.'/review', ['revision' => 2])
                ->assertConflict();
            // A queued packet for a non-cindy provider is still blocked by the job gate.
            $queued = $project->fresh();
            $queued->meta = [...$queued->meta, 'review_status' => 'queued'];
            $queued->save();
            (new ReviewPlan($project->id, 2))->handle();
            $this->assertSame('blocked', $project->fresh()->meta['review_status']);
        }
        Queue::assertPushed(ReviewPlan::class, 2);

        // A second cindy-kind provider works when the admin makes its model the verified default.
        $alt = [
            'id' => 'cindy-alt', 'label' => 'Cindy Alt', 'kind' => 'cindy', 'base_url' => 'http://localhost:3555',
            'enabled' => true, 'models' => [$this->model('alt-model', ['label' => 'Alt Model'])],
        ];
        $this->actingAs($admin);
        $this->patchAi(['default_provider' => 'cindy-alt', 'default_model' => 'alt-model',
            'providers' => [$this->provider(), $alt, $openai]], 1)->assertOk();
        $this->assertSame(['cindy', 'cindy-alt'], Studio::cindyProviderIds(Studio::settings()));
        $altProject = $make('cindy-alt', 'alt-model');
        $this->actingAs($owner)->postJson('/api/projects/'.$altProject->id.'/decision', ['choice' => 'resume', 'revision' => 1])
            ->assertConflict();
        $this->actingAs($owner)->postJson('/api/projects/'.$altProject->id.'/decision', ['choice' => 'approve', 'revision' => 1])
            ->assertOk();
        $this->assertSame('queued', $altProject->fresh()->meta['review_status']);

        // Disabling the cindy-kind provider blocks both approval and the review route.
        $this->actingAs($admin);
        $paused = $this->provider(['enabled' => false]);
        $this->patchAi(['default_provider' => 'cindy', 'default_model' => self::MODEL,
            'providers' => [$paused, $alt, $openai]], 2)->assertOk();
        $this->assertSame(['cindy-alt'], Studio::cindyProviderIds(Studio::settings()));
        $blocked = $make('cindy', self::MODEL);
        $this->actingAs($owner);
        $this->actingAs($owner)->postJson('/api/projects/'.$blocked->id.'/decision', ['choice' => 'approve', 'revision' => 1])
            ->assertOk();
        $this->assertNotSame('queued', $blocked->fresh()->meta['review_status'] ?? null);
        $this->actingAs($owner)->postJson('/api/projects/'.$blocked->id.'/review', ['revision' => 2])
            ->assertConflict();
    }

    public function test_admin_settings_legacy_provider_map_preserves_ai_catalog_and_audit_export_omits_secrets(): void
    {
        $this->administrator();
        $this->patchAi(['providers' => [$this->provider(['api_key' => 'synthetic-audit-key'])]], 0)->assertOk();
        $before = $this->setting(AdminControl::AI);
        $this->assertSame('synthetic-audit-key', Crypt::decryptString($this->setting('control.ai.key.cindy')));
        $this->patchJson('/api/admin/settings', [
            'intake' => false, 'max_mb' => 4, 'providers' => ['Legacy' => ['Old model']],
        ])->assertOk();
        $this->assertSame($before, $this->setting(AdminControl::AI));
        $this->assertSame('synthetic-audit-key', Crypt::decryptString($this->setting('control.ai.key.cindy')));
        $settings = Studio::settings();
        $this->assertFalse($settings['intake']);
        $this->assertSame(4, $settings['max_mb']);
        $this->assertSame(['cindy' => [self::MODEL, self::GEMINI, self::DEEPSEEK]], $settings['providers']);
        $this->assertSame('cindy', $settings['ai']['default_provider']);
        $this->assertTrue($settings['ai']['providers'][0]['configured']);

        $this->getJson(self::URL)->assertOk()->assertDontSee('synthetic-audit-key')
            ->assertJsonPath('ai.providers.0.configured', true);
        $json = $this->getJson('/api/admin/control/audit')->assertOk()->assertDontSee('synthetic-audit-key');
        $this->assertContains('AI providers and models updated', array_column($json->json(), 'action'));
        $csv = $this->get('/api/admin/control/audit?format=csv')->assertOk()->assertDontSee('synthetic-audit-key');
        $this->assertStringContainsString('AI providers and models updated', $csv->getContent());
        $values = DB::table('settings')->where('name', '!=', 'control.ai.key.cindy')->pluck('value')->implode(' ');
        $this->assertStringNotContainsString('synthetic-audit-key', $values);
        Http::assertNothingSent();
    }

    public function test_studio_route_command_validates_model_against_enabled_cindy_kind_providers(): void
    {
        $this->administrator();
        $openai = [
            'id' => 'openai', 'label' => 'OpenAI', 'kind' => 'openai', 'base_url' => 'https://api.openai.example/v1',
            'enabled' => true, 'models' => [$this->model('gpt-x')],
        ];
        $this->patchAi(['default_provider' => 'openai', 'default_model' => 'gpt-x',
            'providers' => [$this->provider(), $openai]], 0)->assertOk();

        // A non-cindy-kind model is refused by the CLI gate.
        $this->assertSame(1, Artisan::call('studio:route', ['model' => 'gpt-x']));
        $this->assertStringContainsString('Choose a listed Cindy route.', Artisan::output());
        $this->assertSame(1, Artisan::call('studio:route', ['model' => 'missing-model']));
        $this->assertStringContainsString('Choose a listed Cindy route.', Artisan::output());

        // A model from an enabled cindy-kind provider passes validation and reaches the socket probe.
        DB::table('settings')->insert(['name' => 'verified_model', 'value' => json_encode(self::MODEL)]);
        $this->assertSame(1, Artisan::call('studio:route', ['model' => self::GEMINI]));
        $this->assertStringContainsString('No verified provider response. No route was enabled.', Artisan::output());

        // Pausing clears the operator-verified row.
        $this->assertSame(0, Artisan::call('studio:route', ['--pause' => true]));
        $this->assertStringContainsString('External reviews paused.', Artisan::output());
        $this->assertNull($this->setting('verified_model'));
    }
}
