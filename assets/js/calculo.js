/* calculo.js — autocomplete, cálculo, cartões de paradas e linha do tempo. */

(function () {
    'use strict';

    var ETRIP = window.ETRIP || (window.ETRIP = {});
    var FONTE_TEXTO = { api: 'Dados em tempo real', cache: 'Dados recentes', local: 'Dados locais (aproximados)' };
    var SITUACAO_TEXTO = {
        operacional: 'Operacional',
        desconhecido: 'Status não informado',
        fora_de_servico: 'Fora de serviço'
    };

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
        area.querySelectorAll('[data-copiar]').forEach(function (botao) {
            botao.addEventListener('click', function () {
                if (!navigator.clipboard) {
                    botao.textContent = 'Copia automática indisponível';
                    return;
                }
                navigator.clipboard.writeText(botao.getAttribute('data-copiar') || '').then(function () {
                    botao.textContent = 'Copiado!';
                    setTimeout(function () { botao.textContent = 'Copiar endereço'; }, 1800);
                }).catch(function () {
                    botao.textContent = 'Não foi possível copiar';
                });
            });
        });
    }

    function listaAvisos(dados) {
        var avisos = (dados.avisos || []).slice();
        if (!avisos.length && dados.aviso) {
            avisos.push(dados.aviso);
        }
        if (dados.fonte === 'local' && !avisos.some(function (a) {
            return String(a).indexOf('Dados locais') === 0;
        })) {
            avisos.push('Dados locais aproximados: confirme o carregador antes de viajar.');
        }
        if (!avisos.length) {
            return '';
        }
        return '<ul class="resultado-avisos">' + avisos.map(function (aviso) {
            return '<li>' + escapar(aviso) + '</li>';
        }).join('') + '</ul>';
    }

    function enderecoPosto(posto) {
        return [posto.endereco, posto.cidade, posto.uf].filter(Boolean).join(' · ');
    }

    function linkMapa(lat, lon) {
        return 'https://www.openstreetmap.org/?mlat=' + encodeURIComponent(lat) +
            '&mlon=' + encodeURIComponent(lon) + '#map=16/' +
            encodeURIComponent(lat) + '/' + encodeURIComponent(lon);
    }

    function cabecalhoEstado(dados) {
        var paradas = dados.paradas || [];
        var situacao = String(dados.situacao_paradas || '');
        var titulo;
        var descricao;
        var classe = '';

        if (situacao === 'inviavel_com_seguranca') {
            classe = ' resultado-card--erro';
            titulo = 'Inviável com segurança';
            descricao = 'Não encontramos um carregador compatível e operacional que garanta a chegada com a reserva mínima. Não recomendamos seguir esta viagem com a bateria atual.';
        } else if (situacao === 'exige_planejamento_especial') {
            classe = ' resultado-card--alerta';
            titulo = 'Planejamento especial necessário';
            descricao = 'Esta viagem exigiria muitas paradas. Revise o veículo, a bateria de saída ou o destino.';
        } else if (paradas.length) {
            titulo = 'Viagem com ' + paradas.length + (paradas.length === 1 ? ' parada' : ' paradas');
            descricao = 'Rota calculada com recargas suficientes para manter a reserva mínima em cada trecho.';
        } else if (dados.situacao === 'chega_sem_reserva') {
            classe = ' resultado-card--alerta';
            titulo = 'Você chega, mas abaixo da reserva';
            descricao = dados.descricao || 'Considere recarregar antes de chegar.';
        } else {
            titulo = 'Aguenta tranquilo';
            descricao = 'Você chega com a reserva de bateria definida, sem precisar parar.';
        }

        if (dados.fonte === 'local' && classe === '') {
            classe = ' resultado-card--alerta';
        }
        return { titulo: titulo, descricao: descricao, classe: classe };
    }

    function cartaoParada(parada) {
        var posto = parada.posto || {};
        var endereco = enderecoPosto(posto);
        var backup = parada.backup || null;
        var minutos = parada.minutos_carga === null || parada.minutos_carga === undefined
            ? 'Tempo indisponível'
            : numero(parada.minutos_carga, 0) + ' min';
        var html = '<article class="parada-cartao">' +
            '<div class="parada-cartao__cabecalho">' +
            '<span class="parada-cartao__numero">' + escapar(parada.ordem) + '</span>' +
            '<div><strong>' + escapar(posto.nome) + '</strong>' +
            '<span class="parada-status parada-status--' + escapar(posto.status || 'desconhecido') + '">' +
            escapar(SITUACAO_TEXTO[posto.status] || 'Status não informado') + '</span></div>' +
            '</div>' +
            '<div class="parada-cartao__dados">' +
            dado('Km acumulado', numero(parada.km_acumulado, 1) + ' km') +
            dado('Bateria ao chegar', numero(parada.bateria_chegada, 0) + '%') +
            dado('Bateria ao sair', numero(parada.bateria_saida, 0) + '%') +
            dado('Recarga', minutos) +
            dado('Potência', potenciaTexto(parada.potencia_efetiva_kw)) +
            dado('Desvio', numero(parada.desvio_km, 1) + ' km') +
            '</div>';
        if (endereco) {
            html += '<p class="parada-cartao__linha">' + escapar(endereco) + '</p>';
        }
        if (backup) {
            html += '<p class="parada-cartao__linha">Backup: ' +
                escapar([backup.nome, backup.cidade, backup.uf].filter(Boolean).join(' · ')) + '</p>';
        }
        html += '<div class="parada-cartao__acoes">' +
            '<button type="button" class="botao botao--secundario botao--pequeno" data-parada="' +
            escapar(parada.ordem) + '">Ver no mapa</button>' +
            '<a class="botao botao--secundario botao--pequeno" target="_blank" rel="noopener noreferrer" href="' +
            escapar(linkMapa(posto.lat, posto.lon)) + '">Abrir no mapa</a>' +
            (endereco ? '<button type="button" class="botao botao--secundario botao--pequeno" data-copiar="' +
                escapar(endereco) + '">Copiar endereço</button>' : '') +
            '</div></article>';
        return html;
    }

    function linhaTempo(dados) {
        var paradas = dados.paradas || [];
        var origem = dados.origem || {};
        var destino = dados.destino || {};
        var html = '<section class="linha-tempo-bloco">' +
            '<h3 class="linha-tempo__titulo">Sua viagem, passo a passo</h3>' +
            '<ol class="linha-tempo">';
        html += '<li class="linha-tempo__item">' +
            '<span class="linha-tempo__ponto linha-tempo__ponto--inicio">A</span>' +
            '<div class="linha-tempo__conteudo"><strong>Origem · ' + escapar(origem.nome) + '</strong>' +
            '<span>0 km · sai com ' + numero(dados.percentual_saida, 0) + '%</span></div></li>';

        paradas.forEach(function (parada) {
            var posto = parada.posto || {};
            html += '<li class="linha-tempo__item">' +
                '<span class="linha-tempo__ponto">' + escapar(parada.ordem) + '</span>' +
                '<div class="linha-tempo__conteudo"><strong>' + escapar(posto.nome) + '</strong>' +
                '<span>' + numero(parada.km_acumulado, 1) + ' km · ' +
                numero(parada.bateria_chegada, 0) + '% → ' + numero(parada.bateria_saida, 0) + '% · ' +
                (parada.minutos_carga == null ? 'recarga s/ tempo' : numero(parada.minutos_carga, 0) + ' min') +
                '</span></div></li>';
        });

        var bateriaFinal = dados.bateria_final_percentual;
        if (bateriaFinal === null || bateriaFinal === undefined) {
            bateriaFinal = (dados.bateria || {}).chegada_percentual;
        }
        html += '<li class="linha-tempo__item">' +
            '<span class="linha-tempo__ponto linha-tempo__ponto--fim">B</span>' +
            '<div class="linha-tempo__conteudo"><strong>Destino · ' + escapar(destino.nome) + '</strong>' +
            '<span>' + numero(dados.distancia_km, 1) + ' km · chega com ' +
            numero(bateriaFinal, 0) + '%</span></div></li>';
        html += '</ol></section>';
        return html;
    }

    function desenharResultado(dados) {
        var area = document.getElementById('resultado-area');
        var regiaoArea = document.getElementById('regiao-area');
        if (!area) {
            return;
        }
        if (regiaoArea) {
            regiaoArea.innerHTML = '';
        }
        var estado = cabecalhoEstado(dados);
        var paradas = dados.paradas || [];
        var html = '<article class="resultado-card' + estado.classe + '">';
        html += '<h2 class="resultado-titulo">' + escapar(dados.titulo || estado.titulo) + '</h2>';
        if (estado.classe !== '' && estado.titulo !== dados.titulo) {
            html += '<h3 class="resultado-subtitulo">' + escapar(estado.titulo) + '</h3>';
        }
        html += '<p class="cartao__texto">' + escapar(estado.descricao || dados.descricao) + '</p>';

        if (dados.fonte === 'local') {
            html += '<p class="resultado-aviso">Estamos usando dados locais porque o serviço online não respondeu. Confirme os carregadores antes de viajar.</p>';
        }

        html += '<div class="resultado-dados">';
        html += dado('Origem', (dados.origem || {}).nome);
        html += dado('Destino', (dados.destino || {}).nome);
        html += dado('Distância', numero(dados.distancia_km, 1) + ' km');
        html += dado('Tempo de rodagem', numero(dados.duracao_min, 0) + ' min');
        html += dado('Tempo de recarga', numero(dados.tempo_carga_min, 0) + ' min');
        html += dado('Tempo total', numero(dados.tempo_total_min, 0) + ' min');
        html += dado('Custo estimado', 'R$ ' + numero(dados.custo_estimado, 2));
        html += dado('Reserva efetiva', numero(dados.reserva_percentual_efetiva, 0) + '%');
        html += dado('Informação', FONTE_TEXTO[dados.fonte] || 'Dados locais (aproximados)');
        html += '</div>';

        html += listaAvisos(dados);
        html += linhaTempo(dados);

        if (paradas.length) {
            html += '<section class="paradas-lista"><h3 class="linha-tempo__titulo">Carregadores no caminho</h3>' +
                paradas.map(cartaoParada).join('') + '</section>';
        } else if (estado.classe.indexOf('erro') !== -1) {
            html += '<p class="estado-vazio">Sem carregadores seguros para este trecho. Reduza a distância, aumente a bateria de saída ou escolha outro veículo.</p>';
        }

        html += '</article>';
        area.innerHTML = html;
        ligarCopia(area);
        area.querySelectorAll('[data-parada]').forEach(function (botao) {
            botao.addEventListener('click', function () {
                if (ETRIP.mapa && ETRIP.mapa.destacarParada) {
                    ETRIP.mapa.destacarParada(Number(botao.getAttribute('data-parada')));
                }
            });
        });

        if (ETRIP.mapa && !dados.erro) {
            ETRIP.mapa.desenharViagem(dados);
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

    function cartaoErro(texto) {
        return '<article class="resultado-card resultado-card--erro">' +
            '<h2 class="resultado-titulo">Não foi possível calcular</h2>' +
            '<p class="cartao__texto">' + escapar(texto) + '</p>' +
            '<p class="estado-vazio">Ajuste os dados ou tente novamente em instantes.</p>' +
            '</article>';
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
            var regiaoArea = document.getElementById('regiao-area');
            var mensagemErro = document.getElementById('calculo-erro');
            var statusMapa = document.getElementById('mapa-status');
            if (mensagemErro) {
                mensagemErro.textContent = '';
            }
            if (statusMapa) {
                statusMapa.hidden = true;
                statusMapa.textContent = '';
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
                area.innerHTML = '<article class="resultado-card resultado-card--carregando">' +
                    '<h2 class="resultado-titulo">Calculando sua viagem...</h2>' +
                    '<p class="cartao__texto">Consultando rota, bateria e carregadores no caminho.</p>' +
                    '<div class="indicador-carregando" aria-hidden="true"><i></i><i></i><i></i></div>' +
                    '</article>';
            }
            if (regiaoArea) {
                regiaoArea.innerHTML = '';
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
                    area.innerHTML = cartaoErro(e.message);
                }
                if (ETRIP.mapa) {
                    ETRIP.mapa.limpar();
                    ETRIP.mapa.recarregarRegiao();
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
