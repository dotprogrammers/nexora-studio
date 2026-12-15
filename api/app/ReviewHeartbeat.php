<?php

namespace App;

use Illuminate\Queue\Events\Looping;
use Illuminate\Support\Facades\Cache;
use Throwable;

/** Only the default background worker uses the Cindy socket. Never contact a model here. */
final class ReviewHeartbeat
{
    private const KEY = 'studio:review-worker:socket-access';

    private int $lastUpdate = 0;

    public function __invoke(Looping $event): void
    {
        if (! in_array('default', explode(',', (string) $event->queue), true)) {
            return;
        }

        $now = hrtime(true);
        if ($this->lastUpdate && $now - $this->lastUpdate < 15000000000) {
            return;
        }
        $this->lastUpdate = $now;
        try {
            // A normal review can take 175 seconds. Keep the receipt through one busy period.
            Cache::put(self::KEY, Studio::reviewAvailable(), 210);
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
