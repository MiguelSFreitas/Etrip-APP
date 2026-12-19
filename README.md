# ETRIP

Sistema de planejamento de viagem para carros elétricos no Espírito Santo.

Projeto desenvolvido para a feira de tecnologia da escola — Ensino Médio Técnico em Informática para Internet (1º IM01-EMI-IPI). Marca/assinatura do grupo: **SGX**.

**Prazo de entrega:** 13/11

---

## Etapa A + Etapa 2 — versão atual (branch `nova-fase`)

> A Etapa A criou a casca mobile-first. A Etapa 2 trocou o placeholder por mapa Leaflet e ligou o cálculo a OpenRouteService e Open Charge Map, com cache no MySQL e fallback local avisado. `Resultado.php` (legado) e a branch `versao-estavel` permanecem intactos.

**Fluxo:** `login.php` → `marcas.php` → `modelos.php` → `index.php`. O login é **opcional**: o botão "Continuar sem login" entra como visitante sem exigir e-mail/senha. Histórico exige conta e redireciona para o login. No menu, "Início" leva ao planejador sem passar pela escolha de carro e "Histórico" só aparece para usuários logados. O carro escolhido fica salvo em `usuarios.carro_id` e é restaurado a cada login.

**Telas e componentes**
- `index.php`: mapa Leaflet real com bottom sheet de 3 alturas (recolhido, médio, expandido); no desktop o painel vira coluna lateral de ~400px e o mapa ocupa o restante. Origem e destino são digitados livremente no Brasil, com autocomplete e "Minha localização"; o traçado da rota e os marcadores aparecem no mapa.
- `assets/css/`: `tema.css` (paleta clara/escura), `base.css`, `login.css`, `marcas.css`, `modelos.css`, `mapa.css`. `style.css` permanece como fallback da versão antiga.
- `assets/js/`: `tema.js`, `menu.js`, `bottomsheet.js`, `carrossel.js`, `mapa.js`, `postos.js`, `calculo.js` — JavaScript puro. Leaflet está em `assets/vendor/leaflet/` (arquivos locais, sem CDN em runtime).
- Tema com 3 opções (`auto`, `claro`, `escuro`) via `data-tema` no `<html>`, aplicado antes do CSS para evitar flash. Preferência em `localStorage` (`etrip-tema`) e, quando logado, em `usuarios.tema`.
- Menu em folha com Ajustes, ETRIP+ (vitrine), seu carro, notificações, aparência, ajuda e saída. Todas as folhas fecham com X, Esc, clique fora ou toque na alça; sem `alert()`/`confirm()`.
- `api/calcular.php`: recebe origem/destino em texto (ou coordenadas), geocodifica, calcula rota, busca carregadores e aplica as 3 situações em JSON para o bottom sheet. Visitantes calculam; só usuários logados salvam no histórico (respeitando o modo teste). Resposta traz `fonte` (`api`/`cache`/`local`) e `aviso` quando há fallback; sem rota, devolve mensagem legível e nenhuma distância inventada.
- `api/geocoding.php`: autocomplete, busca e reverse (ORS/Pelias) para os campos de endereço.
- `api/postos.php`: carregadores próximos (OCM com fallback local), usado também pela página `postos.php` aberta pelo botão de raio do mapa.
- `api/tema.php`: grava a aparência no perfil quando há login.
- `historico.php`: **página** (não folha), mais simples; cards clicáveis reabrem a simulação com os mesmos parâmetros.
- Painel admin separado por área: `admin.php` (visão geral, modo teste e usuários), `admin_marcas.php` (CRUD de marcas com logo) e `admin_carros.php` (CRUD de carros vinculados à marca); `admin_editar_carro.php` continua como edição detalhada. A logo da marca aparece em `marcas.php` e `modelos.php`.
- `suporte.php`, `termos.php`, `privacidade.php`: páginas de ajuda. A privacidade cita localização como dado pessoal e a LGPD.
- ETRIP+ mostra Rotas inteligentes, Estatísticas, Plano B e Status dos carregadores, com preços de R$ 5,90 no primeiro mês, R$ 11,90/mês depois e R$ 132,80/ano — tudo marcado como demonstração.

