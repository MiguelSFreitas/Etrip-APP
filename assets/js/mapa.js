/* mapa.js — Leaflet, marcadores, traçado e localização (Etapa 2.5) */

(function () {
    'use strict';

    var ETRIP = window.ETRIP || (window.ETRIP = {});
    var mapa = null;
    var camadaRota = null;
    var marcadores = { origem: null, destino: null, posto: null };
    var config = window.ETRIP_TILES || {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        atribuicao: '© OpenStreetMap',
        maxZoom: 19
    };

    function icone(tipo, texto) {
        return L.divIcon({
            className: 'marcador-mapa marcador-mapa--' + tipo,
            html: '<span>' + texto + '</span>',
            iconSize: [30, 30],
            iconAnchor: [15, 15]
        });
    }

    function colocar(tipo, lat, lon, texto) {
        if (!mapa || !isFinite(lat) || !isFinite(lon)) {
            return;
        }
        if (marcadores[tipo]) {
            mapa.removeLayer(marcadores[tipo]);
        }
        marcadores[tipo] = L.marker([lat, lon], {
            icon: icone(tipo, texto),
            zIndexOffset: tipo === 'posto' ? 100 : 300
        }).addTo(mapa);
    }

    function desenharRota(geometria, origem, destino, posto) {
        if (!mapa) {
            return;
        }
        if (camadaRota) {
            mapa.removeLayer(camadaRota);
            camadaRota = null;
        }
        var pontos = (geometria || []).filter(function (p) {
            return Array.isArray(p) && p.length >= 2 && isFinite(p[0]) && isFinite(p[1]);
        });

        if (pontos.length > 1) {
            camadaRota = L.polyline(pontos, {
                color: '#1e88e5', weight: 5, opacity: 0.9, lineCap: 'round'
            }).addTo(mapa);
        }

        colocar('origem', origem && origem.lat, origem && origem.lon, 'A');
        colocar('destino', destino && destino.lat, destino && destino.lon, 'B');
        if (posto) {
            colocar('posto', posto.lat, posto.lon, '⚡');
        }

        if (camadaRota) {
            mapa.fitBounds(camadaRota.getBounds(), { padding: [28, 28], maxZoom: 14 });
        } else if (origem && destino) {
            var limites = L.latLngBounds([[origem.lat, origem.lon], [destino.lat, destino.lon]]);
            mapa.fitBounds(limites, { padding: [28, 28], maxZoom: 13 });
        }
    }

    function limpar() {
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

    document.addEventListener('DOMContentLoaded', function () {
        var noMapa = document.getElementById('mapa');
        if (!noMapa || typeof L === 'undefined') {
            return;
        }
        mapa = L.map(noMapa, { zoomControl: false, preferCanvas: true }).setView([-20.3155, -40.3128], 7);
        L.tileLayer(config.url, {
            attribution: config.atribuicao || '© OpenStreetMap',
            maxZoom: config.maxZoom || 19
        }).addTo(mapa);
        L.control.zoom({ position: 'bottomright' }).addTo(mapa);

        mapa.on('moveend', atualizarLinkPostos);
        atualizarLinkPostos();
        setTimeout(function () { mapa.invalidateSize(); }, 250);

        var foco = window.ETRIP_FOCO;
        if (foco && isFinite(foco.lat) && isFinite(foco.lon)) {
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

        var ajustes = document.getElementById('raio-postos');
        if (ajustes) {
            ajustes.addEventListener('change', atualizarLinkPostos);
        }
    });

    ETRIP.mapa = {
        desenharRota: desenharRota,
        limpar: limpar,
        colocar: colocar,
        geolocalizar: geolocalizar,
        centro: function () {
            return mapa ? mapa.getCenter() : null;
        }
    };
})();
