<?php

declare(strict_types=1);

// Compatibilité avec « php -S 127.0.0.1:8004 » lancé à la racine du dépôt.
$base = '';
$assetBase = '/public/assets/';
$mediaBase = '/public/media/';
require __DIR__ . '/public/index.php';
