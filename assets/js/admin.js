/* admin.js — prévia de logos no painel administrativo. */

(function () {
    'use strict';

    function imagemSegura(url) {
        return /^(https?:\/\/|\/)/i.test(url || '') ? url : '/' + String(url || '').replace(/^\/+/, '');
    }

    function pintar(idImagem, idInicial, url, letra) {
        var imagem = document.getElementById(idImagem);
        var inicial = document.getElementById(idInicial);
        if (imagem) {
            if (url) {
                imagem.src = imagemSegura(url);
                imagem.hidden = false;
                imagem.onerror = function () {
                    imagem.hidden = true;
                    if (inicial) {
                        inicial.hidden = false;
                    }
                };
            } else {
                imagem.hidden = true;
            }
        }
        if (inicial) {
            inicial.textContent = letra || '?';
            inicial.hidden = Boolean(url);
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        document.querySelectorAll('input[type="file"][data-preview]').forEach(function (campo) {
            campo.addEventListener('change', function () {
                var arquivo = campo.files && campo.files[0];
                if (!arquivo) {
                    return;
                }
                var leitor = new FileReader();
                leitor.onload = function () {
                    var imagem = document.getElementById(campo.dataset.preview);
                    if (imagem) {
                        imagem.src = String(leitor.result);
                        imagem.hidden = false;
                    }
                    var inicial = document.getElementById(campo.dataset.inicial || '');
                    if (inicial) {
                        inicial.hidden = true;
                    }
                };
                leitor.readAsDataURL(arquivo);
            });
        });

        document.querySelectorAll('[data-marca-id]').forEach(function (botao) {
            botao.addEventListener('click', function () {
                pintar(
                    'marca-editar-preview',
                    'marca-editar-inicial',
                    botao.dataset.marcaPreview || '',
                    (botao.dataset.marcaNome || '?').trim().charAt(0).toUpperCase()
                );
            });
        });

        var caminhoNovo = document.getElementById('marca-logo-caminho');
        if (caminhoNovo) {
            caminhoNovo.addEventListener('change', function () {
                pintar('preview-nova-logo', 'preview-nova-inicial', caminhoNovo.value.trim(), '?');
            });
        }

        var caminhoEdicao = document.getElementById('marca-editar-logo');
        if (caminhoEdicao) {
            caminhoEdicao.addEventListener('change', function () {
                pintar('marca-editar-preview', 'marca-editar-inicial', caminhoEdicao.value.trim(), '?');
            });
        }
    });
})();
