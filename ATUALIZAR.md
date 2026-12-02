# Crônicas — conexão online

## Primeiro: banco
Supabase → SQL Editor → New query. Cole somente o conteúdo de `02_cronicas_conexao.sql` e clique em Run. Não execute os antigos 002_rls.sql ou scripts do pacote anterior. Este SQL adiciona uma tabela de registros e funções protegidas para o formato atual das fichas. As tabelas antigas permanecem; o aplicativo passa a usar cronicas_records.

## Depois: site
Extraia o zip. Abra a pasta cronicas. No repositório cronics, use Add file → Upload files. Arraste TODOS os arquivos e a pasta assets de dentro da pasta cronicas. O index.html deve ficar na raiz; não envie o ZIP ou a pasta cronicas inteira. Confirme o envio. Verifique que assets/js/supabase-connection.js está no repositório.

## Autenticação
Supabase → Authentication → URL Configuration. Site URL: https://haslannasc.github.io/cronics/ . Em Redirect URLs, adicione o mesmo endereço. A confirmação de e-mail está habilitada no seu projeto. Crie uma conta no site e confirme o e-mail antes de entrar. As contas locais anteriores e a demonstração não são contas online. Nunca coloque chave secret/service_role no site. config.js inclui somente a chave pública publishable fornecida.

## Teste compartilhado
Abra https://haslannasc.github.io/cronics/?v=online1 . Crie uma campanha, copie o novo convite. Em outro navegador/aparelho, cadastre outra conta e peça entrada com esse código. O mestre aprova no Painel do mestre. Atualize a página do jogador após aprovação. O painel atualiza automaticamente a cada 15 segundos enquanto não há formulário aberto; voltar à aba também atualiza.

## Campanhas locais
No navegador e endereço onde os dados antigos foram criados, entre na conta online com o mesmo e-mail usado localmente. Perfil → Importar minhas campanhas locais. Copia campanhas em que você era mestre, suas fichas e bestiário. Não copia jogadores, fichas de terceiros, histórico, combate nem notificações. Gera novos convites. Não apaga dados locais. Se os dados foram criados abrindo arquivo file:// no computador, estarão nesse armazenamento, não no endereço publicado; mantenha um backup da versão antiga.

## Limites e verificações
Há um mestre proprietário por campanha. Promoção de outro jogador a mestre está bloqueada nesta versão. Notas do mestre, itens e habilidades secretos são filtrados nas funções do servidor; a tabela de registros não pode ser lida diretamente pelos usuários. A edição de jogador preserva conteúdo secreto. Rolagens continuam calculadas no navegador e registradas online: o servidor verifica identidade, vínculo, ficha e visibilidade, mas NÃO valida o resultado numérico contra fraude. Transformações, custos e bônus também ainda são calculados no navegador; não há motor de regras autoritativo no servidor. Combate permite atualizações do mestre, mas não tem bloqueio de concorrência/revisões. Importação não é atômica: em caso de erro pode haver cópia parcial, confira antes de repetir.

Testes: SQL executado em PostgreSQL local compatível (PGlite), 12 verificações de acesso. Navegador testado com duas sessões e transporte Supabase simulado conectado ao mesmo banco de teste: login, criar campanha, convite, aprovação, ficha, rolagem, habilidade e inventário. Não criamos contas nem escrevemos no seu projeto Supabase. Deploy e confirmação de e-mail real precisam ser verificados depois de você publicar.
