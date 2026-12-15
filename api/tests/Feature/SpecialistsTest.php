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

    public function test_revision_updates_the_private_registry_and_keeps_the_previous_selection(): void
    {
        $disk=Storage::fake('local');
        $user=User::factory()->create()->refresh();
        $this->actingAs($user)->postJson('/api/projects', ['name'=>'Language notebook','brief'=>'A searchable glossary'])->assertCreated();
        $p=Project::firstOrFail();
        $read=fn ($f) => $disk->get($p->path('skills/'.$f));
        $original=$read('registry.json');
        $old=json_decode($original, true, flags: JSON_THROW_ON_ERROR);
        $this->assertNotContains('google-play-publisher-agent', array_column($old['agents'], 'id'));
        $this->assertSame($original, $read('revisions/1/registry.json'));
        $this->assertSame('project-only', $old['scope']);
        $first=$old['skills'][0]['id'];
        $disk->put($p->path("skills/$first/SKILL.md"), 'unreviewed fixture');
        $this->postJson('/api/projects/'.$p->id.'/feedback', [
            'text'=>'Prepare for Google Play internal testing, plus a graphic design for the app icon.',
        ])->assertOk();
        $current=$p->fresh();
        $this->assertSame('scope_review', $current->stage);
        $selected=$current->meta['skill_selection'];
        $this->assertSame(2,$selected['revision']);
        $this->assertContains('play-release-preflight',$selected['added']);
        $this->assertNotContains($first,$selected['added']);
        $this->assertSame($original,$read('revisions/1/registry.json'));
        $this->assertSame($read('registry.json'),$read('revisions/2/registry.json'));
        $this->assertSame($read('active.json'),$read('revisions/2/selection.json'));
        $this->assertSame($selected['registry_sha256'],hash('sha256',$read('registry.json')));
        $catalog=json_decode($read('registry.json'),true,flags:JSON_THROW_ON_ERROR);
        $this->assertContains('google-play-publisher-agent',array_column($catalog['agents'],'id'));
        $this->assertNotContains('app-store-publisher-agent',array_column($catalog['agents'],'id'));
        $this->assertSame($selected['skills'],array_column($catalog['skills'],'id'));
        foreach($catalog['agents'] as $role) {
            $disk->assertExists($p->path('skills/'.$role['instructions']));
        }
        foreach($catalog['skills'] as $skill) {
            $this->assertSame($skill['sha256'],hash('sha256',$read($skill['path'].'/SKILL.md')));
            $this->assertNotEmpty($read($skill['provenance']));
        }
        $this->assertNotEmpty($read($catalog['learningTemplate']));
    }
}
