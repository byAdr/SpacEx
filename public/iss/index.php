<?php

declare(strict_types=1);

$base = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME']))), '/');
require __DIR__ . '/../index.php';
