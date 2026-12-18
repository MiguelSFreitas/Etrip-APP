# ETRIP

Sistema de planejamento de viagem para carros elétricos no Espírito Santo.

Projeto desenvolvido para a feira de tecnologia da escola — Ensino Médio Técnico em Informática para Internet (1º IM01-EMI-IPI). Marca/assinatura do grupo: **SGX**.

**Prazo de entrega:** 13/11

---

## Etapa A — casca mobile-first (branch `nova-fase`)

> O conteúdo abaixo descreve a versão estável. Esta seção registra a camada nova, que mantém o cálculo e o banco existentes e não adiciona APIs externas, Leaflet, pagamento nem push.

**Fluxo:** `login.php` → `marcas.php` → `modelos.php` → `index.php`. O login é **opcional**: o botão "Continuar sem login" entra como visitante sem exigir e-mail/senha. Histórico exige conta e redireciona para o login. No menu, "Início" leva ao planejador sem passar pela escolha de carro e "Histórico" só aparece para usuários logados. O carro escolhido fica salvo em `usuarios.carro_id` e é restaurado a cada login.

**Telas e componentes**
- `index.php`: casca do mapa com bottom sheet de 3 alturas (recolhido, médio, expandido); no desktop o painel vira coluna lateral de ~400px e o mapa ocupa o restante.
- `assets/css/`: `tema.css` (paleta clara/escura), `base.css`, `login.css`, `marcas.css`, `modelos.css`, `mapa.css`. `style.css` permanece como fallback da versão antiga.
- `assets/js/`: `tema.js`, `menu.js`, `bottomsheet.js`, `carrossel.js`, `calculo.js` — JavaScript puro.
- Tema com 3 opções (`auto`, `claro`, `escuro`) via `data-tema` no `<html>`, aplicado antes do CSS para evitar flash. Preferência em `localStorage` (`etrip-tema`) e, quando logado, em `usuarios.tema`.
- Menu em folha com Ajustes, ETRIP+ (vitrine), seu carro, notificações, aparência, ajuda e saída. Todas as folhas fecham com X, Esc, clique fora ou toque na alça; sem `alert()`/`confirm()`.
- `api/calcular.php`: mesmo cálculo de sempre agora em JSON, usado pelo bottom sheet. Visitantes calculam; só usuários logados salvam no histórico (respeitando o modo teste).
- `api/tema.php`: grava a aparência no perfil quando há login.
- `historico.php`: **página** (não folha), mais simples; cards clicáveis reabrem a simulação com os mesmos parâmetros.
- Painel admin separado por área: `admin.php` (visão geral, modo teste e usuários), `admin_marcas.php` (CRUD de marcas com logo) e `admin_carros.php` (CRUD de carros vinculados à marca); `admin_editar_carro.php` continua como edição detalhada. A logo da marca aparece em `marcas.php` e `modelos.php`.
- `suporte.php`, `termos.php`, `privacidade.php`: páginas de ajuda. A privacidade cita localização como dado pessoal e a LGPD.
- ETRIP+ mostra Rotas inteligentes, Estatísticas, Plano B e Status dos carregadores, com preços de R$ 5,90 no primeiro mês, R$ 11,90/mês depois e R$ 132,80/ano — tudo marcado como demonstração.

**Banco (migração aplicada):** `SQL/migracao_v2.sql` cria `marcas`, vincula `carros.marca_id`, adiciona `conector`, `potencia_max_kw`, `carroceria`, `usuarios.tema/plano/plus_ate/carro_id` e coordenadas aproximadas em `historico_simulacoes`. Os campos antigos de texto permanecem para compatibilidade. Backup pré-migração fora do repositório. Valores de `conector`, carroceria e coordenadas são revisáveis no admin.

**Para rodar:** `php -S 127.0.0.1:8000 router.php`. O roteador mantém as URLs antigas na raiz, entrega as páginas de `public/` e bloqueia acesso HTTP direto a `src/`, `App/`, `public/`, `SQL/`, `bootstrap.php` e `router.php`. `assets/`, `Resultado.php` e `api/` continuam acessíveis.

**Etapa B (ainda não feita):** mapa real com Leaflet, OpenRouteService, Open Charge Map, cobrança e notificações push. Os botões correspondentes aparecem desabilitados com rótulo "em breve".

---

## O que é o ETRIP

O ETRIP ajuda donos de carro elétrico a planejar uma viagem, respondendo três perguntas principais:

1. A bateria do carro aguenta chegar até o destino?
2. Se não aguentar, onde parar para recarregar no caminho — sem nunca deixar o carro descarregar completamente antes de chegar a um posto?
3. Quanto tempo a viagem leva e quanto custa?

Diferente de carro a combustão, carro elétrico precisa de planejamento: a autonomia é menor e os pontos de recarga são mais espalhados.

---

## Como funciona

**Tela inicial (`index.php`)** — só acessível com login:

O usuário escolhe:
- Marca, modelo e versão do carro elétrico
- Cidade de origem e cidade de destino
- Percentual de bateria ao sair
- Percentual de bateria desejado ao chegar

