<?php
namespace App;

use App\Models\Project;
use Illuminate\Support\Facades\Storage;

/** Materialize only the reviewed reference files selected for this project. */
final class ProjectPack
{
    public static function assign(Project $project, array $tasks, ?array &$summary = null): array
    {
        $disk = Storage::disk('local');
        $root = base_path('../harness/pack');
        $registry = json_decode(file_get_contents($root.'/registry.json'), true, flags: JSON_THROW_ON_ERROR);
        $extra = ExtensionPack::registry();
        $roles = collect(array_merge($registry['agents'], $extra['agents']))->keyBy('name');
        if (isset($project->meta['blueprint'])) {
            $guides = json_decode(file_get_contents(base_path('../harness/engineering-index.json')), true, flags: JSON_THROW_ON_ERROR);
            $roles = $roles->map(function ($role) use ($guides) {
                foreach ($guides as $id => $entry) {
                    if (in_array($role['id'], $entry['agentIds'], true)) $role['skills'][] = $id;
                }
                return $role;
            });
            $extra['skills'] += $guides;
        }
        $active = ['Connector Agent', 'Feedback Agent', 'Guardial Agent', 'Skill Creator Agent'];
        foreach ($tasks as &$task) {
            $role = $roles->get($task['name'].' Agent');
            if (!$role) throw new \LogicException('Unmapped assignment');
            $task['role'] = $role['id'];
            $task['skills'] = $role['skills'];
            $active[] = $role['name'];
        }
        unset($task);
        $used = [];
        $selectedRoles = [];
        $selectedSkills = [];
        foreach (array_unique($active) as $name) {
            $role = $roles->get($name);
            if (isset($role['instructions'])) {
                $disk->put($project->path('skills/'.$role['instructions']), file_get_contents($root.'/'.$role['instructions']));
            } else {
                ExtensionPack::writeRole($project, $role);
                $role['instructions'] = 'roles/'.$role['id'].'.md';
            }
            $selectedRoles[] = $role;
            foreach ($role['skills'] as $id) $used[$id] = true;
        }
        foreach (array_keys($used) as $id) {
            if (!preg_match('/^[a-z0-9-]+$/D', $id)) throw new \LogicException('Invalid library entry');
            if (isset($extra['skills'][$id])) {
                ExtensionPack::writeSkill($project, $id, $extra['skills'][$id]);
                $selectedSkills[] = ['id'=>$id, 'path'=>$id, 'provenance'=>$id.'/source.json', 'license'=>'MIT',
                    'sha256'=>$extra['skills'][$id]['files']['SKILL.md']];
                continue;
            }
            $path = 'skills/'.$id;
            $record = json_decode(file_get_contents($root.'/'.$path.'/PROVENANCE.json'), true, flags: JSON_THROW_ON_ERROR);
            if ($record['license'] !== 'MIT' || $record['skillId'] !== $id) throw new \LogicException('Missing skill approval');
            foreach ($record['upstreamFiles'] as $file => $expected) {
                if (str_contains($file, '..') || str_starts_with($file, '/')) throw new \LogicException('Invalid source path');
                $bytes = file_get_contents($root.'/'.$path.'/'.$file);
                if (!hash_equals($expected, hash('sha256', $bytes))) throw new \LogicException('Skill content mismatch');
                $dest = $project->path($path.'/'.$file);
                // A local edit cannot silently replace a reviewed file on the next revision.
                if (!$disk->exists($dest) || !hash_equals($expected, hash('sha256', $disk->get($dest)))) {
                    $disk->put($dest, $bytes);
                }
            }
            $selectedSkills[] = ['id'=>$id, 'path'=>$id, 'provenance'=>$id.'/PROVENANCE.json', 'license'=>'MIT',
                'sha256'=>$record['upstreamFiles']['SKILL.md']];
            $disk->put($project->path($path.'/PROVENANCE.json'),json_encode($record,JSON_PRETTY_PRINT));
        }
        $disk->put($project->path('skills/WORKFLOW.md'),file_get_contents($root.'/WORKFLOW.md'));
        $disk->put($project->path('skills/templates/learning-review.json'), file_get_contents($root.'/templates/learning-review.json'));
        $registry['agents'] = $selectedRoles;
        $registry['skills'] = $selectedSkills;
        $registry['revision'] = $revision = $project->meta['revision'];
        $registry['scope'] = 'project-only';
        $json = json_encode($registry, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT);
        $summary = [
            'revision'=>$revision, 'roles'=>array_values(array_unique($active)), 'skills'=>array_keys($used),
            'version'=>$registry['version'], 'registry_sha256'=>hash('sha256', $json),
        ];
        $previous = $project->meta['skill_selection']['skills'] ?? [];
        $summary['added'] = array_values(array_diff($summary['skills'], $previous));
        $summary['removed'] = array_values(array_diff($previous, $summary['skills']));
        $snapshot = json_encode($summary, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT);
        $disk->put($project->path("skills/revisions/$revision/registry.json"), $json);
        $disk->put($project->path("skills/revisions/$revision/selection.json"), $snapshot);
        $disk->put($project->path('skills/registry.json'), $json);
        $disk->put($project->path('skills/active.json'), $snapshot);
        return $tasks;
    }
}
