/* calculo.js — autocomplete, cálculo e resultado no bottom sheet (Etapa 2.5) */

(function () {
    'use strict';

    var ETRIP = window.ETRIP || (window.ETRIP = {});
    var FONTE_TEXTO = { api: 'Dados em tempo real', cache: 'Dados recentes', local: 'Dados locais' };

    function escapar(texto) {
        var div = document.createElement('div');
        div.textContent = texto == null ? '' : String(texto);
        return div.innerHTML;
    }

    function numero(valor, casas) {
        var n = Number(valor);
        if (!isFinite(n)) {
            return '—';
        }
        return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
    }

    function potenciaTexto(valor) {
        return !isFinite(Number(valor)) || Number(valor) <= 0
            ? 'Potência não informada'
            : numero(valor, 1).replace(',0', '') + ' kW';
    }

    function dado(rotulo, valor) {
        return '<div class="resultado-dado"><span class="resultado-dado__rotulo">' +
            escapar(rotulo) + '</span><span class="resultado-dado__valor">' +
            escapar(valor) + '</span></div>';
    }

    function ligarCopia(area) {
        area.querySelectorAll('.btn-copiar').forEach(function (botao) {
            botao.addEventListener('click', function () {
                if (!navigator.clipboard) {
                    botao.textContent = 'Copia automática indisponível';
                    return;
                }
                navigator.clipboard.writeText(botao.dataset.endereco || '').then(function () {
                    botao.textContent = 'Copiado!';
                }).catch(function () {
                    botao.textContent = 'Não foi possível copiar';
                });
            });
        });
    }

    function desenharResultado(dados) {
        var area = document.getElementById('resultado-area');
        if (!area) {
            return;
        }
        var classe = dados.erro ? ' resultado-card--erro' :
            (dados.situacao === 'chega_sem_reserva' ? ' resultado-card--alerta' : '');
        var html = '<article class="resultado-card' + classe + '">';
        html += '<h2 class="resultado-titulo">' + escapar(dados.titulo) + '</h2>';
        html += '<p class="cartao__texto">' + escapar(dados.descricao) + '</p>';

        if (!dados.erro) {
            html += '<div class="resultado-dados">';
            html += dado('Origem', (dados.origem || {}).nome);
            html += dado('Destino', (dados.destino || {}).nome);
            html += dado('Distância', numero(dados.distancia_km, 1) + ' km');
            html += dado('Tempo', numero(dados.duracao_min, 0) + ' min');
            html += dado('Custo estimado', 'R$ ' + numero(dados.custo_estimado, 2));
            html += dado('Bateria ao chegar', numero((dados.bateria || {}).chegada_percentual, 0) + '%');
            html += dado('Energia necessária', numero(dados.energia_necessaria_kwh, 1) + ' kWh');
            html += dado('Informação', FONTE_TEXTO[dados.fonte] || 'Dados locais');
            html += '</div>';

            if (dados.aviso) {
                html += '<p class="resultado-aviso">' + escapar(dados.aviso) + '</p>';
            }

            if (dados.posto) {
                var posto = dados.posto;
                var endereco = escapar(posto.endereco || '');
                var conexoes = (posto.conectores || []).map(function (c) {
                    return c.tipo;
                }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ');
                html += '<div class="resultado-posto">';
                html += '<strong>' + escapar(posto.nome) + '</strong>';
                if (endereco) {
                    html += '<span class="resultado-posto__endereco">' + endereco + '</span>';
                }
                html += '<span class="resultado-posto__endereco">' +
                    escapar([posto.cidade, posto.uf].filter(Boolean).join(' · ')) +
                    (conexoes ? ' · ' + escapar(conexoes) : '') + '</span>';
                html += '<span class="resultado-posto__endereco">' +
                    escapar(potenciaTexto(posto.potencia_max_kw)) +
                    (dados.tempo_recarga_min ? ' · recarga estimada: ' + numero(dados.tempo_recarga_min, 0) + ' min' : '') +
                    '</span>';
                if (endereco) {
                    html += '<button type="button" class="botao botao--secundario btn-copiar" data-endereco="' +
                        endereco + '">Copiar endereço</button>';
                }
                html += '<a class="botao botao--secundario" href="/postos.php?lat=' +
                    encodeURIComponent(posto.lat) + '&lon=' + encodeURIComponent(posto.lon) +
                    '&raio=10">Ver carregadores por perto</a>';
                html += '</div>';
            }
            if (dados.salvo) {
                html += '<p class="resultado-salvo">Viagem salva no seu histórico.</p>';
            }
        }
        html += '</article>';
        area.innerHTML = html;
        ligarCopia(area);

        if (ETRIP.mapa && !dados.erro) {
            ETRIP.mapa.desenharRota(dados.geometria, dados.origem, dados.destino, dados.posto);
        }
        if (ETRIP.fecharFolhas) {
            ETRIP.fecharFolhas();
        }
        area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function erro(texto) {
        var area = document.getElementById('calculo-erro');
        if (area) {
            area.textContent = texto || 'Não foi possível calcular agora. Tente de novo.';
        }
    }

    function validarPonto(campo, prefixo) {
        var texto = campo.value.trim();
        var lat = parseFloat(document.getElementById(prefixo + '_lat').value);
        var lon = parseFloat(document.getElementById(prefixo + '_lon').value);
        var temCoordenadas = isFinite(lat) && isFinite(lon) && texto !== '';
        if (!temCoordenadas && texto.length < 3) {
            throw new Error('Digite ao menos 3 caracteres para origem e destino.');
        }
        return {
            nome: texto,
            lat: isFinite(lat) ? lat : null,
            lon: isFinite(lon) ? lon : null
        };
    }

    function configurarAutocomplete(prefixo) {
        var campo = document.getElementById(prefixo);
        var lista = document.getElementById(prefixo + '-sugestoes');
        if (!campo || !lista) {
            return;
        }
        var temporizador = null;
        var controle = null;

        function fechar() {
            lista.innerHTML = '';
            lista.hidden = true;
        }

        function limparCoordenadas() {
            document.getElementById(prefixo + '_lat').value = '';
            document.getElementById(prefixo + '_lon').value = '';
        }

        campo.addEventListener('input', function () {
            limparCoordenadas();
            if (temporizador) {
                clearTimeout(temporizador);
            }
            var texto = campo.value.trim();
            if (texto.length < 3) {
                fechar();
                return;
            }
            temporizador = setTimeout(function () {
                if (controle) {
                    controle.abort();
                }
                controle = new AbortController();
                fetch('/api/geocoding.php?modo=autocomplete&q=' + encodeURIComponent(texto), {
                    signal: controle.signal
                }).then(function (r) { return r.json(); }).then(function (dados) {
                    var resultados = dados.resultados || [];
                    if (!resultados.length) {
                        fechar();
                        return;
                    }
                    lista.innerHTML = resultados.map(function (item, indice) {
                        return '<button type="button" role="option" data-indice="' + indice + '">' +
                            escapar(item.nome) + '</button>';
                    }).join('');
                    lista.hidden = false;
                    lista.querySelectorAll('[data-indice]').forEach(function (opcao) {
                        opcao.addEventListener('click', function () {
                            var escolhido = resultados[Number(opcao.dataset.indice)];
                            campo.value = escolhido.nome;
                            document.getElementById(prefixo + '_lat').value = escolhido.lat;
                            document.getElementById(prefixo + '_lon').value = escolhido.lon;
                            fechar();
                        });
                    });
                }).catch(function (e) {
                    if (e.name !== 'AbortError') {
                        fechar();
                    }
                });
            }, 250);
        });

        campo.addEventListener('blur', function () {
            setTimeout(fechar, 180);
        });
    }

    function preencherComLocalizacao(lat, lon) {
        fetch('/api/geocoding.php?modo=reverse&lat=' + encodeURIComponent(lat) +
            '&lon=' + encodeURIComponent(lon)).then(function (r) {
            return r.json();
        }).then(function (dados) {
            var primeiro = (dados.resultados || [])[0] || {};
            var campo = document.getElementById('origem');
            campo.value = primeiro.nome || 'Minha localização';
            document.getElementById('origem_lat').value = lat;
            document.getElementById('origem_lon').value = lon;
        }).catch(function () {
            erro('Não foi possível identificar o endereço deste ponto. Você pode digitá-lo.');
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        configurarAutocomplete('origem');
        configurarAutocomplete('destino');

        var geolocalizar = document.getElementById('origem-geolocalizar');
        if (geolocalizar && ETRIP.mapa) {
            geolocalizar.addEventListener('click', function () {
                ETRIP.mapa.geolocalizar(preencherComLocalizacao);
            });
        }
        ETRIP.aoLocalizar = preencherComLocalizacao;

        var bateria = document.getElementById('bateria-saida');
        if (bateria) {
            var pintar = function () {
                var valor = Number(bateria.value);
                bateria.style.setProperty('--p', valor + '%');
                bateria.style.setProperty('--cor', valor < 15 ? 'var(--erro)' : valor < 30 ? 'var(--alerta)' : 'var(--sucesso)');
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
            var area = document.getElementById('resultado-area');
            var mensagemErro = document.getElementById('calculo-erro');
            if (mensagemErro) {
                mensagemErro.textContent = '';
            }
            var origem;
            var destino;
            try {
                origem = validarPonto(document.getElementById('origem'), 'origem');
                destino = validarPonto(document.getElementById('destino'), 'destino');
            } catch (e) {
                erro(e.message);
                return;
            }

            var corpo = {
                origem: origem.nome,
                destino: destino.nome,
                percentual_saida: Number((document.getElementById('bateria-saida') || {}).value || 80),
                percentual_chegada: Number((document.getElementById('bateria-chegada-desejada') || {}).value || 20)
            };
            if (origem.lat !== null && origem.lon !== null) {
                corpo.origem_lat = origem.lat;
                corpo.origem_lon = origem.lon;
            }
            if (destino.lat !== null && destino.lon !== null) {
                corpo.destino_lat = destino.lat;
                corpo.destino_lon = destino.lon;
            }

            botao.disabled = true;
            botao.textContent = 'Calculando...';
            if (area) {
                area.innerHTML = '';
            }
            if (ETRIP.mapa) {
                ETRIP.mapa.limpar();
            }

            fetch('/api/calcular.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(corpo)
            }).then(function (r) {
                return r.json();
            }).then(function (dados) {
                if (dados.erro || !dados.titulo) {
                    throw new Error(dados.erro || 'Não foi possível calcular agora. Tente de novo.');
                }
                desenharResultado(dados);
                var alvo = document.getElementById('busca-campo-texto');
                if (alvo) {
                    alvo.textContent = (dados.destino || {}).nome || destino.nome;
                }
            }).catch(function (e) {
                erro(e.message || 'Não foi possível calcular agora. Tente de novo.');
                if (area) {
                    area.innerHTML = '';
                }
            }).finally(function () {
                botao.disabled = false;
                botao.textContent = 'Calcular viagem';
            });
        });

        var reabrir = window.ETRIP_REABRIR;
        if (reabrir && reabrir.origem && reabrir.destino) {
            document.getElementById('origem').value = reabrir.origem.nome;
            document.getElementById('destino').value = reabrir.destino.nome;
            document.getElementById('origem_lat').value = reabrir.origem.lat;
            document.getElementById('origem_lon').value = reabrir.origem.lon;
            document.getElementById('destino_lat').value = reabrir.destino.lat;
            document.getElementById('destino_lon').value = reabrir.destino.lon;
            if (document.getElementById('bateria-saida')) {
                document.getElementById('bateria-saida').value = reabrir.percentual_saida;
                document.getElementById('bateria-saida').dispatchEvent(new Event('input'));
            }
            if (document.getElementById('bateria-chegada-desejada')) {
                document.getElementById('bateria-chegada-desejada').value = reabrir.percentual_chegada;
                document.getElementById('bateria-chegada-desejada').dispatchEvent(new Event('input'));
            }
            botao.click();
        }
    });
})();
