<?php
/**
 * CalculoServico.php — mesma regra das 3 situações do Resultado.php,
 * agora isolada da página para o endpoint JSON da nova interface.
 * O Resultado.php antigo permanece intacto como alternativa.
 */

class CalculoServico
{
    const TARIFA_KWH = 0.75;

    public static function calcular($capacidade, $consumo, $saida, $chegadaDesejada, $distancia)
    {
        if ($capacidade <= 0 || $consumo <= 0 || $distancia <= 0) {
            throw new Exception('Dados do carro ou da rota inválidos.');
        }
        if ($saida < 0 || $saida > 100 || $chegadaDesejada < 0 || $chegadaDesejada > 100) {
            throw new Exception('Percentuais de bateria devem estar entre 0 e 100.');
        }
        if ($saida <= $chegadaDesejada) {
            throw new Exception('A bateria ao sair deve ser maior que a desejada na chegada.');
        }

        $disponivel = $capacidade * ($saida / 100);
        $reserva = $capacidade * ($chegadaDesejada / 100);
        $utilizavel = $disponivel - $reserva;
        $necessaria = $distancia * $consumo;
        $alcanceReal = $disponivel / $consumo;

        if ($necessaria <= $utilizavel) {
            $situacao = 'ok';
        } elseif ($distancia <= $alcanceReal) {
            $situacao = 'chega_sem_reserva';
        } else {
            $situacao = 'precisa_parar';
        }

        $faltante = $situacao === 'ok' ? 0 : round($necessaria - $utilizavel, 2);
        $chegadaReal = (($disponivel - $necessaria) / $capacidade) * 100;

        return [
            'situacao' => $situacao,
            'energia_necessaria_kwh' => round($necessaria, 2),
            'energia_faltante_kwh' => $faltante,
            'distancia_maxima_km' => round($alcanceReal, 1),
            'bateria_chegada' => max(0, min(100, (int) round($chegadaReal))),
        ];
    }

    public static function custo($energiaKwh)
    {
        return round($energiaKwh * self::TARIFA_KWH, 2);
    }

    public static function melhorPosto($cidade, $postos)
    {
        $candidatos = [];
        foreach ($postos as $posto) {
            if (($posto['cidade'] ?? '') === $cidade) {
                $candidatos[] = $posto;
            }
        }
        if (!$candidatos) {
            return null;
        }
        usort($candidatos, function ($a, $b) {
            return ($b['potencia_kw'] ?? 0) <=> ($a['potencia_kw'] ?? 0);
        });
        return $candidatos[0];
    }

    public static function cidadesIntermediarias($origem, $destino, $cidades)
    {
        $i = array_search($origem, $cidades, true);
        $j = array_search($destino, $cidades, true);
        if ($i === false || $j === false) {
            return [];
        }
        if ($i < $j) {
            return array_slice($cidades, $i + 1, $j - $i - 1);
        }
        return array_reverse(array_slice($cidades, $j + 1, $i - $j - 1));
    }

    public static function paradaViavel($origem, $destino, $alcance, $cidades, $distancias, $postos)
    {
        $melhor = null;
        foreach (self::cidadesIntermediarias($origem, $destino, $cidades) as $cidade) {
            $rota = null;
            foreach ($distancias as $item) {
                if (
                    ($item['origem'] === $origem && $item['destino'] === $cidade) ||
                    ($item['origem'] === $cidade && $item['destino'] === $origem)
                ) {
                    $rota = $item;
                    break;
                }
            }
            if (!$rota || $rota['distancia_km'] > $alcance) {
                continue;
            }
            $posto = self::melhorPosto($cidade, $postos);
            if ($posto) {
                $melhor = ['cidade' => $cidade, 'posto' => $posto];
            }
        }
        return $melhor;
    }

    public static function montar($carro, $origem, $destino, $saida, $chegada, $cidades, $distancias, $postos)
    {
        $rota = null;
        foreach ($distancias as $item) {
            if (
                ($item['origem'] === $origem && $item['destino'] === $destino) ||
                ($item['origem'] === $destino && $item['destino'] === $origem)
            ) {
                $rota = $item;
                break;
            }
        }
        if (!$rota) {
            throw new Exception('Essa rota ainda não está cadastrada.');
        }

        $resultado = self::calcular(
            (float) $carro['bateria_kwh'],
            (float) $carro['consumo_kwh_km'],
            (float) $saida,
            (float) $chegada,
            (float) $rota['distancia_km']
        );

        $resultado['origem'] = $origem;
        $resultado['destino'] = $destino;
        $resultado['distancia_km'] = (float) $rota['distancia_km'];
        $resultado['tempo_min'] = (int) $rota['tempo_min'];
        $resultado['custo_estimado'] = self::custo($resultado['energia_necessaria_kwh']);
        $resultado['posto'] = null;
        $resultado['cidade_parada'] = null;

        if ($resultado['situacao'] === 'ok') {
            $resultado['titulo'] = 'Aguenta tranquilo';
            $resultado['descricao'] = 'Você chega com a reserva de bateria que definiu, sem precisar parar.';
        } elseif ($resultado['situacao'] === 'chega_sem_reserva') {
            $resultado['titulo'] = 'Chega abaixo da reserva';
            $resultado['descricao'] = 'O carro chega ao destino, mas com menos bateria do que você queria. Recomendamos recarregar ao chegar.';
            $resultado['posto'] = self::melhorPosto($destino, $postos)
                ?: self::melhorPosto($origem, $postos);
        } else {
            $resultado['titulo'] = 'Precisa parar';
            $resultado['descricao'] = 'Com a bateria atual, o carro não chega ao destino sem recarregar no caminho.';
            $parada = self::paradaViavel(
                $origem,
                $destino,
                $resultado['distancia_maxima_km'],
                $cidades,
                $distancias,
                $postos
            );
            if ($parada) {
                $resultado['cidade_parada'] = $parada['cidade'];
                $resultado['posto'] = $parada['posto'];
                $resultado['descricao'] .= ' Melhor parada: ' . $parada['cidade'] . '.';
            } else {
                $resultado['posto'] = self::melhorPosto($origem, $postos);
                $resultado['descricao'] .= ' Recarregue antes de sair, na cidade de origem.';
            }
        }

        return $resultado;
    }
}
