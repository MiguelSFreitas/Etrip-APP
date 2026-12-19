<?php
/**
 * HistoricoModel.php — persistência das simulações da nova interface.
 */

require_once __DIR__ . '/../Infra/Query.php';

function etripSalvarHistorico($registro)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare(
        'INSERT INTO historico_simulacoes
            (usuario_id, carro, imagem, origem, destino, distancia_km, duracao_min, fonte, situacao,
             carro_id, percentual_saida, percentual_chegada,
             origem_lat, origem_lon, destino_lat, destino_lon)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $registro['usuario_id'],
        $registro['carro'],
        $registro['imagem'],
        $registro['origem'],
        $registro['destino'],
        $registro['distancia_km'],
        $registro['duracao_min'] ?? null,
        in_array($registro['fonte'] ?? 'local', ['api', 'cache', 'local'], true) ? $registro['fonte'] : 'local',
        $registro['situacao'],
        $registro['carro_id'],
        $registro['percentual_saida'],
        $registro['percentual_chegada'],
        $registro['origem_lat'] ?? null,
        $registro['origem_lon'] ?? null,
        $registro['destino_lat'] ?? null,
        $registro['destino_lon'] ?? null,
    ]);
}

function etripListarHistorico($usuarioId, $limite = 20)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare(
        'SELECT * FROM historico_simulacoes
         WHERE usuario_id = ?
         ORDER BY data_hora DESC
         LIMIT ' . max(1, min(100, (int) $limite))
    );
    $stmt->execute([(int) $usuarioId]);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function etripBuscarHistorico($id, $usuarioId)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare(
        'SELECT * FROM historico_simulacoes WHERE id = ? AND usuario_id = ?'
    );
    $stmt->execute([(int) $id, (int) $usuarioId]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

function etripExcluirHistorico($id, $usuarioId)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare(
        'DELETE FROM historico_simulacoes WHERE id = ? AND usuario_id = ?'
    );
    $stmt->execute([(int) $id, (int) $usuarioId]);
    return $stmt->rowCount() > 0;
}
