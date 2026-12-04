<?php
$escape = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="fr" data-app-base="<?= $escape($base) ?>">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Mission SpacEx</title>
    <?php foreach ($assets['styles'] ?? [] as $style): ?>
        <link rel="stylesheet" href="<?= $escape($assetBase . $style) ?>">
    <?php endforeach; ?>
</head>
<body>
    <main id="content">
        <?php if ($assets !== null): ?>
            <?php require __DIR__ . '/../src/features/intro/view.php'; ?>
            <div data-homepage hidden>
                <?php require __DIR__ . '/../src/features/exploration/view.php'; ?>
            </div>
            <template data-litha-template>
                <?php require __DIR__ . '/../src/features/litha-loader/view.php'; ?>
            </template>
        <?php else: ?>
            <h1>Mission SpacEx</h1>
            <p role="alert">Les fichiers du site sont indisponibles. Exécutez npm run build puis rechargez la page.</p>
        <?php endif; ?>
    </main>
    <?php if ($assets !== null): ?>
        <script type="module" src="<?= $escape($assetBase . $assets['script']) ?>"></script>
    <?php endif; ?>
</body>
</html>
