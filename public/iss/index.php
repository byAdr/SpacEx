<?php
$manifestPath = __DIR__ . '/../assets/.vite/manifest.json';
$manifest = is_file($manifestPath) ? json_decode((string) file_get_contents($manifestPath), true) : null;
$entry = is_array($manifest) ? ($manifest['src/iss-casino/main.js'] ?? null) : null;
if (!is_array($entry)) { http_response_code(503); }
$escape = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
?>
<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Casino scientifique · ISS</title>
<?php foreach ($entry['css'] ?? [] as $css): ?><link rel="stylesheet" href="<?= $escape('../assets/' . $css) ?>"><?php endforeach; ?>
</head><body><canvas id="casino-scene" data-casino-scene aria-label="Table de roulette scientifique 3D dans la station spatiale"></canvas><main class="casino-ui"><header class="casino-header"><strong>ISS</strong><small>Casino scientifique</small></header><button class="casino-back" type="button" data-back>← Retour</button><details class="casino-rules"><summary>Règles</summary><div><ol><li>Choisis une hypothèse.</li><li>Lance la roulette scientifique.</li><li>Bonne prédiction : +2 jetons fictifs.</li></ol>Aucune mise en argent réel.</div></details><section class="casino-actions"><div class="action-top"><h1>Roulette des hypothèses</h1><span class="balance">Jetons : <strong data-balance>3</strong></span></div><p class="intro">La roue adapte le tirage à tes choix de recherche. Les probabilités restent visibles.</p><div class="themes"><button class="theme" data-theme="telemetry" aria-pressed="false">Télémétrie · 50 %</button><button class="theme" data-theme="relay" aria-pressed="false">Relais · 30 %</button><button class="theme" data-theme="weather" aria-pressed="false">Météo · 20 %</button></div><div class="actions"><span class="facts">Simulation pédagogique · Sans argent réel</span><button data-spin disabled>Lancer l’expérience</button></div><div class="status" data-status role="status" aria-live="polite">Choisis un axe de recherche pour commencer.</div></section></main><?php if (is_array($entry)): ?><script type="module" src="<?= $escape('../assets/' . $entry['file']) ?>"></script><?php endif; ?></body></html>



