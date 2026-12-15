<?php

namespace Tests\Feature;

use App\Engineering\DeploymentPlanner;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use Tests\TestCase;

/**
 * Deterministic deployment planning only: no runner, network or receipt may
 * ever become a side effect of DeploymentPlanner::plan().
 */
final class DeploymentPlanTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
    }

    private function fieldworkSpec(): array
    {
        $json = file_get_contents(base_path('../web/public/examples/fieldwork-blueprint.json'));
        $spec = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        // Match the normalized shape Blueprint::analyze() emits.
        foreach ($spec['services'] as &$service) {
            $service += ['dependsOn' => [], 'store' => 'none', 'protocol' => 'http'];
        }
        unset($service);

        return $spec;
    }

    private function policy(array $overrides = []): array
    {
        return array_replace([
            'targets' => [
                ['id' => 'linux', 'label' => 'Linux staging', 'environment' => 'development', 'enabled' => true],
                ['id' => 'containers', 'label' => 'Container staging', 'environment' => 'staging', 'enabled' => true],
                ['id' => 'web', 'label' => 'Web production', 'environment' => 'production', 'enabled' => true],
            ],
            'require_approval_for_production' => true,
            'rollback_enabled' => true,
        ], $overrides);
    }

    private function rejected(array $spec, array $policy, ?string $reason = null): void
    {
        try {
            DeploymentPlanner::plan($spec, $policy);
            $this->fail('Invalid deployment input was accepted.');
        } catch (InvalidArgumentException $exception) {
            $this->assertStringNotContainsString('synthetic-marker', $exception->getMessage());
            if ($reason !== null) {
                $this->assertStringContainsString($reason, $exception->getMessage());
            }
        }
    }

    public function test_fieldwork_spec_yields_three_ordered_stages_dependency_safe_waves_and_pending_receipts(): void
    {
        $plan = DeploymentPlanner::plan($this->fieldworkSpec(), $this->policy());

        $this->assertSame(['digest', 'stages', 'blockers', 'receipts'], array_keys($plan));
        $this->assertMatchesRegularExpression('/\A[0-9a-f]{64}\z/', $plan['digest']);
        $this->assertSame(
            [['development', 'linux'], ['staging', 'containers'], ['production', 'web']],
            array_map(fn ($s) => [$s['environment'], $s['target']], $plan['stages'])
        );
        $expectedWaves = [['identity', 'reporting'], ['observations', 'media'], ['synchronization'], ['field-gateway']];
        foreach ($plan['stages'] as $stage) {
            $this->assertSame(['environment', 'target', 'label', 'services', 'waves', 'requires_approval', 'artifact_verification', 'rollback'], array_keys($stage));
            $this->assertSame(['identity', 'observations', 'media', 'synchronization', 'field-gateway', 'reporting'], $stage['services']);
            $this->assertSame($expectedWaves, $stage['waves']);
            $this->assertTrue($stage['rollback']);
        }
        $this->assertFalse($plan['stages'][0]['requires_approval']);
        $this->assertFalse($plan['stages'][1]['requires_approval']);
        $this->assertTrue($plan['stages'][2]['requires_approval']);

        // reporting is a java worker: design-only, never substituted. Everything else is a starter.
        $designOnly = array_values(array_filter($plan['blockers'], fn ($b) => $b['code'] === 'design-only-service'));
        $this->assertSame(['reporting'], array_column($designOnly, 'service'));
        $verification = $plan['stages'][0]['artifact_verification'];
        $this->assertSame(['service', 'mode', 'ready'], array_keys($verification[0]));
        $byService = array_column($verification, null, 'service');
        foreach (['identity', 'observations', 'media', 'synchronization', 'field-gateway'] as $id) {
            $this->assertSame(['service' => $id, 'mode' => 'starter', 'ready' => true], $byService[$id]);
        }
        $this->assertSame(['service' => 'reporting', 'mode' => 'design-only', 'ready' => false], $byService['reporting']);

        $this->assertNotEmpty($plan['receipts']);
        foreach ($plan['receipts'] as $receipt) {
            $this->assertSame(['name', 'required', 'evidence'], array_keys($receipt));
            $this->assertTrue($receipt['required']);
            $this->assertSame('pending', $receipt['evidence'], 'A plan must never manufacture a passed receipt.');
        }
        $names = array_column($plan['receipts'], 'name');
        $this->assertContains('stage-production-web-approval', $names);
        $this->assertContains('stage-development-linux-rollback-rehearsal', $names);
        Http::assertNothingSent();
    }

    public function test_digest_is_stable_and_depends_on_spec_and_policy(): void
    {
        $spec = $this->fieldworkSpec();
        $first = DeploymentPlanner::plan($spec, $this->policy());
        $this->assertSame($first, DeploymentPlanner::plan($spec, $this->policy()));
        $reordered = $this->policy();
        $reordered['targets'] = array_reverse($reordered['targets']);
        // Declaration order is part of the signed policy input: stages are identical, digest differs.
        $reorderedPlan = DeploymentPlanner::plan($spec, $reordered);
        $this->assertSame($first['stages'], $reorderedPlan['stages']);
        $this->assertNotSame($first['digest'], $reorderedPlan['digest']);
        $changed = $this->policy(['rollback_enabled' => false]);
        $this->assertNotSame($first['digest'], DeploymentPlanner::plan($spec, $changed)['digest']);
        $spec['services'][0]['stack'] = 'node';
        $this->assertNotSame($first['digest'], DeploymentPlanner::plan($spec, $this->policy())['digest']);
    }

    public function test_disabled_and_unknown_targets_are_excluded_from_stages_and_reported_as_blockers(): void
    {
        $policy = $this->policy();
        $policy['targets'][1]['enabled'] = false; // containers staging disabled; linux dev + web prod remain
        $plan = DeploymentPlanner::plan($this->fieldworkSpec(), $policy);
        $this->assertSame(['linux', 'web'], array_column($plan['stages'], 'target'));
        $codes = array_column($plan['blockers'], 'code');
        $this->assertContains('disabled-target', $codes);
        // Fieldwork requests windows, macos, android and ios with no policy environment at all.
        $unknown = array_values(array_filter($plan['blockers'], fn ($b) => $b['code'] === 'unknown-target'));
        $this->assertCount(4, $unknown);
        foreach ($unknown as $blocker) {
            $this->assertMatchesRegularExpression('/Target (windows|macos|android|ios) is requested/', $blocker['detail']);
        }
    }

    public function test_production_without_approval_policy_is_a_blocker_and_needs_no_approval_receipt(): void
    {
        $plan = DeploymentPlanner::plan($this->fieldworkSpec(), $this->policy(['require_approval_for_production' => false]));
        $codes = array_column($plan['blockers'], 'code');
        $this->assertContains('production-approval-policy-missing', $codes);
        $this->assertFalse($plan['stages'][2]['requires_approval']);
        $this->assertNotContains('stage-production-web-approval', array_column($plan['receipts'], 'name'));
    }

    public function test_custom_stack_and_dependent_service_stay_design_only(): void
    {
        $spec = $this->fieldworkSpec();
        $spec['services'][] = ['id' => 'zig-importer', 'stack' => 'zig', 'dependsOn' => [], 'store' => 'none', 'protocol' => 'http'];
        $spec['services'][] = ['id' => 'zig-consumer', 'stack' => 'node', 'dependsOn' => ['zig-importer'], 'store' => 'none', 'protocol' => 'http'];
        $plan = DeploymentPlanner::plan($spec, $this->policy());
        $byService = array_column($plan['stages'][0]['artifact_verification'], null, 'service');
        $this->assertSame('design-only', $byService['zig-importer']['mode']);
        $this->assertSame('design-only', $byService['zig-consumer']['mode'], 'A dependent of a design-only service has no runnable artifact.');
        $blocked = array_column(array_values(array_filter($plan['blockers'], fn ($b) => $b['code'] === 'design-only-service')), 'service');
        $this->assertContains('zig-importer', $blocked);
        $this->assertContains('zig-consumer', $blocked);
        $consumer = array_values(array_filter($plan['blockers'], fn ($b) => $b['service'] === 'zig-consumer'))[0];
        $this->assertStringContainsString('dependency zig-importer is design-only', $consumer['detail']);
    }

    public function test_malformed_spec_and_policy_are_rejected_without_echoing_input(): void
    {
        $spec = $this->fieldworkSpec();
        $policy = $this->policy();

        $badPolicy = $policy;
        $badPolicy['targets'][0]['environment'] = 'qa-synthetic-marker';
        $this->rejected($spec, $badPolicy, 'environment');
        $this->rejected($spec, $this->policy(['targets' => []]), 'list');
        $this->rejected($spec, $policy + ['secret' => 'synthetic-marker']);
        $this->rejected($spec, $this->policy(['rollback_enabled' => 'yes-synthetic-marker']), 'booleans');

        $duplicateTarget = $policy;
        $duplicateTarget['targets'][] = $policy['targets'][0];
        $this->rejected($spec, $duplicateTarget, 'repeats');

        $missingStack = $spec;
        unset($missingStack['services'][0]['stack']);
        $this->rejected($missingStack, $policy);

        $cycle = $spec;
        $cycle['services'][0]['dependsOn'] = ['field-gateway'];
        $this->rejected($cycle, $policy, 'cycle');

        $extra = $spec;
        $extra['services'][0]['command'] = 'synthetic-marker';
        $this->rejected($extra, $policy);

        $this->rejected($spec, ['targets' => $policy['targets']], 'missing or unexpected');
        Http::assertNothingSent();
    }
}
