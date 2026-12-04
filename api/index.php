<?php

declare(strict_types=1);

// Point d'entrée Vercel (runtime vercel-php). Les fichiers statiques de public/
// sont servis à la racine du domaine ; toutes les autres routes arrivent ici.
$base = '';
$assetBase = '/assets/';
$mediaBase = '/media/';
require __DIR__ . '/../public/index.php';
