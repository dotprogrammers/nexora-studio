<?php

namespace App;

use Illuminate\Queue\Events\Looping;
use Illuminate\Support\Facades\Cache;
use Throwable;

/** Count the queue that actually handles assignment reviews. Never contact a model here. */
final class ReviewHeartbeat
{
    private const KEY = 'studio:review-worker:media:socket-access';

    private int $lastUpdate = 0;

    public function __invoke(Looping $event): void
    {
        if (! in_array(\App\Jobs\ReviewPlan::QUEUE, explode(',', (string) $event->queue), true)) {
            return;
        }

        $now = hrtime(true);
        if ($this->lastUpdate && $now - $this->lastUpdate < 15000000000) {
            return;
        }
        $this->lastUpdate = $now;
        try {
            // The same queue can spend up to 235 seconds rendering a private briefing.
            Cache::put(self::KEY, Studio::reviewAvailable(), 270);
        } catch (Throwable) {
            // An unavailable cache should never interrupt the worker loop.
        }
    }

    public static function available(): bool
    {
        try {
            return Cache::get(self::KEY) === true;
        } catch (Throwable) {
            return false;
        }
    }
}
