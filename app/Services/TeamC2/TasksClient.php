<?php

namespace App\Services\TeamC2;

use Illuminate\Http\Client\Pool;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Task counts per staff member, from the data server's /tasks.
 *
 * "finishToday" is the number finished that day; "notyet" and "ongoing" are the
 * person's current open tasks (the same on every day of a range).
 */
class TasksClient
{
    /**
     * Throws when the data server can't be read.
     *
     * @return array<int, array{employee_code: string, name: string, not_yet: int, ongoing: int, finished_today: int}>
     */
    public function forDate(string $date): array
    {
        return $this->forRange($date, $date)[$date];
    }

    /**
     * Every day from $from to $to (inclusive), each with its rows. Throws when the
     * data server can't be read or couldn't load one of the days.
     *
     * @return array<string, array<int, array>>
     */
    public function forRange(string $from, string $to): array
    {
        try {
            return $this->fromDataServer($from, $to);
        } catch (\Throwable $e) {
            if (! config('teamc2.tasks.fallback_url')) {
                throw $e;
            }
            // The data server is down: ask SysDevRequest directly (one call per day, in parallel).
            Log::warning('Team C2: data server tasks failed, using SysDevRequest: '.$e->getMessage());

            return $this->fromSysDevRequest($from, $to);
        }
    }

    /** SysDevRequest's getStaffOutput: POST {date, section, team} → the same rows, one day per call. */
    private function fromSysDevRequest(string $from, string $to): array
    {
        $dates = [];
        for ($d = $from; $d <= $to; $d = date('Y-m-d', strtotime($d.' +1 day'))) {
            $dates[] = $d;
        }
        $body = fn (string $d) => ['date' => $d, 'section' => config('teamc2.tasks.section'), 'team' => config('teamc2.tasks.team')];

        $responses = Http::pool(fn (Pool $pool) => array_map(
            fn (string $d) => Upstream::prepare($pool->as($d))->post(config('teamc2.tasks.fallback_url'), $body($d)),
            $dates,
        ));

        $out = [];
        foreach ($dates as $d) {
            $result = $responses[$d] ?? null;
            if ($error = Upstream::failure($result)) {
                throw new \RuntimeException("SysDevRequest failed for {$d}: {$error}");
            }
            $rows = $result->json();
            if (! is_array($rows)) {
                throw new \UnexpectedValueException("SysDevRequest reply for {$d} was not a list.");
            }
            $out[$d] = $this->rows($rows);
        }

        return $out;
    }

    private function rows(array $rows): array
    {
        return collect($rows)
            ->filter(fn ($row) => is_array($row))
            ->map(fn (array $row) => [
                'employee_code' => trim((string) ($row['employeeID'] ?? '')),
                'name' => trim((string) ($row['FullName'] ?? '')),
                'not_yet' => (int) ($row['notyet'] ?? 0),
                'ongoing' => (int) ($row['ongoing'] ?? 0),
                'finished_today' => (int) ($row['finishToday'] ?? 0),
            ])
            ->values()
            ->all();
    }

    private function fromDataServer(string $from, string $to): array
    {
        if (! Upstream::dataServerUp()) {
            throw Upstream::down();
        }
        $team = (string) config('teamc2.tasks.team');

        $reply = Upstream::prepare(Http::acceptJson())
            ->retry(2, 300)
            ->get(Upstream::url('/tasks'), [
                'from' => $from,
                'to' => $to,
                'section' => config('teamc2.tasks.section'),
                'teams' => $team,
            ])
            ->throw()
            ->json();

        if (! is_array($reply) || ! is_array($reply['days'] ?? null)) {
            throw new \UnexpectedValueException('Task reply had no "days".');
        }
        // The server lists what it couldn't load; don't show that as "no tasks".
        if (! empty($reply['failed'])) {
            throw new \RuntimeException('Task server could not load '.json_encode($reply['failed']));
        }

        $out = [];
        for ($d = $from; $d <= $to; $d = date('Y-m-d', strtotime($d.' +1 day'))) {
            $rows = $reply['days'][$d][$team] ?? [];
            $out[$d] = $this->rows(is_array($rows) ? $rows : []);
        }

        return $out;
    }
}
