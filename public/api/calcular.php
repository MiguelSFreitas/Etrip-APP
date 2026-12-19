<?php
/**
 * api/calcular.php — origem e destino digitados livremente no Brasil.
 * Geocoding ORS -> rota ORS -> postos OCM -> regras das 3 situações.
 * Visitantes calculam; só quem está logado salva no histórico (fora do modo teste).
 */

require_once dirname(__DIR__, 2) . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    etripApiErro('Método não permitido.', 405);
}
if (!etripLimitePermitir('calcular', 20)) {
    etripLimiteExcedido();
}

iniciarSessao();
$dados = etripApiCorpoJson();
if (!$dados) {
    etripApiErro('Requisição inválida.', 400);
}

$origemTexto = trim((string) ($dados['origem'] ?? ''));
$destinoTexto = trim((string) ($dados['destino'] ?? ''));
$saida = (float) ($dados['percentual_saida'] ?? 80);
$chegada = (float) ($dados['percentual_chegada'] ?? 20);

function etripPontoDaRequisicao(
    string $texto,
    array $dados,
    string $prefixo,
    array &$fontes,
    array &$avisos
): array {
    $lat = isset($dados[$prefixo . '_lat']) && is_numeric($dados[$prefixo . '_lat'])
        ? (float) $dados[$prefixo . '_lat'] : null;
    $lon = isset($dados[$prefixo . '_lon']) && is_numeric($dados[$prefixo . '_lon'])
        ? (float) $dados[$prefixo . '_lon'] : null;

    if (($lat === null) !== ($lon === null)) {
        throw new RuntimeException('Informe as coordenadas completas ou digite o endereço.');
    }
    if ($lat !== null && $lon !== null) {
        if (!etripRotaPontoValido($lat, $lon)) {
            throw new RuntimeException('Localização inválida.');
        }
        // Coordenadas vêm da escolha no autocomplete ou do GPS: não são fallback.
        return ['nome' => $texto, 'lat' => $lat, 'lon' => $lon];
    }
    if (mb_strlen($texto, 'UTF-8') < 3) {
        throw new RuntimeException('Digite ao menos 3 caracteres para a origem e o destino.');
    }
    if (mb_strlen($texto, 'UTF-8') > 120) {
        throw new RuntimeException('Endereço muito longo.');
    }

    $resposta = etripGeocodingSearch($texto);
    $fonte = (string) ($resposta['fonte'] ?? 'local');
    if ($fonte !== 'api') {
        $fontes[] = $fonte;
    }
    if (!empty($resposta['aviso'])) {
        $avisos[] = (string) $resposta['aviso'];
    }
    $resultados = (array) ($resposta['resultados'] ?? []);
    if (!$resultados) {
        throw new RuntimeException('Não encontramos esse local. Tente outro endereço.');
    }
    $primeiro = (array) $resultados[0];
    return [
        'nome' => (string) ($primeiro['nome'] ?? $texto),
        'lat' => (float) ($primeiro['lat'] ?? 0),
        'lon' => (float) ($primeiro['lon'] ?? 0),
    ];
}

$carroId = carroSelecionadoId();
$carro = $carroId ? etripBuscarCarro($carroId) : null;
if (!$carro) {
    etripApiErro('Escolha um carro antes de calcular.', 400);
}

$fontes = [];
$avisos = [];
try {
    $origem = etripPontoDaRequisicao($origemTexto, $dados, 'origem', $fontes, $avisos);
    $destino = etripPontoDaRequisicao($destinoTexto, $dados, 'destino', $fontes, $avisos);

    $mesmaOrigem = etripTextoNormalizado((string) $origem['nome']) === etripTextoNormalizado((string) $destino['nome']);
    $muitoPerto = etripDistanciaKm(
        (float) $origem['lat'], (float) $origem['lon'],
        (float) $destino['lat'], (float) $destino['lon']
    ) < 1;
    if ($mesmaOrigem || $muitoPerto) {
        throw new RuntimeException('Escolha origem e destino diferentes.');
    }

    $resultado = etripViagemCalcular([
        'carro' => $carro,
        'origem' => $origem,
        'destino' => $destino,
        'percentual_saida' => $saida,
        'percentual_chegada' => $chegada,
        'fontes' => $fontes,
        'avisos_extras' => $avisos,
    ]);
} catch (RuntimeException $e) {
    // Mensagens aqui são próprias do usuário; exceções internas nunca são expostas.
    etripApiErro($e->getMessage(), 400);
}

$salvo = false;
if (!empty($resultado['erro'])) {
    etripApiResponder($resultado);
}

if (usuarioLogado() && !modoTesteAtivo()) {
    try {
        etripSalvarHistorico([
            'usuario_id' => idUsuarioLogado(),
            'carro' => etripNomeCarro($carro),
            'imagem' => (string) ($carro['caminho_imagem'] ?? ''),
            'origem' => mb_substr((string) $origem['nome'], 0, 180),
            'destino' => mb_substr((string) $destino['nome'], 0, 180),
            'distancia_km' => (float) $resultado['distancia_km'],
            'situacao' => (string) $resultado['situacao'],
            'carro_id' => (int) $carro['id'],
            'percentual_saida' => $saida,
            'percentual_chegada' => $chegada,
            'origem_lat' => (float) $origem['lat'],
            'origem_lon' => (float) $origem['lon'],
            'destino_lat' => (float) $destino['lat'],
            'destino_lon' => (float) $destino['lon'],
            'duracao_min' => (int) $resultado['duracao_min'],
            'fonte' => in_array((string) $resultado['fonte'], ['api', 'cache', 'local'], true)
                ? (string) $resultado['fonte'] : 'local',
        ]);
        $salvo = true;
    } catch (Throwable $e) {
        if (function_exists('etripRegistrarFalha')) {
            etripRegistrarFalha('historico', $e);
        }
    }
}

$resultado['salvo'] = $salvo;
// O traçado é necessário para desenhar a rota no Leaflet; sem ele, o mapa
// mostra apenas os marcadores e um aviso.
etripApiResponder($resultado);
