<?php

use Illuminate\Support\Facades\Route;

// Every non-API path serves the Vue app; vue-router takes it from there.
Route::view('/{any?}', 'app')->where('any', '^(?!api).*$');