**Banco (migrações aplicadas):** `SQL/migracao_v2.sql` cria `marcas`, vincula `carros.marca_id`, adiciona `conector`, `potencia_max_kw`, `carroceria`, `usuarios.tema/plano/plus_ate/carro_id` e coordenadas aproximadas em `historico_simulacoes`. `SQL/migracao_v3.sql` cria `cache_api` (TTL de 7 dias para geocoding, 24 h para rota e 6 h para postos), `limite_requisicoes` e a view `simulacoes`, que expõe `origem_nome`/`destino_nome` sem renomear a tabela física. Os campos antigos de texto permanecem para compatibilidade. Backups pré-migração ficam fora do repositório. Valores de `conector`, carroceria e coordenadas são revisáveis no admin.

**Para rodar:** `php -S 127.0.0.1:8000 router.php`. O roteador mantém as URLs antigas na raiz, entrega as páginas de `public/` e bloqueia acesso HTTP direto a `src/`, `App/`, `public/`, `SQL/`, `backend/`, `config/`, `bootstrap.php` e `router.php`. `assets/`, `Resultado.php` e `api/` continuam acessíveis.

**Chaves (opcionais):** `config/chaves.php` está fora do Git e define `ORS_KEY`, `OCM_KEY` e, se um provedor de tiles próprio for usado, `TILES_URL`/`TILES_KEY`/`TILES_ATTRIBUTION`/`TILES_MAX_ZOOM`. Sem chaves, o sistema usa geocoding/fallback e dados locais das 7 cidades e avisa na tela. Nenhuma chave é escrita em logs, respostas JSON, HTML ou JavaScript — só a URL de tiles autorizada pode chegar ao navegador, e mesmo assim apenas quando configurada.

**Limites e fallback:** cada endpoint aceita no máximo 20 requisições por minuto por sessão (`geocoding` usa 30). Cache é consultado antes da API; timeout de 4 s; na falha, o local é usado com `fonte=local` e aviso legível. Se a rota falhar e não houver uma das 7 cidades antigas, o cálculo devolve "Não foi possível calcular a rota agora. Tente novamente." Sem distância inventada.

**Etapa 2 (concluída):** Leaflet + ORS + OCM integrados; as 3 situações do cálculo original agora usam distância/traçado reais e carregadores reais. Cobrança e notificações push não fazem parte desta etapa e aparecem com texto honesto, sem promessa de data.

---

## O que é o ETRIP

O ETRIP ajuda donos de carro elétrico a planejar uma viagem, respondendo três perguntas principais:

1. A bateria do carro aguenta chegar até o destino?
2. Se não aguentar, onde parar para recarregar no caminho — sem nunca deixar o carro descarregar completamente antes de chegar a um posto?
3. Quanto tempo a viagem leva e quanto custa?

Diferente de carro a combustão, carro elétrico precisa de planejamento: a autonomia é menor e os pontos de recarga são mais espalhados.

---

## Como funciona

**Tela inicial (`index.php`)** — login opcional; basta ter um carro selecionado na sessão:

O usuário escolhe:
- Marca, modelo e versão do carro elétrico
- Origem e destino: qualquer local do Brasil, digitado livremente com autocomplete (ou "Minha localização"); as 7 cidades antigas ficam só como fallback
- Percentual de bateria ao sair
- Percentual de bateria desejado ao chegar

**Cálculo (`backend/servicos/ViagemServico.php`)**

As regras abaixo são as mesmas do `Resultado.php` legado, agora alimentadas pela rota real da ORS e pelos carregadores da OCM. O sistema calcula a viagem considerando 3 situações possíveis, nunca assumindo que o carro pode chegar ao destino descarregado:

1. **Aguenta tranquilo** — chega com a reserva de bateria desejada
2. **Chega, mas abaixo da reserva** — o carro consegue chegar fisicamente ao destino, só que com menos bateria do que a pessoa queria; sugere recarregar lá
3. **Precisa parar antes** — a viagem gastaria mais energia do que a bateria tem inteira. O sistema busca a cidade mais distante possível, dentro do alcance real do carro, que tenha posto de recarga cadastrado. Se nem isso for possível, sugere recarregar mais antes de sair, na própria cidade de origem

**Resultado**

Mostra: imagem do carro, distância, tempo estimado, situação da bateria, posto sugerido (nome, endereço com botão de copiar, conector, potência, tempo de recarga) e custo estimado da viagem. Quando a potência não consta na ficha, aparece "Potência não informada" e nenhum tempo de recarga é inventado. O resultado também informa se os dados vieram da API, do cache ou do fallback, com aviso legível neste último caso.

