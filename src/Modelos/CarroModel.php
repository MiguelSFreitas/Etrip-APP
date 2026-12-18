<?php
/**
 * backend/modelos/CarroModel.php — consultas usadas pela nova interface.
 * Toda consulta com parâmetro usa prepared statement.
 */

require_once __DIR__ . '/../Infra/Query.php';

function etripListarMarcasComContagem()
{
    $pdo = conectarBanco();
    $stmt = $pdo->query(
        'SELECT m.id, m.nome, m.logo_caminho, COUNT(DISTINCT c.modelo) AS total_modelos
         FROM marcas m
         LEFT JOIN carros c ON c.marca_id = m.id
         GROUP BY m.id, m.nome, m.logo_caminho
         ORDER BY m.nome'
    );
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function etripBuscarMarca($id)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare('SELECT id, nome, logo_caminho FROM marcas WHERE id = ?');
    $stmt->execute([(int) $id]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

function etripModelosDaMarca($marcaId)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare(
        'SELECT DISTINCT modelo FROM carros WHERE marca_id = ? ORDER BY modelo'
    );
    $stmt->execute([(int) $marcaId]);
    return $stmt->fetchAll(PDO::FETCH_COLUMN);
}

function etripVersoesDoModelo($marcaId, $modelo)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare(
        'SELECT id, versao, bateria_kwh, conector, potencia_max_kw, carroceria, caminho_imagem
         FROM carros
         WHERE marca_id = ? AND modelo = ?
         ORDER BY versao'
    );
    $stmt->execute([(int) $marcaId, $modelo]);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function etripBuscarCarro($id)
{
    $pdo = conectarBanco();
    $stmt = $pdo->prepare('SELECT * FROM carros WHERE id = ?');
    $stmt->execute([(int) $id]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

function etripNomeCarro($carro)
{
    if (!$carro) {
        return '';
    }
    return trim($carro['marca'] . ' ' . $carro['modelo'] . ' ' . $carro['versao']);
}

function etripImagemCarro($carro)
{
    $caminho = trim($carro['caminho_imagem'] ?? '');
    if ($caminho === '') {
        return '';
    }
    if (preg_match('#^https?://#i', $caminho) || str_starts_with($caminho, '/')) {
        return $caminho;
    }
    return '/' . ltrim($caminho, '/');
}
