<?php
$relics = [
    'chartres' => ['Chartres', 'chartres-relic.jpg', 'Photo de l’équipe Mission SpacEx', 1080, 1440],
    'namibia' => ['Namibie', 'LeM.jpg', 'Photo de la transmission de Namibie', 604, 453],
];
?>
<section class="exploration" data-exploration aria-label="Exploration spatiale">
    <h1 class="visually-hidden" tabindex="-1">Mission SpacEx</h1>
    <p class="moon-lock-notice" data-moon-lock-notice role="status" hidden></p>
    <div class="space" data-viewport aria-hidden="true">
        <div class="warp-veil"></div>
    </div>
    <div class="scene-status" data-status-panel>
        <p class="visually-hidden" data-status role="status">Chargement de la vue spatiale…</p>
        <span class="scene-spinner" aria-hidden="true"></span>
        <button class="retry" type="button" data-retry aria-label="Réessayer" hidden></button>
    </div>
    <nav class="space-destinations" aria-label="Destinations">
        <a class="space-target" href="<?= $escape($base . '/espace') ?>" aria-label="Terre — Camp du Namib"><span>Terre</span></a>
        <a class="space-target" href="<?= $escape($base . '/espace?destination=iss') ?>" aria-label="ISS — Station spatiale internationale" hidden><span>ISS</span></a>
        <a class="space-target" href="<?= $escape($base . '/espace?destination=lune') ?>" aria-label="Lune — Base lunaire"><span>Lune</span></a>
    </nav>
    <nav class="mission-points" aria-label="Points de mission" data-mission-points hidden>
        <a class="mission-point" href="<?= $escape($base . '/desert') ?>" data-body="earth" data-point="namib"><span>Désert du Namib</span></a>
        <?php foreach ($relics as $id => [$place]): ?>
            <button class="mission-point" type="button" data-body="earth" data-point="<?= $escape($id) ?>" data-relic-point><span><?= $escape($place) ?></span></button>
        <?php endforeach; ?>
        <a class="mission-point" href="<?= $escape($publicBase . '/iss/') ?>" data-body="station" data-point="analysis"><span>Poste d’analyse</span></a>
        <a class="mission-point" href="<?= $escape($base . '/lune') ?>" data-body="moon" data-point="lunar-base"><span>Base lunaire</span></a>
    </nav>
    <footer class="flight-footer">
        <a class="github-link" href="https://github.com/byAdr/SpacEx" aria-label="Dépôt SpacEx sur GitHub">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path fill="currentColor" d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943"/>
            </svg>
        </a>
    </footer>
    <?php require __DIR__ . '/../mascot/view.php'; ?>
    <?php require __DIR__ . '/../cockpit/view.php'; ?>
    <p class="visually-hidden" data-destination aria-live="polite"></p>
    <?php foreach ($relics as $id => [$place, $photo, $description, $width, $height]): ?>
        <dialog class="relic-transmission" aria-label="Transmission holographique de <?= $escape($place) ?>" data-relic="<?= $escape($id) ?>">
            <div class="relic-beam" aria-hidden="true"></div>
            <div class="relic-signal">
                <img src="<?= $escape($mediaBase . $photo) ?>" alt="<?= $escape($description) ?>" width="<?= $width ?>" height="<?= $height ?>" loading="lazy">
            </div>
        </dialog>
    <?php endforeach; ?>
</section>