---

## Stack técnica

| Camada | Tecnologia |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | PHP |
| Banco de dados | MySQL |
| Servidor (desenvolvimento) | Servidor embutido do PHP (`php -S`), com roteador customizado |

### Por que MySQL

O projeto migrou de arrays PHP locais para MySQL, guardando carros, postos de recarga, usuários, histórico de simulações, cache das APIs, limites de requisição e configurações do sistema. As 7 cidades antigas continuam em array (`App/data/CidadeModel.php`) apenas como fallback quando não há rede; o uso normal aceita qualquer endereço brasileiro via ORS.

---

## Contas e login

O ETRIP permite calcular sem conta (como visitante). Ao entrar, cada simulação passa a ficar vinculada ao usuário que a fez.

- **Cadastro** (`cadastro.php`) — nome, e-mail, senha (mínimo 6 caracteres, armazenada com hash via `password_hash`)
- **Login** (`login.php`) — autentica e inicia sessão
- **Logout** (`logout.php`) — encerra a sessão
- Sem login, histórico e painel admin redirecionam pro login; o planejador funciona como visitante

---

## Painel de administração

Acessível só por contas marcadas como `is_admin = 1` no banco (link "Admin" só aparece no menu pra essas contas).

**Recursos:**
- **Modo teste** — liga/desliga globalmente; com o modo teste ativo, simulações feitas por qualquer usuário não são salvas no histórico (útil pra testar sem poluir dados reais)
- **Adicionar carro** — formulário que insere direto na tabela `carros`, sem precisar mexer no banco manualmente
- **Lista de carros cadastrados**
- **Lista de usuários**, com botão pra promover/remover admin de qualquer conta

A primeira conta admin precisa ser promovida manualmente via SQL:
```sql
UPDATE usuarios SET is_admin = 1 WHERE email = 'seuemail@exemplo.com';
```

---

## Estrutura de arquivos

A Etapa A separa ponto de entrada, código e legado; a Etapa 2 acrescenta os serviços de integração. As URLs públicas não mudaram: `router.php` traduz `/login.php`, `/admin.php`, `/api/*`, `/postos.php` etc. para os arquivos dentro de `public/`.

```
etrip/
│
├── router.php              Roteador do php -S (mapeia URLs e bloqueia pastas internas)
├── bootstrap.php           Carrega dependências comuns e define ETRIP_RAIZ
├── Resultado.php           Cálculo antigo, mantido intacto
├── auth.php                Compatibilidade do legado (aponta para src/auth.php)
│
├── public/                 Páginas acessíveis por HTTP
│   ├── index.php           Mapa Leaflet / planejador
│   ├── postos.php          Carregadores por perto (botão de raio)
│   ├── login.php, cadastro.php, logout.php
│   ├── marcas.php, modelos.php, historico.php, 404.php
│   ├── admin/              index.php (admin.php), marcas.php, carros.php, carro-editar.php
│   ├── ajuda/              suporte.php, termos.php, privacidade.php
│   └── api/                calcular.php, geocoding.php, postos.php, tema.php
│
├── backend/                Serviços da Etapa 2 (bloqueados por HTTP)
│   ├── servicos/           HttpServico, CacheServico, CoordenadaServico,
│   │                       GeocodingServico, RotaServico, PostosServico,
│   │                       ViagemServico, FallbackLocalServico,
│   │                       LimiteServico, ApiRespostaServico, TilesServico
│   └── testes/             testar_servicos.php, testar_viagem.php (CLI, sem rede)
│
├── config/
│   └── chaves.php          Chaves locais (ignorado pelo Git; nunca enviado ao navegador)
│
├── src/                    Código da Etapa A
│   ├── auth.php            Sessão, visitante, carro e plano
│   ├── Infra/Query.php     Conexão PDO com o MySQL
│   ├── Modelos/            CarroModel.php, HistoricoModel.php
│   ├── Servicos/           CalculoServico.php, CidadeServico.php
│   └── Views/              head.php, menu.php, icones.php, rodape.php,
│                           voltar_inicio.php, admin_comum.php
│
├── App/                    Legado usado por Resultado.php (não mexer)
│   ├── classes/            Carro.php, PostoRecarga.php
│   └── data/               Query.php (ponte para src/Infra), CarroModel,
│                           PostoModel, CidadeModel, ConfigModel
│
├── assets/
│   ├── css/                tema.css, base.css, login.css, marcas.css,
│   │                       modelos.css, mapa.css, style.css (fallback)
│   ├── js/                 tema.js, menu.js, bottomsheet.js, carrossel.js,
│   │                       mapa.js, postos.js, calculo.js, admin.js,
│   │                       selects.js, sliders.js
│   ├── vendor/leaflet/     leaflet.js, leaflet.css e marcadores (cópia local)
│   └── img/                logos, carros/, marcas/, carrosimg/ (legado)
│
└── SQL/                    Schema, dados iniciais, migracao_v2.sql e migracao_v3.sql
```

