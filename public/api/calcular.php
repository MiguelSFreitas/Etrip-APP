<?php
/**
 * api/calcular.php — cálculo da Etapa A, com resposta JSON.
 * Visitantes podem calcular; só usuários logados salvam no histórico,
 * e nem assim quando o modo teste estiver ligado.
 */

require_once dirname(__DIR__, 2) . '/bootstrap.php';


header('Content-Type: application/json; charset=utf-8');

function responder($dados, $codigo = 200)
{
    http_response_code($codigo);
    echo json_encode($dados, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(['erro' => 'Método não permitido.'], 405);
}

iniciarSessao();

$corpo = json_decode(file_get_contents('php://input'), true);
if (!is_array($corpo)) {
    responder(['erro' => 'Requisição inválida.'], 400);
}

if (!isset($cidades, $distancias) || !is_array($cidades) || !is_array($distancias)) {
    responder(['erro' => 'Configuração de rotas indisponível.'], 500);
}

$origem = trim((string) ($corpo['origem'] ?? ''));
$destino = trim((string) ($corpo['destino'] ?? ''));
$saida = (float) ($corpo['percentual_saida'] ?? 80);
$chegada = (float) ($corpo['percentual_chegada'] ?? 20);

if ($origem === '' || $destino === '' || $origem === $destino) {
    responder(['erro' => 'Escolha origem e destino diferentes.'], 400);
}
if (!in_array($origem, $cidades, true) || !in_array($destino, $cidades, true)) {
    responder(['erro' => 'Cidade não cadastrada.'], 400);
}

$carroId = carroSelecionadoId();
$carro = $carroId ? etripBuscarCarro($carroId) : null;
if (!$carro) {
    responder(['erro' => 'Escolha um carro antes de calcular.'], 400);
}

$postos = [];
$cidadesDaRota = array_unique(array_merge(
    [$origem, $destino],
    CalculoServico::cidadesIntermediarias($origem, $destino, $cidades)
));
foreach ($cidadesDaRota as $cidade) {
    $postos = array_merge($postos, buscarPostosPorCidade($cidade));
}

try {
    $resultado = CalculoServico::montar(
        $carro,
        $origem,
        $destino,
        $saida,
        $chegada,
        $cidades,
        $distancias,
        $postos
    );
} catch (Exception $e) {
    responder(['erro' => $e->getMessage()], 400);
}

if (usuarioLogado() && !modoTesteAtivo()) {
    [$origemLat, $origemLon] = coordenadasCidade($origem);
    [$destinoLat, $destinoLon] = coordenadasCidade($destino);
    etripSalvarHistorico([
        'usuario_id' => idUsuarioLogado(),
        'carro' => etripNomeCarro($carro),
        'imagem' => $carro['caminho_imagem'] ?? '',
        'origem' => $origem,
        'destino' => $destino,
        'distancia_km' => $resultado['distancia_km'],
        'situacao' => $resultado['situacao'],
        'carro_id' => $carro['id'],
        'percentual_saida' => $saida,
        'percentual_chegada' => $chegada,
        'origem_lat' => $origemLat,
        'origem_lon' => $origemLon,
        'destino_lat' => $destinoLat,
        'destino_lon' => $destinoLon,
    ]);
}

responder($resultado);
