<?php

declare(strict_types=1);

$routes = [
    'exploration' => 'Exploration',
    'camp' => 'Camp',
    'cockpit' => 'Cockpit',
    'qg' => 'QG',
    'iss' => 'ISS',
    'lune' => 'Lune',
    'equipement' => 'Équipement',
];

$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
$assetBase = $base . '/assets/';
require __DIR__ . '/../app/assets.php';
$assets = viteAssets(__DIR__ . '/assets/.vite/manifest.json', 'src/main.js');
if ($assets === null) {
    http_response_code(503);
}
require __DIR__ . '/../app/layout.php';
