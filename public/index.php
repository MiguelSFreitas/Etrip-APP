<?php
/**
 * index.php — casca mobile-first do mapa (Etapa A).
 * Login é opcional; é preciso ter um carro selecionado na sessão.
 */

require_once dirname(__DIR__) . '/bootstrap.php';


iniciarSessao();

if (!temCarroSelecionado()) {
    header('Location: marcas.php');
    exit;
}

$carro = etripBuscarCarro(carroSelecionadoId());
if (!$carro) {
    limparCarroSelecionado();
    header('Location: marcas.php');
    exit;
}

$reabrir = null;
if (isset($_GET['reabrir']) && usuarioLogado()) {
    $reabrir = etripBuscarHistorico($_GET['reabrir'], idUsuarioLogado());
    if ($reabrir) {
        $carroReabierto = etripBuscarCarro($reabrir['carro_id']);
        if ($carroReabierto) {
            selecionarCarro(
                $carroReabierto['id'],
                etripNomeCarro($carroReabierto),
                etripImagemCarro($carroReabierto)
            );
            $stmt = conectarBanco()->prepare('UPDATE usuarios SET carro_id = ? WHERE id = ?');
            $stmt->execute([$carroReabierto['id'], idUsuarioLogado()]);
            $carro = $carroReabierto;
        }
    }
}

$origemInicial = $reabrir['origem'] ?? '';
$destinoInicial = $reabrir['destino'] ?? '';
$bateriaInicial = $reabrir ? (int) round((float) $reabrir['percentual_saida']) : 93;
$desejadaInicial = $reabrir ? (int) round((float) $reabrir['percentual_chegada']) : 20;

