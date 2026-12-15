<?php
declare(strict_types=1);

function reply(int $code, array $value): never {
    http_response_code($code);
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
    echo json_encode($value, JSON_THROW_ON_ERROR);
    exit;
}

$items = [
    ['id' => 1, 'title' => 'Review brief', 'state' => 'open'],
    ['id' => 2, 'title' => 'Plan work', 'state' => 'done']
];
$path = explode('?', $_SERVER['REQUEST_URI'], 2)[0];
$method = $_SERVER['REQUEST_METHOD'];
if ($path === '/estimates') {
    if ($method !== 'POST') reply(405, ['error' => 'method_not_allowed']);
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0]));
    if ($type !== 'text/plain') reply(415, ['error' => 'unsupported_media_type']);
    $body = file_get_contents('php://input', false, null, 0, 5);
    if ($body === false || !preg_match('/^[1-9][0-9]{0,3}$/D', $body) || (int)$body > 1440) {
        reply(400, ['error' => 'invalid_minutes']);
    }
    reply(200, ['minutes' => (int)$body, 'blocks' => intdiv((int)$body + 14, 15)]);
}
if ($method !== 'GET') reply(405, ['error' => 'method_not_allowed']);
if ($path === '/health' || $path === '/ready') {
    reply(200, ['service' => '@@ID@@', 'status' => $path === '/health' ? 'ok' : 'ready']);
}
if ($path === '/work-items') reply(200, ['items' => $items]);
if (str_starts_with($path, '/work-items/')) {
    $key = substr($path, 12);
    if (!preg_match('/^[1-9][0-9]{0,8}$/D', $key)) reply(400, ['error' => 'invalid_id']);
    foreach ($items as $item) {
        if ($item['id'] === (int)$key) reply(200, $item);
    }
}
reply(404, ['error' => 'not_found']);