---

## Banco de dados — tabelas

| Tabela | Conteúdo |
|---|---|
| `carros` | Marca, modelo, versão, bateria, consumo, autonomia, imagem, conector e potência máxima |
| `postos_recarga` | Nome, cidade, endereço, conector, potência (fallback local) |
| `usuarios` | Nome, e-mail, senha (hash), admin, tema, plano e carro salvo |
| `historico_simulacoes` | Cada simulação feita, com distância, duração, fonte, coordenadas e percentuais; vinculada ao `usuario_id` |
| `simulacoes` | View de leitura com `origem_nome`/`destino_nome` (a tabela física não foi renomeada) |
| `cache_api` | Respostas das APIs por chave com coordenadas arredondadas a 3 casas e validade por tipo |
| `limite_requisicoes` | Contagem por endpoint e janela de 1 minuto, com identificador hash |
| `configuracoes` | Pares chave/valor (hoje só o `modo_teste`) |

---

## Dados cadastrados

**22 versões de carro** em 9 marcas (dados verificados em fichas técnicas e Inmetro) — mais as que forem adicionadas pelo painel admin. Quando a potência máxima não é informada, o ETRIP mostra "Potência não informada" em vez de inventar um número.

**Qualquer local do Brasil** pode ser digitado como origem ou destino. As **7 cidades do ES** antigas (Pinheiros → São Mateus → Linhares → Ibiraçu → Serra → Vitória → Vila Velha) servem apenas de fallback quando não há conexão com a ORS; nesse caso, só há distância conhecida para as combinações cadastradas.

**Carregadores reais da OCM**, com cache de 6 h. Os postos locais cadastrados cobrindo as 7 cidades ficam como fallback.

---

## Recursos da interface

- Seleção de carro em cascata (marca → modelo → versão), gerada via PHP
- Mapa Leaflet com traçado da rota, marcadores de origem/destino/posto e botão de localização
- Botão de raio: abre `postos.php` com carregadores ordenados por distância, status e conectores
- Origem e destino digitados livremente, com autocomplete e "Minha localização"
- Imagem do carro na tela de resultado e no histórico
- Tema claro/escuro/auto, com preferência salva no navegador e no perfil
- Histórico de simulações: cada card mostra carro, rota, distância e data; **clicar em qualquer lugar do card reabre o resultado** (recalcula com os mesmos dados); botão separado de excluir
- Botão de copiar endereço do posto sugerido (sem `alert()`/`confirm()`)
- Indicador de "Calculando..." no botão ao enviar o formulário
- Avisos legíveis quando dados vêm de cache ou fallback; erro genérico quando não há rota
- Layout mobile-first (360–430 px), com `100dvh` e áreas seguras, e coluna lateral no desktop
- Página 404 personalizada
- Tratamento de erro consistente via try/catch

---

## Escopo do MVP

**Incluído:** tudo listado acima.

**Fora do escopo (versões futuras):** múltiplas paradas otimizadas numa mesma simulação, comparação entre carros na mesma tela, ajuste do cálculo por elevação do terreno, cobrança automática, notificações push, recuperação de senha e confirmação de e-mail. Mapa visual e integração com APIs externas já estão incluídos na Etapa 2.

---

## Equipe

| Responsável | Frente |
|---|---|
| **Miguel** | Backend PHP — lógica de cálculo, integração com MySQL |
| **Lorenzo** | Estrutura de dados — Models e banco |
| **Kaio** | Frontend — HTML, CSS, JavaScript |
| **Paulo** | Pesquisa de dados técnicos e testes de cenários |

---

## Material de divulgação

Comercial em estilo "carro 0km" (dinâmico, trilha forte), roteirizado com cenas geradas por IA, com prompts detalhados prontos para cada uma.
