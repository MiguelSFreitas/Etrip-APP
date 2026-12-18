/* bottomsheet.js — 3 alturas no bottom sheet do mapa */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        var sheet = document.getElementById('sheet-mapa');
        var alca = document.getElementById('sheet-alca');
        if (!sheet || !alca) {
            return;
        }

        var ordem = ['bottomsheet--recolhido', '', 'bottomsheet--expandido'];
        var indice = 1;
        var inicioY = null;
        var arrastou = false;

        function aplicar() {
            sheet.classList.remove('bottomsheet--recolhido', 'bottomsheet--expandido');
            if (ordem[indice]) {
                sheet.classList.add(ordem[indice]);
            }
            alca.setAttribute('aria-expanded', indice === 2 ? 'true' : 'false');
        }

        alca.addEventListener('click', function () {
            if (arrastou) {
                arrastou = false;
                return;
            }
            indice = indice === 2 ? 0 : indice + 1;
            aplicar();
        });

        alca.addEventListener('pointerdown', function (evento) {
            inicioY = evento.clientY;
            arrastou = false;
            alca.setPointerCapture(evento.pointerId);
        });

        alca.addEventListener('pointermove', function (evento) {
            if (inicioY === null) {
                return;
            }
            if (Math.abs(evento.clientY - inicioY) > 10) {
                arrastou = true;
            }
        });

        alca.addEventListener('pointerup', function (evento) {
            if (inicioY === null) {
                return;
            }
            var delta = evento.clientY - inicioY;
            if (delta < -40) {
                indice = 2;
            } else if (delta > 40) {
                indice = 0;
            }
            inicioY = null;
            aplicar();
        });

        aplicar();
    });
})();
