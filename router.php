<?php
/**
 * router.php — servidor embutido (php -S).
 * Mantém as URLs antigas na raiz e entrega as páginas de public/.
 * Pastas internas e bootstrap não são acessíveis por HTTP.
 */

$caminho = urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');

$rotas = [
    '/'                       => '/public/index.php',
    '/index.php'              => '/public/index.php',
    '/login.php'              => '/public/login.php',
    '/cadastro.php'           => '/public/cadastro.php',
    '/logout.php'             => '/public/logout.php',
    '/marcas.php'             => '/public/marcas.php',
    '/modelos.php'            => '/public/modelos.php',
    '/historico.php'          => '/public/historico.php',
    '/postos.php'             => '/public/postos.php',
    '/404.php'                => '/public/404.php',
    '/admin.php'              => '/public/admin/index.php',
    '/admin_marcas.php'       => '/public/admin/marcas.php',
    '/admin_carros.php'       => '/public/admin/carros.php',
    '/admin_editar_carro.php' => '/public/admin/carro-editar.php',
    '/suporte.php'            => '/public/ajuda/suporte.php',
    '/termos.php'             => '/public/ajuda/termos.php',
    '/privacidade.php'        => '/public/ajuda/privacidade.php',
    '/api/calcular.php'       => '/public/api/calcular.php',
    '/api/geocoding.php'      => '/public/api/geocoding.php',
    '/api/postos.php'         => '/public/api/postos.php',
    '/api/tema.php'           => '/public/api/tema.php',
];

if (isset($rotas[$caminho])) {
    require __DIR__ . $rotas[$caminho];
    return true;
}

$partes = explode('/', trim($caminho, '/'));
$primeira = $partes[0] ?? '';
$pastasBloqueadas = ['src', 'SQL', 'App', 'config', 'public', 'backend'];

if (
    in_array($primeira, $pastasBloqueadas, true) ||
    in_array($caminho, ['/bootstrap.php', '/router.php'], true)
) {
    http_response_code(404);
    require __DIR__ . '/public/404.php';
    return true;
}

$raiz = realpath(__DIR__);
$arquivo = realpath(__DIR__ . $caminho);

if (
    $arquivo !== false &&
    $raiz !== false &&
    str_starts_with($arquivo, $raiz . DIRECTORY_SEPARATOR) &&
    is_file($arquivo)
) {
    return false;
}

http_response_code(404);
require __DIR__ . '/public/404.php';
return true;
