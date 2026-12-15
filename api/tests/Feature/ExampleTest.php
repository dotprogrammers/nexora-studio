<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User,Project};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\{Storage,DB};
use Illuminate\Http\UploadedFile;

class ExampleTest extends TestCase
{
 use RefreshDatabase;
 protected function setUp():void{parent::setUp();Storage::fake('local');\Illuminate\Support\Facades\Queue::fake([\App\Jobs\RenderBriefing::class]);}
 public function test_anonymous_and_member_access():void{
  $this->getJson('/api/projects')->assertUnauthorized();
  $this->postJson('/api/register')->assertNotFound();
  $this->actingAs(User::factory()->create()->refresh())->getJson('/api/admin')->assertForbidden();
 }
 public function test_project_isolation_feedback_and_encryption():void{
  $owner=User::factory()->create()->refresh();$other=User::factory()->create()->refresh();
  $this->actingAs($owner)->postJson('/api/projects',['name'=>'Library','brief'=>'Build an android app and Postgres database API using React.'])->assertCreated();
  $p=Project::firstOrFail();$prefix="/api/projects/$p->id";$fs=Storage::disk('local');
  $this->assertSame('scope_review',$p->stage);$this->assertNotEmpty($p->meta['tasks'][0]['skills']);
  $fs->assertExists($p->path('skills/active.json'));
  $fs->assertExists($p->path('skills/'.$p->meta['tasks'][0]['skills'][0].'/SKILL.md'));
  $this->actingAs($other)->getJson('/api/projects')->assertExactJson([]);
  $this->postJson($prefix.'/decision',['revision'=>1,'choice'=>'approve'])->assertNotFound();
  $this->getJson($prefix.'/exports/user-guide.pdf')->assertNotFound();
  $this->actingAs($owner)->postJson($prefix.'/decision',['revision'=>1,'choice'=>'approve'])->assertOk();
  $this->postJson($prefix.'/decision',['revision'=>1,'choice'=>'approve'])->assertConflict();
  $this->assertSame('queued',$p->fresh()->meta['video']);
  $this->postJson($prefix.'/review',['revision'=>2])->assertConflict();
  $this->assertFalse(\App\Studio::settings()['allow_ai']);
  $this->postJson($prefix.'/video',['revision'=>2])->assertConflict();
  $this->postJson($prefix.'/feedback',['text'=>'Change layout to compact mode'])->assertOk();
  $fs->assertMissing($p->path('tasks/dispatch-1.json'));
  $this->assertSame('scope_review',$p->fresh()->stage);
  $this->assertStringNotContainsString('compact mode',DB::table('projects')->value('meta'));
  $this->postJson($prefix.'/vault',['label'=>'Example','value'=>'private-test-data'])->assertOk();
  $this->assertStringNotContainsString('private-test-data',DB::table('vault')->value('sealed'));
  $this->getJson('/api/projects')->assertDontSee('private-test-data');
 }
 public function test_unparsed_reference_needs_a_description():void{
  $this->actingAs(User::factory()->create()->refresh())->post('/api/projects',['name'=>'Prototype','source'=>UploadedFile::fake()->createWithContent('design.fig','design reference')],['Accept'=>'application/json'])->assertCreated();
  $p=Project::firstOrFail();$prefix="/api/projects/$p->id";
  $this->postJson($prefix.'/decision',['revision'=>1,'choice'=>'approve'])->assertUnprocessable();
  $this->postJson($prefix.'/feedback',['text'=>'Responsive bookstore design'])->assertOk();
  $this->postJson($prefix.'/decision',['revision'=>2,'choice'=>'approve'])->assertOk();
 }
}
