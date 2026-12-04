<?php
// Page 404 du casino orbital : la bille est tombée sur le zéro vert, hors de la station.
$escape = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
$home = ($base ?? '') . '/';
?>
<!doctype html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>404 · Zéro vert — Casino orbital</title>
    <style>
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1rem; box-sizing: border-box; background: radial-gradient(circle at 50% 35%, #1f6b4a, #0c1424 70%); color: #fff0cf; font: 100%/1.5 system-ui, sans-serif; text-align: center; }
        main { max-width: 32rem; }
        .table { position: relative; width: 11rem; margin: 0 auto 1rem; }
        .wheel { position: relative; width: 11rem; height: 11rem; box-sizing: border-box; border: 0.6rem solid #d9a441; border-radius: 50%; background: conic-gradient(#1f8a4c 0 30deg, #c0392b 30deg 60deg, #1a1a22 60deg 90deg, #c0392b 90deg 120deg, #1a1a22 120deg 150deg, #c0392b 150deg 180deg, #1f8a4c 180deg 210deg, #1a1a22 210deg 240deg, #c0392b 240deg 270deg, #1a1a22 270deg 300deg, #c0392b 300deg 330deg, #1a1a22 330deg 360deg); animation: spin 6s linear infinite; }
        .wheel::after { content: "0"; position: absolute; inset: 32%; display: grid; place-items: center; border-radius: 50%; background: #1f8a4c; color: #fff; font-size: 2rem; font-weight: 900; }
        .ball { position: absolute; top: -0.4rem; right: -0.6rem; width: 1rem; height: 1rem; border-radius: 50%; background: #fff; box-shadow: 0 0 0.6rem #fff; animation: drift 4s ease-in-out infinite; }
        h1 { margin: 0; font-size: clamp(2rem, 8vw, 3.4rem); color: #ffd08b; }
        a { display: inline-block; margin-top: 1rem; padding: 0.7rem 1.3rem; border: 2px solid #10152b; border-radius: 0.9rem; background: #a7f8d5; color: #10152b; font-weight: 850; text-decoration: none; box-shadow: 0 4px #387e70; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes drift { 50% { transform: translate(-3rem, 2rem); } }
        @media (prefers-reduced-motion: reduce) { .wheel, .ball { animation: none; } }
    </style>
</head>
<body>
    <main>
        <div class="table" aria-hidden="true">
            <div class="wheel"></div>
            <span class="ball"></span>
        </div>
        <h1>404 · Zéro vert</h1>
        <p>La bille a quitté la station : cette page n’existe pas. En apesanteur, elle flotte encore quelque part près de l’ISS.</p>
        <p>Bonne nouvelle : la banque te rend ta mise.</p>
        <a href="<?= $escape($home) ?>">Retour au casino orbital</a>
    </main>
</body>
</html>
