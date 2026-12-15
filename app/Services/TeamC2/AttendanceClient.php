<?php

namespace App\Services\TeamC2;

use Illuminate\Http\Client\Pool;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Time-in records from the data server's /hris/logtimes (one call per day for everyone).
 *
 * - Timed in                         → present.
 * - No time-in on a regular work day → absent (LEAVEDESCRIPTION says why: Vacation, AWOL…).
 *   Today, "AWOL" only means they haven't timed in yet.
 * - No time-in on a rest day/holiday → day off (absent = false, off = true).
 * - No record, or the server failed  → unknown (absent = null). Never guessed.
 */
class AttendanceClient
{
    /** OTCODE of a regular work day; anything else (Sunday/Restday, holidays) is a day off. */
    private const WORK_DAY = 'RD';

    /** Past days hardly change, so the month view keeps them for a while. */
    private const PAST_DAY_CACHE_SECONDS = 6 * 3600;

    /**
     * @param  array<string, array>  $members  keyed by member key, each with employee_code
     * @return array<string, array{ok: bool, absent: ?bool, off: bool, record: array, error: ?string}>
     */
    public function forDate(array $members, string $date): array
    {
        $codes = $this->codes($members);

        $error = null;
        $byCode = [];
        try {
            if (! Upstream::dataServerUp()) {
                throw Upstream::down();
            }
            $byCode = $this->byCode(
                Upstream::prepare(Http::acceptJson())
                    ->retry(2, 300)
                    ->get(Upstream::url('/hris/logtimes'), ['date' => $date, 'codes' => $codes])
                    ->throw()
                    ->json()
            );
        } catch (\Throwable $e) {
            $error = 'not reachable';
            Log::warning("Team C2: attendance for {$date} failed: ".$e->getMessage());
        }

        $team = config('teamc2.team_info');
        $out = [];
        foreach ($members as $key => $member) {
            $raw = $byCode[$member['employee_code']] ?? null;
            $day = $this->classify($raw, $date);

            $out[$key] = [
                'ok' => $error === null,
                'absent' => $day['absent'],
                'off' => $day['off'],
                'record' => [
                    'log_date' => $date,
                    'department' => $raw['DEPTDESC'] ?? $team['department'],
                    'section' => $raw['SECTIONDESC'] ?? $team['section'],
                    'team' => $raw['TEAMDESC'] ?? $team['team'],
                    'leave_description' => $day['leave'],
                    'time_in' => $day['time_in'],
                    'time_out' => $day['time_out'],
                    'late' => $day['late'],
                    'work_from_home' => $day['wfh'],
                ],
                'error' => $error ?? ($raw === null ? 'no record' : null),
            ];
        }

        return $out;
    }

    /**
     * Each member's attendance for every day in [$from, $to], fetched in parallel.
     * Past days are cached; days the server failed for are listed in "failed".
     *
     * @param  array<string, array>  $members  keyed by member key
     * @return array{members: array<string, array<string, array>>, failed: string[]}
     */
    public function forRange(array $members, string $from, string $to): array
    {
        $codes = $this->codes($members);
        $today = $this->today();
        $dates = [];
        for ($d = $from; $d <= $to; $d = date('Y-m-d', strtotime($d.' +1 day'))) {
            $dates[] = $d;
        }

        $cacheKey = fn (string $d) => 'teamc2.logtimes.'.$d.'.'.md5($codes);
        $rowsByDate = [];
        $missing = [];
        foreach ($dates as $d) {
            $cached = $d < $today ? Cache::get($cacheKey($d)) : null;
            is_array($cached) ? $rowsByDate[$d] = $cached : $missing[] = $d;
        }

        $failed = [];
        if ($missing && ! Upstream::dataServerUp()) {
            $failed = $missing;
        } elseif ($missing) {
            $responses = Http::pool(fn (Pool $pool) => array_map(
                fn (string $d) => Upstream::prepare($pool->as($d))
                    ->get(Upstream::url('/hris/logtimes'), ['date' => $d, 'codes' => $codes]),
                $missing,
            ));
            foreach ($missing as $d) {
                $result = $responses[$d] ?? null;
                $error = Upstream::failure($result);
                if ($error === null && ! is_array($result->json())) {
                    $error = 'unexpected reply';
                }
                if ($error !== null) {
                    Log::warning("Team C2: attendance for {$d} failed: {$error}");
                    $failed[] = $d;

                    continue;
                }
                $rowsByDate[$d] = $this->byCode($result->json());
                if ($d < $today) {
                    Cache::put($cacheKey($d), $rowsByDate[$d], self::PAST_DAY_CACHE_SECONDS);
                }
            }
        }

        $out = [];
        foreach ($members as $key => $member) {
            foreach ($dates as $d) {
                $out[$key][$d] = isset($rowsByDate[$d])
                    ? $this->classify($rowsByDate[$d][$member['employee_code']] ?? null, $d)
                    : null; // that day couldn't be loaded
            }
        }

        return ['members' => $out, 'failed' => $failed];
    }

    private function codes(array $members): string
    {
        return collect($members)->pluck('employee_code')->filter()->unique()->values()->implode(',');
    }

    private function today(): string
    {
        return Carbon::now(config('teamc2.timezone', 'Asia/Manila'))->format('Y-m-d');
    }

    /** @return array<string, array> raw rows keyed by employee code */
    private function byCode(mixed $rows): array
    {
        if (! is_array($rows)) {
            throw new \UnexpectedValueException('unexpected reply');
        }
        $out = [];
        foreach ($rows as $row) {
            if (is_array($row) && isset($row['EMPLCODE'])) {
                $out[trim((string) $row['EMPLCODE'])] = $row;
            }
        }

        return $out;
    }

    /**
     * One person's day.
     *
     * @return array{absent: ?bool, off: bool, leave: ?string, time_in: ?string, time_out: ?string, late: bool, wfh: bool}
     */
    private function classify(?array $raw, string $date): array
    {
        $timeIn = ($raw['TIMEIN'] ?? null) ?: null;
        $leave = ($raw['LEAVEDESCRIPTION'] ?? null) ?: null;
        $off = false;

        if ($raw === null) {
            $absent = null;
            $leave = null;
        } elseif ($timeIn) {
            $absent = false;
            $leave = null;
        } elseif (($raw['OTCODE'] ?? self::WORK_DAY) !== self::WORK_DAY) {
            $absent = false;
            $off = true;
            $leave = ($raw['OTCODEDESCRIPTION'] ?? null) ?: 'Day off';
        } else {
            $absent = true;
            if ($date === $this->today() && strtoupper((string) $leave) === 'AWOL') {
                $leave = 'No time-in yet';
            }
        }

        return [
            'absent' => $absent,
            'off' => $off,
            'leave' => $leave,
            'time_in' => $timeIn,
            'time_out' => ($raw['TIMEOUT'] ?? null) ?: null,
            'late' => (bool) ($raw['ISLATE'] ?? false),
            'wfh' => ! empty($raw['ISWFH']),
        ];
    }
}
