/* tema.js — 3 opções: auto / claro / escuro */

(function () {
    'use strict';

    var CHAVE = 'etrip-tema';
    var OPCOES = ['auto', 'claro', 'escuro'];
    var ROTULOS = { auto: 'Igual ao celular', claro: 'Claro', escuro: 'Escuro' };

    var ETRIP = window.ETRIP || (window.ETRIP = {});

    function preferenciaAtual() {
        var salvo = null;
        try {
            salvo = localStorage.getItem(CHAVE);
        } catch (erro) {
            salvo = null;
        }
        if (OPCOES.indexOf(salvo) !== -1) {
            return salvo;
        }
        var servidor = window.ETRIP_TEMA_SERVIDOR;
        if (OPCOES.indexOf(servidor) !== -1) {
            return servidor;
        }
        return 'auto';
    }

    function sincronizarMarcacao(pref) {
        document.querySelectorAll('[data-tema-opcao]').forEach(function (botao) {
            if (botao.dataset.temaOpcao === pref) {
                botao.setAttribute('selecionado', '');
            } else {
                botao.removeAttribute('selecionado');
            }
        });
        var rotulo = document.getElementById('tema-valor');
        if (rotulo) {
            rotulo.textContent = ROTULOS[pref];
        }
    }

    function salvarNoPerfil(pref) {
        if (!window.ETRIP_USUARIO_LOGADO) {
            return;
        }
        fetch('/api/tema.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tema: pref })
        }).catch(function () {
            // Preferência local já foi aplicada; falha silenciosa é aceitável aqui.
        });
    }

    ETRIP.aplicarTema = function (pref) {
        if (OPCOES.indexOf(pref) === -1) {
            pref = 'auto';
        }
        document.documentElement.dataset.tema = pref;
        try {
            localStorage.setItem(CHAVE, pref);
        } catch (erro) {
            // Navegação em modo privado pode bloquear localStorage.
        }
        sincronizarMarcacao(pref);
        salvarNoPerfil(pref);
    };

    ETRIP.temaAtual = preferenciaAtual;

    document.addEventListener('DOMContentLoaded', function () {
        var pref = preferenciaAtual();
        document.documentElement.dataset.tema = pref;
        sincronizarMarcacao(pref);

        document.querySelectorAll('[data-tema-opcao]').forEach(function (botao) {
            botao.addEventListener('click', function () {
                ETRIP.aplicarTema(botao.dataset.temaOpcao);
            });
        });
    });
})();
