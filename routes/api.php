<?php

use App\Http\Controllers\Api\TeamC2Controller;
use Illuminate\Support\Facades\Route;

/*
| Team C2 Monitoring API (prefix /api, "api" middleware group: 60 requests/minute).
| Read-only; every call proxies the team's internal servers.
*/

Route::controller(TeamC2Controller::class)->group(function () {
    Route::get('/status', 'status');
    Route::get('/members', 'members');
    Route::get('/commits', 'commits');
    Route::get('/commits/{member}', 'calendar')->where('member', '[A-Za-z0-9_-]+');
    Route::get('/tasks', 'tasks');
    Route::get('/tasks/month', 'tasksMonth');
    Route::get('/attendance', 'attendance');
    Route::get('/attendance/month', 'attendanceMonth');
});
