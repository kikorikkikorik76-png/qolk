import * as AI from './ai.js';

const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'content-type,authorization','access-control-allow-methods':'POST, GET, OPTIONS'};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json; charset=utf-8',...CORS}});
const CHUNK=1024*1024,MAX_FILE=10*CHUNK;
const RESERVED=new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print input File user_id user_name'.split(' '));
const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
const rid=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join('');
export const cmdName=s=>{
 let w=String(s||'').trim().split(/\s+/)[0];
 if(w[0]==='/')w=w.split('@')[0]; /* /start@имя_бота в группах */
 return w.toLowerCase().slice(0,64);
};
/* "*" — ответ на всё, что не совпало с другими командами */
const fromB64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const toB64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};

export class Hub{
 constructor(ctx,env,run){this.env=env;this.db=ctx.storage;this.run=run;this.chains=new Map()}

 async fetch(req){
  if(req.method==='OPTIONS')return new Response(null,{headers:CORS});
  const url=new URL(req.url),pass=this.env.PASSWORD||'';
  try{
   if(url.pathname==='/')return json({app:'qolk',ready:pass.length>=6,version:2});
   if(url.pathname.startsWith('/tg/')&&req.method==='POST')return await this.telegram(url.pathname.slice(4),req);
   if(url.pathname!=='/api'||req.method!=='POST')return json({error:'Нет такой страницы'},404);
   if(pass.length<6)return json({error:'На сервере не задан секрет PASSWORD (минимум 6 символов)'},503);
   let given='';try{given=decodeURIComponent((req.headers.get('authorization')||'').replace(/^Bearer /,''))}catch(e){}
   if(given!==pass)return json({error:'Неверный пароль'},401);
   const b=await req.json();
   return json(await this.api(b,url.origin));
  }catch(e){return json({error:e.message||'Ошибка сервера'},e.status||500)}
 }

 async bot(id){return await this.db.get('bot:'+id)||fail('Бот не найден',404)}
 async list(prefix){return [...(await this.db.list({prefix}))].map(([k,v])=>[k.slice(prefix.length),v])}

