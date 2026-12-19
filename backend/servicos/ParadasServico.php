<?php
/**
 * ParadasServico — planejamento de viagens com múltiplas paradas.
 *
 * FUNÇÃO PURA: não lê POST, não escreve banco e não imprime nada.
 * A decisão de cada trecho vem SEMPRE de CalculoServico::calcular() — a
 * réplica exata da lógica antiga de Resultado.php. Aqui não existe fórmula
 * própria de consumo/autonomia: apenas percorremos a geometria e pedimos ao
 * CalculoServico para classificar o trecho (ok / chega_sem_reserva /
 * precisa_parar). As regras novas (piso de 10%, teto de 80%, desvio, backup)
 * são aplicadas POR CIMA do resultado dessa função.
 *
 * Coordenadas de entrada e saída: [lat, lon] (formato Leaflet).
 */

require_once __DIR__ . '/CompatibilidadeServico.php';
require_once __DIR__ . '/RotaGeometriaServico.php';
require_once __DIR__ . '/RespostaServico.php';
require_once __DIR__ . '/PostosServico.php';

const ETRIP_MAX_PARADAS = 15;
const ETRIP_RAIO_PARADA_INICIAL_KM = 10.0;
const ETRIP_RAIO_PARADA_MAX_KM = 80.0;
const ETRIP_PASSO_RECUO_KM = 10.0;
const ETRIP_TETO_CARGA_PERCENTUAL = 80.0;
const ETRIP_DESVIO_FATOR = 2.0; // ida e volta do posto até o traçado
const ETRIP_CACHE_REGIAO_SEGUNDOS = 21600; // 6 horas

/** Resposta padrão de erro legível — detalhes internos nunca vazam. */
function etripParadasErro(string $mensagem): array
{
    return [
        'erro' => true,
        'situacao' => 'inviavel_com_seguranca',
        'distancia_km' => null,
        'duracao_min' => null,
        'tempo_carga_min' => 0,
        'tempo_total_min' => null,
        'paradas' => [],
        'postos_consultados' => [],
        'avisos' => [$mensagem],
        'fonte' => 'local',
        'bateria_final_percentual' => null,
        'trecho_problematico_km' => null,
    ];
}

/**
 * Busca agrupada por região: uma consulta por cálculo para cada área de
 * ~11 km (lat/lon arredondados a 1 casa). Cache de 6 h em etripCacheGuardar.
 */
function etripParadasPostosRegiao(
    float $lat,
    float $lon,
    array &$memoria,
    array &$fontes,
    array &$avisos,
    ?callable $buscar,
    int &$consultas,
    int $maxConsultas
): array {
    $chave = round($lat, 1) . ',' . round($lon, 1);
    if (array_key_exists($chave, $memoria)) {
        return $memoria[$chave];
    }

    if ($consultas >= $maxConsultas) {
        $limite = 'Atingimos o limite de consultas de carregadores neste cálculo. '
            . 'Não recomendamos seguir sem confirmar uma parada segura.';
        if (!in_array($limite, $avisos, true)) {
            $avisos[] = $limite;
        }
        $memoria[$chave] = [];
        return [];
    }
    $consultas++;

    if (is_callable($buscar)) {
        $resposta = $buscar($lat, $lon, ETRIP_RAIO_PARADA_MAX_KM);
    } else {
        $emCache = etripCacheLer('postos_regiao', ['regiao' => $chave]);
        if ($emCache !== null) {
            $resposta = ['fonte' => 'cache', 'aviso' => null, 'postos' => (array) ($emCache['postos'] ?? [])];
        } else {
            $resposta = etripPostosListar($lat, $lon, ETRIP_RAIO_PARADA_MAX_KM, 100);
            if (!empty($resposta['postos'])) {
                etripCacheGuardar(
                    'postos_regiao',
                    ['regiao' => $chave],
                    ['postos' => $resposta['postos']],
                    ETRIP_CACHE_REGIAO_SEGUNDOS
                );
            }
        }
    }

    $fonte = (string) ($resposta['fonte'] ?? 'local');
    $fontes[] = $fonte;
    if ($fonte === 'local') {
        $avisos[] = 'Dados locais de carregadores; podem estar desatualizados.';
    }
    if (!empty($resposta['aviso'])) {
        $avisos[] = (string) $resposta['aviso'];
    }
    $postos = [];
    foreach ((array) ($resposta['postos'] ?? []) as $posto) {
        if (is_numeric($posto['lat'] ?? null) && is_numeric($posto['lon'] ?? null)) {
            $postos[] = (array) $posto;
        }
    }
    $memoria[$chave] = $postos;
    return $postos;
}

