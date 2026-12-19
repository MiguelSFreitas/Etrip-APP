<?php
/**
 * marcas.php — primeira etapa do fluxo: escolher a marca do carro.
 */

require_once dirname(__DIR__) . '/bootstrap.php';


iniciarSessao();
$marcas = etripListarMarcasComContagem();

$tituloPagina = 'Qual é o seu carro? — ETRIP';
$cssPagina = ['marcas'];
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<?php require_once ETRIP_RAIZ . '/src/Views/head.php'; ?>
</head>
<body>
    <main class="app app--estreito marcas-app">
        <header class="cabecalho-app">
            <a href="index.php" aria-label="Ir para o início">
                <img src="/assets/img/etrip-logo-mini.png" alt="ETRIP" class="logo-app">
            </a>
            <div>
                <h1 class="titulo">Qual é o seu carro?</h1>
                <p class="subtitulo">Toque na sua marca e eu mostro os modelos.</p>
            </div>
        </header>

        <section class="cartao cartao--grande marcas-lista" aria-label="Marcas disponíveis">
            <?php if (!$marcas): ?>
                <p class="aviso aviso--alerta">Nenhuma marca cadastrada ainda. Atualize a página mais tarde ou fale com o suporte.</p>
            <?php else: ?>
                <?php foreach ($marcas as $marca): ?>
                    <?php
                    $total = (int) $marca['total_modelos'];
                    $rotulo = $total === 0 ? 'Sem modelos ainda' : ($total === 1 ? '1 modelo' : $total . ' modelos');
                    $logo = trim($marca['logo_caminho'] ?? '');
                    if ($logo !== '') {
                        $logo = preg_match('#^https?://#i', $logo) || str_starts_with($logo, '/')
                            ? $logo
                            : '/' . ltrim($logo, '/');
                    }
                    ?>
                    <?php if ($total > 0): ?>
                        <a class="linha-lista" href="modelos.php?marca=<?php echo (int) $marca['id']; ?>">
                    <?php else: ?>
                        <span class="linha-lista linha-lista--vazio">
                    <?php endif; ?>
                        <?php if ($logo !== ''): ?>
                            <img class="linha-lista__logo" src="<?php echo htmlspecialchars($logo, ENT_QUOTES, 'UTF-8'); ?>"
                                 alt="Logo <?php echo htmlspecialchars($marca['nome'], ENT_QUOTES, 'UTF-8'); ?>">
                        <?php else: ?>
                            <span class="linha-lista__inicial" aria-hidden="true">
                                <?php echo htmlspecialchars(mb_substr($marca['nome'], 0, 1, 'UTF-8'), ENT_QUOTES, 'UTF-8'); ?>
                            </span>
                        <?php endif; ?>
                        <span class="linha-lista__corpo">
                            <span class="linha-lista__nome"><?php echo htmlspecialchars($marca['nome'], ENT_QUOTES, 'UTF-8'); ?></span>
                            <span class="linha-lista__detalhe"><?php echo htmlspecialchars($rotulo, ENT_QUOTES, 'UTF-8'); ?></span>
                        </span>
                        <span class="linha-lista__seta"><?php echo icone('seta'); ?></span>
                    <?php if ($total > 0): ?>
                        </a>
                    <?php else: ?>
                        </span>
                    <?php endif; ?>
                <?php endforeach; ?>
            <?php endif; ?>
        </section>

        <p class="marcas-dica">Não achou sua marca? Ela pode ser adicionada pelo painel admin.</p>

        <?php require ETRIP_RAIZ . '/src/Views/menu.php'; ?>
    </main>

    <script src="/assets/js/tema.js"></script>
    <script src="/assets/js/menu.js"></script>
</body>
</html>
