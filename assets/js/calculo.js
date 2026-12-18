/* calculo.js — cálculo dentro do bottom sheet (Etapa A) */

(function () {
    'use strict';

    var ETRIP = window.ETRIP || (window.ETRIP = {});

    function escapar(texto) {
        var div = document.createElement('div');
        div.textContent = texto == null ? '' : String(texto);
        return div.innerHTML;
    }

    function dado(rotulo, valor) {
        return '<div class="resultado-dado"><span class="resultado-dado__rotulo">' +
            escapar(rotulo) + '</span><span class="resultado-dado__valor">' +
            escapar(valor) + '</span></div>';
    }

    function desenharResultado(dados) {
        var area = document.getElementById('resultado-area');
        if (!area) {
            return;
        }
        var classe = dados.situacao === 'ok' ? '' :
            (dados.situacao === 'chega_sem_reserva' ? ' resultado-card--alerta' : ' resultado-card--erro');

        var html = '<article class="resultado-card' + classe + '">';
        html += '<h2 class="resultado-titulo">' + escapar(dados.titulo) + '</h2>';
        html += '<p class="cartao__texto">' + escapar(dados.descricao) + '</p>';
        html += '<div class="resultado-dados">';
        html += dado('Origem', dados.origem);
        html += dado('Destino', dados.destino);
        html += dado('Distância', dados.distancia_km + ' km');
        html += dado('Tempo', dados.tempo_min + ' min');
        html += dado('Custo estimado', 'R$ ' + dados.custo_estimado);
        html += dado('Bateria ao chegar', dados.bateria_chegada + '%');
        html += '</div>';

        if (dados.posto) {
            var endereco = escapar(dados.posto.endereco);
            html += '<div class="resultado-posto">';
            html += '<strong>' + escapar(dados.posto.nome) + '</strong>';
            html += '<span class="resultado-posto__endereco">' + endereco + '</span>';
            html += '<span class="resultado-posto__endereco">' +
                escapar(dados.posto.cidade) + ' · ' + escapar(dados.posto.tipo_conector) +
                ' · ' + dados.posto.potencia_kw + ' kW</span>';
            html += '<button type="button" class="botao botao--secundario btn-copiar" data-endereco="' + endereco + '">Copiar endereço</button>';
            html += '</div>';
        }
        html += '</article>';
        area.innerHTML = html;

        area.querySelectorAll('.btn-copiar').forEach(function (botao) {
            botao.addEventListener('click', function () {
                if (!navigator.clipboard) {
                    botao.textContent = 'Copia automática indisponível';
                    return;
                }
                navigator.clipboard.writeText(botao.dataset.endereco).then(function () {
                    botao.textContent = 'Copiado!';
                }).catch(function () {
                    botao.textContent = 'Não foi possível copiar';
                });
            });
        });

        if (ETRIP.fecharFolhas) {
            ETRIP.fecharFolhas();
        }
        area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function corBateria(valor) {
        if (valor < 15) {
            return 'var(--erro)';
        }
        if (valor < 30) {
            return 'var(--alerta)';
        }
        return 'var(--sucesso)';
    }

    document.addEventListener('DOMContentLoaded', function () {
        var bateria = document.getElementById('bateria-saida');
        if (bateria) {
            var pintar = function () {
                var valor = Number(bateria.value);
                bateria.style.setProperty('--p', valor + '%');
                bateria.style.setProperty('--cor', corBateria(valor));
                var etiqueta = document.getElementById('bateria-pct');
                if (etiqueta) {
                    etiqueta.textContent = valor + '%';
                }
            };
            bateria.addEventListener('input', pintar);
            pintar();
        }

        var desejada = document.getElementById('bateria-chegada-desejada');
        if (desejada) {
            var pintarDesejada = function () {
                desejada.style.setProperty('--p', desejada.value + '%');
                var etiqueta = document.getElementById('bateria-chegada-valor');
                if (etiqueta) {
                    etiqueta.textContent = desejada.value + '%';
                }
            };
            desejada.addEventListener('input', pintarDesejada);
            pintarDesejada();
        }

        var botao = document.getElementById('btn-calcular');
        if (!botao) {
            return;
        }

        botao.addEventListener('click', function () {
            var origem = document.getElementById('origem');
            var destino = document.getElementById('destino');
            var bateriaSaida = document.getElementById('bateria-saida');
            var bateriaChegada = document.getElementById('bateria-chegada-desejada');
            var area = document.getElementById('resultado-area');
            var erro = document.getElementById('calculo-erro');

            if (erro) {
                erro.textContent = '';
            }

            if (!origem || !destino || !origem.value || !destino.value || origem.value === destino.value) {
                if (erro) {
                    erro.textContent = 'Escolha origem e destino diferentes.';
                }
                return;
            }

            botao.disabled = true;
            botao.textContent = 'Calculando...';
            if (area) {
                area.innerHTML = '';
            }

            fetch('/api/calcular.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    origem: origem.value,
                    destino: destino.value,
                    percentual_saida: bateriaSaida ? Number(bateriaSaida.value) : 80,
                    percentual_chegada: bateriaChegada ? Number(bateriaChegada.value) : 20
                })
            })
                .then(function (resposta) {
                    return resposta.json();
                })
                .then(function (dados) {
                    if (dados.erro) {
                        throw new Error(dados.erro);
                    }
                    desenharResultado(dados);
                    var alvo = document.getElementById('busca-campo-texto');
                    if (alvo) {
                        alvo.textContent = destino.value;
                    }
                })
                .catch(function (e) {
                    if (erro) {
                        erro.textContent = e.message || 'Não foi possível calcular agora. Tente de novo.';
                    }
                })
                .finally(function () {
                    botao.disabled = false;
                    botao.textContent = 'Calcular viagem';
                });
        });

        if (window.ETRIP_VIAGEM_REABERTA) {
            botao.click();
        }
    });
})();