 async api(b,origin){
  if(b.a==='bots')return{bots:(await this.list('bot:')).map(([id,v])=>({id,name:v.name,tg:v.username||''}))};
  if(b.a==='create'){
   const id=rid(),name=String(b.name||'').trim().slice(0,40)||'Бот';
   await this.db.put('bot:'+id,{name,v2:true});
   await this.db.put('c:'+id+':/start','print("Привет! Я '+name.replace(/["\\]/g,'')+'", button="hello")');
   await this.db.put('c:'+id+':hello','print("Ты написал после команды:", input())');
   return{id};
  }
  if(b.a==='models')return{models:await AI.models(String(b.key||''),b.base)};
  const bot=await this.bot(b.id),id=b.id;
  await this.migrate(id,bot);
  if(b.a==='check')return{error:await this.check(String(b.code||'').slice(0,20000))};
  if(b.a==='ai')return await this.ai(id,b);
  if(b.a==='undo')return await this.queue(id,()=>this.undo(id));
  if(b.a==='rename'){bot.name=String(b.name||'').trim().slice(0,40)||bot.name;await this.db.put('bot:'+id,bot);return{ok:true}}
  if(b.a==='logs')return{logs:(await this.db.get('log:'+id)||[]).reverse()};
  if(b.a==='clearlogs'){await this.db.delete('log:'+id);bot.error='';await this.db.put('bot:'+id,bot);return{ok:true}}
  if(b.a==='users')return{users:(await this.list('u:'+id+':')).map(([uid,v])=>({id:uid,...v})).sort((x,y)=>y.last-x.last)};
  if(b.a==='cast')return await this.broadcast(id,bot,String(b.text||''),String(b.after||''));
  if(b.a==='import'){
   const cmds=(Array.isArray(b.commands)?b.commands:[]).slice(0,100);
   if(!cmds.length)fail('В файле нет команд');
   return await this.queue(id,()=>this.apply(id,cmds,[]));
  }
  if(b.a==='tgstatus'||b.a==='tgfix'||b.a==='tgmenu'){
   if(!bot.token)fail('Сначала подключи Telegram в настройках');
   const want=origin+'/tg/'+id;
   if(b.a==='tgfix')await this.tg(bot.token,'setWebhook',{url:want,secret_token:bot.secret,allowed_updates:['message','callback_query']});
   if(b.a==='tgmenu'){
    const commands=(await this.list('c:'+id+':')).map(([n])=>n).filter(n=>/^\/[a-z0-9_]{1,32}$/.test(n)).slice(0,100).map(n=>({command:n.slice(1),description:n.slice(1)}));
    await this.tg(bot.token,'setMyCommands',{commands});
    return{count:commands.length};
   }
   const i=await this.tg(bot.token,'getWebhookInfo');
   return{ok:i.url===want,pending:i.pending_update_count,error:i.last_error_message||''};
  }
  if(b.a==='get'){
   const vars=(await this.list('v:'+id+':')).map(([name,raw])=>{let v=JSON.parse(raw);return v&&v.$==='f'?{name,file:v.name,size:v.size}:{name,value:raw.slice(0,200)}});
   return{name:bot.name,tg:bot.username||'',error:bot.error||'',commands:(await this.list('c:'+id+':')).map(([name,code])=>({name,code})),vars};
  }
  if(b.a==='delete'){
   await this.tgOff(bot);
   const keys=['bot:'+id];
   keys.push('log:'+id,'bak:'+id);
   for(const p of['c:','v:','f:','cb:','u:'])keys.push(...(await this.db.list({prefix:p+id+':'})).keys());
   for(let i=0;i<keys.length;i+=128)await this.db.delete(keys.slice(i,i+128));
   return{ok:true};
  }
  if(b.a==='save'){
   const name=cmdName(b.name)||'*',old=cmdName(b.old),code=String(b.code||'');
   if(name.includes(':'))fail('Имя команды не должно содержать двоеточие');
   if(code.length>20000)fail('Код длиннее 20000 символов');
   if(name!==old&&await this.db.get('c:'+id+':'+name)!==undefined)fail('Команда с таким именем уже есть');
   await this.db.put('c:'+id+':'+name,code);
   if(old&&old!==name)await this.db.delete('c:'+id+':'+old);
   return{name};
  }
  if(b.a==='delcmd'){await this.db.delete('c:'+id+':'+cmdName(b.name));return{ok:true}}
  if(b.a==='run')return await this.queue(id,()=>this.exec(id,String(b.text||'').slice(0,4000),'app','Владелец','приложение',b.command));
  if(b.a==='upload')return await this.queue(id,()=>this.upload(id,b));
  if(b.a==='delvar')return await this.queue(id,()=>this.setVar(id,String(b.name),null));
  if(b.a==='file'){
   const f=await this.file(id,String(b.file));
   return{name:f.name,mime:f.mime,data:toB64(f.bytes)};
  }
  if(b.a==='tg'){
   const token=String(b.token||'').trim();
   await this.tgOff(bot);
   delete bot.token;delete bot.username;delete bot.secret;bot.error='';
   if(token){
    if(!/^\d+:[\w-]{30,}$/.test(token))fail('Это не похоже на токен из @BotFather');
    const me=await this.tg(token,'getMe');
    /* тот же токен у другого бота отвязываем, иначе его удаление сняло бы подключение */
    for(const[other,v]of await this.list('bot:'))if(other!==id&&v.token===token){delete v.token;delete v.username;delete v.secret;await this.db.put('bot:'+other,v)}
    const secret=rid();
    await this.tg(token,'setWebhook',{url:origin+'/tg/'+id,secret_token:secret,allowed_updates:['message','callback_query']});
    Object.assign(bot,{token,secret,username:me.username});
   }
   await this.db.put('bot:'+id,bot);
   return{tg:bot.username||''};
  }
  fail('Неизвестное действие');
 }

 /* команды одного бота выполняются по очереди, чтобы не затирать переменные */
 queue(id,fn){
  const next=(this.chains.get(id)||Promise.resolve()).then(fn);
  this.chains.set(id,next.catch(()=>{}));
  return next;
 }

 /* старые боты: команда start становится /start, чтобы кнопка Start в Telegram работала */
 async migrate(id,bot){
  if(bot.v2)return;
  const all=await this.list('c:'+id+':');
  if(all.some(([n])=>n==='start')&&!all.some(([n])=>n==='/start'))
   for(const[n,code]of all){
    const fixed=code.replace(/(button\s*=\s*|,\s*)(["'])start\2/g,'$1$2/start$2');
    await this.db.put('c:'+id+':'+(n==='start'?'/start':n),fixed);
    if(n==='start')await this.db.delete('c:'+id+':start');
   }
  bot.v2=true;await this.db.put('bot:'+id,bot);
 }
 async check(code){
  const r=await this.run({code:'compile('+JSON.stringify(code)+', "cmd", "exec")',args:'',vars:{},user_id:'0',user_name:''});
  return r.error||'';
 }

 async exec(id,text,userId,userName,source='приложение',forced){
  let name=forced?cmdName(forced):cmdName(text),code=name&&await this.db.get('c:'+id+':'+name);
  let args=forced||name==='*'?text:text.trim().replace(/^\S+\s*/,'');
  if(!forced&&(code===undefined||name==='*')){code=await this.db.get('c:'+id+':*');args=text}
  if(code===undefined||code==='')return{out:[],missing:name};
  const vars=Object.fromEntries(await this.list('v:'+id+':'));
  const r=await this.run({code,args,vars,user_id:userId,user_name:userName});
  for(const k in r.vars)if(r.vars[k]!==vars[k]&&k.length<=100)await this.db.put('v:'+id+':'+k,r.vars[k]);
  for(const k in vars)if(!(k in r.vars))await this.db.delete('v:'+id+':'+k);
  await this.log(id,{source,user:userName,text:text.slice(0,100),error:r.error||''});
  return{out:r.out,error:r.error,skipped:r.skipped};
 }

 async setVar(id,name,raw){
  const key='v:'+id+':'+name,old=await this.db.get(key);
  if(raw===null)await this.db.delete(key);else await this.db.put(key,raw);
  const v=old&&JSON.parse(old);
  /* старый файл удаляем, только если на него больше никто не ссылается */
  if(v&&v.$==='f'&&!(await this.list('v:'+id+':')).some(([,x])=>x.includes(v.id)))
   await this.db.delete([...(await this.db.list({prefix:'f:'+id+':'+v.id})).keys()]);
  return{ok:true};
 }

 async upload(id,b){
  const name=String(b.var||'').trim();
  if(!/^[A-Za-z_][A-Za-z0-9_]{0,60}$/.test(name)||RESERVED.has(name))fail('Имя переменной: латиница, цифры и _, не с цифры (например photo)');
  const bytes=fromB64(String(b.data||''));
  if(bytes.length>MAX_FILE)fail('Файл больше 10 МБ');
  const fid=rid(),file=String(b.name||'file').slice(0,100),mime=String(b.mime||'application/octet-stream').slice(0,100),key='f:'+id+':'+fid;
  for(let i=0,n=0;i<bytes.length;i+=CHUNK,n++)await this.db.put(key+':'+n,bytes.slice(i,i+CHUNK));
  await this.db.put(key,{name:file,mime,size:bytes.length});
  await this.setVar(id,name,JSON.stringify({$:'f',id:fid,name:file,size:bytes.length,mime}));
  return{ok:true,var:name};
 }

 async file(id,fid){
  const key='f:'+id+':'+fid,meta=await this.db.get(key);
  if(!meta)fail('Файл удалён',404);
  const bytes=new Uint8Array(meta.size);
  for(let i=0,n=0;i<meta.size;i+=CHUNK,n++)bytes.set(await this.db.get(key+':'+n),i);
  return{...meta,bytes};
 }

 /* ---------- нейросеть ---------- */
 async ai(id,b){
  const key=String(b.key||'').trim(),ask=String(b.prompt||'').trim().slice(0,6000);
  if(!key)fail('Вставь API-ключ нейросети');
  if(!ask)fail('Напиши, что сделать');
  const commands=(await this.list('c:'+id+':')).map(([name,code])=>({name,code}));
  const files=(await this.list('v:'+id+':')).map(([n,raw])=>{const v=JSON.parse(raw);return v&&v.$==='f'?n+' (файл '+v.name+')':n});
  const user='Сейчас в боте команды:\n'+JSON.stringify(commands).slice(0,60000)+'\nПеременные: '+(files.join(', ')||'нет')+'\n\nЗадача: '+ask;
  const opts={key,base:b.base,model:b.model},messages=[{role:'user',content:user}];
  let text=await AI.chat(opts,AI.SYSTEM,messages),r=AI.parse(text);
  let bad=await this.syntax(r.commands);
  if(bad.length){
   messages.push({role:'assistant',content:text},{role:'user',content:'Синтаксические ошибки:\n'+bad.join('\n')+'\nИсправь и пришли тот же JSON целиком.'});
   r=AI.parse(await AI.chat(opts,AI.SYSTEM,messages));
   bad=await this.syntax(r.commands);
  }
  const done=await this.queue(id,()=>this.apply(id,r.commands,r.delete));
  return{reply:r.reply,...done,bad};
 }
 async syntax(commands){
  if(!commands.length)return[];
  const list=commands.slice(0,100).map(c=>[String(c.name),String(c.code||'')]);
  const code='n=0\nfor name,src in '+JSON.stringify(list)+':\n    try:\n        compile(src,name,"exec")\n    except SyntaxError as e:\n        if n<20:\n            print(name+": "+str(e))\n        n+=1';
  const res=await this.run({code,args:'',vars:{},user_id:'0',user_name:''});
  return res.out.map(m=>m.text);
 }
 /* меняет команды, запоминая прежние для отмены */
 async apply(id,commands,remove){
  const before=Object.fromEntries(await this.list('c:'+id+':')),bak={},saved=[],removed=[];
  for(const c of commands.slice(0,100)){
   const name=cmdName(c.name)||'*',code=String(c.code||'');
   if(!name||name.includes(':')||!code||code.length>20000)continue;
   if(!(name in bak))bak[name]=before[name]??null;
   await this.db.put('c:'+id+':'+name,code);saved.push(name);
  }
  for(const x of remove){
   const name=cmdName(x);
   if(!(name in before)||saved.includes(name))continue;
   bak[name]=before[name];await this.db.delete('c:'+id+':'+name);removed.push(name);
  }
  if(saved.length||removed.length)await this.db.put('bak:'+id,bak);
  return{saved,removed};
 }
 async undo(id){
  const bak=await this.db.get('bak:'+id);if(!bak)fail('Отменять нечего');
  for(const[name,code]of Object.entries(bak))if(code===null)await this.db.delete('c:'+id+':'+name);else await this.db.put('c:'+id+':'+name,code);
  await this.db.delete('bak:'+id);
  return{ok:true};
 }

 /* рассылка порциями: на бесплатном тарифе не больше 50 запросов за раз */
 async broadcast(id,bot,text,after){
  if(!bot.token)fail('Сначала подключи Telegram');
  if(!text.trim())fail('Напиши текст рассылки');
  const all=(await this.list('u:'+id+':')).filter(([uid,v])=>v.chat&&uid>after);
  let sent=0;
  for(const[,v]of all.slice(0,40))try{await this.tg(bot.token,'sendMessage',{chat_id:v.chat,text:text.slice(0,4000)});sent++}catch(e){}
  return{sent,next:all.length>40?all[39][0]:''};
 }

 /* ---------- Telegram ---------- */
 async tg(token,method,body){
  const form=body instanceof FormData;
  const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:form?{}:{'content-type':'application/json'},body:form?body:JSON.stringify(body||{})});
  const j=await r.json();
  if(!j.ok)fail('Telegram: '+j.description);
  return j.result;
 }
 async tgOff(bot){if(bot.token)await this.tg(bot.token,'deleteWebhook').catch(()=>{})}

 async keyboard(id,buttons){
  if(!buttons.length)return;
  const rows=[];
  for(const[label,command]of buttons){
   let data=command;
   if(new TextEncoder().encode(data).length>64){
    const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(command));
    data='~'+[...new Uint8Array(h)].slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join('');
    await this.db.put('cb:'+id+':'+data,command);
   }
   rows.push([{text:label||'•',callback_data:data||'-'}]);
  }
  return{inline_keyboard:rows};
 }

 async telegram(id,req){
  const bot=await this.db.get('bot:'+id);
  if(!bot||!bot.token||req.headers.get('x-telegram-bot-api-secret-token')!==bot.secret)return new Response('no',{status:403});
  const u=await req.json(),cb=u.callback_query,msg=cb?cb.message:u.message,from=(cb||u.message||{}).from;
  let text=cb?cb.data:msg&&msg.text;
  if(cb)await this.tg(bot.token,'answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});
  if(!text||!msg||!from)return new Response('ok');
  if(text[0]==='~')text=await this.db.get('cb:'+id+':'+text)||'';
  const chat_id=msg.chat.id;
  try{
   await this.queue(id,async()=>{
    const uid=String(from.id),seen=await this.db.get('u:'+id+':'+uid);
    await this.db.put('u:'+id+':'+uid,{name:from.first_name||'',username:from.username||'',chat:msg.chat.type==='private'?chat_id:seen?.chat||null,n:(seen?.n||0)+1,last:Date.now()});
    await this.migrate(id,bot);
    const r=await this.exec(id,text,uid,from.first_name||'','Telegram');
    for(const m of r.out){
     const markup=await this.keyboard(id,m.buttons);
     if(m.file){
      const f=await this.file(id,m.file),form=new FormData();
      form.set('chat_id',String(chat_id));form.set('document',new Blob([f.bytes],{type:f.mime}),f.name);
      if(m.text)form.set('caption',m.text);
      if(markup)form.set('reply_markup',JSON.stringify(markup));
      await this.tg(bot.token,'sendDocument',form);
     }else if(m.text.trim())await this.tg(bot.token,'sendMessage',{chat_id,text:m.text,reply_markup:markup});
    }
    if(r.error){await this.note(id,cmdName(text)+'\n'+r.error);await this.tg(bot.token,'sendMessage',{chat_id,text:'⚠️ Ошибка в команде'})}
   });
  }catch(e){await this.note(id,e.message)}
  return new Response('ok');
 }
 async log(id,entry){const l=await this.db.get('log:'+id)||[];l.push({at:Date.now(),...entry});await this.db.put('log:'+id,l.slice(-60))}

 async note(id,error){await this.log(id,{source:'Telegram',user:'',text:'',error:String(error).slice(0,1500)});const bot=await this.db.get('bot:'+id);if(bot){bot.error=String(error).slice(0,1500);await this.db.put('bot:'+id,bot)}}
}
