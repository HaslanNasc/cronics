/* Crônicas — persistência compartilhada com Supabase Auth e RPC protegidas. */
(function () {
  'use strict';
  const C=window.Cronicas, API=C.api, DB=C.db, cfg=window.CRONICAS_CONFIG;
  if (!cfg.supabase.enabled) return;
  const BASE=cfg.supabase.url.replace(/\/+$/,''), KEY=cfg.supabase.anonKey;
  const SK='cronicas.supabase.session.v1';
  const local={}; Object.keys(DB).forEach(k=>{if(typeof DB[k]==='function') local[k]=DB[k].bind(DB);});
  let session=null, renewing=null;
  try { session=JSON.parse(localStorage.getItem(SK)||'null'); } catch (_) {}
  function save(s){session=s;if(s)localStorage.setItem(SK,JSON.stringify(s));else localStorage.removeItem(SK);}
  function message(e){
    const raw=e.msg||e.message||e.error_description||e.error||'Não foi possível acessar o Supabase.';
    if (/Invalid login credentials/i.test(raw)) return 'E-mail ou senha incorretos. Contas locais precisam ser cadastradas novamente no banco online.';
    if (/Email not confirmed/i.test(raw)) return 'Confirme seu e-mail no link enviado pelo Supabase antes de entrar.';
    if (/User already registered/i.test(raw)) return 'Este e-mail já está cadastrado. Use Entrar.';
    if (/rate limit/i.test(raw)) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
    if (/cronicas_(read|write|join|delete)/i.test(raw)&&/find|cache|exist/i.test(raw)) return 'Falta executar o arquivo 02_cronicas_conexao.sql no SQL Editor do Supabase.';
    return raw;
  }
  async function http(path,body,token,method){
    const headers={apikey:KEY,'Content-Type':'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    let r;try{r=await fetch(BASE+path,{method:method||(body===undefined?'GET':'POST'),headers,body:body===undefined?undefined:JSON.stringify(body)});}catch(_){throw new Error('Sem conexão com o Supabase. Confira sua internet e tente novamente.');}
    const text=await r.text();let data={};try{data=text?JSON.parse(text):{};}catch(_){throw new Error('Resposta inesperada do banco.');}
    if(!r.ok)throw new Error(message(data));return data;
  }
  async function token(){
    if(!session)throw new Error('Entre na sua conta online.');
    if(Date.now()/1000>session.expires_at-60){
      if(!renewing)renewing=http('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(setSession).finally(()=>{renewing=null;});
      await renewing;
    }
    return session.access_token;
  }
  function setSession(s){s.expires_at=s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600);save(s);return s;}
  function publicUser(u){return {id:u.id,email:u.email||'',name:(u.user_metadata||{}).name||'Jogador',avatar:(u.user_metadata||{}).avatar||'',bio:(u.user_metadata||{}).bio||'',createdAt:u.created_at};}
  function changed(){if(C.onChange)C.onChange();}
  async function rpc(name,args){return http('/rest/v1/rpc/'+name,args,await token());}
  C.cloud={rpc,local,online:true};
  DB.open=async()=>true;
  DB.all=async(kind)=>{if(kind==='meta'||kind==='sessions')return local.all(kind);return rpc('cronicas_read',{p_kind:kind});};
  DB.get=async(kind,id)=>{if(kind==='meta'||kind==='sessions')return local.get(kind,id);if(!id)return null;const rows=await rpc('cronicas_read',{p_kind:kind,p_id:id});return rows[0]||null;};
  DB.by=async(kind,index,value)=>{if(kind==='meta'||kind==='sessions')return local.by(kind,index,value);return rpc('cronicas_read',{p_kind:kind,p_field:index,p_value:String(value)});};
  DB.put=async(kind,obj)=>{if(kind==='meta'||kind==='sessions')return local.put(kind,obj);if(kind==='users')throw new Error('Perfis são gerenciados pelo Supabase Auth.');return rpc('cronicas_write',{p_kind:kind,p_data:obj});};
  DB.bulkPut=async(kind,list)=>{for(const o of list)await DB.put(kind,o);return list;};
  DB.del=async(kind,id)=>{if(kind==='meta'||kind==='sessions')return local.del(kind,id);return rpc('cronicas_delete',{p_kind:kind,p_id:id});};
  DB.clear=async()=>{throw new Error('Limpeza total desativada para proteger o banco online.');};
  API.bootstrap=async()=>{
    if(session){try{const u=await http('/auth/v1/user',undefined,await token());API.state.user=publicUser(u);API.state.session={id:u.id,userId:u.id};}catch(e){save(null);API.state.user=null;API.state.session=null;C.ui.toast(e.message,'warn');}}
    API.state.ready=true;return API.state.user;
  };
  API.login=async({email,password})=>{
    const s=await http('/auth/v1/token?grant_type=password',{email:String(email).trim(),password});setSession(s);
    API.state.user=publicUser(s.user);API.state.session={id:s.user.id,userId:s.user.id};changed();return API.state.user;
  };
  API.register=async({name,email,password,confirm})=>{
    if(String(name||'').trim().length<2)throw new Error('Informe seu nome.');
    if(password!==confirm)throw new Error('As senhas não coincidem.');
    if(String(password).length<8)throw new Error('Use uma senha com pelo menos 8 caracteres.');
    const s=await http('/auth/v1/signup',{email:String(email).trim(),password,data:{name:String(name).trim()}});
    if(!s.access_token) return {user:s.user,cloud:true,confirmation:true};
    setSession(s);API.state.user=publicUser(s.user);API.state.session={id:s.user.id,userId:s.user.id};changed();return {user:API.state.user,cloud:true};
  };
  API.logout=async()=>{try{if(session)await http('/auth/v1/logout',{},await token());}finally{save(null);API.state.user=null;API.state.session=null;API.state.campaigns=[];API.state.campaign=null;changed();}};
  API.updateProfile=async({name,avatar,bio,email})=>{
    const body={data:{name,avatar,bio}};if(email&&email!==API.state.user.email)body.email=email;
    const u=await http('/auth/v1/user',body,await token(),'PUT');API.state.user=publicUser(u);changed();return API.state.user;
  };
  API.resetPassword=async({email})=>{
    await http('/auth/v1/recover',{email,redirect_to:location.origin+location.pathname});return {cloud:true};
  };
  API.demoLogin=async()=>{throw new Error('A demonstração é local. Para compartilhar campanhas, crie uma conta online e uma campanha.');};
  // A criação da campanha e do vínculo do mestre é atômica no banco.
  API.joinByCode=async(code)=>{const c=await rpc('cronicas_join',{p_code:String(code||'').trim().toUpperCase()});changed();return c;};
  API.deleteCampaign=async id=>{await rpc('cronicas_delete',{p_kind:'campaigns',p_id:id});changed();return true;};
  API.setMemberRole=async()=>{throw new Error('Esta versão mantém um mestre proprietário por campanha.');};
  API.clearLocalData=async()=>{throw new Error('A limpeza está desativada no modo online. Seus dados antigos continuam guardados no navegador.');};
  API.exportAll=async()=>{
    const user=API.currentUser();if(!user)throw new Error('Faça login.');const out={user,app:'Crônicas online',exportedAt:new Date().toISOString()};
    for(const k of ['campaigns','members','characters','sheets','rolls','combats','npcs','audit','notifications'])out[k]=await DB.all(k);return out;
  };

  API.importLocalCampaigns=async()=>{
    const user=API.currentUser(); if(!user)throw new Error('Entre na conta online.');
    const localUsers=await local.by('users','email',user.email.toLowerCase());
    const old=localUsers[0];if(!old)throw new Error('Não encontrei uma conta local com este e-mail neste navegador. Abra no aparelho onde criou a campanha e cadastre o mesmo e-mail.');
    const camps=(await local.all('campaigns')).filter(c=>c.ownerId===old.id);
    if(!camps.length)throw new Error('Não há campanhas locais em que essa conta seja mestre.');
    let count=0;
    for(const camp of camps){
      const marker='cloud_import_'+user.id+'_'+camp.id;
      if(await local.get('meta',marker))continue;
      const map=new Map(), cid=C.util.uid('cmp');map.set(camp.id,cid);
      const clone=JSON.parse(JSON.stringify(camp));clone.id=cid;clone.ownerId=user.id;clone.inviteCode=C.util.code(6);
      await DB.put('campaigns',clone);
      for(const ch of (await local.by('characters','userId',old.id))){
        const copy=JSON.parse(JSON.stringify(ch));copy.id=C.util.uid('chr');map.set(ch.id,copy.id);copy.userId=user.id;await DB.put('characters',copy);
      }
      for(const sh of (await local.by('sheets','campaignId',camp.id)).filter(s=>s.userId===old.id)){
        const copy=JSON.parse(JSON.stringify(sh));copy.id=C.util.uid('shd');map.set(sh.id,copy.id);copy.campaignId=cid;copy.userId=user.id;copy.characterId=map.get(sh.characterId)||C.util.uid('chr');await DB.put('sheets',copy);
      }
      for(const npc of await local.by('npcs','campaignId',camp.id)){
        const copy=JSON.parse(JSON.stringify(npc));copy.id=C.util.uid('npc');copy.campaignId=cid;await DB.put('npcs',copy);
      }
      await local.put('meta',{id:marker,campaignId:cid});count++;
    }
    changed();return count;
  };
  const profileView=C.views.profile;
  C.views.profile=async()=> (await profileView())+`<section class="card" style="margin-top:16px"><h3>Campanhas deste navegador</h3><p class="sm muted">Importa as campanhas em que sua conta local, com o mesmo e-mail, é mestre. Inclui suas fichas e o bestiário. Outros jogadores, fichas de terceiros, combate e histórico não são migrados. Os convites serão novos. Os dados locais não serão apagados.</p><button class="btn ghost" data-act="import-local-cloud">Importar minhas campanhas locais</button></section>`;
  C.act('import-local-cloud',()=>{
    C.ui.formModal({title:'Importar para o banco online?',subtitle:'Use o mesmo navegador e e-mail da conta antiga.',submitText:'Importar cópias',body:'<p>Serão criadas cópias online das suas campanhas, fichas próprias e bestiário, com novos códigos de convite. As versões locais serão mantidas. Outros jogadores precisam pedir entrada novamente.</p>',onSubmit:async()=>{const n=await API.importLocalCampaigns();C.ui.toast(n?n+' campanha(s) importada(s).':'Nenhuma campanha nova para importar.','good');C.render();}});
  });

  // Recuperação pelo link de e-mail enviado pelo Supabase.
  const recovery=new URLSearchParams(location.hash.slice(1));
  if(recovery.get('access_token')){
    setSession({access_token:recovery.get('access_token'),refresh_token:recovery.get('refresh_token'),expires_in:Number(recovery.get('expires_in')||3600)});
    history.replaceState(null,'',location.pathname+'#/profile');
    if (recovery.get('type')==='recovery') window.addEventListener('load',()=>{
      C.ui.formModal({title:'Definir nova senha',subtitle:'Recuperação da conta online',submitText:'Salvar nova senha',body:'<label class="field"><span>Nova senha (mínimo 8 caracteres)</span><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></label>',onSubmit:async d=>{await http('/auth/v1/user',{password:d.password},await token(),'PUT');C.ui.toast('Senha atualizada.','good');}});
    });
  }
  // Atualiza dados após voltar para a aba. Não recarrega formulários abertos.
  setInterval(()=>{
    const h=location.hash;
    if(!document.hidden&&API.currentUser()&&C.render&&!document.querySelector('.modal-back')&&!document.activeElement.matches('input,textarea,select')&&(/^#\/(dashboard|campaigns)$/.test(h)||/^#\/c\/[^/]+\/(mestre|rolagens|combate)$/.test(h)))C.render();
  },15000);
  window.addEventListener('focus',()=>{if(API.currentUser()&&C.render&&!document.querySelector('.modal-back'))C.render();});
})();