$tituloPagina = 'ETRIP — Mapa';
$cssPagina = ['mapa'];
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<?php require_once ETRIP_RAIZ . '/src/Views/head.php'; ?>
</head>
<body>
    <div class="tela-mapa">
        <div id="mapa" aria-label="Mapa (em breve)">
            <div class="mapa-placeholder">
                <p class="mapa-placeholder__texto">
                    <?php echo icone('informacao', 'icone--pequeno'); ?> Mapa em breve
                </p>
            </div>
        </div>

        <header class="topbar-mapa">
            <div class="topbar-mapa__grupo">
                <a class="botao botao--circulo botao--translucido" href="index.php" aria-label="Ir para o início" title="Início">
                    <img src="/assets/img/etrip-logo-mini.png" alt="ETRIP" class="busca-campo__icone">
                </a>
                <button type="button" class="botao botao--circulo botao--translucido" disabled
                        aria-label="Centralizar minha localização (em breve)" title="em breve">
                    <?php echo icone('mira'); ?>
                </button>
                <button type="button" class="botao botao--circulo botao--translucido" disabled
                        aria-label="Postos por perto (em breve)" title="em breve">
                    <?php echo icone('raio'); ?>
                </button>

                <?php if (ehVisitante()): ?>
                    <a class="botao botao--pastilha" href="login.php">Entrar</a>
                <?php elseif (usuarioLogado()): ?>
                    <a class="botao botao--circulo botao--translucido" href="historico.php"
                       aria-label="Histórico de viagens" title="Histórico">
                        <?php echo icone('relogio'); ?>
                    </a>
                <?php endif; ?>
            </div>
        </header>

        <section class="bottomsheet" id="sheet-mapa" aria-label="Planejar viagem">
            <button type="button" class="bottomsheet__alca" id="sheet-alca"
                    aria-label="Alterar altura do painel" aria-expanded="false">
                <span></span>
            </button>

            <div class="bottomsheet__corpo">
                <div class="busca-linha">
                    <button type="button" class="busca-campo" id="busca-campo" data-abrir="busca-folha">
                        <img src="/assets/img/etrip-logo-mini.png" alt="ETRIP" class="busca-campo__icone">
                        <span class="busca-campo__texto" id="busca-campo-texto">
                            <?php echo $destinoInicial !== '' ? htmlspecialchars($destinoInicial, ENT_QUOTES, 'UTF-8') : 'Para onde vamos?'; ?>
                        </span>
                    </button>
                    <button type="button" class="busca-ajustes" data-abrir="ajustes-folha" aria-label="Ajustes da viagem" title="Ajustes">
                        <?php echo icone('ajustes'); ?>
                    </button>
                </div>

                <article class="cartao-carro">
                    <div class="cartao-carro__topo">
                        <h2 class="cartao-carro__nome"><?php echo htmlspecialchars(etripNomeCarro($carro), ENT_QUOTES, 'UTF-8'); ?></h2>
                        <a class="cartao-carro__trocar" href="marcas.php" aria-label="Trocar carro" title="Trocar carro">
                            <?php echo icone('trocar'); ?>
                        </a>
                    </div>

                    <div class="cartao-carro__corpo">
                        <div class="bateria-info">
                            <span class="bateria-pct">
                                <?php echo icone('bateria', 'icone--grande'); ?>
                                <span id="bateria-pct"><?php echo $bateriaInicial; ?>%</span>
                            </span>
                            <span class="bateria-legenda">Bateria ao sair</span>
                        </div>
                        <?php if (($carro['caminho_imagem'] ?? '') !== ''): ?>
                            <img class="cartao-carro__foto" src="<?php echo htmlspecialchars(etripImagemCarro($carro), ENT_QUOTES, 'UTF-8'); ?>"
                                 alt="<?php echo htmlspecialchars(etripNomeCarro($carro), ENT_QUOTES, 'UTF-8'); ?>">
                        <?php endif; ?>
                    </div>

                    <label class="sr-only" for="bateria-saida">Bateria ao sair</label>
                    <input type="range" class="slider" id="bateria-saida" min="0" max="100"
                           value="<?php echo $bateriaInicial; ?>">
                </article>

                <?php if (ehVisitante() || !usuarioLogado()): ?>
                    <p class="aviso-visitante">
                        <a href="login.php">Entre</a> para salvar suas viagens.
                    </p>
                <?php endif; ?>

                <div id="resultado-area" aria-live="polite"></div>
            </div>
        </section>

        <section class="folha" id="busca-folha" role="dialog" aria-modal="true" aria-label="Para onde vamos?">
            <div class="folha__alca" aria-hidden="true"></div>
            <header class="folha__cabecalho">
                <h2 class="folha__titulo">Para onde vamos?</h2>
                <button type="button" class="folha__fechar" data-fechar aria-label="Fechar"><?php echo icone('fechar'); ?></button>
            </header>
            <div class="folha__corpo">
                <p class="campo">
                    <label class="etiqueta" for="origem">Origem</label>
                    <select class="seletor" name="origem" id="origem" required>
                        <option value="">Selecione a origem</option>
                        <?php foreach ($cidades as $cidade): ?>
                            <option value="<?php echo htmlspecialchars($cidade, ENT_QUOTES, 'UTF-8'); ?>"
                                <?php echo $cidade === $origemInicial ? 'selected' : ''; ?>>
                                <?php echo htmlspecialchars($cidade, ENT_QUOTES, 'UTF-8'); ?>
                            </option>
                        <?php endforeach; ?>
                    </select>
                </p>
                <p class="campo">
                    <label class="etiqueta" for="destino">Destino</label>
                    <select class="seletor" name="destino" id="destino" required>
                        <option value="">Selecione o destino</option>
                        <?php foreach ($cidades as $cidade): ?>
                            <option value="<?php echo htmlspecialchars($cidade, ENT_QUOTES, 'UTF-8'); ?>"
                                <?php echo $cidade === $destinoInicial ? 'selected' : ''; ?>>
                                <?php echo htmlspecialchars($cidade, ENT_QUOTES, 'UTF-8'); ?>
                            </option>
                        <?php endforeach; ?>
                    </select>
                </p>
                <p class="aviso aviso--erro" id="calculo-erro" role="alert"></p>
                <button type="button" class="botao botao--primario botao--grande" id="btn-calcular">Calcular viagem</button>
            </div>
        </section>

        <section class="folha" id="ajustes-folha" role="dialog" aria-modal="true" aria-label="Ajustes da viagem">
            <div class="folha__alca" aria-hidden="true"></div>
            <header class="folha__cabecalho">
                <h2 class="folha__titulo">Ajustes da viagem</h2>
                <button type="button" class="folha__fechar" data-fechar aria-label="Fechar"><?php echo icone('fechar'); ?></button>
            </header>
            <div class="folha__corpo">
                <div class="campo">
                    <label class="etiqueta" for="bateria-chegada-desejada">Bateria desejada ao chegar</label>
                    <span class="linha-lista__detalhe" id="bateria-chegada-valor"><?php echo $desejadaInicial; ?>%</span>
                    <input type="range" class="slider" id="bateria-chegada-desejada" min="0" max="100"
                           value="<?php echo $desejadaInicial; ?>">
                </div>
                <button type="button" class="opcao-lista" disabled>Rota mais rápida <span class="opcao-lista__marca">em breve</span></button>
                <button type="button" class="opcao-lista" disabled>Evitar pedágios <span class="opcao-lista__marca">em breve</span></button>
            </div>
        </section>
    </div>

    <?php require ETRIP_RAIZ . '/src/Views/menu.php'; ?>

    <script>
        window.ETRIP_VIAGEM_REABERTA = <?php echo $reabrir ? 'true' : 'false'; ?>;
    </script>
    <script src="/assets/js/tema.js"></script>
    <script src="/assets/js/menu.js"></script>
    <script src="/assets/js/bottomsheet.js"></script>
    <script src="/assets/js/calculo.js"></script>
</body>
</html>