/**
 * Escolhe os postos viáveis para um ponto-alvo da rota.
 * Ordem de preferência: operacional, menor desvio, maior potência.
 * Todo candidato é validado por CalculoServico::calcular().
 */
function etripParadasCandidatos(
    array $postos,
    float $latAlvo,
    float $lonAlvo,
    float $raioKm,
    ?array $aceitos,
    array $carro,
    array $geometria,
    float $kmAtual,
    float $alcanceUtilKm,
    float $capacidade,
    float $consumo,
    float $reservaPct,
    float $bateriaAtual
): array {
    $candidatos = [];
    foreach ($postos as $posto) {
        if (!etripPostoCompativel($posto, $aceitos)) {
            continue;
        }
        if (etripDistanciaKm(
            $latAlvo, $lonAlvo, (float) $posto['lat'], (float) $posto['lon']
        ) > $raioKm) {
            continue;
        }

        $progresso = etripProgressoNaRota(
            $geometria, (float) $posto['lat'], (float) $posto['lon']
        );
        $kmPosto = (float) $progresso['progresso_km'];
        $desvio = round((float) $progresso['distancia_rota_km'] * ETRIP_DESVIO_FATOR, 2);
        $distTrecho = ($kmPosto - $kmAtual) + $desvio;

        // Nunca depois do limite e nunca além da autonomia útil.
        if ($kmPosto <= $kmAtual || $distTrecho > $alcanceUtilKm) {
            continue;
        }

        // A CLASSIFICAÇÃO do trecho vem da função antiga, sempre.
        $trecho = CalculoServico::calcular(
            $capacidade, $consumo, $bateriaAtual, $reservaPct, $distTrecho
        );
        if ($trecho['situacao'] !== 'ok') {
            continue;
        }

        $candidatos[] = [
            'posto' => $posto,
            'km_posto' => $kmPosto,
            'desvio_km' => $desvio,
            'distancia_trecho_km' => round($distTrecho, 2),
            'bateria_chegada' => (int) $trecho['bateria_chegada'],
            'situacao' => $trecho['situacao'],
            '_potencia' => (float) ($posto['potencia_max_kw'] ?? 0),
        ];
    }

    usort($candidatos, function ($a, $b) {
        $status = etripStatusRank($a['posto']) <=> etripStatusRank($b['posto']);
        if ($status !== 0) {
            return $status;
        }
        $desvio = $a['desvio_km'] <=> $b['desvio_km'];
        if ($desvio !== 0) {
            return $desvio;
        }
        return $b['_potencia'] <=> $a['_potencia'];
    });
    return $candidatos;
}

/**
 * @param array $entrada {
 *   geometria: [[lat,lon], ...],
 *   distancia_km: float,
 *   duracao_min: int (opcional),
 *   carro: ['bateria_kwh', 'consumo_kwh_km', 'conector', 'potencia_max_kw'],
 *   bateria_inicial_percentual: float,
 *   bateria_desejada_percentual: float,
 *   postos: array (opcional — lista fixa para testes),
 *   buscar_postos: callable (opcional — injeta a fonte de carregadores),
 *   fonte_rota: 'api'|'cache'|'local' (opcional)
 * }
 */
