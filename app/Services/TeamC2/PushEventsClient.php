<?php

namespace App\Services\TeamC2;

use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * GitLab pushes per day, from the data server's /gitlab/users/{id}/push-events.
 * Each push counts as one, the same way GitLab's own contribution calendar counts them.
 *
 * The server returns 100 events per page, newest first, and takes only "after"
 * (an exclusive date) and "page", so we page until we pass the start of the range.
 */
class PushEventsClient
{
    /** The data server answers 404 when GitLab has no user with that ID. */
    public const NOT_FOUND = 'not found';

    private const PER_PAGE = 100;

    private const MAX_PAGES = 40;

    /**
     * One member's pushes per day for the year ending today. Throws when the server
     * can't be read (a RequestException with status 404 = no such GitLab user).
     *
     * @return array<string, int>
     */
    public function calendar(int $gitlabId): array
    {
        if (! Upstream::dataServerUp()) {
            throw Upstream::down();
        }
        $to = Carbon::now($this->timezone())->format('Y-m-d');
        $from = Carbon::createFromFormat('!Y-m-d', $to)->subDays(365)->format('Y-m-d');

        $first = $this->page($gitlabId, $from, 1);

        return $this->count($this->rest($gitlabId, $from, $first), $from, $to);
    }

    /**
     * Every member's pushes per day for the $days ending on $date, fetched in parallel.
     *
     * @param  array<string, array>  $members  keyed by member key
     * @return array<string, array{ok: bool, calendar: array<string, int>, error: ?string}>
     */
    public function calendars(array $members, string $date, int $days = 7): array
    {
        $from = Carbon::createFromFormat('!Y-m-d', $date)->subDays($days - 1)->format('Y-m-d');
        if (! Upstream::dataServerUp()) {
            return collect($members)->map(fn () => ['ok' => false, 'calendar' => [], 'error' => 'data server down'])->all();
        }

        $responses = Http::pool(fn (Pool $pool) => collect($members)
            ->map(fn (array $m, string $key) => Upstream::prepare($pool->as($key))
                ->get($this->url($m['gitlab_id']), $this->query($from, 1)))
            ->all());

        $out = [];
        foreach ($members as $key => $member) {
            $result = $responses[$key] ?? null;
            $error = Upstream::failure($result);
            if ($result instanceof Response && $result->status() === 404) {
                $error = self::NOT_FOUND;
            } elseif ($error === null && ! is_array($result->json())) {
                $error = 'unexpected reply';
            }

            $calendar = [];
            if ($error === null) {
                try {
                    $calendar = $this->count($this->rest($member['gitlab_id'], $from, $result->json()), $from, $date);
                } catch (\Throwable) {
                    $error = 'not reachable';
                }
            }

            if ($error !== null) {
                Log::warning("Team C2: GitLab pushes for user {$member['gitlab_id']} failed: {$error}");
            }
            $out[$key] = ['ok' => $error === null, 'calendar' => $calendar, 'error' => $error];
        }

        return $out;
    }

    private function timezone(): string
    {
        return config('teamc2.timezone', 'Asia/Manila');
    }

    private function url(int|string $gitlabId): string
    {
        return Upstream::url('/gitlab/users/'.rawurlencode((string) $gitlabId).'/push-events');
    }

    /** "after" is exclusive and in UTC; go back two days so nothing near midnight is missed. */
    private function query(string $from, int $page): array
    {
        return [
            'after' => Carbon::createFromFormat('!Y-m-d', $from)->subDays(2)->format('Y-m-d'),
            'page' => $page,
        ];
    }

    private function page(int|string $gitlabId, string $from, int $page): array
    {
        $events = Upstream::prepare(Http::acceptJson())
            ->retry(2, 300, fn ($e) => ! ($e instanceof RequestException && $e->response->status() === 404))
            ->get($this->url($gitlabId), $this->query($from, $page))
            ->throw()
            ->json();

        if (! is_array($events)) {
            throw new \UnexpectedValueException('Push-events reply was not a list.');
        }

        return $events;
    }

    /** Keep reading pages while they are full and still newer than the start of the range. */
    private function rest(int|string $gitlabId, string $from, array $events): array
    {
        $last = $events;
        for ($page = 2; count($last) >= self::PER_PAGE && $page <= self::MAX_PAGES; $page++) {
            $oldest = $this->day(end($last));
            if ($oldest !== null && $oldest < $from) {
                break;
            }
            $last = $this->page($gitlabId, $from, $page);
            array_push($events, ...$last);
        }

        return $events;
    }

    private function day(mixed $event): ?string
    {
        if (! is_array($event) || empty($event['created_at'])) {
            return null;
        }
        try {
            return Carbon::parse($event['created_at'])->setTimezone($this->timezone())->format('Y-m-d');
        } catch (\Throwable) {
            return null;
        }
    }

    /** @return array<string, int> pushes per local day inside [from, to] */
    private function count(array $events, string $from, string $to): array
    {
        $out = [];
        foreach ($events as $event) {
            $day = $this->day($event);
            if ($day !== null && $day >= $from && $day <= $to) {
                $out[$day] = ($out[$day] ?? 0) + 1;
            }
        }
        ksort($out);

        return $out;
    }
}
