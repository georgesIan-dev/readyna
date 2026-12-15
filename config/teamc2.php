<?php

/*
|--------------------------------------------------------------------------
| Team C2 Monitoring
|--------------------------------------------------------------------------
| Who is on the team and where their data comes from. Tasks, GitLab pushes and
| attendance all come from one data server (TEAMC2_API_URL). Anything that can
| differ between servers (address, timeout, proxy) is read from .env.
| To add or remove a team member, edit the "members" list and deploy.
*/

return [

    // key => member. The key is used in URLs (/members/{key}).
    // Matches the task server's team (section 001, team 003): employee_code is its
    // employeeID and gitlab_id is its gitLabkUserID.
    'members' => [
        'andrea' => ['name' => 'Andrea Joy', 'title' => 'Software Developer', 'gitlab_id' => 702, 'employee_code' => '46224'],
        'april' => ['name' => 'April', 'title' => 'Software Developer', 'gitlab_id' => 529, 'employee_code' => '22690'],
        'georges' => ['name' => 'Georges Ian', 'title' => 'Software Developer', 'gitlab_id' => 797, 'employee_code' => '47900'],
        'james' => ['name' => 'James Brian', 'title' => 'Software Developer', 'gitlab_id' => 844, 'employee_code' => '48746'],
        'jeniffer' => ['name' => 'Jeniffer', 'title' => 'Software Developer', 'gitlab_id' => 526, 'employee_code' => '31818'],
        'june' => ['name' => 'June', 'title' => 'Software Developer', 'gitlab_id' => 442, 'employee_code' => '35855'],
        'kobe' => ['name' => 'Kobe', 'title' => 'Software Developer', 'gitlab_id' => 845, 'employee_code' => '48743'],
        'michael' => ['name' => 'Michael Joe', 'title' => 'Software Developer', 'gitlab_id' => 477, 'employee_code' => '28120'],
        'rexie' => ['name' => 'Rexie', 'title' => 'Software Developer', 'gitlab_id' => 847, 'employee_code' => '48745'],
        'sandra' => ['name' => 'Sandra Kate', 'title' => 'Software Developer', 'gitlab_id' => 698, 'employee_code' => '46073'],
    ],

    // Shown on attendance cards when the data server has no record for the day.
    'team_info' => [
        'department' => 'INTEGRATED HRD SYSTEM',
        'section' => 'SD After Kakou',
        'team' => 'Group-C2',
    ],

    // The data server:
    //   GET /tasks?from=&to=&section=&teams=
    //   GET /gitlab/users/{gitlab_id}/push-events?after=&page=
    //   GET /hris/logtimes?date=&codes=
    'api_url' => env('TEAMC2_API_URL', 'http://10.169.141.215:4270'),

    'tasks' => [
        'section' => env('TEAMC2_TASKS_SECTION', '001'),
        'team' => env('TEAMC2_TASKS_TEAM', '003'),
        // Used when the data server is down: SysDevRequest's getStaffOutput (POST date, section, team).
        // Empty = no fallback.
        'fallback_url' => env('TEAMC2_TASKS_FALLBACK_URL', 'http://sd-apps_svr/SysDevRequest/api/getStaffOutput'),
    ],

    // Pushes are counted per day in this time zone (GitLab's times are UTC).
    'timezone' => env('TEAMC2_TIMEZONE', 'Asia/Manila'),

    // {code} is replaced with the employee code.
    'photo_url' => env('TEAMC2_PHOTO_URL', 'http://hrd-adminweb/photos/{code}.jpg'),

    // Seconds to wait for the data server.
    'timeout' => (int) env('TEAMC2_HTTP_TIMEOUT', 15),

    // '' = connect directly (skip any system proxy), as StopCheck does for internal servers.
    'proxy' => env('TEAMC2_PROXY', ''),
];
