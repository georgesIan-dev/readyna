<?php

namespace Tests\Feature;

use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\TestCase;

class TeamC2Test extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Sleep::fake(); // no real waits between retries
        Http::preventStrayRequests(); // never touch the real company servers

        config([
            'teamc2.members' => [
                'zed' => ['name' => 'Zed', 'title' => 'Dev', 'gitlab_id' => 2, 'employee_code' => '200'],
                'amy' => ['name' => 'Amy', 'title' => 'Dev', 'gitlab_id' => 1, 'employee_code' => '100'],
            ],
            'teamc2.api_url' => 'http://api.test',
            'teamc2.health_check' => false, // no real connection check in tests
            'teamc2.tasks.fallback_url' => '', // no fallback unless a test sets one
            'teamc2.timezone' => 'Asia/Manila',
            'teamc2.photo_url' => 'http://photos.test/{code}.jpg',
        ]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function push(string $utc): array
    {
        return ['action_name' => 'pushed to', 'created_at' => $utc, 'push_data' => ['commit_count' => 1]];
    }

    private function logtime(string $code, ?string $timeIn, string $leave = 'Regular Day', string $ot = 'RD'): array
    {
        return [
            'EMPLCODE' => $code, 'TIMEIN' => $timeIn, 'TIMEOUT' => null, 'ISLATE' => 0, 'ISWFH' => null,
            'LEAVEDESCRIPTION' => $leave, 'OTCODE' => $ot, 'OTCODEDESCRIPTION' => $ot === 'RD' ? 'Regular Day' : 'Sunday/Restday',
            'DEPTDESC' => 'HRD', 'SECTIONDESC' => 'SD', 'TEAMDESC' => 'Group-C2',
        ];
    }

    public function test_members_are_listed_by_name_with_photos(): void
    {
        $this->getJson('/api/members')
            ->assertOk()
            ->assertJsonPath('members.0.key', 'amy')
            ->assertJsonPath('members.0.photo', 'http://photos.test/100.jpg')
            ->assertJsonPath('members.1.key', 'zed')
            ->assertJsonMissingPath('members.0.gitlab_id');
    }

    public function test_pushes_are_counted_per_manila_day_and_a_failed_member_is_not_invented(): void
    {
        Http::fake([
            'api.test/gitlab/users/1/push-events*' => Http::response([
                $this->push('2026-11-20T05:20:00.000Z'),
                $this->push('2026-11-20T03:00:00.000Z'),
                $this->push('2026-11-19T17:30:00.000Z'), // 01:30 on the 20th in Manila
                $this->push('2026-11-19T02:00:00.000Z'),
                $this->push('2026-11-22T02:00:00.000Z'), // after the chosen date
            ]),
            'api.test/gitlab/users/2/push-events*' => Http::response('down', 500),
        ]);

        $this->getJson('/api/commits?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('members.0.key', 'amy')
            ->assertJsonPath('members.0.ok', true)
            ->assertJsonPath('members.0.commits', 3)
            ->assertJsonCount(7, 'members.0.recent')
            ->assertJsonPath('members.0.recent.0', ['date' => '2026-11-14', 'commits' => 0])
            ->assertJsonPath('members.0.recent.5', ['date' => '2026-11-19', 'commits' => 1])
            ->assertJsonPath('members.0.recent.6', ['date' => '2026-11-20', 'commits' => 3])
            ->assertJsonPath('members.1.key', 'zed')
            ->assertJsonPath('members.1.ok', false)
            ->assertJsonPath('members.1.commits', null)
            ->assertJsonPath('members.1.recent', [])
            ->assertJsonPath('members.1.error', 'HTTP 500');

        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'users/1/push-events')
            && $r['after'] === '2026-11-12' && $r['page'] == 1);
    }

    public function test_full_pages_are_followed_until_the_range_starts(): void
    {
        $page1 = array_fill(0, 100, $this->push('2026-11-20T03:00:00.000Z'));
        $page2 = array_merge(array_fill(0, 99, $this->push('2026-11-19T03:00:00.000Z')), [$this->push('2026-11-01T03:00:00.000Z')]);

        Http::fake(fn (Request $r) => Http::response(match ((int) $r['page']) {
            1 => $page1,
            2 => $page2,
            default => [$this->push('2026-10-01T03:00:00.000Z')],
        }));

        $this->getJson('/api/commits?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('members.0.commits', 100)
            ->assertJsonPath('members.0.recent.5.commits', 99);

        // Page 2 already reached before the range, so no page 3 for either member.
        Http::assertNotSent(fn (Request $r) => $r['page'] == 3);
    }

    public function test_unreachable_server_is_reported_per_member(): void
    {
        // What Guzzle produces on a real timeout / DNS failure: a rejected promise.
        Http::fake(fn ($request) => new \GuzzleHttp\Promise\RejectedPromise(
            new \GuzzleHttp\Exception\ConnectException('timeout', $request->toPsrRequest())
        ));

        $this->getJson('/api/commits?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('members.0.ok', false)
            ->assertJsonPath('members.0.commits', null);
    }

    public function test_member_calendar_covers_the_past_year(): void
    {
        Carbon::setTestNow('2026-11-24 06:00:00'); // 14:00 in Manila
        Http::fake(['api.test/gitlab/users/1/push-events*' => Http::response([
            $this->push('2026-11-24T05:00:00.000Z'),
            $this->push('2026-11-24T04:00:00.000Z'),
            $this->push('2026-01-05T04:00:00.000Z'),
            $this->push('2025-11-01T04:00:00.000Z'), // more than a year ago
        ])]);

        $res = $this->getJson('/api/commits/amy')
            ->assertOk()
            ->assertJsonPath('member.name', 'Amy');

        $this->assertSame(['2026-01-05' => 1, '2026-11-24' => 2], $res->json('calendar'));
    }

    public function test_empty_calendar_is_an_object(): void
    {
        Http::fake(['api.test/*' => Http::response([])]);

        $this->assertSame('{}', json_encode($this->getJson('/api/commits/amy')->assertOk()->getData()->calendar));
    }

    public function test_unknown_member_is_404_and_server_failure_is_502(): void
    {
        $this->getJson('/api/commits/nobody')->assertNotFound();

        Http::fake(['api.test/*' => Http::response('err', 503)]);
        $this->getJson('/api/commits/amy')
            ->assertStatus(502)
            ->assertJsonPath('message', 'Could not load data from GitLab. Please try again later.');
    }

    public function test_unknown_gitlab_id_is_named_as_such(): void
    {
        Http::fake([
            'api.test/gitlab/users/1/*' => Http::response(['message' => '404 User Not Found'], 404),
            'api.test/gitlab/users/2/*' => Http::response([]),
        ]);

        $this->getJson('/api/commits?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('members.0.ok', false)
            ->assertJsonPath('members.0.error', 'not found')
            ->assertJsonPath('members.1.commits', 0);

        $this->getJson('/api/commits/amy')
            ->assertNotFound()
            ->assertJsonPath('reason', 'not found')
            ->assertJsonPath('message', fn ($m) => str_contains($m, 'GitLab has no user with ID 1'));
    }

    public function test_tasks_are_merged_with_attendance(): void
    {
        Http::fake([
            'api.test/hris/logtimes*' => Http::response([
                $this->logtime('100', null, 'Vacation'),
                $this->logtime('200', '06:10:00'),
            ]),
            'api.test/tasks*' => Http::response(['days' => ['2026-11-20' => ['003' => [
                ['employeeID' => '100', 'FullName' => 'Amy A', 'notyet' => '2', 'ongoing' => 1, 'finishToday' => 0],
                ['employeeID' => '200', 'FullName' => 'Zed Z', 'notyet' => 0, 'ongoing' => '3', 'finishToday' => 4],
                ['employeeID' => '999', 'FullName' => 'Not In Team', 'notyet' => 1, 'ongoing' => 0, 'finishToday' => 0],
            ]]], 'failed' => []]),
        ]);

        $this->getJson('/api/tasks?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('rows.0.employee_code', '100')
            ->assertJsonPath('rows.0.not_yet', 2)
            ->assertJsonPath('rows.0.absent', true)
            ->assertJsonPath('rows.0.leave', 'Vacation')
            ->assertJsonPath('rows.1.absent', false)
            ->assertJsonPath('rows.2.absent', null) // no time record for them
            ->assertJsonPath('totals.not_yet', 3)
            ->assertJsonPath('totals.ongoing', 4)
            ->assertJsonPath('totals.finished_today', 4)
            ->assertJsonPath('attendance_ok', true);

        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'api.test/tasks')
            && $r['from'] === '2026-11-20' && $r['to'] === '2026-11-20' && $r['section'] === '001' && $r['teams'] === '003');
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'logtimes') && $r['codes'] === '100,200,999');
    }

    public function test_tasks_with_attendance_down_show_unknown(): void
    {
        Http::fake([
            'api.test/hris/*' => Http::response('err', 500),
            'api.test/tasks*' => Http::response(['days' => ['2026-11-20' => ['003' => [
                ['employeeID' => '100', 'FullName' => 'Amy', 'notyet' => 0, 'ongoing' => 0, 'finishToday' => 0],
            ]]], 'failed' => []]),
        ]);

        $this->getJson('/api/tasks?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('rows.0.absent', null)
            ->assertJsonPath('attendance_ok', false);
    }

    public function test_task_server_down_or_failed_day_is_502(): void
    {
        Http::fake(['api.test/tasks*' => Http::response('err', 500)]);
        $this->getJson('/api/tasks?date=2026-11-20')->assertStatus(502);
    }

    public function test_task_day_the_server_could_not_load_is_502(): void
    {
        Http::fake(['api.test/tasks*' => Http::response(['days' => [], 'failed' => ['2026-11-20']])]);
        $this->getJson('/api/tasks?date=2026-11-20')->assertStatus(502);
    }

    public function test_attendance_present_absent_and_day_off(): void
    {
        Http::fake(['api.test/hris/logtimes*' => Http::response([
            $this->logtime('100', null, 'Vacation'),
            $this->logtime('200', '06:27:49'),
        ])]);

        $this->getJson('/api/attendance?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('members.0.key', 'amy')
            ->assertJsonPath('members.0.absent', true)
            ->assertJsonPath('members.0.record.leave_description', 'Vacation')
            ->assertJsonPath('members.0.record.department', 'HRD')
            ->assertJsonPath('members.1.absent', false)
            ->assertJsonPath('members.1.record.time_in', '06:27:49')
            ->assertJsonPath('members.1.record.leave_description', null);

        Http::assertSent(fn (Request $r) => $r['date'] === '2026-11-20' && $r['codes'] === '200,100');
    }

    public function test_rest_day_is_a_day_off_and_awol_today_means_not_in_yet(): void
    {
        Carbon::setTestNow('2026-11-24 03:00:00'); // 11:00 in Manila
        Http::fake(['api.test/hris/logtimes*' => fn (Request $r) => Http::response($r['date'] === '2026-11-22'
            ? [$this->logtime('100', null, 'AWOL', 'SR'), $this->logtime('200', null, 'AWOL', 'SR')]
            : [$this->logtime('100', null, 'AWOL')])]);

        $this->getJson('/api/attendance?date=2026-11-22')
            ->assertOk()
            ->assertJsonPath('members.0.absent', false)
            ->assertJsonPath('members.0.off', true)
            ->assertJsonPath('members.0.record.leave_description', 'Sunday/Restday');

        $this->getJson('/api/attendance?date=2026-11-24')
            ->assertOk()
            ->assertJsonPath('members.0.absent', true)
            ->assertJsonPath('members.0.record.leave_description', 'No time-in yet')
            ->assertJsonPath('members.1.absent', null) // no record at all
            ->assertJsonPath('members.1.error', 'no record');
    }

    public function test_tasks_month_sums_finished_and_keeps_latest_open_tasks(): void
    {
        Carbon::setTestNow('2026-11-03 03:00:00'); // Nov 3 in Manila: the month so far is 3 days
        $row = fn (string $code, int $notYet, int $ongoing, int $done) => ['employeeID' => $code, 'FullName' => "P$code", 'notyet' => $notYet, 'ongoing' => $ongoing, 'finishToday' => $done];

        Http::fake(['api.test/tasks*' => Http::response(['days' => [
            '2026-11-01' => ['003' => [$row('100', 5, 1, 0), $row('200', 0, 2, 0)]],
            '2026-11-02' => ['003' => [$row('100', 5, 1, 4), $row('200', 0, 2, 7)]],
            '2026-11-03' => ['003' => [$row('100', 3, 2, 1), $row('200', 0, 2, 0)]],
        ], 'failed' => []])]);

        $this->getJson('/api/tasks/month?month=2026-11')
            ->assertOk()
            ->assertJsonPath('days', ['2026-11-01', '2026-11-02', '2026-11-03'])
            ->assertJsonPath('rows.0.employee_code', '100')
            ->assertJsonPath('rows.0.key', 'amy')
            ->assertJsonPath('rows.0.finished', ['2026-11-01' => 0, '2026-11-02' => 4, '2026-11-03' => 1])
            ->assertJsonPath('rows.0.finished_total', 5)
            ->assertJsonPath('rows.0.not_yet', 3)
            ->assertJsonPath('rows.0.ongoing', 2)
            ->assertJsonPath('daily.2026-11-02', 11)
            ->assertJsonPath('totals', ['finished' => 12, 'not_yet' => 3, 'ongoing' => 4]);

        Http::assertSent(fn (Request $r) => $r['from'] === '2026-11-01' && $r['to'] === '2026-11-03');
    }

    public function test_attendance_month_marks_each_day_and_caches_past_days(): void
    {
        Carbon::setTestNow('2026-11-03 03:00:00');
        Http::fake(['api.test/hris/logtimes*' => fn (Request $r) => match ($r['date']) {
            '2026-11-01' => Http::response([$this->logtime('100', null, 'AWOL', 'SR'), $this->logtime('200', null, 'AWOL', 'SR')]),
            '2026-11-02' => Http::response([['ISLATE' => 1, 'ISWFH' => 'Work-From-Home'] + $this->logtime('100', '07:10:00'), $this->logtime('200', null, 'Vacation')]),
            default => Http::response('down', 500),
        }]);

        $this->getJson('/api/attendance/month?month=2026-11')
            ->assertOk()
            ->assertJsonPath('days', ['2026-11-01', '2026-11-02', '2026-11-03'])
            ->assertJsonPath('failed', ['2026-11-03'])
            ->assertJsonPath('members.0.key', 'amy')
            ->assertJsonPath('members.0.days.2026-11-01.s', 'off')
            ->assertJsonPath('members.0.days.2026-11-02.s', 'late')
            ->assertJsonPath('members.0.days.2026-11-02.in', '07:10')
            ->assertJsonPath('members.0.days.2026-11-03', null)
            ->assertJsonPath('members.0.totals', ['present' => 1, 'late' => 1, 'absent' => 0, 'off' => 1, 'wfh' => 1, 'unknown' => 1])
            ->assertJsonPath('members.1.days.2026-11-02.s', 'absent')
            ->assertJsonPath('members.1.days.2026-11-02.leave', 'Vacation');

        // Second time: the two past days come from the cache, only today is asked again.
        $this->getJson('/api/attendance/month?month=2026-11')->assertOk();
        Http::assertSentCount(3 + 1); // first load: 3 days; second load: today only
    }

    public function test_month_is_validated_and_a_future_month_is_empty(): void
    {
        Carbon::setTestNow('2026-11-03 03:00:00');
        $this->getJson('/api/tasks/month?month=2026-13')->assertStatus(422);
        $this->getJson('/api/attendance/month')->assertStatus(422);
        $this->getJson('/api/attendance/month?month=2027-01')->assertOk()->assertJsonPath('days', []);
        Http::assertNothingSent();
    }

    /** Point the app at a port nothing listens on, with the live check turned on. */
    private function dataServerDown(): void
    {
        config(['teamc2.api_url' => 'http://127.0.0.1:1', 'teamc2.health_check' => true]);
    }

    public function test_status_reports_a_down_data_server(): void
    {
        $this->dataServerDown();

        $this->getJson('/api/status')
            ->assertOk()
            ->assertJsonPath('data_server.up', false)
            ->assertJsonPath('data_server.url', 'http://127.0.0.1:1');
    }

    public function test_when_the_data_server_is_down_tasks_come_from_sysdevrequest_and_nothing_waits_on_it(): void
    {
        $this->dataServerDown();
        config(['teamc2.tasks.fallback_url' => 'http://sysdev.test/getStaffOutput']);
        Http::fake(['sysdev.test/*' => fn (Request $r) => Http::response([
            ['employeeID' => '100', 'FullName' => 'Amy', 'notyet' => 1, 'ongoing' => 2, 'finishToday' => $r['date'] === '2026-11-20' ? 5 : 0],
        ])]);

        $this->getJson('/api/tasks?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('rows.0.finished_today', 5)
            ->assertJsonPath('rows.0.absent', null) // attendance is on the data server too
            ->assertJsonPath('attendance_ok', false);

        $this->getJson('/api/commits?date=2026-11-20')
            ->assertOk()
            ->assertJsonPath('members.0.ok', false)
            ->assertJsonPath('members.0.error', 'data server down');

        Http::assertSent(fn (Request $r) => $r->method() === 'POST' && $r['date'] === '2026-11-20' && $r['team'] === '003');
        // Nothing was sent to the down data server.
        Http::assertNotSent(fn (Request $r) => str_contains($r->url(), '127.0.0.1:1'));
    }

    public function test_date_is_validated(): void
    {
        $this->getJson('/api/commits')->assertStatus(422);
        $this->getJson('/api/tasks?date=20-11-2026')->assertStatus(422);
        $this->getJson('/api/attendance?date=2026-13-45')->assertStatus(422);
    }

    public function test_any_page_serves_the_vue_app(): void
    {
        $this->withoutVite();

        $this->get('/')->assertOk()->assertSee('<div id="app"></div>', false);
        $this->get('/TEAMC2')->assertOk()->assertSee('<div id="app"></div>', false);
        $this->get('/puzzlearrow')->assertOk()->assertSee('<div id="app"></div>', false); // hidden game
        foreach (['/tongits', '/pusoy', '/uno'] as $game) { // hidden card games
            $this->get($game)->assertOk()->assertSee('<div id="app"></div>', false);
        }
    }
}