function etripParadasCalcular(array $entrada): array
{
    $capacidade = (float) ($entrada['carro']['bateria_kwh'] ?? 0);
    $consumo = (float) ($entrada['carro']['consumo_kwh_km'] ?? 0);
    $distanciaTotal = (float) ($entrada['distancia_km'] ?? 0);
    $bateriaAtual = (float) ($entrada['bateria_inicial_percentual'] ?? 0);
    $desejada = (float) ($entrada['bateria_desejada_percentual'] ?? 20);
    $carro = (array) ($entrada['carro'] ?? []);
    $geometria = [];

    foreach ((array) ($entrada['geometria'] ?? []) as $ponto) {
        if (is_numeric($ponto[0] ?? null) && is_numeric($ponto[1] ?? null)) {
            $geometria[] = [(float) $ponto[0], (float) $ponto[1]];
        }
    }

    if ($capacidade <= 0 || $consumo <= 0) {
        return etripParadasErro('Dados técnicos do carro incompletos. Escolha outro veículo.');
    }
    if ($distanciaTotal <= 0) {
        return etripParadasErro('Não foi possível calcular a rota agora. Tente novamente.');
    }
    if (!$geometria) {
        return etripParadasErro('Não foi possível posicionar a rota no mapa. Tente novamente.');
    }

    $reserva = CalculoServico::reservaEfetiva($desejada);
    $reservaPct = (float) $reserva['percentual'];
    $avisos = $reserva['ajustado'] ? [$reserva['aviso']] : [];
    $avisos[] = 'Valores estimados: clima, relevo, trânsito e carregadores podem alterar o resultado.';

    if ($bateriaAtual < $reservaPct) {
        $r = etripParadasErro(
            'Com ' . rtrim(rtrim(number_format($bateriaAtual, 0, ',', '.'), '0'), ',')
            . '% na saída você já estaria abaixo do mínimo seguro de '
            . RESERVA_MINIMA_PERCENTUAL . '%. Recarregue antes de viajar.'
        );
        $r['erro'] = false; // não é falha técnica: é uma viagem insegura
        return $r;
    }

    $aceitos = etripConectoresAceitos($carro['conector'] ?? '');
    $fontes = [(string) ($entrada['fonte_rota'] ?? 'api')];
    $memoriaRegioes = [];
    $postosFixos = (array) ($entrada['postos'] ?? []);
    $buscar = $entrada['buscar_postos'] ?? null;
    if (!is_callable($buscar) && array_key_exists('postos', $entrada)) {
        // Lista fixa (inclusive vazia) fornecida pelo chamador: nunca consulta rede.
        $buscar = function (float $lat, float $lon, float $raio) use ($postosFixos): array {
            $proximos = [];
            foreach ($postosFixos as $posto) {
                if (etripDistanciaKm(
                    $lat, $lon, (float) ($posto['lat'] ?? 0), (float) ($posto['lon'] ?? 0)
                ) <= $raio) {
                    $proximos[] = (array) $posto;
                }
            }
            return ['fonte' => 'api', 'aviso' => null, 'postos' => $proximos];
        };
    } elseif (!is_callable($buscar)) {
        $buscar = null;
    }

    $maxConsultas = max(1, min(20, (int) ($entrada['max_consultas_postos'] ?? 12)));
    $consultas = 0;
    $paradas = [];
    $kmAtual = 0.0;
    $bateriaChegadaFinal = $bateriaAtual;
    $tempoCarga = 0;
    $situacao = 'ok';
    $trechoProblematico = null;

    while (true) {
        $restante = max(0.0, $distanciaTotal - $kmAtual);
        $trechoFinal = CalculoServico::calcular(
            $capacidade, $consumo, $bateriaAtual, $reservaPct, $restante
        );
        if ($trechoFinal['situacao'] === 'ok') {
            $bateriaChegadaFinal = (int) $trechoFinal['bateria_chegada'];
            break;
        }

        if (count($paradas) >= ETRIP_MAX_PARADAS) {
            $situacao = 'exige_planejamento_especial';
            $avisos[] = 'A viagem exige ' . ETRIP_MAX_PARADAS . ' paradas ou mais e precisa de planejamento especial.';
            $trechoProblematico = round($kmAtual, 1);
            break;
        }

        // Autonomia útil e ponto-limite sobre a geometria [lat,lon].
        $alcanceUtilKm = ((($bateriaAtual - $reservaPct) / 100) * $capacidade) / $consumo;
        if ($alcanceUtilKm <= 0) {
            $situacao = 'inviavel_com_seguranca';
            $avisos[] = 'Não há autonomia útil suficiente para chegar ao próximo carregador com segurança.';
            $trechoProblematico = round($kmAtual, 1);
            break;
        }
        $limiteKm = min($distanciaTotal, $kmAtual + $alcanceUtilKm);

        $escolhidos = null;
        $recuo = 0.0;
        $recuou = false;

        while ($recuo < $alcanceUtilKm) {
            $alvoKm = $kmAtual + $alcanceUtilKm - $recuo;
            $alvo = etripPontoNaRota($geometria, $alvoKm);
            if (count($alvo) !== 2) {
                break;
            }
            $postosRegiao = etripParadasPostosRegiao(
                $alvo[0], $alvo[1], $memoriaRegioes, $fontes, $avisos, $buscar,
                $consultas, $maxConsultas
            );

            foreach ([ETRIP_RAIO_PARADA_INICIAL_KM, 20.0, 40.0, ETRIP_RAIO_PARADA_MAX_KM] as $raio) {
                if (
                    $raio > ETRIP_RAIO_PARADA_INICIAL_KM
                    && !in_array('Ampliamos a busca de carregadores para encontrar uma parada segura.', $avisos, true)
                ) {
                    $avisos[] = 'Ampliamos a busca de carregadores para encontrar uma parada segura.';
                }
                $candidatos = etripParadasCandidatos(
                    $postosRegiao, $alvo[0], $alvo[1], (float) $raio, $aceitos, $carro,
                    $geometria, $kmAtual, $alcanceUtilKm, $capacidade, $consumo,
                    $reservaPct, $bateriaAtual
                );
                if ($candidatos) {
                    $escolhidos = $candidatos;
                    break 2;
                }
            }
            $recuo += ETRIP_PASSO_RECUO_KM;
            $recuou = true;
        }

        if ($recuou) {
            $avisos[] = 'Não havia carregador seguro no limite da autonomia; recuamos ao longo da rota.';
        }
        if (!$escolhidos) {
            $situacao = 'inviavel_com_seguranca';
            $avisos[] = 'Não encontramos um carregador compatível e operacional que permita chegar com segurança. '
                . 'Não recomendamos seguir esta viagem com a bateria atual.';
            $trechoProblematico = round($limiteKm, 1);
            break;
        }

        $escolhido = $escolhidos[0];
        $backup = $escolhidos[1] ?? null;
        $posto = $escolhido['posto'];
        $bateriaChegada = (int) $escolhido['bateria_chegada'];
        $kmPosto = (float) $escolhido['km_posto'];

        // Carregar só o necessário para o trecho seguinte + reserva; teto 80%.
        $restanteApos = max(0.0, $distanciaTotal - $kmPosto);
        $necessarioPct = (($restanteApos * $consumo) / $capacidade) * 100 + $reservaPct;
        $bateriaSaida = (int) min(
            ETRIP_TETO_CARGA_PERCENTUAL,
            max($bateriaChegada, (float) ceil($necessarioPct))
        );

        $energiaAdicionada = max(0.0, (($bateriaSaida - $bateriaChegada) / 100) * $capacidade);
        $potenciaEfetiva = etripPotenciaEfetiva($posto, $carro);
        if ($potenciaEfetiva <= 0) {
            $minutos = null;
            $avisos[] = 'Potência do carregador "' . (string) ($posto['nome'] ?? 'carregador')
                . '" não informada; tempo de recarga indisponível.';
        } else {
            $minutos = (int) round(($energiaAdicionada / $potenciaEfetiva) * 60, 0);
            if ($energiaAdicionada > 0 && $minutos < 1) {
                $minutos = 1;
            }
            $tempoCarga += $minutos;
        }

        $paradas[] = [
            'ordem' => count($paradas) + 1,
            'posto' => $posto,
            'backup' => $backup ? $backup['posto'] : null,
            'km_acumulado' => round($kmPosto, 1),
            'bateria_chegada' => $bateriaChegada,
            'bateria_saida' => $bateriaSaida,
            'minutos_carga' => $minutos,
            'desvio_km' => (float) $escolhido['desvio_km'],
            'potencia_efetiva_kw' => $potenciaEfetiva > 0 ? round($potenciaEfetiva, 1) : null,
            'energia_adicionada_kwh' => round($energiaAdicionada, 2),
            'situacao_trecho' => 'ok',
        ];

        $kmAtual = $kmPosto;
        $bateriaAtual = (float) $bateriaSaida;
    }

    $consolidado = etripFontesConsolidadas($fontes, $avisos);
    $duracao = (int) ($entrada['duracao_min'] ?? 0);

    // Postos já consultados neste cálculo: reaproveitados pela resposta da API
    // para não repetir chamadas à OCM.
    $postosConsultados = [];
    $vistos = [];
    foreach ($memoriaRegioes as $grupo) {
        foreach ($grupo as $posto) {
            $chave = (string) ($posto['id'] ?? '') . '|'
                . (string) ($posto['lat'] ?? '') . '|' . (string) ($posto['lon'] ?? '');
            if (!isset($vistos[$chave])) {
                $vistos[$chave] = true;
                $postosConsultados[] = $posto;
            }
        }
    }

    return [
        'erro' => false,
        'situacao' => $situacao,
        'distancia_km' => round($distanciaTotal, 1),
        'duracao_min' => $duracao,
        'tempo_carga_min' => $tempoCarga,
        'tempo_total_min' => $duracao + $tempoCarga,
        'paradas' => $paradas,
        'postos_consultados' => $postosConsultados,
        'avisos' => $avisos,
        'aviso' => $consolidado['aviso'],
        'fonte' => $consolidado['fonte'],
        'bateria_final_percentual' => $bateriaChegadaFinal,
        'trecho_problematico_km' => $trechoProblematico,
        'reserva_percentual_efetiva' => $reservaPct,
    ];
}
