<?php
$escape = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Mission Namib</title>
    <?php foreach ($assets['styles'] ?? [] as $style): ?>
        <link rel="stylesheet" href="<?= $escape($assetBase . $style) ?>">
    <?php endforeach; ?>
</head>
<body>
    <header>
        <a id="skip-to-content" href="#content">Aller au contenu</a>
        <h1>Mission Namib</h1>
        <nav aria-label="Navigation principale">
            <?php foreach ($routes as $route => $label): ?>
                <a href="#/<?= $escape($route) ?>"><?= $escape($label) ?></a>
            <?php endforeach; ?>
        </nav>
    </header>
    <main id="content" tabindex="-1">
        <div id="view">
            <?php require __DIR__ . '/../src/features/exploration/view.php'; ?>
        </div>
        <p id="route-error" role="alert"><?= $assets === null ? 'Les fichiers du site sont indisponibles. Exécutez npm run build puis rechargez la page.' : '' ?></p>
        <noscript><p>Activez JavaScript pour naviguer dans la mission.</p></noscript>
    </main>
    <?php if ($assets !== null): ?>
        <footer>
            <p id="storage-status" role="status"></p>
            <label><input id="light-view" type="checkbox"> Vue légère</label>
            <button type="button" id="reset-mission">Recommencer la mission</button>
        </footer>
        <?php foreach ($routes as $route => $label): ?>
            <template id="view-<?= $escape($route) ?>">
                <?php require __DIR__ . '/../src/features/' . $route . '/view.php'; ?>
            </template>
        <?php endforeach; ?>
        <script type="module" src="<?= $escape($assetBase . $assets['script']) ?>"></script>
    <?php endif; ?>
</body>
</html>
