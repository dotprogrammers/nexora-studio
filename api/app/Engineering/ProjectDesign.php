<?php

namespace App\Engineering;

use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** Map a validated project design to local planning tasks. Never send its contents to the model route. */
final class ProjectDesign
{
    public static function read(Request $request): ?array
    {
        if ($request->query->has('blueprint') || $request->hasFile('blueprint')) {
            throw ValidationException::withMessages(['blueprint' => 'Include the service design as JSON text in the request body.']);
        }
        $raw = $request->input('blueprint');
        if ($raw === null || $raw === '') {
            return null;
        }
        if (!is_string($raw)) {
            throw ValidationException::withMessages(['blueprint' => 'The service design must be a JSON string.']);
        }

        return Blueprint::fromJson($raw);
    }

    public static function assignments(array $analysis): array
    {
        $spec = $analysis['spec'];
        $count = count($spec['services']);
        $waves = count($analysis['waves']);
        $checks = count($analysis['checks']);
        $tasks = [
            'Software Architect' => "Review boundaries and dependency order for $count service(s) in $waves build wave(s). Resolve the recorded design questions.",
            'Software Engineer' => 'Prepare source modules, dependency locks and a reproducible build for each selected stack.',
            'Backend' => 'Implement versioned service contracts. Document timeouts, error handling, authorization and idempotency.',
        ];
        if (array_diff(array_column($spec['services'], 'store'), ['none'])) {
            $tasks['Database Management'] = 'Assign data ownership and plan migrations, rollback, retention and restore checks by service.';
        }
        if (array_intersect($spec['targets'], ['android','ios'])) {
            $tasks['Mobile App Development'] = 'Verify client compatibility, offline synchronization, device permissions and signed builds.';
        }
        if (in_array('web', $spec['targets'], true)) {
            $tasks['Frontend'] = 'Check API compatibility, browser behavior, loading states and recovery when a service is unavailable.';
        }
        if ($spec['events']) {
            $tasks['Backend'] .= ' Specify event schemas, ordering, deduplication and replay behavior.';
        }
        $tasks['DevOps'] = 'Plan a separate build and test job per stack and target. Record immutable artifacts and promotion decisions.';
        $tasks['Site Reliability Engineer'] = 'Define health checks, traces, alert thresholds, failure isolation, rollout and recovery evidence.';
        $tasks['SQA'] = "Collect evidence for $checks proposed acceptance checks. Test service contracts and interoperability on the requested targets.";

        return $tasks;
    }
}
