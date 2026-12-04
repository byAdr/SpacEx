<?php
$escape = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= $escape($title ?? 'Casino orbital — ISS') ?></title>
    <?php foreach ($assets['styles'] ?? [] as $style): ?>
        <link rel="stylesheet" href="<?= $escape($assetBase . $style) ?>">
    <?php endforeach; ?>
</head>
<body>
    <main id="content">
        <?php if ($assets !== null): ?>
            <noscript><p>Activez JavaScript pour entrer dans le casino orbital de l’ISS.</p></noscript>
        <?php else: ?>
            <h1>Casino orbital</h1>
            <p role="alert">Les fichiers du site sont indisponibles. Exécutez npm run build puis rechargez la page.</p>
        <?php endif; ?>
    </main>
    <?php if ($assets !== null): ?>
        <script type="module" src="<?= $escape($assetBase . $assets['script']) ?>"></script>
    <?php endif; ?>
</body>
</html>
