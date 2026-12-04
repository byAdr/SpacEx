<?php

declare(strict_types=1);

// Défi CGI : le croupier du casino orbital demande à Groq de réécrire une carte d'incident.
// La logique vit ici, hors de public/. L'entrée HTTP (public/api/cards.php) ne fait qu'appeler handleCardRequest.
//
// Clé : en-tête X-Groq-Key envoyé par le navigateur (clé collée par le joueur, jamais stockée ici),
// sinon variable d'environnement GROQ_API_KEY de l'hébergeur. La clé n'est jamais écrite ni journalisée.

const CARDS_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const CARDS_MAX_BODY = 2048;
const CARDS_RATE_LIMIT = 12;      // cartes par fenêtre et par adresse IP
const CARDS_RATE_WINDOW = 60;     // secondes
const CARDS_TIMEOUT = 12;         // durée maximale de l'appel à Groq, en secondes
const CARDS_KEY_PATTERN = '/^gsk_[A-Za-z0-9]{20,120}$/';

final class CardError extends RuntimeException
{
    public function __construct(public readonly int $status, public readonly string $codeName, string $message)
    {
        parent::__construct($message);
    }
}

function cardsData(string $path): array
{
    $contents = is_readable($path) ? file_get_contents($path) : false;
    $data = $contents === false ? null : json_decode($contents, true);
    if (!is_array($data) || !isset($data['incidents'], $data['mistakes'])) {
        throw new CardError(503, 'unavailable', 'Données des incidents indisponibles.');
    }
    return $data;
}

// Corps attendu : {"incident": "<id connu>", "level": 1..3, "seed": entier}. Tout le reste est refusé.
function parseCardRequest(string $raw, array $data): array
{
    if ($raw === '' || strlen($raw) > CARDS_MAX_BODY) {
        throw new CardError(400, 'bad_request', 'Corps de requête absent ou trop long.');
    }
    $body = json_decode($raw, true);
    if (!is_array($body) || array_diff(array_keys($body), ['incident', 'level', 'seed']) !== []) {
        throw new CardError(400, 'bad_request', 'Corps JSON invalide.');
    }
    $incident = null;
    foreach ($data['incidents'] as $entry) {
        if (($body['incident'] ?? null) === $entry['id']) {
            $incident = $entry;
        }
    }
    $level = $body['level'] ?? null;
    $seed = $body['seed'] ?? null;
    if ($incident === null || !is_int($level) || $level < 1 || $level > 3 || !is_int($seed) || $seed < 0 || $seed > 2147483647) {
        throw new CardError(400, 'bad_request', 'Incident, niveau ou graine invalide.');
    }
    return ['incident' => $incident, 'level' => $level, 'seed' => $seed];
}

function cardKey(?string $header): string
{
    $key = $header !== null && $header !== '' ? trim($header) : (string) getenv('GROQ_API_KEY');
    if ($key === '') {
        throw new CardError(401, 'no_key', 'Aucune clé Groq : le croupier joue avec ses cartes locales.');
    }
    if (preg_match(CARDS_KEY_PATTERN, $key) !== 1) {
        throw new CardError(401, 'bad_key', 'Clé Groq au mauvais format.');
    }
    return $key;
}

