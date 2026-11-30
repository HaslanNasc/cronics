add .# Crônicas — Sistema Universal de RPG

Plataforma completa em português para mestrar e jogar qualquer universo: fantasia, cyberpunk, horror, space opera, anime ou sistema próprio. Cada campanha tem atributos, perícias, regras e permissões próprios, e cada personagem tem ficha independente.

Não é um mockup: login, campanhas isoladas, fichas que calculam, dados válidos no servidor, combate com turnos, painel do mestre, trilha de auditoria e exportação de dados funcionam de verdade.

---

## 1. Acesso de demonstração

Abra a plataforma e clique em **Entrar na conta de demonstração**.

| Campo | Valor |
|---|---|
| E-mail | `demo@cronicas.app` |
| Senha | `demo1234` |

A conta já vem com duas campanhas:

- **Lendas de Aethermoor** — você é o **mestre**; duas fichas, um combate ativo, bestiário e trilha de auditoria.
- **Ecos de Neo-Tóquio** — você é **jogador**; ficha de Rin Okada, habilidades e itens.

Para começar do zero, crie uma conta em **Criar conta** (nome, e-mail e senha com no mínimo 8 caracteres). Um código de recuperação é exibido uma única vez.

---

## 2. O que está implementado

### Contas e sessões
- Cadastro, login e logout com senha derivada por **PBKDF2-SHA256** (150 mil iterações, salt por usuário). A senha nunca é armazenada em texto.
- Código de recuperação de uso único, sessão persistente e encerramento em todos os dispositivos.
- Perfil editável, tema claro/escuro e exportação/importação de todos os dados em JSON.

### Campanhas isoladas
- Assistente de criação em três etapas: identidade e capa, sistema (atributos e nome da energia) e regras (PV, energia, defesa, modo de rolagem, cor de destaque).
- Convite por código, aprovação de entrada, limite de participantes, arquivamento e exclusão.
- Nenhuma consulta cruza campanhas: toda operação valida o vínculo do usuário antes de ler ou gravar.

### Fichas por campanha
- Atributos configuráveis (sigla, nome, valor inicial, mínimo e máximo) com bônus de itens, habilidades passivas e transformações somados automaticamente, sem duplicar efeitos.
- 33 perícias padrão com quatro graus: Destreinado (+0), Treinado (+5), Veterano (+10) e Expert (+15). O mestre pode criar, renomear e remover perícias.
- PV, energia, defesa, movimento e nível calculados pelas regras da campanha, com valores máximos sempre respeitados.
- Habilidades ativas e passivas com custo de energia, recarga por rodada, duração e fórmula de dano.
- Transformações com bônus, multiplicadores, custo por rodada e recálculo imediato da ficha.
- Inventário com quantidade, raridade, bônus, penalidades, defesa e equipar/desequipar.
- Campos personalizados definidos pelo mestre (texto, número ou texto longo).
- Anotações do jogador e **segredos do mestre** em espaço separado, nunca devolvidos ao jogador.

### Dados e rolagens
- Motor próprio com tokenizador e parser: aceita apenas números, `d`, `+ - * / ( )`, comparações de dados (`2d20kh1`, `4d6dl1`) e `@ATRIBUTO`. **Não usa `eval` nem `Function`.**
- Modo **por atributo**: rola um d20 por ponto do atributo e mantém o maior (ou o menor, se o atributo for zero), somando o grau da perícia.
- Modo **aditivo**: fórmulas como `2d6 + @FOR`, `1d20 + @DES + 3`, com limite de dados por rolagem.
- Vantagem/desvantagem, crítico e falha crítica, histórico por campanha, rolagens privadas e rolagens secretas do mestre.

### Combate
- Iniciativa automática, ordem de turno, rodadas, dano, cura, condições e registro cronológico do combate.
- Participantes podem ser fichas ou NPCs; o estado é sincronizado com a ficha ao aplicar dano ou cura.

