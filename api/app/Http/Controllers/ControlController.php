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
        if (is_array($data['ai']['providers'] ?? null)) {
            foreach ($data['ai']['providers'] as $index => $item) {
                $key = $original['ai']['providers'][$index]['api_key'] ?? null;
                if (is_string($key) && is_array($item)) {
                    $data['ai']['providers'][$index]['api_key'] = $key;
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
        // JSON spellings such as 1e999 decode to INF; cap input must stay finite.
        $finite = static function (string $attribute, mixed $value, \Closure $fail): void {
            if ($value !== null && ! is_finite((float) $value)) {
                $fail('Keep spending caps finite numbers.');
            }
        };
        $identifier = static function (string $attribute, mixed $value, \Closure $fail): void {
            if (! is_string($value) || mb_strlen($value) > 120 || ! preg_match('/\A[A-Za-z0-9][A-Za-z0-9._-]*\z/', $value)) {
                $fail('Use short identifiers with letters, digits, dots, dashes or underscores.');
            }
        };
        $temperature = static function (string $attribute, mixed $value, \Closure $fail): void {
            if ($value !== null && (! is_numeric($value) || ! is_finite((float) $value))) {
                $fail('Use a finite temperature from 0 to 2.');
            }
        };
        $baseUrl = static function (string $attribute, mixed $value, \Closure $fail) use ($data): void {
            $kind = null;
            if (preg_match('/\Apatch\.ai\.providers\.(\d+)\.base_url\z/', $attribute, $match)) {
                $kind = $data['ai']['providers'][$match[1]]['kind'] ?? null;
            }
            if (! AdminControl::validAiBaseUrl($value, is_string($kind) ? $kind : null)) {
                $fail('Use a valid http or https URL. Cindy providers require a loopback http URL without credentials.');
            }
        };
        $rules = [
            'patch' => 'required|array:revision,site,cindy,ai,integrations,grants,limits,deployment,copy|min:2',
            'patch.revision' => 'required|integer:strict|min:0|max:9007199254740990',
            'patch.site' => ['sometimes', 'array:'.implode(',', array_keys(AdminControl::DEFAULT_SITE)), 'min:1'],
            'patch.site.brand' => ['sometimes', 'required', 'string', 'max:32', $plain],
            'patch.site.hero' => ['sometimes', 'required', 'string', 'max:80', $plain],
            'patch.site.intro' => ['sometimes', 'required', 'string', 'max:260', $plain],
            'patch.site.accent' => ['sometimes', 'required', 'string', 'regex:/\A#[0-9a-fA-F]{6}\z/'],
            'patch.site.defaultOffice' => 'sometimes|required|string|in:full',
            'patch.cindy' => 'sometimes|array:enabled|required_array_keys:enabled',
            'patch.cindy.enabled' => 'sometimes|boolean:strict',
            'patch.ai' => 'sometimes|array:default_provider,default_model,providers|min:1',
            'patch.ai.default_provider' => ['sometimes', 'present', 'nullable', 'string', 'max:60', 'regex:/\A[A-Za-z0-9][A-Za-z0-9._-]{0,59}\z/'],
            'patch.ai.default_model' => ['sometimes', 'present', 'nullable', 'string', 'max:120'],
            'patch.ai.providers' => ['sometimes', 'array', 'list', 'min:1', 'max:20'],
            'patch.ai.providers.*' => 'array:id,label,kind,base_url,enabled,models,api_key,clear_key',
            'patch.ai.providers.*.id' => 'required|string|max:60|distinct:strict|regex:/\A[A-Za-z0-9][A-Za-z0-9._-]{0,59}\z/',
            'patch.ai.providers.*.label' => ['required', 'string', 'max:80', $plain],
            'patch.ai.providers.*.kind' => 'required|string|in:'.implode(',', AdminControl::AI_KINDS),
            'patch.ai.providers.*.base_url' => ['required', 'string', 'max:300', $baseUrl],
            'patch.ai.providers.*.enabled' => 'required|boolean:strict',
            'patch.ai.providers.*.models' => ['present', 'array', 'list', 'max:80'],
            'patch.ai.providers.*.models.*' => 'array:id,label,vision,context_window,max_output,temperature,enabled',
            'patch.ai.providers.*.models.*.id' => ['required', 'string', 'max:120', 'regex:/\S/u', $plain],
            'patch.ai.providers.*.models.*.label' => ['required', 'string', 'max:120', $plain],
            'patch.ai.providers.*.models.*.vision' => 'required|boolean:strict',
            'patch.ai.providers.*.models.*.context_window' => 'required|integer:strict|min:0|max:2000000',
            'patch.ai.providers.*.models.*.max_output' => 'required|integer:strict|min:0|max:500000',
            'patch.ai.providers.*.models.*.temperature' => ['present', 'nullable', 'numeric', 'min:0', 'max:2', $temperature],
            'patch.ai.providers.*.models.*.enabled' => 'required|boolean:strict',
            'patch.ai.providers.*.api_key' => 'sometimes|required|string|max:12000|regex:/\S/u',
            'patch.ai.providers.*.clear_key' => 'sometimes|boolean:strict|accepted',
            'patch.integrations' => ['sometimes', 'array', 'list', 'min:1', 'max:'.count(AdminControl::CONNECTORS)],
            'patch.integrations.*' => 'array:id,enabled,account,scope,secret,clearSecret',
            'patch.integrations.*.id' => ['required', 'string', 'distinct:strict', Rule::in(array_keys(AdminControl::CONNECTORS))],
            'patch.integrations.*.enabled' => 'required|boolean:strict',
            'patch.integrations.*.account' => ['present', 'nullable', 'string', 'max:100', $plain],
            'patch.integrations.*.scope' => ['present', 'nullable', 'string', 'max:250', $plain],
            'patch.integrations.*.secret' => 'sometimes|required|string|max:12000|regex:/\S/u',
            'patch.integrations.*.clearSecret' => 'sometimes|boolean:strict|accepted',
            'patch.grants' => 'sometimes|array:roles,connectors|min:1',
            'patch.grants.roles' => ['sometimes', 'array', 'list', 'min:1', 'max:64'],
            'patch.grants.roles.*' => 'array:id,label,enabled',
            'patch.grants.roles.*.id' => ['required', 'string', 'max:120', 'distinct:strict', $identifier],
            'patch.grants.roles.*.label' => ['required', 'string', 'max:120', $plain],
            'patch.grants.roles.*.enabled' => 'required|boolean:strict',
            'patch.grants.connectors' => ['sometimes', 'array', 'list', 'min:1', 'max:'.count(AdminControl::CONNECTORS)],
            'patch.grants.connectors.*' => 'array:id,enabled,scope',
            'patch.grants.connectors.*.id' => ['required', 'string', 'distinct:strict', Rule::in(array_keys(AdminControl::CONNECTORS))],
            'patch.grants.connectors.*.enabled' => 'required|boolean:strict',
            'patch.grants.connectors.*.scope' => ['sometimes', 'present', 'nullable', 'string', 'max:120', $plain],
            'patch.limits' => 'sometimes|array:spend_cap_usd_per_project,spend_cap_usd_per_month,max_concurrent_jobs|min:1',
            'patch.limits.spend_cap_usd_per_project' => ['sometimes', 'present', 'nullable', 'numeric', 'min:0', $finite],
            'patch.limits.spend_cap_usd_per_month' => ['sometimes', 'present', 'nullable', 'numeric', 'min:0', $finite],
            'patch.limits.max_concurrent_jobs' => 'sometimes|integer:strict|min:1|max:100',
            'patch.deployment' => 'sometimes|array:targets,require_approval_for_production,rollback_enabled|min:1',
            'patch.deployment.targets' => ['sometimes', 'array', 'list', 'max:16'],
            'patch.deployment.targets.*' => 'array:id,label,environment,enabled',
            'patch.deployment.targets.*.id' => ['required', 'string', 'max:120', 'distinct:strict', $identifier],
            'patch.deployment.targets.*.label' => ['required', 'string', 'max:120', $plain],
            'patch.deployment.targets.*.environment' => ['required', 'string', 'in:development,staging,production'],
            'patch.deployment.targets.*.enabled' => 'required|boolean:strict',
            'patch.deployment.require_approval_for_production' => 'sometimes|boolean:strict',
            'patch.deployment.rollback_enabled' => 'sometimes|boolean:strict',
            'patch.copy' => 'sometimes|array:'.implode(',', array_keys(AdminControl::DEFAULT_COPY)).'|min:1',
        ];
        foreach (array_keys(AdminControl::DEFAULT_COPY) as $key) {
            $rules['patch.copy.'.$key] = ['sometimes', 'required', 'string', 'max:260', $plain];
        }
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
        if (isset($patch['ai'])) {
            $ai = $patch['ai'];
            foreach ($ai['providers'] ?? [] as $provider) {
                abort_if(isset($provider['api_key'], $provider['clear_key']), 422, 'Choose either replacement or clearing.');
                $modelIds = array_column($provider['models'] ?? [], 'id');
                abort_if(count($modelIds) !== count(array_unique($modelIds)), 422, 'Check the control fields, values and lengths.');
            }
            $current = $this->control->ai();
            $providers = $ai['providers'] ?? array_map(
                static fn (array $provider) => ['id' => $provider['id'], 'models' => $provider['models']],
                $current['providers']
            );
            $defaultProvider = array_key_exists('default_provider', $ai) ? $ai['default_provider'] : $current['default_provider'];
            $defaultModel = array_key_exists('default_model', $ai) ? $ai['default_model'] : $current['default_model'];
            $selected = null;
            foreach ($providers as $provider) {
                if ($provider['id'] === $defaultProvider) {
                    $selected = $provider;
                    break;
                }
            }
            abort_if($defaultProvider !== null && $selected === null, 422, 'Check the control fields, values and lengths.');
            if ($defaultModel !== null) {
                abort_if($selected === null, 422, 'Check the control fields, values and lengths.');
                $enabled = false;
                foreach ($selected['models'] as $model) {
                    if ($model['id'] === $defaultModel && ($model['enabled'] ?? false) === true) {
                        $enabled = true;
                        break;
                    }
                }
                abort_unless($enabled, 422, 'Check the control fields, values and lengths.');
            }
        }

        return response()->json($this->control->update($patch, $actor))->header('Cache-Control', 'private, no-store');
    }

    public function audit(Request $request): mixed
    {
        $this->administrator($request);
        // Empty-string conversion has already run by the time the controller
        // executes, so `?format=` arrives as null. Detect it from the raw
        // query string instead of the converted bag.
        $rawQuery = (string) parse_url($request->fullUrl(), PHP_URL_QUERY);
        $hasFormat = (bool) preg_match('/(?:^|&)format(?:=|&|$)/', $rawQuery);
        $format = $hasFormat ? $request->query->get('format') : null;
        abort_unless($format === 'json' || $format === 'csv' || ($format === null && ! $hasFormat), 422, 'Use format=json or format=csv.');
        $rows = $this->control->auditExport();
        if ($format !== 'csv') {
            return response()->json($rows)->header('Cache-Control', 'private, no-store');
        }
        $cell = static function (string $value): string {
            if (preg_match('/\A\\s*[=+\\-@]/', $value)) {
                $value = "'".$value;
            }

            return '"'.str_replace('"', '""', $value).'"';
        };
        $lines = ['at,actor,action'];
        foreach ($rows as $row) {
            $lines[] = implode(',', [$cell($row['at']), $cell($row['actor']), $cell($row['action'])]);
        }

        return response(implode("\r\n", $lines)."\r\n", 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="studio-audit.csv"',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
