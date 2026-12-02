/* =========================================================
   CRÔNICAS · Configuração de ambiente
   ---------------------------------------------------------
   Por padrão a aplicação roda 100% local (IndexedDB), sem
   precisar de servidor. Para sincronizar com Supabase,
   preencha as chaves abaixo e ative `useSupabase`.
   Use SOMENTE a chave pública (anon key). Nunca coloque a
   service_role key no frontend.
   ========================================================= */
window.CRONICAS_CONFIG = {
  appName: 'Crônicas',
  version: '1.0.0',
  storage: 'indexeddb',
  supabase: {
    enabled: false,
    url: 'https://mnlvgrxeenlmfawqswtx.supabase.co — sem o /rest/v1/.',
    anonKey: ''
  },
  // Limite de segurança para o histórico de rolagens local
  maxLocalRolls: 500
};
