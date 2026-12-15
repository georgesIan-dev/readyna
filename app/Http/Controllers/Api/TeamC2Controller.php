<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\TeamC2\AttendanceClient;
use App\Services\TeamC2\PushEventsClient;
use App\Services\TeamC2\TasksClient;
use App\Services\TeamC2\Upstream;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;

class TeamC2Controller extends Controller
{
    public function __construct(
        private PushEventsClient $gitlab,
        private TasksClient $tasks,
        private AttendanceClient $attendance,
    ) {
    }

    /** GET /api/status — is the data server up? (checked at most every 30 seconds) */
    public function status(): JsonResponse
    {
        return response()->json([
            'data_server' => [
                'url' => config('teamc2.api_url'),
                'up' => Upstream::dataServerUp(),
                'tasks_fallback' => (bool) config('teamc2.tasks.fallback_url'),
            ],
        ]);
    }

    /** GET /api/members */
    public function members(): JsonResponse
    {
        return response()->json(['members' => $this->memberList()]);
    }

    /** GET /api/commits?date=YYYY-MM-DD — each member's commit count on that day. */
    public function commits(Request $request): JsonResponse
    {
        $date = $this->date($request);
        $calendars = $this->gitlab->calendars($this->config(), $date);

        // The 7 days ending on the chosen date, oldest first.
        $week = collect(range(6, 0))
            ->map(fn (int $back) => Carbon::createFromFormat('!Y-m-d', $date)->subDays($back)->format('Y-m-d'));

        $members = collect($this->memberList())->map(function (array $m) use ($calendars, $date, $week) {
            $c = $calendars[$m['key']];

            return $m + [
                'ok' => $c['ok'],
                'commits' => $c['ok'] ? ($c['calendar'][$date] ?? 0) : null,
                'recent' => $c['ok']
                    ? $week->map(fn (string $d) => ['date' => $d, 'commits' => $c['calendar'][$d] ?? 0])->all()
                    : [],
                'error' => $c['error'],
            ];
        });

        return response()->json(['date' => $date, 'members' => $members->values()]);
    }

    /** GET /api/commits/{member} — one member's full contribution calendar. */
    public function calendar(string $member): JsonResponse
    {
        $config = $this->config();
        abort_unless(isset($config[$member]), 404, 'Unknown team member.');

        try {
            $calendar = $this->gitlab->calendar((int) $config[$member]['gitlab_id']);
        } catch (RequestException $e) {
            if ($e->response->status() === 404) {
                return response()->json([
                    'message' => "GitLab has no user with ID {$config[$member]['gitlab_id']} for {$config[$member]['name']}. "
                        .'Check gitlab_id in config/teamc2.php.',
                    'reason' => PushEventsClient::NOT_FOUND,
                ], 404);
            }

            return $this->upstreamFailed('GitLab', $e);
        } catch (\Throwable $e) {
            return $this->upstreamFailed('GitLab', $e);
        }

        return response()->json([
            'member' => $this->present($member, $config[$member]),
            // Force an object even when empty, so the browser always gets a map.
            'calendar' => (object) $calendar,
        ]);
    }

    /** GET /api/tasks?date= — task counts per member, with that day's attendance. */
    public function tasks(Request $request): JsonResponse
    {
        $date = $this->date($request);

        try {
            $rows = $this->tasks->forDate($date);
        } catch (\Throwable $e) {
            return $this->upstreamFailed('the task server', $e);
        }

        // Look up attendance for everyone the task server lists (it can include people
        // outside the configured team), keyed by employee code.
        $people = collect($rows)
            ->pluck('employee_code')
            ->filter()
            ->unique()
            ->mapWithKeys(fn (string $code) => [$code => ['employee_code' => $code]])
            ->all();
        $attendance = $people ? $this->attendance->forDate($people, $date) : [];

        $rows = array_map(fn (array $row) => $row + [
            'photo' => Upstream::photoUrl($row['employee_code']),
            // null = attendance unknown (no record, or the server failed).
            'absent' => $attendance[$row['employee_code']]['absent'] ?? null,
            'off' => $attendance[$row['employee_code']]['off'] ?? false,
            'leave' => $attendance[$row['employee_code']]['record']['leave_description'] ?? null,
        ], $rows);

        return response()->json([
            'date' => $date,
            'rows' => $rows,
            'totals' => [
                'not_yet' => array_sum(array_column($rows, 'not_yet')),
                'ongoing' => array_sum(array_column($rows, 'ongoing')),
                'finished_today' => array_sum(array_column($rows, 'finished_today')),
            ],
            'attendance_ok' => collect($attendance)->every(fn ($a) => $a['ok']),
        ]);
    }

    /** GET /api/attendance?date= — present / absent per member. */
    public function attendance(Request $request): JsonResponse
    {
        $date = $this->date($request);
        $attendance = $this->attendance->forDate($this->config(), $date);

        $members = collect($this->memberList())
            ->map(fn (array $m) => $m + $attendance[$m['key']]);

        return response()->json(['date' => $date, 'members' => $members->values()]);
    }