// Limite de débit par adresse IP, avant tout appel externe. Fichier temporaire verrouillé, adresse hachée.
function checkRateLimit(string $ip, ?string $dir = null, ?int $now = null): void
{
    $now ??= time();
    $file = ($dir ?? sys_get_temp_dir()) . '/iss-cards-' . hash('sha256', $ip) . '.json';
    $handle = @fopen($file, 'c+');
    if ($handle === false) {
        return;
    }
    try {
        flock($handle, LOCK_EX);
        $stamps = json_decode(stream_get_contents($handle) ?: '[]', true);
        $stamps = array_values(array_filter(is_array($stamps) ? $stamps : [], static fn ($stamp) => is_int($stamp) && $stamp > $now - CARDS_RATE_WINDOW));
        if (count($stamps) >= CARDS_RATE_LIMIT) {
            throw new CardError(429, 'rate_limited', 'Trop de cartes demandées : le croupier reprend ses cartes locales une minute.');
        }
        $stamps[] = $now;
        ftruncate($handle, 0);
        rewind($handle);
        fwrite($handle, json_encode($stamps));
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

// Schéma imposé à Groq (sorties structurées strictes) : tout est requis, rien d'autre n'est accepté.
function cardSchema(array $mistakes): array
{
    $text = static fn (int $max) => ['type' => 'string', 'description' => "Au plus {$max} caractères."];
    return [
        'type' => 'object',
        'additionalProperties' => false,
        'required' => ['situation', 'good', 'good_why', 'traps', 'lesson', 'croupier'],
        'properties' => [
            'situation' => $text(240),
            'good' => $text(110),
            'good_why' => $text(260),
            'traps' => [
                'type' => 'array',
                'minItems' => 2,
                'maxItems' => 2,
                'items' => [
                    'type' => 'object',
                    'additionalProperties' => false,
                    'required' => ['text', 'why', 'mistake'],
                    'properties' => ['text' => $text(110), 'why' => $text(260), 'mistake' => ['type' => 'string', 'enum' => array_keys($mistakes)]],
                ],
            ],
            'lesson' => $text(320),
            'croupier' => $text(140),
        ],
    ];
}

function cardPrompt(array $incident, int $level): array
{
    $levels = [
        1 => 'Niveau 1 (découverte) : les deux pièges sont clairement mauvais.',
        2 => 'Niveau 2 (consolidation) : un piège grossier et un piège plausible.',
        3 => 'Niveau 3 (expert) : deux pièges très plausibles, qui ressemblent à une bonne idée.',
    ];
    $facts = [
        'titre' => $incident['title'],
        'date' => $incident['when'],
        'exemples_de_situation' => $incident['situations'],
        'bonnes_reponses' => $incident['good'],
        'exemples_de_pieges' => array_map(static fn ($trap) => ['texte' => $trap['text'], 'pourquoi' => $trap['why'], 'erreur' => $trap['mistake']], $incident['traps']),
        'lecon' => $incident['lesson'],
    ];
    return [
        [
            'role' => 'system',
            'content' => 'Tu es le croupier d’un casino d’entraînement à bord de l’ISS, dans un jeu éducatif en français pour le grand public. '
                . 'Tu écris une carte d’incident : une situation, une bonne réponse et deux pièges, chacun avec une explication courte. '
                . 'Utilise uniquement les faits fournis : n’invente ni date, ni chiffre, ni nom. Phrases courtes, vocabulaire simple, tutoiement. '
                . 'Les réponses sont des actions de 4 à 12 mots, sans lettre ni numéro. Le champ croupier est une réplique de casino (jetons, mise, cartes) qui présente la carte sans donner la réponse. '
                . 'Aucun argent réel : on parle seulement de jetons d’entraînement.',
        ],
        [
            'role' => 'user',
            'content' => $levels[$level] . "\nFaits de l’incident (JSON) :\n" . json_encode($facts, JSON_UNESCAPED_UNICODE),
        ],
    ];
}

function callGroq(string $key, array $messages, array $schema, int $seed, ?callable $transport = null): array
{
    $payload = [
        'model' => getenv('GROQ_MODEL') ?: 'openai/gpt-oss-20b',
        'messages' => $messages,
        'temperature' => 0.7,
        'seed' => $seed,
        'max_completion_tokens' => 1200,
        'reasoning_effort' => 'low',
        'response_format' => ['type' => 'json_schema', 'json_schema' => ['name' => 'carte_incident', 'strict' => true, 'schema' => $schema]],
    ];
    if ($transport !== null) {
        return $transport($payload);
    }
    if (!function_exists('curl_init')) {
        throw new CardError(503, 'unavailable', 'Extension cURL absente sur le serveur.');
    }
    $curl = curl_init(CARDS_ENDPOINT);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_TIMEOUT => CARDS_TIMEOUT,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_FOLLOWLOCATION => false,
    ]);
    $response = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $errno = curl_errno($curl);
    if ($errno === CURLE_OPERATION_TIMEDOUT) {
        throw new CardError(504, 'timeout', 'Groq n’a pas répondu à temps.');
    }
    if ($response === false || $errno !== 0) {
        throw new CardError(502, 'upstream', 'Groq est injoignable depuis le serveur.');
    }
    if ($status === 401 || $status === 403) {
        throw new CardError(401, 'bad_key', 'Groq refuse cette clé.');
    }
    if ($status === 429) {
        throw new CardError(429, 'quota', 'Quota Groq atteint pour cette clé.');
    }
    if ($status !== 200) {
        throw new CardError(502, 'upstream', 'Groq a renvoyé une erreur.');
    }
    $json = json_decode((string) $response, true);
    $content = $json['choices'][0]['message']['content'] ?? null;
    $card = is_string($content) ? json_decode($content, true) : null;
    if (!is_array($card)) {
        throw new CardError(422, 'invalid_output', 'Réponse de Groq illisible.');
    }
    return $card;
}

