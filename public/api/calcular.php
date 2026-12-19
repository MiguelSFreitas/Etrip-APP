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

    // Rota calculada UMA vez: mesma distância/duração/geometria para o
    // cálculo das 3 situações e para o planejamento de paradas.
    $rota = etripRotaCalcular(
        (float) $origem['lat'], (float) $origem['lon'],
        (float) $destino['lat'], (float) $destino['lon']
    );
    if (!empty($rota['erro']) || (float) ($rota['distancia_km'] ?? 0) <= 0) {
        etripApiResponder(etripViagemCalcular([
            'carro' => $carro,
            'origem' => $origem,
            'destino' => $destino,
            'percentual_saida' => $saida,
            'percentual_chegada' => $chegada,
            'rota' => etripRotaErro(),
        ]));
    }

    $planejamento = etripParadasCalcular([
        'geometria' => (array) ($rota['geometria'] ?? []),
        'distancia_km' => (float) $rota['distancia_km'],
        'duracao_min' => (int) ($rota['duracao_min'] ?? 0),
        'carro' => $carro,
        'bateria_inicial_percentual' => $saida,
        'bateria_desejada_percentual' => $chegada,
        'fonte_rota' => (string) ($rota['fonte'] ?? 'api'),
    ]);

    $resultado = etripViagemCalcular([
        'carro' => $carro,
        'origem' => $origem,
        'destino' => $destino,
        'percentual_saida' => $saida,
        'percentual_chegada' => $chegada,
        'rota' => $rota,
        'postos' => (array) ($planejamento['postos_consultados'] ?? []),
        'fontes' => $fontes,
        'avisos_extras' => array_merge(
            $avisos,
            (array) ($planejamento['avisos'] ?? [])
        ),
    ]);

    // Dados do planejamento de múltiplas paradas para o mapa e a linha do tempo.
    $resultado['paradas'] = (array) ($planejamento['paradas'] ?? []);
    $resultado['postos_consultados'] = (array) ($planejamento['postos_consultados'] ?? []);
    $resultado['situacao_paradas'] = (string) ($planejamento['situacao'] ?? 'ok');
    $resultado['tempo_carga_min'] = (int) ($planejamento['tempo_carga_min'] ?? 0);
    $resultado['tempo_total_min'] = (int) ($planejamento['tempo_total_min'] ?? 0);
    $resultado['bateria_final_percentual'] = $planejamento['bateria_final_percentual'] ?? null;
    $resultado['trecho_problematico_km'] = $planejamento['trecho_problematico_km'] ?? null;
    $resultado['reserva_percentual_efetiva'] = $planejamento['reserva_percentual_efetiva'] ?? null;

    $resultado['avisos'] = array_values(array_unique(array_filter(array_merge(
        (array) ($resultado['avisos'] ?? []),
        (array) ($planejamento['avisos'] ?? [])
    ), fn($a) => is_string($a) && $a !== '')));

    // O texto acompanha o planejamento de múltiplas paradas, não a regra
    // antiga de uma única parada.
    $quantidade = count($resultado['paradas']);
    $situacaoParadas = (string) $resultado['situacao_paradas'];
    if ($situacaoParadas === 'inviavel_com_seguranca') {
        $resultado['titulo'] = 'Inviável com segurança';
        $resultado['descricao'] = 'Não encontramos um carregador compatível e operacional que garanta a chegada com a reserva mínima. Não recomendamos seguir esta viagem com a bateria atual.';
    } elseif ($situacaoParadas === 'exige_planejamento_especial') {
        $resultado['titulo'] = 'Planejamento especial necessário';
        $resultado['descricao'] = 'Esta viagem exigiria muitas paradas. Revise o veículo, a bateria de saída ou o destino.';
    } elseif ($quantidade > 0) {
        $resultado['titulo'] = 'Viagem com ' . $quantidade . ($quantidade === 1 ? ' parada' : ' paradas');
        $resultado['descricao'] = 'Rota calculada com recargas suficientes para manter a reserva mínima em cada trecho.';
    }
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