    /** GET /api/tasks/month?month=YYYY-MM — tasks finished per person per day, plus open tasks now. */
    public function tasksMonth(Request $request): JsonResponse
    {
        [$month, $from, $to] = $this->month($request);
        if ($from > $to) {
            return response()->json(['month' => $month, 'days' => [], 'rows' => [], 'daily' => (object) [], 'totals' => ['finished' => 0, 'not_yet' => 0, 'ongoing' => 0]]);
        }

        try {
            $days = $this->tasks->forRange($from, $to);
        } catch (\Throwable $e) {
            return $this->upstreamFailed('the task server', $e);
        }

        $keys = collect($this->config())->mapWithKeys(fn (array $m, string $key) => [$m['employee_code'] => $key]);
        $people = [];
        $daily = [];
        foreach ($days as $date => $rows) {
            $daily[$date] = 0;
            foreach ($rows as $row) {
                $code = $row['employee_code'];
                $people[$code] ??= [
                    'employee_code' => $code,
                    'key' => $keys[$code] ?? null,
                    'name' => $row['name'],
                    'photo' => Upstream::photoUrl($code),
                    'finished' => [],
                    'finished_total' => 0,
                ];
                $people[$code]['finished'][$date] = $row['finished_today'];
                $people[$code]['finished_total'] += $row['finished_today'];
                // Open tasks are a current count, so keep the latest day's.
                $people[$code]['not_yet'] = $row['not_yet'];
                $people[$code]['ongoing'] = $row['ongoing'];
                $daily[$date] += $row['finished_today'];
            }
        }
        $rows = collect($people)->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)->values();

        return response()->json([
            'month' => $month,
            'days' => array_keys($days),
            'rows' => $rows,
            'daily' => (object) $daily,
            'totals' => [
                'finished' => $rows->sum('finished_total'),
                'not_yet' => $rows->sum('not_yet'),
                'ongoing' => $rows->sum('ongoing'),
            ],
        ]);
    }

    /** GET /api/attendance/month?month=YYYY-MM — each member's attendance for every day so far. */
    public function attendanceMonth(Request $request): JsonResponse
    {
        [$month, $from, $to] = $this->month($request);
        $range = $from <= $to
            ? $this->attendance->forRange($this->config(), $from, $to)
            : ['members' => [], 'failed' => []];
        $dates = $from <= $to ? array_keys(reset($range['members']) ?: []) : [];

        $members = collect($this->memberList())->map(function (array $m) use ($range) {
            $days = [];
            $totals = ['present' => 0, 'late' => 0, 'absent' => 0, 'off' => 0, 'wfh' => 0, 'unknown' => 0];
            foreach ($range['members'][$m['key']] ?? [] as $date => $d) {
                // s: in / late / absent / off / none (no record) / null (day not loaded)
                $s = match (true) {
                    $d === null => null,
                    $d['off'] => 'off',
                    $d['absent'] === true => 'absent',
                    $d['absent'] === false => $d['late'] ? 'late' : 'in',
                    default => 'none',
                };
                $days[$date] = $s === null ? null : [
                    's' => $s,
                    'in' => $d['time_in'] ? substr($d['time_in'], 0, 5) : null,
                    'out' => $d['time_out'] ? substr($d['time_out'], 0, 5) : null,
                    'leave' => $d['leave'],
                    'wfh' => $d['wfh'],
                ];
                match ($s) {
                    'in' => $totals['present']++,
                    'late' => [$totals['present']++, $totals['late']++],
                    'absent' => $totals['absent']++,
                    'off' => $totals['off']++,
                    default => $totals['unknown']++,
                };
                if ($d !== null && $d['wfh'] && in_array($s, ['in', 'late'], true)) {
                    $totals['wfh']++;
                }
            }

            return $m + ['days' => (object) $days, 'totals' => $totals];
        });

        return response()->json([
            'month' => $month,
            'days' => $dates,
            'failed' => $range['failed'],
            'members' => $members->values(),
        ]);
    }

    private function date(Request $request): string
    {
        return $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];
    }

    /**
     * The month asked for, and its days up to today (Manila time).
     *
     * @return array{0: string, 1: string, 2: string} [month, from, to]
     */
    private function month(Request $request): array
    {
        $month = $request->validate(['month' => ['required', 'date_format:Y-m']])['month'];
        $start = Carbon::createFromFormat('!Y-m', $month);
        $today = Carbon::now(config('teamc2.timezone', 'Asia/Manila'))->format('Y-m-d');
        $end = $start->copy()->endOfMonth()->format('Y-m-d');

        return [$month, $start->format('Y-m-d'), min($end, $today)];
    }

    /** @return array<string, array> */
    private function config(): array
    {
        return config('teamc2.members', []);
    }

    private function memberList(): array
    {
        return collect($this->config())
            ->map(fn (array $m, string $key) => $this->present($key, $m))
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()
            ->all();
    }

    private function present(string $key, array $m): array
    {
        return [
            'key' => $key,
            'name' => $m['name'],
            'title' => $m['title'],
            'employee_code' => $m['employee_code'],
            'photo' => Upstream::photoUrl($m['employee_code']),
        ];
    }

    private function upstreamFailed(string $what, \Throwable $e): JsonResponse
    {
        Log::warning("Team C2: could not load from {$what}: ".$e->getMessage());

        return response()->json(['message' => "Could not load data from {$what}. Please try again later."], 502);
    }
}