// Contrôle de la carte reçue : mêmes règles que le schéma, plus des longueurs maximales.
// Le texte est nettoyé (balises retirées, espaces resserrés) ; le navigateur l'affiche comme texte.
function validateCard(mixed $card, array $mistakes): array
{
    $clean = static function (mixed $value, int $max): string {
        if (!is_string($value)) {
            throw new CardError(422, 'invalid_output', 'Carte incomplète.');
        }
        $text = trim(preg_replace('/\s+/u', ' ', strip_tags($value)) ?? '');
        if ($text === '' || mb_strlen($text) > $max) {
            throw new CardError(422, 'invalid_output', 'Texte de carte vide ou trop long.');
        }
        return $text;
    };
    if (!is_array($card) || !is_array($card['traps'] ?? null) || count($card['traps']) !== 2) {
        throw new CardError(422, 'invalid_output', 'Carte incomplète.');
    }
    $traps = [];
    foreach ($card['traps'] as $trap) {
        if (!is_array($trap) || !is_string($trap['mistake'] ?? null) || !array_key_exists($trap['mistake'], $mistakes)) {
            throw new CardError(422, 'invalid_output', 'Piège invalide.');
        }
        $traps[] = ['text' => $clean($trap['text'] ?? null, 130), 'why' => $clean($trap['why'] ?? null, 300), 'mistake' => $trap['mistake']];
    }
    $good = $clean($card['good'] ?? null, 130);
    $texts = array_map(static fn ($text) => mb_strtolower($text), [$good, $traps[0]['text'], $traps[1]['text']]);
    if (count(array_unique($texts)) !== 3) {
        throw new CardError(422, 'invalid_output', 'Deux choix identiques.');
    }
    return [
        'situation' => $clean($card['situation'] ?? null, 280),
        'good' => $good,
        'goodWhy' => $clean($card['good_why'] ?? null, 300),
        'traps' => $traps,
        'lesson' => $clean($card['lesson'] ?? null, 360),
        'croupier' => $clean($card['croupier'] ?? null, 160),
    ];
}

// Traite une requête complète et renvoie [statut HTTP, corps JSON]. Les détails techniques restent ici.
function handleCardRequest(string $method, string $raw, ?string $keyHeader, string $ip, string $dataPath, ?callable $transport = null, ?string $rateDir = null): array
{
    try {
        if ($method !== 'POST') {
            throw new CardError(405, 'method', 'Utilisez POST.');
        }
        $data = cardsData($dataPath);
        $request = parseCardRequest($raw, $data);
        $key = cardKey($keyHeader);
        checkRateLimit($ip, $rateDir);
        $card = callGroq($key, cardPrompt($request['incident'], $request['level']), cardSchema($data['mistakes']), $request['seed'], $transport);
        return [200, ['mode' => 'ia', 'incident' => $request['incident']['id'], 'level' => $request['level'], 'card' => validateCard($card, $data['mistakes'])]];
    } catch (CardError $error) {
        return [$error->status, ['mode' => 'repli', 'error' => $error->codeName, 'message' => $error->getMessage()]];
    } catch (Throwable) {
        return [500, ['mode' => 'repli', 'error' => 'server', 'message' => 'Erreur du serveur.']];
    }
}
