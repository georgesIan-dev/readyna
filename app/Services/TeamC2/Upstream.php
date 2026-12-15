<?php

namespace App\Services\TeamC2;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Shared settings for every call to the team's data server.
 */
final class Upstream
{
    public static function prepare(PendingRequest $request): PendingRequest
    {
        return $request
            ->withOptions(['proxy' => config('teamc2.proxy', '')])
            ->timeout(config('teamc2.timeout', 15))
            ->acceptJson();
    }

    /**
     * Whether the data server accepts connections. Checked with a 2-second connect and
     * remembered for 30 seconds, so when it's down pages fail (or fall back) at once
     * instead of every request waiting on it. Turned off in tests (health_check = false).
     */
    public static function dataServerUp(): bool
    {
        if (! config('teamc2.health_check', true)) {
            return true;
        }

        return Cache::remember('teamc2.data_server_up', 30, function () {
            $parts = parse_url(config('teamc2.api_url'));
            $host = $parts['host'] ?? '';
            $port = $parts['port'] ?? (($parts['scheme'] ?? 'http') === 'https' ? 443 : 80);
            $socket = @fsockopen($host, $port, $errno, $errstr, 2);
            if ($socket === false) {
                Log::warning("Team C2: data server {$host}:{$port} is not accepting connections ({$errstr}).");

                return false;
            }
            fclose($socket);

            return true;
        });
    }

    /** Thrown instead of calling the data server while it's known to be down. */
    public static function down(): \RuntimeException
    {
        return new \RuntimeException('The data server ('.config('teamc2.api_url').') is not answering.');
    }

    /** Full address of a data-server path, e.g. url('/tasks'). */
    public static function url(string $path): string
    {
        return rtrim(config('teamc2.api_url'), '/').$path;
    }

    /** What a pooled call returned: a good Response, or why not. */
    public static function failure(mixed $result): ?string
    {
        if ($result instanceof Response) {
            return $result->successful() ? null : "HTTP {$result->status()}";
        }

        return $result instanceof \Throwable ? 'not reachable' : 'no response';
    }

    public static function photoUrl(string $employeeCode): string
    {
        return str_replace('{code}', rawurlencode($employeeCode), config('teamc2.photo_url'));
    }
}
