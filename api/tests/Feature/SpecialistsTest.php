<?php
namespace Tests\Feature;

use App\Models\{Project, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class SpecialistsTest extends TestCase
{
    use RefreshDatabase;

    public function test_launch_brief_receives_only_reviewed_files_without_authorizing_a_release(): void
    {
        Storage::fake('local');
        $owner = User::factory()->create()->refresh();
        $response = $this->actingAs($owner)->postJson('/api/projects', [
            'name' => 'Workshop launch',
            'brief' => 'Android and iOS. Google Play and App Store publishing, graphic design, social media marketing, content creation and an editorial calendar.',
        ]);
        $response->assertCreated();
        $p = Project::firstOrFail();
        $this->assertSame('scope_review', $p->stage);
        $tasks = collect($p->meta['tasks'])->keyBy('role');
        $registry = \App\ExtensionPack::registry();
        $this->assertCount(6, $registry['agents']);
        $this->assertCount(20, $registry['skills']);
        foreach ($registry['agents'] as $role) {
            $this->assertTrue($tasks->has($role['id']), $role['id']);
            $this->assertSame('planned', $tasks[$role['id']]['status']);
            $this->assertSame($role['skills'], $tasks[$role['id']]['skills']);
            Storage::disk('local')->assertExists($p->path('skills/roles/'.$role['id'].'.md'));
            foreach ($role['skills'] as $id) {
                foreach (['source.json','SKILL.md'] as $file) {
                    $bytes = Storage::disk('local')->get($p->path("skills/$id/$file"));
                    $this->assertSame($registry['skills'][$id]['files'][$file], hash('sha256', $bytes));
                }
            }
        }
        $this->actingAs($owner)->postJson('/api/projects', ['name'=>'Weekday scheduling','brief'=>'A calendar for the browser'])->assertCreated();
        $other = Project::where('id','!=',$p->id)->firstOrFail();
        $this->assertEmpty(array_intersect(array_column($other->meta['tasks'],'role'),array_column($registry['agents'],'id')));
        Storage::disk('local')->assertMissing($other->path('skills/roles/app-store-publisher-agent.md'));
    }
}
