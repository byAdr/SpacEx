<?php

declare(strict_types=1);

function viteAssets(string $path, string $entry): ?array
{
    if (!is_readable($path)) {
        return null;
    }

    $contents = file_get_contents($path);
    $manifest = $contents === false ? null : json_decode($contents, true);
    $script = $manifest[$entry]['file'] ?? null;
    if (!is_string($script)) {
        return null;
    }

    $styles = [];
    $visited = [];
    $pending = [$entry];
    while ($pending !== []) {
        $key = array_pop($pending);
        if (isset($visited[$key])) {
            continue;
        }

        $visited[$key] = true;
        foreach ($manifest[$key]['css'] ?? [] as $style) {
            $styles[$style] = true;
        }
        foreach (array_reverse($manifest[$key]['imports'] ?? []) as $import) {
            $pending[] = $import;
        }
    }

    return ['script' => $script, 'styles' => array_keys($styles)];
}
