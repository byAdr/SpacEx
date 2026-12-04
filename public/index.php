<?php

declare(strict_types=1);

$base ??= rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
$assetBase ??= $base . '/assets/';
$mediaBase ??= $base . '/media/';
$publicBase = rtrim(dirname($assetBase), '/');
require __DIR__ . '/../app/assets.php';
$assets = viteAssets(__DIR__ . '/assets/.vite/manifest.json', 'src/main.js');
if ($assets === null) {
    http_response_code(503);
}
require __DIR__ . '/../app/layout.php';
