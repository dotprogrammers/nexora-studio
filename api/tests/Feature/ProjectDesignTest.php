<?php

namespace Tests\Feature;

use App\Jobs\GenerateStarter;
use App\Jobs\RenderBriefing;
use App\Jobs\ReviewPlan;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class ProjectDesignTest extends TestCase
{
    use RefreshDatabase;

    private function spec(): string
    {
        return file_get_contents(base_path('../web/public/examples/fieldwork-blueprint.json'));
    }

    public function test_scope_revisions_keep_the_design_private_and_supersede_old_archives(): void
    {
        $disk=Storage::fake('local');
        Bus::fake([GenerateStarter::class,RenderBriefing::class,ReviewPlan::class]);
        $owner=User::factory()->create()->refresh();
        $user=User::factory()->create()->refresh();
        $this->actingAs($owner)->post('/api/projects',[
            'name'=>'Survey workspace','brief'=>'Record observations offline.','blueprint'=>$this->spec(),
        ],['Accept'=>'application/json'])->assertCreated();
        $p=Project::firstOrFail();
        $m=$p->meta;
        $this->assertSame('scope_review',$p->stage);
        $this->assertSame([['identity','reporting'],['observations','media'],['synchronization'],['field-gateway']],$m['blueprint']['waves']);
        $this->assertCount(52,$m['blueprint']['checks']);
        $this->assertSame('678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503',$m['blueprint']['digest']);
        foreach (['Software Architect','Backend','Mobile App Development','Database Management','DevOps','Site Reliability Engineer','SQA'] as $role) {
            $this->assertContains($role,array_column($m['tasks'],'name'));
        }
        $guides=json_decode(file_get_contents(base_path('../harness/engineering-index.json')),true);
        $this->assertCount(8,$guides);
        foreach ($guides as $id=>$entry) {
            $this->assertContains($id,$m['skill_selection']['skills']);
            $this->assertSame($entry['files']['SKILL.md'],hash('sha256',$disk->get($p->path("skills/$id/SKILL.md"))));
            foreach ($m['tasks'] as $task) {
                $this->assertSame(in_array($task['role'],$entry['agentIds'],true),in_array($id,$task['skills'],true));
            }
        }
        $this->assertStringNotContainsString('field-gateway',$p->getRawOriginal('meta'));
        $bytes=$disk->get($p->path('memory/service-design-1.enc'));
        $this->assertStringNotContainsString('field-gateway',$bytes);
        $this->assertSame($m['blueprint'],json_decode(Crypt::decryptString($bytes),true,flags:JSON_THROW_ON_ERROR));
        $url='/api/projects/'.$p->id;
        $this->actingAs($user)->getJson('/api/projects?view=directory&selected='.$p->id)->assertExactJson([]);
        $this->postJson($url.'/feedback',['text'=>'Replace this diagram','revision'=>1,'blueprint'=>$this->spec()])->assertNotFound();
        $this->actingAs($owner)->postJson($url.'/starter',['confirm'=>true,'digest'=>$m['blueprint']['digest'],'revision'=>1])->assertConflict();
        $this->postJson($url.'/decision',['choice'=>'approve','revision'=>1])->assertOk();
        Bus::assertNotDispatched(GenerateStarter::class);
        $p->refresh();
        $active=$p->meta;
        $this->assertSame(2,$active['approved_design']['revision']);
        $this->assertSame($m['blueprint']['digest'],$active['approved_design']['digest']);
        $active['starter']=['status'=>'ready','revision'=>2,'digest'=>$m['blueprint']['digest']];
        $p->meta=$active;
        $p->save();
        $spec=json_decode($this->spec(),true);
        $spec['targets'][]='freebsd';
        $revise=['text'=>'Add a FreeBSD deployment target','revision'=>1,'blueprint'=>json_encode($spec)];
        $this->postJson($url.'/feedback',$revise)->assertConflict();
        $revise['revision']=2;
        $this->postJson($url.'/feedback',$revise)->assertOk();
        $p->refresh();
        $this->assertSame('scope_review',$p->stage);
        $this->assertArrayNotHasKey('starter',$p->meta);
        $this->assertArrayNotHasKey('approved_design',$p->meta);
        $this->assertNotSame($m['blueprint']['digest'],$p->meta['blueprint']['digest']);
        $disk->assertExists($p->path('memory/service-design-3.enc'));
        $this->getJson($url.'/starter?revision=2&digest='.$m['blueprint']['digest'])->assertConflict();
    }

    public function test_private_archive_from_the_real_generator_is_bound_to_the_approved_revision(): void
    {
        Storage::fake('local');
        Bus::fake([RenderBriefing::class, ReviewPlan::class]);
        $owner=User::factory()->create()->refresh();
        $other=User::factory()->create()->refresh();
        $this->actingAs($owner)->postJson('/api/projects',[
            'name'=>'Private workspace','brief'=>'Omit the private field notes from source.','blueprint'=>$this->spec(),
        ])->assertCreated();
        $p=Project::firstOrFail();
        $url='/api/projects/'.$p->id;
        $this->postJson($url.'/decision',['choice'=>'approve','revision'=>1])->assertOk();
        $digest=$p->meta['blueprint']['digest'];
        $payload=['confirm'=>true,'digest'=>$digest,'revision'=>2];
        $this->postJson($url.'/starter',$payload)->assertAccepted();
        $priorDuration=$p->duration_ms;
        $receipt=$p->refresh()->meta['starter'];
        $this->assertGreaterThan($priorDuration,$p->duration_ms);
        $this->assertStringContainsString('Starter source prepared',last($p->meta['events'])['message']);
        $this->assertSame('ready',$receipt['status']);
        $link=$url.'/starter?revision=2&digest='.$digest;
        $download=$this->getJson($link)->assertOk()->assertHeader('Content-Type','application/zip');
        $this->assertStringContainsString('no-store',$download->headers->get('Cache-Control'));
        $this->assertSame($receipt['sha256'],hash('sha256',$download->getContent()));
        $this->assertSame($receipt['bytes'],strlen($download->getContent()));
        $archive=new \ZipArchive;
        $file=tempnam(sys_get_temp_dir(),'studio-test-');
        try {
            file_put_contents($file,$download->getContent());
            $this->assertTrue($archive->open($file));
            $manifest=json_decode($archive->getFromName('manifest.json'),true,flags:JSON_THROW_ON_ERROR);
            $this->assertSame($digest,$manifest['digest']);
            $this->assertCount(6,$manifest['services']);
            foreach ($manifest['files'] as $path=>$sha) {
                $bytes=$archive->getFromName($path);
                $this->assertSame($sha,hash('sha256',$bytes));
                $this->assertStringNotContainsString('private field notes',$bytes);
            }
            $archive->close();
        } finally {
            unlink($file);
        }
        $this->postJson($url.'/starter',$payload)->assertOk()->assertJsonPath('status','ready');
        $this->actingAs($other)->getJson($link)->assertNotFound();
        $this->actingAs($owner)->postJson($url.'/feedback',['text'=>'Update the field permissions.','revision'=>2])->assertOk();
        $this->getJson($link)->assertConflict();
    }

    public function test_malformed_design_fails_before_project_creation_without_echoing_inputs(): void
    {
        Storage::fake('local');
        $this->actingAs(User::factory()->create()->refresh());
        $spec=json_decode($this->spec(),true);
        $spec['services'][0]['dependsOn']=['field-gateway'];
        foreach ([['nested'],str_repeat(' ',65536).$this->spec(),json_encode($spec),'{"secret":"do-not-echo-this"}','{"schema":"studio.project/v1","targets":{},"services":{}}'] as $bad) {
            $this->postJson('/api/projects',['name'=>'Test','brief'=>'Build a service','blueprint'=>$bad])
                ->assertUnprocessable()->assertJsonValidationErrors('blueprint')->assertDontSee('do-not-echo-this');
        }
        $this->assertDatabaseCount('projects',0);
        $this->postJson('/api/projects',['name'=>'Plain project','brief'=>'Document our process.','blueprint'=>''])->assertCreated();
        $plain=Project::firstOrFail()->meta;
        $this->assertArrayNotHasKey('blueprint',$plain);
        $this->assertSame([],array_values(preg_grep('/^engineering-/',$plain['skill_selection']['skills'])));
    }
}
