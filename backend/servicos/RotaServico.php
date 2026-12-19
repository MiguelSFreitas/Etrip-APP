<?php
/**
 * RotaServico — ORS Directions (driving-car) em api.heigit.org.
 * Ordem: cache (24h) -> API (4s) -> fallback local (distância fixa das 7 cidades).
 * A geometria devolvida ao navegador já vem em [lat,lon] (formato Leaflet).
 */

const ETRIP_ORS_ROTA_BASE = 'https://api.heigit.org/openrouteservice/v2/directions';
const ETRIP_CACHE_ROTA_SEGUNDOS = 86400; // 24 horas

/** Resposta padrão de erro legível, sem detalhes internos. */
function etripRotaErro(): array {
    return [
        'fonte' => 'local',
        'aviso' => 'Não foi possível calcular a rota agora. Tente novamente.',
        'erro' => true,
        'distancia_km' => null,
        'duracao_min' => null,
        'geometria' => [],
    ];
}

function etripRotaPontoValido(float $lat, float $lon): bool {
    return $lat >= -90 && $lat <= 90 && $lon >= -180 && $lon <= 180 && is_finite($lat) && is_finite($lon);
}

function etripRotaCalcular(float $latOri, float $lonOri, float $latDst, float $lonDst): array {
    if (!etripRotaPontoValido($latOri, $lonOri) || !etripRotaPontoValido($latDst, $lonDst)) {
        return etripRotaErro();
    }

    $parametros = [
        'origem_lat' => $latOri, 'origem_lon' => $lonOri,
        'destino_lat' => $latDst, 'destino_lon' => $lonDst,
    ];

    $emCache = etripCacheLer('rota', $parametros);
    if ($emCache !== null) {
        return [
            'fonte' => 'cache',
            'aviso' => null,
            'erro' => false,
            'distancia_km' => (float) ($emCache['distancia_km'] ?? 0),
            'duracao_min' => (int) ($emCache['duracao_min'] ?? 0),
            'geometria' => (array) ($emCache['geometria'] ?? []),
        ];
    }

    $chave = etripChaveApi('ORS_KEY');
    if ($chave !== null) {
        // ORS espera longitude,latitude; a conversão acontece só em CoordenadaServico.
        $inicio = implode(',', etripParaOrs($latOri, $lonOri));
        $fim = implode(',', etripParaOrs($latDst, $lonDst));
        $query = http_build_query(['start' => $inicio, 'end' => $fim]);

        $resposta = etripHttpGetJson(
            ETRIP_ORS_ROTA_BASE . '/driving-car?' . $query,
            ['Authorization: Bearer ' . $chave, 'Accept: application/geo+json']
        );

        if ($resposta !== null) {
            $feature = (array) ($resposta['features'][0] ?? []);
            $resumo = (array) ($feature['properties']['summary'] ?? []);
            $geometriaBruta = (array) ($feature['geometry']['coordinates'] ?? []);
            $geometria = etripDeOrsLinha($geometriaBruta);
            if (isset($resumo['distance'], $resumo['duration']) && $geometria) {
                $dados = [
                    'distancia_km' => round((float) $resumo['distance'] / 1000, 1),
                    'duracao_min' => max(1, (int) round((float) $resumo['duration'] / 60)),
                    'geometria' => $geometria,
                ];
                etripCacheGuardar('rota', $parametros, $dados, ETRIP_CACHE_ROTA_SEGUNDOS);
                return ['fonte' => 'api', 'aviso' => null, 'erro' => false] + $dados;
            }
        }
    }

    $origem = etripCidadeLocalPorCoordenada($latOri, $lonOri);
    $destino = etripCidadeLocalPorCoordenada($latDst, $lonDst);
    if ($origem !== null && $destino !== null) {
        $local = etripDistanciaLocal($origem, $destino);
        if ($local !== null) {
            return [
                'fonte' => 'local',
                'aviso' => 'Rota aproximada pela malha local (serviço de rotas indisponível).',
                'erro' => false,
                'distancia_km' => (float) $local['distancia_km'],
                'duracao_min' => (int) $local['tempo_min'],
                'geometria' => [],
            ];
        }
    }

    return etripRotaErro();
}
