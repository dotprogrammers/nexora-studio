<?php

namespace App\Http\Controllers;

use App\AdminControl;
use App\Studio;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class ControlController extends Controller
{
    public function __construct(private readonly AdminControl $control) {}

    private function administrator(Request $request): int
    {
        $user = $request->user();
        abort_unless($user && $user->enabled && $user->admin, 403);

        return $user->id;
    }

    public function site(): JsonResponse
    {
        return response()->json($this->control->site())->header('Cache-Control', 'no-store');
    }

    public function show(Request $request): JsonResponse
    {
        $this->administrator($request);

        return response()->json($this->control->view())->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request): JsonResponse
    {
        $actor = $this->administrator($request);
        abort_unless($request->isJson() && ! $request->query(), 422, 'Use a JSON request body.');
        $data = $request->json()->all();
        // Laravel trims ordinary text inputs. Preserve significant whitespace in opaque secrets.
        $original = json_decode($request->getContent(), true);
        if (is_array($data['integrations'] ?? null)) {
            foreach ($data['integrations'] as $index => $item) {
                $secret = $original['integrations'][$index]['secret'] ?? null;
                if (is_string($secret) && is_array($item)) {
                    $data['integrations'][$index]['secret'] = $secret;
                }
            }
        }
        // Keep display fields plain text. Reject URL and credential material in readable metadata.
        $plain = static function (string $attribute, mixed $value, \Closure $fail): void {
            $multiline = str_ends_with($attribute, '.intro') || str_ends_with($attribute, '.scope');
            if (! is_string($value) || preg_match('~[<>]|[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]|//~', $value)
                || (! $multiline && preg_match('/[\r\n\t]/', $value))) {
                $fail('Use plain text without links or control characters.');

                return;
            }
            try {
                Studio::note($value);
            } catch (ValidationException) {
                $fail('Keep credentials out of display fields.');
            }
        };
        $rules = [
            'patch' => 'required|array:revision,site,cindy,integrations|min:2',
            'patch.revision' => 'required|integer:strict|min:0|max:9007199254740990',
            'patch.site' => ['sometimes', 'array:'.implode(',', array_keys(AdminControl::DEFAULT_SITE)), 'min:1'],
            'patch.site.brand' => ['sometimes', 'required', 'string', 'max:32', $plain],
            'patch.site.hero' => ['sometimes', 'required', 'string', 'max:80', $plain],
            'patch.site.intro' => ['sometimes', 'required', 'string', 'max:260', $plain],
            'patch.site.accent' => ['sometimes', 'required', 'string', 'regex:/\A#[0-9a-fA-F]{6}\z/'],
            'patch.site.defaultOffice' => 'sometimes|required|string|in:full,working',
            'patch.cindy' => 'sometimes|array:enabled|required_array_keys:enabled',
            'patch.cindy.enabled' => 'sometimes|boolean:strict',
            'patch.integrations' => ['sometimes', 'array', 'list', 'min:1', 'max:'.count(AdminControl::CONNECTORS)],
            'patch.integrations.*' => 'array:id,enabled,account,scope,secret,clearSecret',
            'patch.integrations.*.id' => ['required', 'string', 'distinct:strict', Rule::in(array_keys(AdminControl::CONNECTORS))],
            'patch.integrations.*.enabled' => 'required|boolean:strict',
            'patch.integrations.*.account' => ['present', 'nullable', 'string', 'max:100', $plain],
            'patch.integrations.*.scope' => ['present', 'nullable', 'string', 'max:250', $plain],
            'patch.integrations.*.secret' => 'sometimes|required|string|max:12000|regex:/\S/u',
            'patch.integrations.*.clearSecret' => 'sometimes|boolean:strict|accepted',
        ];
        foreach (['backgroundMotion', 'showArchitecture', 'showAgents', 'showTour', 'showRuns'] as $key) {
            $rules['patch.site.'.$key] = 'sometimes|boolean:strict';
        }
        $validator = Validator::make(['patch' => $data], $rules);
        // All errors use a fixed message so untrusted keys and write-only values cannot be echoed.
        abort_if($validator->fails(), 422, 'Check the control fields, values and lengths.');
        $patch = $validator->validated()['patch'];
        foreach ($patch['integrations'] ?? [] as $item) {
            abort_if(isset($item['secret'], $item['clearSecret']), 422, 'Choose either replacement or clearing.');
        }

        return response()->json($this->control->update($patch, $actor))->header('Cache-Control', 'private, no-store');
    }
}
