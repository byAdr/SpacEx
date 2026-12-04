<?php

declare(strict_types=1);

$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
$assetBase = $base . '/assets/';

// Toute adresse inconnue tombe sur la page 404 du casino : « zéro vert ».
$path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
$route = substr($path, strlen($base)) ?: '/';
if (!in_array($route, ['/', '/index.php'], true)) {
    http_response_code(404);
    require __DIR__ . '/../app/404.php';
    return;
}

require __DIR__ . '/../app/assets.php';
$assets = viteAssets(__DIR__ . '/assets/.vite/manifest.json', 'src/main.js');
if ($assets === null) {
    http_response_code(503);
}
require __DIR__ . '/../app/layout.php';
