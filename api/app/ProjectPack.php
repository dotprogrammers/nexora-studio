<?php
namespace App;

use App\Models\Project;
use Illuminate\Support\Facades\Storage;

/** Materialize only the reviewed reference files selected for this project. */
final class ProjectPack
{
    public static function assign(Project $project, array $tasks): array
    {
        $disk = Storage::disk('local');
        $root = base_path('../harness/pack');
        $registry = json_decode(file_get_contents($root.'/registry.json'), true, flags: JSON_THROW_ON_ERROR);
        $extra = ExtensionPack::registry();
        $roles = collect(array_merge($registry['agents'], $extra['agents']))->keyBy('name');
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
        foreach (array_unique($active) as $name) {
            $role = $roles->get($name);
            if (isset($role['instructions'])) {
                $disk->put($project->path('skills/'.$role['instructions']), file_get_contents($root.'/'.$role['instructions']));
            } else {
                ExtensionPack::writeRole($project, $role);
            }
            foreach ($role['skills'] as $id) $used[$id] = true;
        }
        foreach (array_keys($used) as $id) {
            if (!preg_match('/^[a-z0-9-]+$/D', $id)) throw new \LogicException('Invalid library entry');
            if (isset($extra['skills'][$id])) {
                ExtensionPack::writeSkill($project, $id, $extra['skills'][$id]);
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
                if (!$disk->exists($dest)) $disk->put($dest, $bytes);
            }
            $disk->put($project->path($path.'/PROVENANCE.json'),json_encode($record,JSON_PRETTY_PRINT));
        }
        $disk->put($project->path('skills/WORKFLOW.md'),file_get_contents($root.'/WORKFLOW.md'));
        $disk->put($project->path('skills/active.json'),json_encode(['roles'=>$active,'skills'=>array_keys($used),'version'=>$registry['version']],JSON_PRETTY_PRINT));
        return $tasks;
    }
}
