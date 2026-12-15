<?php

namespace App;

use App\Models\Project;
use Illuminate\Support\Facades\Storage;

/** Reviewed project references. Adding a role does not authorize an external tool. */
final class ExtensionPack
{
    public const ROUTES = [
        'Google Play Publisher' => '/\b(google\s*play|play\s*(store|console)|android\s+(publishing|release)|aab)\b/i',
        'App Store Publisher' => '/\b(app\s*store|testflight|ios\s+(publishing|release)|apple\s+review)\b/i',
        'Graphic Designer' => '/\b(graphic(s| designer)?|branding|brand kit|app icon|store screenshots?|illustrations?|banners?|creative assets?|visual identity)\b/i',
        'Social Media Marketing' => '/\b(social( media)? (campaigns?|marketing|ads?|launch)|campaign strategy|audience targeting)\b/i',
        'Content Creator' => '/\b(content creat(or|ion)|create content|social posts?|video scripts?|reels?|storyboards?|short.form video)\b/i',
        'Content Planner' => '/\b(content (plan(s|ner|ning)?|calendar|strategy|schedule)|editorial (planning|calendar|strategy)|campaign calendar)\b/i',
    ];

    public static function plan(array $plan, string $brief): array
    {
        foreach (self::ROUTES as $role => $rule) {
            if (preg_match($rule, $brief)) {
                $plan[$role] = str_ends_with($role, 'Publisher')
                    ? 'Prepare testing, upload and release evidence. A separate approval is required for each store action.'
                    : 'Prepare the requested deliverables and hand off drafts for review. External sharing needs approval.';
            }
        }
        return $plan;
    }

    public static function registry(): array
    {
        return json_decode(file_get_contents(base_path('../harness/extensions/registry.json')), true, flags: JSON_THROW_ON_ERROR);
    }

    public static function writeRole(Project $project, array $role): void
    {
        $id = $role['id'];
        if (!preg_match('/^[a-z0-9-]+$/D', $id)) {
            throw new \LogicException('Invalid extension role');
        }
        $text = '# '.$role['name']."\n\n".$role['description']."\n\n";
        foreach ($role['steps'] as $i => $step) {
            $text .= ($i + 1).'. '.$step."\n";
        }
        $text .= "\n## Required handoff\n\n".$role['handoff']."\n";
        Storage::disk('local')->put($project->path("skills/roles/$id.md"), $text);
    }

    public static function writeSkill(Project $project, string $id, array $entry): void
    {
        if (!in_array($entry['package'], ['creative','publishing','engineering'], true) || !preg_match('/^[a-z0-9-]+$/D', $id)) {
            throw new \LogicException('Invalid extension path');
        }
        $package = $entry['package'] === 'engineering' ? 'engineering' : 'extensions/'.$entry['package'];
        $dir = base_path('../harness/'.$package.'/skills/'.$id);
        foreach (['source.json', 'SKILL.md'] as $name) {
            $bytes = file_get_contents("$dir/$name");
            if (!hash_equals($entry['files'][$name], hash('sha256', $bytes))) {
                throw new \LogicException('Extension content mismatch');
            }
            Storage::disk('local')->put($project->path("skills/$id/$name"), $bytes);
        }
    }
}
