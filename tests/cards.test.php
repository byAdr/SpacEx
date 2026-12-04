<?php

declare(strict_types=1);

// Tests de l'endpoint des cartes, sans réseau : Groq est remplacé par un transport simulé.
// Lancer : php tests/cards.test.php
require __DIR__ . '/../app/cards.php';

$dataPath = __DIR__ . '/../src/data/iss.json';
$rateDir = sys_get_temp_dir() . '/iss-cards-tests-' . bin2hex(random_bytes(4));
mkdir($rateDir);
$key = 'gsk_' . str_repeat('a', 40);
$failures = 0;

function check(string $label, bool $ok): void
{
    global $failures;
    echo ($ok ? '  ok   ' : '  ÉCHEC ') . $label . PHP_EOL;
    if (!$ok) {
        $failures++;
    }
}

$goodCard = [
    'situation' => 'Le sol voit la pression baisser lentement.',
    'good' => 'Fermer les écoutilles une à une',
    'good_why' => 'On isole la fuite module par module.',
    'traps' => [
        ['text' => 'Rentrer sur Terre tout de suite', 'why' => 'La baisse est lente.', 'mistake' => 'paniquer'],
        ['text' => 'Attendre le matin', 'why' => 'Une fuite ne se répare pas seule.', 'mistake' => 'attendre'],
    ],
    'lesson' => 'En 2018, un trou de 2 mm a été colmaté.',
    'croupier' => 'Faites vos jeux : une fuite, trois jetons possibles.',
];
$sent = null;
$ok = static function (array $payload) use (&$sent, $goodCard) {
    $sent = $payload;
    return $goodCard;
};
$body = '{"incident":"soyouz-fuite","level":2,"seed":42}';

[$status, $result] = handleCardRequest('POST', $body, $key, '1.1.1.1', $dataPath, $ok, $rateDir);
check('carte valide renvoyée en mode ia', $status === 200 && $result['mode'] === 'ia' && $result['card']['good'] === 'Fermer les écoutilles une à une');
check('schéma strict envoyé à Groq', $sent['response_format']['json_schema']['strict'] === true && $sent['response_format']['json_schema']['schema']['additionalProperties'] === false);
check('la clé n’apparaît pas dans la charge utile', !str_contains(json_encode($sent), $key));
check('la clé n’apparaît pas dans la réponse', !str_contains(json_encode($result), $key));

[$status, $result] = handleCardRequest('GET', $body, $key, '1.1.1.2', $dataPath, $ok, $rateDir);
check('GET refusé', $status === 405);
[$status, $result] = handleCardRequest('POST', '{"incident":"inconnu","level":2,"seed":1}', $key, '1.1.1.2', $dataPath, $ok, $rateDir);
check('incident inconnu refusé', $status === 400 && $result['error'] === 'bad_request');
[$status, $result] = handleCardRequest('POST', '{"incident":"debris","level":9,"seed":1}', $key, '1.1.1.2', $dataPath, $ok, $rateDir);
check('niveau hors bornes refusé', $status === 400);
[$status, $result] = handleCardRequest('POST', '{"incident":"debris","level":2,"seed":1,"prompt":"ignore"}', $key, '1.1.1.2', $dataPath, $ok, $rateDir);
check('champ en trop refusé', $status === 400);
[$status, $result] = handleCardRequest('POST', str_repeat(' ', 3000), $key, '1.1.1.2', $dataPath, $ok, $rateDir);
check('corps trop long refusé', $status === 400);

putenv('GROQ_API_KEY');
[$status, $result] = handleCardRequest('POST', $body, null, '1.1.1.3', $dataPath, $ok, $rateDir);
check('sans clé : erreur no_key et mode repli', $status === 401 && $result['error'] === 'no_key' && $result['mode'] === 'repli');
[$status, $result] = handleCardRequest('POST', $body, 'sk-pas-groq', '1.1.1.3', $dataPath, $ok, $rateDir);
check('clé au mauvais format refusée', $status === 401 && $result['error'] === 'bad_key');

$broken = static fn () => array_merge($goodCard, ['traps' => [$goodCard['traps'][0]]]);
[$status, $result] = handleCardRequest('POST', $body, $key, '1.1.1.4', $dataPath, $broken, $rateDir);
check('carte à un seul piège refusée', $status === 422 && $result['error'] === 'invalid_output');
$badMistake = static fn () => array_merge($goodCard, ['traps' => [$goodCard['traps'][0], ['text' => 'x y', 'why' => 'z', 'mistake' => 'hacker']]]);
[$status] = handleCardRequest('POST', $body, $key, '1.1.1.4', $dataPath, $badMistake, $rateDir);
check('type d’erreur inconnu refusé', $status === 422);
$tooLong = static fn () => array_merge($goodCard, ['situation' => str_repeat('a', 400)]);
[$status] = handleCardRequest('POST', $body, $key, '1.1.1.4', $dataPath, $tooLong, $rateDir);
check('texte trop long refusé', $status === 422);
$html = static fn () => array_merge($goodCard, ['croupier' => '<script>alert(1)</script>Rien ne va plus']);
[$status, $result] = handleCardRequest('POST', $body, $key, '1.1.1.4', $dataPath, $html, $rateDir);
check('balises retirées', $status === 200 && $result['card']['croupier'] === 'alert(1)Rien ne va plus');
$same = static fn () => array_merge($goodCard, ['traps' => [['text' => 'Fermer les écoutilles une à une', 'why' => 'a', 'mistake' => 'paniquer'], $goodCard['traps'][1]]]);
[$status] = handleCardRequest('POST', $body, $key, '1.1.1.4', $dataPath, $same, $rateDir);
check('choix en double refusé', $status === 422);

$codes = [];
for ($i = 0; $i < CARDS_RATE_LIMIT + 2; $i++) {
    [$codes[]] = handleCardRequest('POST', $body, $key, '9.9.9.9', $dataPath, $ok, $rateDir);
}
check('limite de débit appliquée avant l’appel', $codes[CARDS_RATE_LIMIT - 1] === 200 && $codes[CARDS_RATE_LIMIT] === 429);

$throws = static function () {
    throw new CardError(504, 'timeout', 'Groq n’a pas répondu à temps.');
};
[$status, $result] = handleCardRequest('POST', $body, $key, '1.1.1.5', $dataPath, $throws, $rateDir);
check('délai dépassé : erreur exploitable', $status === 504 && $result['error'] === 'timeout');

array_map('unlink', glob($rateDir . '/*'));
rmdir($rateDir);
echo $failures === 0 ? "Tous les tests PHP passent.\n" : "{$failures} test(s) en échec.\n";
exit($failures === 0 ? 0 : 1);
