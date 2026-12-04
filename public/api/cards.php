<?php

declare(strict_types=1);

// Entrée HTTP minimale du défi CGI : toute la logique est dans app/cards.php.
require __DIR__ . '/../../app/cards.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

[$status, $body] = handleCardRequest(
    $_SERVER['REQUEST_METHOD'] ?? 'GET',
    (string) file_get_contents('php://input', false, null, 0, CARDS_MAX_BODY + 1),
    $_SERVER['HTTP_X_GROQ_KEY'] ?? null,
    (string) ($_SERVER['REMOTE_ADDR'] ?? 'inconnue'),
    __DIR__ . '/../../src/data/iss.json',
);
http_response_code($status);
echo json_encode($body, JSON_UNESCAPED_UNICODE);
