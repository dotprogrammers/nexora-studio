<?php

namespace App;

use Illuminate\Support\Facades\Http;

/**
 * Outbound client for the agent layer at AGENT_URL (default http://127.0.0.1:8461, the
 * Nexora agent service on the same host; see infra/nexora-agent.service).
 *
 * The payload may carry a decrypted provider api_key. It is sent only in the
 * request body to the agent endpoint and is never returned, logged or echoed.
 */
class AgentClient
{
    public const UNAVAILABLE = 'The agent layer is unavailable right now. Your prompt was not sent. Try again.';

    /**
     * POST /v1/prompt. Returns ['text' => string, 'usage' => array, 'model' => ?string]
     * or null for any non-200, timeout, connection error or malformed body.
     */
    public function prompt(array $payload): ?array
    {
        $base = rtrim((string) env('AGENT_URL', 'http://127.0.0.1:8461'), '/');
        $token = (string) env('AGENT_TOKEN', '');

        try {
            $response = Http::withToken($token)
                ->acceptJson()
                ->timeout(150)
                ->withoutRedirecting()
                ->post($base.'/v1/prompt', $payload);
        } catch (\Throwable) {
            // Connection error, timeout or transport failure: never surface details
            // (they may include the request) and never persist a partial turn.
            return null;
        }

        if ($response->status() !== 200) {
            return null;
        }

        try {
            $data = $response->json();
        } catch (\Throwable) {
            return null;
        }

        if (! is_array($data)) {
            return null;
        }

        $text = $data['text'] ?? null;
        if (! is_string($text) || trim($text) === '') {
            return null;
        }

        $usage = is_array($data['usage'] ?? null) ? $data['usage'] : [];
        $model = is_string($data['model'] ?? null) && trim($data['model']) !== '' ? $data['model'] : null;

        return ['text' => $text, 'usage' => $usage, 'model' => $model];
    }
}
