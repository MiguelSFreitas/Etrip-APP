/* mapa.js — Leaflet: rota, paradas numeradas, cartões e carregadores da região. */

(function () {
    'use strict';

    var ETRIP = window.ETRIP || (window.ETRIP = {});
    var mapa = null;
    var camadaRota = null;
    var grupos = { paradas: null, carregadores: null };
    var marcadores = { origem: null, destino: null };
    var marcadoresParadas = {};
    var estado = { viagemAtiva: false, postos: [], paradas: [], mostrarCarregadores: true };
    var regiao = { temporizador: null, controle: null, chave: '' };
    var config = window.ETRIP_TILES || {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        atribuicao: '© OpenStreetMap',
        maxZoom: 19
    };

    function escapar(texto) {
        var div = document.createElement('div');
        div.textContent = texto == null ? '' : String(texto);
        return div.innerHTML;
    }

    /** Aceita apenas pontos do Brasil: evita trocar lat/lon e marcar o oceano. */
    function pontoAtendido(lat, lon) {
        return isFinite(lat) && isFinite(lon) &&
            lat >= -34 && lat <= 6 && lon >= -74 && lon <= -34;
    }

    function chavePosto(posto) {
        return String(posto.id || '') + '|' + Number(posto.lat).toFixed(5) +
            '|' + Number(posto.lon).toFixed(5);
    }

    function statusTexto(status) {
        if (status === 'operacional') { return 'Operacional'; }
        if (status === 'fora_de_servico') { return 'Fora de serviço'; }
        return 'Status não informado';
    }

    function icone(tipo, texto, classeExtra) {
        return L.divIcon({
            className: 'marcador-mapa marcador-mapa--' + tipo + (classeExtra || ''),
            html: '<span>' + escapar(texto) + '</span>',
            iconSize: tipo === 'carregador' ? [24, 24] : [30, 30],
            iconAnchor: tipo === 'carregador' ? [12, 12] : [15, 15]
        });
    }

    function colocar(tipo, lat, lon, texto) {
        if (!mapa || !pontoAtendido(lat, lon)) {
            return null;
        }
        if (marcadores[tipo]) {
            mapa.removeLayer(marcadores[tipo]);
        }
        marcadores[tipo] = L.marker([lat, lon], {
            icon: icone(tipo, texto),
            zIndexOffset: tipo === 'posto' ? 100 : 400
        }).addTo(mapa);
        return marcadores[tipo];
    }

    function garantirGrupos() {
        if (!mapa) {
            return;
        }
        if (!grupos.paradas) {
            grupos.paradas = L.layerGroup().addTo(mapa);
        }
        if (!grupos.carregadores) {
            grupos.carregadores = L.layerGroup();
            if (estado.mostrarCarregadores) {
                mapa.addLayer(grupos.carregadores);
            }
        }
    }

    function limparGrupo(grupo) {
        if (mapa && grupo) {
            grupo.clearLayers();
        }
    }

    function popupPosto(posto, titulo) {
        var conectores = (posto.conectores || []).map(function (c) {
            return c.tipo;
        }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ');
        var partes = [
            '<strong>' + escapar(titulo || posto.nome) + '</strong>',
            escapar([posto.cidade, posto.uf].filter(Boolean).join(' · ')),
            escapar(statusTexto(posto.status))
        ];
        if (posto.endereco) {
            partes.push(escapar(posto.endereco));
        }
        if (conectores) {
            partes.push(escapar(conectores));
        }
        return '<div class="popup-posto">' + partes.join('<br>') + '</div>';
    }

    function desenharCarregadores(postos, paradas) {
        garantirGrupos();
        limparGrupo(grupos.carregadores);
        if (!estado.mostrarCarregadores) {
            return;
        }
        var usados = {};
        (paradas || []).forEach(function (parada) {
            usados[chavePosto(parada.posto || {})] = true;
        });
        var vistos = {};
        (postos || []).forEach(function (posto) {
            var lat = Number(posto.lat);
            var lon = Number(posto.lon);
            var chave = chavePosto(posto);
            if (!pontoAtendido(lat, lon) || vistos[chave] || usados[chave]) {
                return;
            }
            vistos[chave] = true;
            L.marker([lat, lon], {
                icon: icone('carregador', '⚡'),
                zIndexOffset: 50
            }).bindPopup(popupPosto(posto)).addTo(grupos.carregadores);
        });
    }

    function desenharViagem(dados) {
        if (!mapa) {
            return;
        }
        garantirGrupos();
        limpar();
        garantirGrupos();
        estado.viagemAtiva = true;
        estado.paradas = (dados.paradas || []).slice();
        estado.postos = (dados.postos_consultados || []).slice();

        var pontos = (dados.geometria || []).filter(function (p) {
            return Array.isArray(p) && pontoAtendido(Number(p[0]), Number(p[1]));
        }).map(function (p) { return [Number(p[0]), Number(p[1])]; });

        if (pontos.length > 1) {
            camadaRota = L.polyline(pontos, {
                color: '#1e88e5', weight: 5, opacity: 0.92, lineCap: 'round'
            }).addTo(mapa);
        }

        var origem = dados.origem || {};
        var destino = dados.destino || {};
        var marcadorOrigem = colocar('origem', Number(origem.lat), Number(origem.lon), 'A');
        if (marcadorOrigem && origem.nome) {
            marcadorOrigem.bindPopup('<strong>Origem</strong><br>' + escapar(origem.nome));
        }
        var marcadorDestino = colocar('destino', Number(destino.lat), Number(destino.lon), 'B');
        if (marcadorDestino && destino.nome) {
            marcadorDestino.bindPopup('<strong>Destino</strong><br>' + escapar(destino.nome));
        }

        marcadoresParadas = {};
        estado.paradas.forEach(function (parada) {
            var posto = parada.posto || {};
            var lat = Number(posto.lat);
            var lon = Number(posto.lon);
            if (!pontoAtendido(lat, lon)) {
                return;
            }
            var titulo = 'Parada ' + parada.ordem + ' · ' + posto.nome;
            var detalhes = popupPosto(posto, titulo) + '<br>' +
                escapar('Chega com ' + parada.bateria_chegada + '% · sai com ' + parada.bateria_saida + '%');
            if (parada.minutos_carga != null) {
                detalhes += '<br>' + escapar('Recarga estimada: ' + parada.minutos_carga + ' min');
            }
            if (parada.backup) {
                detalhes += '<br>' + escapar('Backup: ' + (parada.backup.nome || 'carregador alternativo'));
            }
            var marcador = L.marker([lat, lon], {
                icon: icone('parada', String(parada.ordem)),
                zIndexOffset: 250
            }).bindPopup(detalhes).addTo(grupos.paradas);
            marcadoresParadas[parada.ordem] = marcador;
        });

        desenharCarregadores(estado.postos, estado.paradas);

        var limites = [];
        if (camadaRota) {
            limites = camadaRota.getBounds();
        } else if (marcadorOrigem && marcadorDestino) {
            limites = L.latLngBounds([
                marcadorOrigem.getLatLng(), marcadorDestino.getLatLng()
            ]);
        }
        if (limites.isValid && limites.isValid()) {
            mapa.fitBounds(limites, { padding: [30, 30], maxZoom: 14 });
        }
    }

    function limpar() {
        if (!mapa) {
            return;
        }
        if (regiao.temporizador) {
            clearTimeout(regiao.temporizador);
            regiao.temporizador = null;
        }
        if (regiao.controle) {
            regiao.controle.abort();
            regiao.controle = null;
        }
        regiao.chave = '';
        if (camadaRota) {
            mapa.removeLayer(camadaRota);
            camadaRota = null;
        }
        Object.keys(marcadores).forEach(function (chave) {
            if (marcadores[chave]) {
                mapa.removeLayer(marcadores[chave]);
                marcadores[chave] = null;
            }
        });
        Object.keys(marcadoresParadas).forEach(function (chave) {
            if (mapa.hasLayer(marcadoresParadas[chave])) {
                mapa.removeLayer(marcadoresParadas[chave]);
            }
        });
        marcadoresParadas = {};
        limparGrupo(grupos.paradas);
        limparGrupo(grupos.carregadores);
        estado.viagemAtiva = false;
        estado.paradas = [];
        estado.postos = [];
    }

    function estadoRegiao(texto, tipo) {
        var area = document.getElementById('mapa-status');
        if (!area) {
            return;
        }
        area.textContent = texto || '';
        area.className = 'mapa-status' + (tipo ? ' mapa-status--' + tipo : '');
        area.hidden = !texto;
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
                }).catch(function () {
                    botao.textContent = 'Não foi possível copiar';
                });
            });
        });
    }

    function cartaoRegiao(posto) {
        var endereco = [posto.endereco, posto.cidade, posto.uf].filter(Boolean).join(' · ');
        var potencia = Number(posto.potencia_max_kw) > 0
            ? Number(posto.potencia_max_kw).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' kW'
            : 'Potência não informada';
        return '<article class="parada-cartao parada-cartao--regions">' +
            '<div class="parada-cartao__cabecalho">' +
            '<strong>' + escapar(posto.nome) + '</strong>' +
            '<span class="parada-status parada-status--' + escapar(posto.status || 'desconhecido') + '">' +
            escapar(statusTexto(posto.status)) + '</span>' +
            '</div>' +
            '<span class="parada-cartao__linha">' + escapar(endereco) + '</span>' +
            '<span class="parada-cartao__linha">' + escapar(potencia) +
            (isFinite(Number(posto.distancia_km)) ? ' · ' + Number(posto.distancia_km).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km' : '') +
            '</span>' +
            '<button type="button" class="botao botao--secundario botao--pequeno" data-copiar="' +
            escapar(endereco) + '">Copiar endereço</button>' +
            '</article>';
    }

    function mostrarRegiaoNoPainel(dados) {
        var area = document.getElementById('regiao-area');
        if (!area) {
            return;
        }
        var postos = dados.postos || [];
        if (!postos.length) {
            area.innerHTML = '<article class="resultado-card resultado-card--vazio">' +
                '<h2 class="resultado-titulo">Nenhum carregador por perto</h2>' +
                '<p class="cartao__texto">Não encontramos postos nesta região. Aproxime o mapa ou tente outra área.</p>' +
                '</article>';
            return;
        }
        area.innerHTML = '<article class="resultado-card">' +
            '<h2 class="resultado-titulo">Carregadores nesta região</h2>' +
            '<p class="cartao__texto">Marcações ⚡ no mapa. ' +
            (dados.fonte === 'local' ? 'Dados locais aproximados.' : 'Dados de carregadores atualizados.') +
            '</p><div class="regiao-lista">' +
            postos.slice(0, 8).map(cartaoRegiao).join('') +
            '</div></article>';
        ligarCopia(area);
    }

    function carregarRegiao(lat, lon, raio) {
        if (!mapa || estado.viagemAtiva || !pontoAtendido(lat, lon)) {
            return;
        }
        var raioSeguro = Math.max(1, Math.min(100, Number(raio) || 25));
        var chave = lat.toFixed(2) + ',' + lon.toFixed(2) + ',' + raioSeguro;
        if (chave === regiao.chave && estado.postos.length) {
            return;
        }
        regiao.chave = chave;
        if (regiao.controle) {
            regiao.controle.abort();
        }
        regiao.controle = new AbortController();
        estadoRegiao('Buscando carregadores na região...', 'carregando');

        fetch('/api/postos.php?lat=' + encodeURIComponent(lat) +
            '&lon=' + encodeURIComponent(lon) +
            '&raio=' + encodeURIComponent(raioSeguro) + '&max=50',
            { signal: regiao.controle.signal }
        ).then(function (resposta) {
            return resposta.json();
        }).then(function (dados) {
            if (dados.erro) {
                throw new Error(dados.erro);
            }
            estado.postos = (dados.postos || []).filter(function (posto) {
                return pontoAtendido(Number(posto.lat), Number(posto.lon));
            });
            desenharCarregadores(estado.postos, []);
            mostrarRegiaoNoPainel(dados);
            if (dados.fonte === 'local') {
                estadoRegiao('Usando dados locais de carregadores; podem estar desatualizados.', 'aviso');
            } else if (!estado.postos.length) {
                estadoRegiao('Nenhum carregador encontrado nesta região.', 'aviso');
            } else {
                estadoRegiao('', '');
            }
        }).catch(function (erro) {
            if (erro.name === 'AbortError') {
                return;
            }
            estado.postos = [];
            limparGrupo(grupos.carregadores);
            estadoRegiao('Não foi possível buscar carregadores agora. Tente novamente.', 'erro');
        });
    }

    function agendarRegiao() {
        if (!mapa || estado.viagemAtiva) {
            return;
        }
        if (regiao.temporizador) {
            clearTimeout(regiao.temporizador);
        }
        regiao.temporizador = setTimeout(function () {
            var centro = mapa.getCenter();
            var seletor = document.getElementById('raio-postos');
            carregarRegiao(centro.lat, centro.lng, (seletor && seletor.value) || 25);
        }, 600);
    }

    function atualizarLinkPostos() {
        var link = document.getElementById('btn-postos');
        if (!link || !mapa) {
            return;
        }
        var centro = mapa.getCenter();
        var raio = document.getElementById('raio-postos');
        link.href = '/postos.php?lat=' + centro.lat.toFixed(4) +
            '&lon=' + centro.lng.toFixed(4) +
            '&raio=' + encodeURIComponent(raio ? raio.value : '25');
    }

    function mensagem(texto) {
        var area = document.getElementById('calculo-erro');
        if (area) {
            area.textContent = texto;
        }
    }

    function geolocalizar(callback) {
        if (!navigator.geolocation) {
            mensagem('Este navegador não oferece localização automática. Digite o endereço.');
            return;
        }
        mensagem('Buscando sua localização...');
        navigator.geolocation.getCurrentPosition(function (posicao) {
            mensagem('');
            callback(posicao.coords.latitude, posicao.coords.longitude);
        }, function () {
            mensagem('Não conseguimos acessar sua localização. Digite o endereço ou permita o acesso no navegador.');
        }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 });
    }

    function sincronizarControleCarregadores() {
        var controle = document.getElementById('btn-carregadores');
        if (!controle) {
            return;
        }
        if ('checked' in controle) {
            controle.checked = estado.mostrarCarregadores;
            return;
        }
        controle.setAttribute('aria-pressed', estado.mostrarCarregadores ? 'true' : 'false');
        controle.setAttribute('aria-label', estado.mostrarCarregadores
            ? 'Desligar carregadores no mapa' : 'Ligar carregadores no mapa');
    }

    function alternarCarregadores(evento) {
        var desejado = !estado.mostrarCarregadores;
        if (evento && evento.target && 'checked' in evento.target) {
            desejado = !!evento.target.checked;
        }
        estado.mostrarCarregadores = desejado;
        sincronizarControleCarregadores();
        garantirGrupos();
        if (grupos.carregadores) {
            if (estado.mostrarCarregadores && !mapa.hasLayer(grupos.carregadores)) {
                mapa.addLayer(grupos.carregadores);
            } else if (!estado.mostrarCarregadores && mapa.hasLayer(grupos.carregadores)) {
                mapa.removeLayer(grupos.carregadores);
            }
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        var noMapa = document.getElementById('mapa');
        if (!noMapa || typeof L === 'undefined') {
            return;
        }
        mapa = L.map(noMapa, { zoomControl: false, preferCanvas: true })
            .setView([-20.3155, -40.3128], 7);
        L.tileLayer(config.url, {
            attribution: config.atribuicao || '© OpenStreetMap',
            maxZoom: config.maxZoom || 19
        }).addTo(mapa);
        L.control.zoom({ position: 'bottomright' }).addTo(mapa);
        garantirGrupos();

        mapa.on('moveend', function () {
            atualizarLinkPostos();
            agendarRegiao();
        });
        atualizarLinkPostos();
        setTimeout(function () { mapa.invalidateSize(); }, 250);

        var foco = window.ETRIP_FOCO;
        if (foco && pontoAtendido(foco.lat, foco.lon)) {
            mapa.setView([foco.lat, foco.lon], 16);
            colocar('posto', foco.lat, foco.lon, '⚡');
        }

        var botaoLocalizacao = document.getElementById('btn-localizacao');
        if (botaoLocalizacao) {
            botaoLocalizacao.addEventListener('click', function () {
                geolocalizar(function (lat, lon) {
                    mapa.setView([lat, lon], 15);
                    if (ETRIP.aoLocalizar) {
                        ETRIP.aoLocalizar(lat, lon);
                    }
                });
            });
        }

        var controleCarregadores = document.getElementById('btn-carregadores');
        if (controleCarregadores) {
            controleCarregadores.addEventListener(
                controleCarregadores.tagName === 'INPUT' ? 'change' : 'click',
                alternarCarregadores
            );
        }
        sincronizarControleCarregadores();

        var ajustes = document.getElementById('raio-postos');
        if (ajustes) {
            ajustes.addEventListener('change', function () {
                atualizarLinkPostos();
                agendarRegiao();
            });
        }

        agendarRegiao();
    });

    ETRIP.mapa = {
        desenharRota: desenharViagem,
        desenharViagem: desenharViagem,
        limpar: limpar,
        colocar: colocar,
        geolocalizar: geolocalizar,
        destacarParada: function (ordem) {
            var marcador = marcadoresParadas[ordem];
            if (marcador && mapa) {
                mapa.setView(marcador.getLatLng(), 15);
                marcador.openPopup();
            }
        },
        recarregarRegiao: function () {
            if (!mapa || estado.viagemAtiva) {
                return;
            }
            var centro = mapa.getCenter();
            var seletor = document.getElementById('raio-postos');
            regiao.chave = '';
            carregarRegiao(centro.lat, centro.lng, (seletor && seletor.value) || 25);
        },
        centro: function () {
            return mapa ? mapa.getCenter() : null;
        }
    };
})();
