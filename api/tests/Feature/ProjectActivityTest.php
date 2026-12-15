<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use App\ProjectActivity;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class ProjectActivityTest extends TestCase
{
    use RefreshDatabase;

    private function queuedProject(): Project
    {
        Queue::fake();
        Storage::fake('local');
        $owner = User::factory()->create()->refresh();
        $this->actingAs($owner)->postJson('/api/projects', [
            'name' => 'Office test', 'brief' => 'Build a customer portal',
        ])->assertCreated();

        return Project::firstOrFail();
    }

    public function test_queued_jobs_are_not_people_and_expired_activity_disappears(): void
    {
        $project = $this->queuedProject();
        $this->getJson('/api/projects')->assertJsonCount(0, '0.active_workers');
        ProjectActivity::during($project, 'plan', function () {
            $this->getJson('/api/projects')->assertJsonPath('0.active_workers.0.role', 'connector-agent')
                ->assertJsonMissingPath('0.active_workers.0.run');
            $this->travel(81)->seconds();
            $this->getJson('/api/projects')->assertJsonCount(0, '0.active_workers');
        });
    }

    public function test_concurrent_workers_stay_scoped_to_owner_and_revision(): void
    {
        $p = $this->queuedProject();
        $p->stage = 'awaiting_harness';
        $p->meta = [...$p->meta, 'review_status' => 'queued', 'video' => 'queued'];
        $p->save();
        ProjectActivity::during($p, 'review', function () use ($p) {
            ProjectActivity::during($p, 'briefing', function () use ($p) {
                $this->getJson('/api/projects')->assertJsonCount(2, '0.active_workers');
                $this->actingAs(User::factory()->create()->refresh())->getJson('/api/projects')->assertExactJson([]);
                $this->actingAs(User::findOrFail($p->user_id));
            });
            $this->getJson('/api/projects')->assertJsonCount(1, '0.active_workers');
            $other = $p->fresh();
            $other->meta = [...$other->meta, 'revision' => 2];
            $other->save();
            $this->getJson('/api/projects')->assertJsonCount(0, '0.active_workers');
        });
    }

    public function test_error_clears_the_running_job_immediately(): void
    {
        $p = $this->queuedProject();
        try {
            ProjectActivity::during($p, 'plan', fn () => throw new \RuntimeException('fixture'));
        } catch (\RuntimeException $e) {
            $this->assertSame('fixture', $e->getMessage());
        }
        $this->getJson('/api/projects')->assertJsonCount(0, '0.active_workers');
    }
}
