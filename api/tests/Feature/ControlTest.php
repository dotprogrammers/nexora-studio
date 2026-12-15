<?php

namespace Tests\Feature;

use App\AdminControl;
use App\Jobs\ReviewPlan;
use App\Models\Project;
use App\Models\User;
use App\Studio;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

/** The in-memory connection never contacts the actual review service. */
final class SyntheticReviewStudio extends Studio
{
    public static int $opens = 0;
    public static bool $pauseDuringConnect = false;

    protected static function openReviewSocket()
    {
        self::$opens++;
        if (self::$pauseDuringConnect) {
            DB::table('settings')->upsert([['name' => AdminControl::CINDY, 'value' => 'false']], ['name'], ['value']);
        }
        $stream = fopen('php://memory', 'w+');
        // A send overwrites the padding, leaving a readable synthetic reply.
        fwrite($stream, str_repeat(' ', 256).'{"ok":true}'."\n");
        rewind($stream);

        return $stream;
    }
}

final class ControlTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/admin/control';
    private const MODEL = 'openai/gpt-5.6-luna';

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        SyntheticReviewStudio::$opens = 0;
        SyntheticReviewStudio::$pauseDuringConnect = false;
    }

    private function administrator(): User
    {
        $admin = User::factory()->create(['admin' => true, 'enabled' => true])->refresh();
        $this->actingAs($admin);

        return $admin;
    }

    private function connector(array $overrides = []): array
    {
        return array_replace(['id' => 'github', 'enabled' => true, 'account' => '', 'scope' => 'Read issues'], $overrides);
    }

    private function setting(string $name): mixed
    {
        return json_decode(DB::table('settings')->where('name', $name)->value('value') ?? 'null', true, flags: JSON_THROW_ON_ERROR);
    }

    public function test_only_a_recent_assignment_worker_report_counts_as_local_availability(): void
    {
        $this->administrator();
        $key = 'studio:review-worker:media:socket-access';
        $this->getJson(self::URL)->assertJsonPath('cindy.available', false);
        event(new \Illuminate\Queue\Events\Looping('database', 'default'));
        $this->assertNull(\Illuminate\Support\Facades\Cache::get($key));
        event(new \Illuminate\Queue\Events\Looping('database', (new ReviewPlan('sample', 1))->queue));
        $this->assertSame(Studio::reviewAvailable(), \Illuminate\Support\Facades\Cache::get($key));
        \Illuminate\Support\Facades\Cache::put($key, true, 270);
        $this->getJson(self::URL)->assertJsonPath('cindy.available', true)->assertJsonPath('cindy.reviewReady', false);
        $this->travel(271)->seconds();
        $this->getJson(self::URL)->assertJsonPath('cindy.available', false)->assertJsonPath('cindy.reviewReady', false);
    }

    public function test_public_site_is_minimal_and_only_enabled_admins_can_read_or_patch_controls(): void
    {
        $this->getJson('/api/site')->assertOk()->assertExactJson([
            'brand' => 'Studio', 'hero' => 'Virtual office',
            'intro' => 'Follow projects and the people working on them.', 'accent' => '#ff792f',
            'backgroundMotion' => true, 'showArchitecture' => true, 'showAgents' => true,
            'showTour' => true, 'showRuns' => true, 'defaultOffice' => 'full',
        ]);
        $this->getJson(self::URL)->assertUnauthorized();
        $this->patchJson(self::URL, [])->assertUnauthorized();
        foreach ([['admin' => false, 'enabled' => true], ['admin' => true, 'enabled' => false]] as $flags) {
            $this->actingAs(User::factory()->create($flags)->refresh());
            $this->getJson(self::URL)->assertForbidden();
            $this->patchJson(self::URL, ['revision' => 0, 'cindy' => ['enabled' => false]])->assertForbidden();
        }
        $this->administrator();
        $view = $this->getJson(self::URL)->assertOk()->assertJsonPath('revision', 0)
            ->assertJsonPath('cindy.enabled', true)->assertJsonPath('cindy.verifiedModel', null)
            ->assertJsonPath('cindy.reviewReady', false)
            ->assertJsonCount(10, 'integrations')->assertJsonCount(0, 'audit');
        $this->assertTrue($view->headers->hasCacheControlDirective('no-store'));
        $this->assertIsBool($view->json('cindy.available'));
        $this->assertSame(['github', 'figma', 'apifox', 'google-drive', 'google-sheets', 'gmail', 'google-play',
            'app-store', 'elevenlabs', 'device-simulator'], array_column($view->json('integrations'), 'id'));
        $this->assertDatabaseCount('settings', 0);
    }

    public function test_legacy_office_preference_keeps_branding_and_opens_the_whole_team(): void
    {
        DB::table('settings')->insert(['name' => 'control.site', 'value' => json_encode([
            'defaultOffice' => 'working', 'hero' => 'Delivery team',
        ])]);
        $this->getJson('/api/site')->assertOk()->assertJsonPath('defaultOffice', 'full')
            ->assertJsonPath('hero', 'Delivery team');
        $this->administrator();
        $this->getJson(self::URL)->assertOk()->assertJsonPath('site.defaultOffice', 'full')
            ->assertJsonPath('site.hero', 'Delivery team');
    }

    public function test_site_patch_is_public_and_stale_revision_cannot_change_any_policy(): void
    {
        $actor = $this->administrator();
        $site = ['brand' => str_repeat('B', 32), 'hero' => str_repeat('h', 80), 'intro' => str_repeat('i', 260),
            'accent' => '#A1b2C3', 'backgroundMotion' => false, 'showArchitecture' => false, 'showTour' => false,
            'showAgents' => false, 'showRuns' => false, 'defaultOffice' => 'full'];
        $this->patchJson(self::URL, ['revision' => 0, 'site' => $site])->assertOk()
            ->assertJsonPath('revision', 1)->assertJsonPath('audit.0.actor', 'Administrator #'.$actor->id);
        $this->patchJson(self::URL, ['revision' => 0, 'site' => ['hero' => 'Outdated'],
            'cindy' => ['enabled' => false], 'integrations' => [$this->connector(['secret' => 'synthetic-old'])]])
            ->assertConflict()->assertDontSee('synthetic-old');
        $this->getJson('/api/site')->assertExactJson($site);
        $this->getJson(self::URL)->assertJsonPath('revision', 1)->assertJsonCount(1, 'audit')
            ->assertJsonPath('cindy.enabled', true)->assertJsonPath('integrations.0.configured', false);
        $this->assertNull($this->setting('control.secret.github'));
        $this->patchJson(self::URL, ['revision' => 1, 'site' => ['brand' => 'New brand']])
            ->assertOk()->assertJsonPath('site.defaultOffice', 'full')->assertJsonPath('site.showRuns', false);
    }

    public function test_credentials_are_sealed_and_never_echoed_even_after_rotation_and_policy_edits(): void
    {
        $admin = $this->administrator();
        $account = 'synthetic-'.str_repeat('a', 90);
        $scope = str_repeat('r', 250);
        $one = 'synthetic-initial';
        $two = ' synthetic-replacement ';
        $payload = $this->connector(['account' => $account, 'scope' => $scope, 'secret' => $one]);
        $this->patchJson(self::URL, ['revision' => 0, 'integrations' => [$payload, $this->connector(['id' => 'figma'])]])
            ->assertOk()->assertJsonPath('integrations.0.account', '')->assertJsonPath('integrations.0.configured', true)
            ->assertJsonPath('integrations.0.scope', $scope)->assertJsonMissingPath('integrations.0.secret')
            ->assertDontSee($account)->assertDontSee($one);
        $sealed = $this->setting('control.secret.github');
        $this->assertSame($one, Crypt::decryptString($sealed));
        $this->assertSame($account, Crypt::decryptString($this->setting('control.account.github')));
        $this->patchJson(self::URL, ['revision' => 1, 'integrations' => [$this->connector(['enabled' => false])]])
            ->assertOk()->assertJsonPath('integrations.0.configured', true)->assertJsonPath('integrations.1.enabled', true);
        $this->assertSame($sealed, $this->setting('control.secret.github'));
        $this->assertSame($account, Crypt::decryptString($this->setting('control.account.github')));
        $this->patchJson(self::URL, ['revision' => 2, 'integrations' => [$this->connector(['secret' => $two])]])
            ->assertOk()->assertDontSee($two)->assertDontSee($account)->assertJsonPath('audit.0.action', 'GitHub credential rotated');
        $this->assertSame($two, Crypt::decryptString($this->setting('control.secret.github')));
        foreach ([self::URL, '/api/site', '/api/session', '/api/admin'] as $path) {
            $this->getJson($path)->assertOk()->assertDontSee($account)->assertDontSee($one)->assertDontSee($two)->assertDontSee($sealed);
        }
        $values = DB::table('settings')->pluck('value')->implode(' ');
        foreach ([$account, $one, $two, $admin->name, $admin->email, $scope] as $sensitive) {
            $this->assertStringNotContainsString($sensitive, $values);
        }
        $this->patchJson(self::URL, ['revision' => 3, 'integrations' => [$this->connector(['clearSecret' => true])]])
            ->assertOk()->assertJsonPath('integrations.0.configured', false)->assertJsonPath('audit.0.action', 'GitHub credential cleared');
        $this->assertNull($this->setting('control.secret.github'));
        $this->assertNull($this->setting('control.account.github'));
        Http::assertNothingSent();
    }

    public function test_invalid_shapes_or_values_cannot_update_any_settings_or_echo_input(): void
    {
        $this->administrator();
        $bad = [
            [], ['unlisted' => true], ['site' => []], ['site' => ['accent' => '#abc']],
            ['site' => ['accent' => '#ff792f;']], ['site' => ['showRuns' => 1]],
            ['site' => ['hero' => '<b>Unsafe</b>']], ['site' => ['intro' => 'https://example.invalid']],
            ['site' => ['brand' => 'password=synthetic-value']], ['site' => ['defaultOffice' => 'outside']], ['site' => ['defaultOffice' => 'working']],
            ['site' => ['script' => 'anything']], ['cindy' => ['enabled' => 'false']],
            ['cindy' => ['enabled' => true, 'verifiedModel' => 'other']], ['cindy' => []],
            ['integrations' => []], ['integrations' => ['key' => $this->connector()]],
            ['integrations' => [$this->connector(), $this->connector()]],
        ];
        foreach (['brand' => 32, 'hero' => 80, 'intro' => 260] as $key => $limit) {
            $bad[] = ['site' => [$key => str_repeat('a', $limit + 1)]];
        }
        foreach ([['id' => 'other'], ['enabled' => '1'], ['url' => 'https://example.invalid'],
            ['account' => str_repeat('a', 101)], ['scope' => str_repeat('s', 251)],
            ['scope' => 'Authorization: synthetic-value'], ['secret' => str_repeat('x', 12001)],
            ['secret' => 'synthetic-value', 'clearSecret' => true], ['clearSecret' => false],
            ['configured' => true], ['secret' => ''], ['secret' => '   ']] as $invalid) {
            $bad[] = ['integrations' => [$this->connector($invalid)]];
        }
        foreach ($bad as $patch) {
            $this->patchJson(self::URL, ['revision' => 0] + $patch)->assertUnprocessable()->assertDontSee('synthetic-value');
        }
        $this->patchJson(self::URL, ['revision' => '0', 'site' => ['hero' => 'Changed']])->assertUnprocessable();
        $this->assertDatabaseCount('settings', 0);
    }

    public function test_pause_blocks_new_and_queued_work_and_rechecks_before_sending(): void
    {
        $owner = $this->administrator();
        $packet = ['model' => self::MODEL, 'roles' => ['sqa-agent']];
        $this->assertNull(SyntheticReviewStudio::review($packet));
        $this->assertSame(0, SyntheticReviewStudio::$opens);
        DB::table('settings')->insert(['name' => 'verified_model', 'value' => json_encode(self::MODEL)]);
        $this->assertTrue(Studio::settings()['allow_ai']);
        $this->assertNull(SyntheticReviewStudio::review(['model' => 'unverified', 'roles' => []]));
        $this->assertSame(['ok' => true], SyntheticReviewStudio::review($packet));
        $this->patchJson(self::URL, ['revision' => 0, 'cindy' => ['enabled' => false]])->assertOk()
            ->assertJsonPath('cindy.reviewReady', false)
            ->assertJsonPath('cindy.verifiedModel', self::MODEL);
        $this->assertFalse(Studio::settings()['allow_ai']);
        $this->assertNull(SyntheticReviewStudio::review($packet));
        $this->assertNull(SyntheticReviewStudio::review(['model' => self::MODEL, 'check' => true]));
        $this->assertSame(1, SyntheticReviewStudio::$opens);
        $project = Project::create(['user_id' => $owner->id, 'name' => 'Example', 'brief' => 'Example scope',
            'stage' => 'awaiting_harness', 'model' => self::MODEL, 'provider' => 'Cindy',
            'meta' => ['revision' => 2, 'tasks' => [], 'events' => [], 'review_status' => 'queued']]);
        (new ReviewPlan($project->id, 2))->handle();
        $this->assertSame('blocked', $project->fresh()->meta['review_status']);
        Queue::fake();
        $this->postJson('/api/projects/'.$project->id.'/review', ['revision' => 2])->assertConflict();
        Queue::assertNotPushed(ReviewPlan::class);
        $resumed = $this->patchJson(self::URL, ['revision' => 1, 'cindy' => ['enabled' => true]])->assertOk();
        $this->assertSame($resumed->json('cindy.available'), $resumed->json('cindy.reviewReady'));
        $this->assertTrue(Studio::settings()['allow_ai']);
        SyntheticReviewStudio::$pauseDuringConnect = true;
        $this->assertNull(SyntheticReviewStudio::review($packet));
        $this->assertSame(2, SyntheticReviewStudio::$opens);
        $this->assertFalse(Studio::settings()['allow_ai']);
    }

    public function test_existing_provider_settings_and_operator_verification_remain_independent(): void
    {
        $this->administrator();
        $this->patchJson(self::URL, ['revision' => 0, 'cindy' => ['enabled' => true]])->assertOk()
            ->assertJsonPath('cindy.reviewReady', false);
        $this->assertNull($this->setting('verified_model'));
        $this->assertFalse(Studio::settings()['allow_ai']);
        DB::table('settings')->insert(['name' => 'verified_model', 'value' => json_encode(self::MODEL)]);
        $this->patchJson('/api/admin/settings', ['intake' => false, 'max_mb' => 8, 'providers' => ['Local' => ['Planner']]])
            ->assertOk();
        $this->getJson(self::URL)->assertJsonPath('cindy.reviewReady', false);
        $this->assertNull(SyntheticReviewStudio::review(['model' => self::MODEL, 'roles' => []]));
        $this->assertSame(0, SyntheticReviewStudio::$opens);
        $this->patchJson(self::URL, ['revision' => 1, 'site' => ['brand' => 'Workspace']])->assertOk();
        $this->assertFalse(Studio::settings()['intake']);
        $this->assertSame(8, Studio::settings()['max_mb']);
        $this->assertSame(self::MODEL, $this->setting('verified_model'));
    }
}