**Cálculo (`Resultado.php`)**

O sistema calcula a viagem considerando 3 situações possíveis, nunca assumindo que o carro pode chegar ao destino descarregado:

1. **Aguenta tranquilo** — chega com a reserva de bateria desejada
2. **Chega, mas abaixo da reserva** — o carro consegue chegar fisicamente ao destino, só que com menos bateria do que a pessoa queria; sugere recarregar lá
3. **Precisa parar antes** — a viagem gastaria mais energia do que a bateria tem inteira. O sistema busca a cidade mais distante possível, dentro do alcance real do carro, que tenha posto de recarga cadastrado. Se nem isso for possível, sugere recarregar mais antes de sair, na própria cidade de origem

**Resultado**

Mostra: imagem do carro, distância, tempo estimado, situação da bateria, posto sugerido (nome, endereço com botão de copiar, conector, potência, tempo de recarga) e custo estimado da viagem.

---

## Stack técnica

| Camada | Tecnologia |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | PHP |
| Banco de dados | MySQL |
| Servidor (desenvolvimento) | Servidor embutido do PHP (`php -S`), com roteador customizado |

### Por que MySQL

O projeto migrou de arrays PHP locais para MySQL, guardando carros, postos de recarga, usuários, histórico de simulações e configurações do sistema. Cidades continuam em array (`CidadeModel.php`), por serem um conjunto pequeno e fixo (7 cidades).

---

## Contas e login

O ETRIP exige conta pra usar — cada simulação fica vinculada ao usuário que a fez.

- **Cadastro** (`cadastro.php`) — nome, e-mail, senha (mínimo 6 caracteres, armazenada com hash via `password_hash`)
- **Login** (`login.php`) — autentica e inicia sessão
- **Logout** (`logout.php`) — encerra a sessão
- Sem login, qualquer página protegida redireciona automaticamente pro login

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

A Etapa A separa ponto de entrada, código e legado. As URLs públicas não mudaram: `router.php` traduz `/login.php`, `/admin.php`, `/api/*` etc. para os arquivos dentro de `public/`.

```
etrip/
│
├── router.php              Roteador do php -S (mapeia URLs e bloqueia pastas internas)
├── bootstrap.php           Carrega dependências comuns e define ETRIP_RAIZ
├── Resultado.php           Cálculo antigo, mantido intacto
├── auth.php                Compatibilidade do legado (aponta para src/auth.php)
│
├── public/                 Páginas acessíveis por HTTP
│   ├── index.php           Mapa / planejador
│   ├── login.php, cadastro.php, logout.php
│   ├── marcas.php, modelos.php, historico.php, 404.php
│   ├── admin/              index.php (admin.php), marcas.php, carros.php, carro-editar.php
│   ├── ajuda/              suporte.php, termos.php, privacidade.php
│   └── api/                calcular.php, tema.php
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
│   │                       calculo.js, admin.js, selects.js, sliders.js
│   └── img/                logos, carros/, marcas/, carrosimg/ (legado)
│
└── SQL/                    Schema, dados iniciais e migracao_v2.sql
```

---

## Banco de dados — tabelas

| Tabela | Conteúdo |
|---|---|
| `carros` | Marca, modelo, versão, bateria, consumo, autonomia, imagem |
| `postos_recarga` | Nome, cidade, endereço, conector, potência |
| `usuarios` | Nome, e-mail, senha (hash), se é admin |
| `historico_simulacoes` | Cada simulação feita, vinculada ao `usuario_id` |
| `configuracoes` | Pares chave/valor (hoje só o `modo_teste`) |

---

## Dados cadastrados

**9+ versões de carro** (dados verificados em fichas técnicas e Inmetro) — mais os que forem adicionados pelo painel admin.

**7 cidades do ES**, seguindo a rota real da BR-101: Pinheiros → São Mateus → Linhares → Ibiraçu → Serra → Vitória → Vila Velha, com as 21 combinações de rota cadastradas.

**21+ postos de recarga reais**, pesquisados no Open Charge Map, cobrindo as 7 cidades.

---

## Recursos da interface

- Seleção de carro em cascata (marca → modelo → versão), gerada via PHP
- Imagem do carro na tela de resultado e no histórico
- Modo escuro, com preferência salva no navegador
- Histórico de simulações: cada card mostra carro, rota, distância e data; **clicar em qualquer lugar do card reabre o resultado** (recalcula com os mesmos dados); botão separado de excluir
- Botão de copiar endereço do posto sugerido
- Indicador de "Calculando..." no botão ao enviar o formulário
- Página 404 personalizada
- Tratamento de erro consistente via try/catch

---

## Escopo do MVP

**Incluído:** tudo listado acima.

**Fora do escopo (versões futuras):** múltiplas paradas otimizadas numa mesma simulação, comparação entre carros na mesma tela, mapa visual interativo, ajuste do cálculo por elevação do terreno, integração com APIs externas em tempo real, recuperação de senha, confirmação de e-mail.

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