### Painel do mestre
- Aprovar ou reprovar fichas e entradas, promover/rebaixar jogadores.
- Oito permissões independentes, verificadas a cada operação (não apenas escondidas na interface).
- Travar campos específicos por ficha (PV, energia, nome, história, anotações, campos do universo) ou grupos inteiros.
- Notas secretas por ficha e por campanha, bestiário com NPCs visíveis ou ocultos, trilha de auditoria e exportação da campanha.

### Interface
- Layout responsivo com barra lateral no desktop e navegação inferior no celular.
- Tema escuro e claro, tipografia Poppins, capas SVG originais para seis gêneros.
- Estados vazios orientados, mensagens de erro em português e foco visível para teclado.

---

## 3. Como rodar

O app é estático e não exige build. Basta servir a pasta:

```bash
# na pasta do projeto
python3 -m http.server 8000
# abra http://localhost:8000
```

Também funciona em qualquer hospedagem estática (GitHub Pages, Netlify, Cloudflare Pages, S3).

### GitHub Pages

1. Crie um repositório e envie **o conteúdo** desta pasta (o `index.html` precisa ficar na raiz).
2. Em **Settings → Pages**, selecione a branch `main` e a pasta `/ (root)`.
3. Aguarde a publicação e abra `https://SEU-USUARIO.github.io/SEU-REPO/`.
4. Se atualizar arquivos e o navegador insistir na versão antiga, abra a URL com `?v=2` ou limpe o cache do site.

---

## 4. Banco de dados e Supabase

O app sai de fábrica em **modo local**: os dados ficam no IndexedDB do navegador, o que permite testar tudo sem servidor. Para uso em mesa com várias pessoas e dados compartilhados, aplique as migrações no Supabase e conecte a camada de dados ao projeto.

### Passo a passo

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra **SQL Editor** e execute, nesta ordem, o conteúdo de:
   - `supabase/migrations/001_schema.sql`
   - `supabase/migrations/002_rls.sql`
3. Em **Authentication → Providers**, mantenha e-mail/senha habilitado.
4. Copie a URL do projeto e a chave `anon` para `config.js`:

```js
supabase: {
  url: 'https://SEU-PROJETO.supabase.co',
  anonKey: 'SUA-CHAVE-ANON',
  enabled: true
}
```

5. Publique o site novamente. A chave `anon` é pública por natureza; quem protege os dados é o RLS.

> **Nunca** coloque a chave `service_role` no front-end.

### O que o RLS garante

- Só membros ativos leem a campanha; só o mestre altera configuração, membros, NPCs, combates e auditoria.
- Jogador lê a própria ficha; lê fichas alheias apenas se estiverem aprovadas **e** a permissão `playerSeeOthers` estiver ligada.
- Jogador só grava na própria ficha e apenas se `playerEditSheet` estiver ligado.
- `status`, `hidden`, `level` e `xp` são exclusivos do mestre, mesmo que o cliente envie outro valor.
- Campos travados são verificados por gatilho (`guard_sheet_update`), não por CSS.
- Segredos do mestre ficam em `sheet_secrets`, tabela sem política de leitura para jogadores.
- Rolagem `mestre` só é legível pelo mestre; `privada`, só por quem rolou.
- Convite usa a função `join_campaign(code)`, que valida código, vagas e vínculo existente.

---

## 5. Estrutura do projeto

```
cronicas/
├── index.html                  aplicação (shell, navegação, contêiner de modais)
├── config.js                   versão, limites, conexão Supabase
├── assets/
│   ├── css/app.css             tema, componentes e responsividade
│   ├── img/                    6 capas SVG originais
│   └── js/
│       ├── core.js             dados, autenticação, regras, motor de dados, API
│       ├── ui.js               componentes, modais, avatares, barras, resultados
│       ├── views-main.js       painel, campanhas, personagens, mesa de dados, perfil
│       ├── views-campaign.js   visão geral, fichas, rolagens, combate, bestiário, mestre
│       ├── views-sheet.js      ficha, habilidades, transformações, inventário, diário
│       └── app.js              rotas, layout, eventos globais
├── docs/openapi.yaml           contrato OpenAPI 3.0 da API v1
└── supabase/migrations/        estrutura + RLS
```

