<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class DirectoryTest extends TestCase
{
    use RefreshDatabase;

    private function projects(User $owner, int $count): Project
    {
        foreach (range(1, $count) as $n) {
            $project = Project::create([
                'user_id' => $owner->id, 'name' => "Project $n", 'provider' => 'Local', 'model' => 'Planner',
                'stage' => 'scope_review', 'brief' => "Private context $n",
                'meta' => ['tasks' => [], 'events' => [], 'revision' => 1],
            ]);
        }

        return $project;
    }

    public function test_private_directory_has_no_cutoff_and_opens_only_one_owned_revision(): void
    {
        $member = User::factory()->create()->refresh();
        $this->actingAs($member)->getJson('/api/projects?view=directory')->assertExactJson([]);
        $project = $this->projects($member, 101);
        $other = $this->projects(User::factory()->create(), 1);
        $this->getJson('/api/projects')->assertJsonCount(100);
        $data = $this->getJson('/api/projects?view=directory&selected='.$project->id)
            ->assertOk()->assertJsonCount(101)->assertJsonMissing(['id' => $other->id])->json();
        $this->assertCount(1, array_filter($data, fn ($row) => isset($row['brief']) || isset($row['meta']) || isset($row['vault_labels'])));
        $this->assertSame($project->id, collect($data)->firstWhere('brief', 'Private context 101')['id']);
        $this->getJson('/api/projects?view=directory&selected='.$other->id)
            ->assertOk()->assertJsonMissing(['id' => $other->id])->assertJsonPath('0.meta.revision', 1);
        $this->getJson('/api/admin?view=directory')->assertForbidden();
    }

    public function test_administrator_can_page_beyond_500_without_private_project_details(): void
    {
        $user = User::factory()->create(['admin' => true])->refresh();
        $this->projects($user, 501);
        $this->actingAs($user)->getJson('/api/admin')->assertJsonCount(500, 'projects');
        $this->getJson('/api/admin?view=directory')->assertJsonCount(501, 'projects')
            ->assertJsonMissingPath('projects.0.brief')->assertJsonMissingPath('projects.0.meta')
            ->assertJsonMissingPath('users.0.password');
    }

    public function test_accepted_attachments_are_stored_encrypted_and_invalid_imports_are_rejected(): void
    {
        Queue::fake();
        Storage::fake('local');
        $this->actingAs(User::factory()->create()->refresh());
        foreach (['txt', 'md', 'csv', 'json', 'pdf', 'docx', 'fig', 'png', 'jpg', 'jpeg', 'webp'] as $ext) {
            $source = UploadedFile::fake()->createWithContent('brief.'.$ext, 'Reference material');
            $id = $this->postJson('/api/projects', ['name' => 'Upload '.$ext, 'source' => $source])
                ->assertCreated()->json('id');
            $sealed = Storage::disk('local')->get('projects/'.$id.'/input/source.enc');
            $this->assertNotSame('Reference material', $sealed);
            $this->assertSame('Reference material', Crypt::decryptString($sealed));
        }
        $this->postJson('/api/projects', ['name' => 'Wrong format', 'source' => UploadedFile::fake()->create('brief.xyz', 1)])
            ->assertUnprocessable();
    }
}