### Modelo de dados

| Tabela | Papel |
|---|---|
| `profiles` | perfil público ligado a `auth.users` |
| `campaigns` | identidade + `config` jsonb (atributos, perícias, graus, regras, permissões, campos) |
| `campaign_members` | vínculo, papel e status |
| `sheets` | colunas consultáveis + `data` jsonb (história, habilidades, itens, transformações) |
| `sheet_secrets` | notas do mestre, isoladas por RLS |
| `rolls` | histórico imutável de rolagens |
| `combats` | participantes e log em jsonb |
| `npcs` | bestiário, com visibilidade |
| `audit_log` | ações administrativas |
| `notifications` | avisos por usuário |

---

## 6. API

O contrato completo está em `docs/openapi.yaml` (OpenAPI 3.0). Resumo:

| Método | Rota | Função |
|---|---|---|
| POST | `/auth/register` | cria conta |
| POST | `/auth/login` | autentica |
| GET | `/me` | perfil da sessão |
| GET/POST | `/campaigns` | lista / cria campanha |
| POST | `/campaigns/join` | entra por código |
| GET/PATCH/DELETE | `/campaigns/{id}` | detalhe / configuração / exclusão |
| GET | `/campaigns/{id}/members` | membros |
| GET/POST | `/campaigns/{id}/sheets` | fichas |
| GET/PATCH/DELETE | `/sheets/{id}` | ficha calculada / edição / exclusão |
| POST | `/sheets/{id}/approve` | aprovação |
| GET/POST | `/campaigns/{id}/rolls` | histórico / rolagem validada |
| GET/POST | `/campaigns/{id}/combats` | combates |
| POST | `/combats/{id}/actions` | dano, cura, condição, turno |
| GET/POST | `/campaigns/{id}/npcs` | bestiário |
| GET | `/campaigns/{id}/audit` | auditoria |

Erros seguem `{ "error": "mensagem em português", "code": "..." }`, com HTTP 401, 403, 404, 409 ou 422.

---

## 7. Segurança

- Permissões são verificadas na camada de dados em **toda** chamada (`updateSheet`, `mutateSheet`, rolagens, combate, membros).
- Segredos do mestre são removidos das respostas de campanha e de ficha para quem não é mestre — não apenas escondidos no HTML.
- Rolagem usa parser próprio, com limite de dados e sem execução de código.
- Senhas com PBKDF2 e salt aleatório; sessões com expiração.
- Exportação de dados inclui apenas campanhas em que o usuário participa.
- Recomendações para produção: HTTPS obrigatório, cabeçalhos CSP, limite de tentativas de login e backups regulares do Postgres.

---

## 8. Roteiro de teste (manual)

1. Entre na demonstração e abra **Lendas de Aethermoor**.
2. Em **Fichas**, abra Kael Draven e role Furtividade: confira dados, bônus e total.
3. Use **Corte do Selo**: energia cai, recarga inicia, dano é rolado e registrado.
4. Ative **Despertar Rúnico**: atributos sobem, custo por rodada aparece.
5. Em **Combate**, avance o turno e aplique dano em um participante.
6. Em **Painel do mestre**, aprove uma ficha pendente e desligue “Editar a própria ficha”.
7. Saia, entre como jogador em **Ecos de Neo-Tóquio** e confirme que a edição foi bloqueada.
8. Crie uma campanha pelo assistente e entre nela com um segundo navegador usando o código de convite.
9. Exporte os dados em **Perfil** e confira o JSON.

---

## 9. Limites conhecidos

- No modo local, os dados não são compartilhados entre dispositivos; para mesa remota, use o Supabase.
- O upload de imagens de retrato usa iniciais e capas SVG; não há armazenamento de arquivos.
- A rolagem é justa e auditável, mas roda no cliente no modo estático; no modo Supabase, a mesma validação deve ser replicada na função de rolagem para impedir resultados forjados.
- Não há envio de e-mail transacional; o código de recuperação é exibido na tela.

---

Feito para mesas que mudam de sistema sem mudar de plataforma.
