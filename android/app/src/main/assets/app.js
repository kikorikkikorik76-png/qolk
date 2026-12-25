'use strict';
const $=s=>document.querySelector(s);
const DEFAULT_SERVER='https://qolk.kikorikkikorik76.workers.dev';
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let view={name:'bots'},bot=null,busy=false,nav=0;

function el(tag,props,...kids){
 const e=Object.assign(document.createElement(tag),props||{});
 e.append(...kids.filter(k=>k!=null&&k!==false));return e;
}
const btn=(text,onclick,cls='')=>el('button',{className:'btn '+cls,textContent:text,onclick,type:'button'});
let toastTimer;
function toast(t){const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.style.display='none',4000)}

async function api(body){
 const c=store.get('conn');
 let r;
 try{r=await fetch(c.url+'/api',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+encodeURIComponent(c.pass)},body:JSON.stringify(body)})}
 catch(e){throw new Error('Нет связи с сервером. Проверь интернет и адрес в ⚙')}
 let j;try{j=await r.json()}catch(e){throw new Error('Сервер ответил непонятно ('+r.status+'). Проверь адрес в ⚙')}
 if(!r.ok)throw new Error(j.error||'Ошибка '+r.status);
 return j;
}
const guard=fn=>async(...a)=>{try{await fn(...a)}catch(e){toast(e.message)}};

/* окно с вопросом */
function ask(title,value='',ok='OK'){
 return new Promise(res=>{
  const input=el('input',{value,autocapitalize:'off',spellcheck:false});
  const d=el('dialog',{},el('form',{method:'dialog'},el('div',{textContent:title}),input,
   el('div',{className:'row'},btn('Отмена',()=>d.close(),'ghost grow'),el('button',{className:'btn grow',textContent:ok,value:'ok'}))));
  d.onclose=()=>{d.remove();res(d.returnValue==='ok'?input.value.trim():null)};
  document.body.append(d);d.showModal();input.focus();
 });
}

function frame(title,back){
 $('#title').textContent=title;$('#back').hidden=!back;$('#gear').hidden=view.name!=='bots';
 const m=$('#main');m.textContent='';return m;
}
async function go(v){
 if(view.name==='edit'&&view.dirty&&!confirm('Выйти без сохранения кода?'))return;
 view=v;const n=++nav;
 try{await screens[v.name](n)}catch(e){
  if(n!==nav)return;
  const m=frame('qolk bot',v.name!=='bots');$('#gear').hidden=false;
  m.append(el('div',{className:'scroll'},el('div',{className:'err',textContent:e.message}),btn('Повторить',()=>go(v))));
 }
}
window.goBack=()=>{
 const d=document.querySelector('dialog');
 if(d){d.close();return true}
 if(view.name==='edit'){go({name:'bot',tab:'cmds'});return true}
 if(view.name!=='bots'){go({name:'bots'});return true}
 return false;
};
$('#back').onclick=()=>window.goBack();
$('#gear').onclick=()=>go({name:'conn'});

const screens={
 conn(){
  const c=store.get('conn',{url:DEFAULT_SERVER,pass:''});
  const url=el('input',{value:c.url,placeholder:'https://qolk.имя.workers.dev'}),pass=el('input',{value:c.pass,type:'password',placeholder:'Пароль (секрет PASSWORD)'});
  frame('Сервер',!!store.get('conn')).append(el('div',{className:'scroll'},
   el('div',{className:'hint',textContent:'Адрес твоего сервера на Cloudflare и пароль, который ты задал там в секрете PASSWORD.'}),url,pass,
   btn('Подключиться',guard(async()=>{
    let u=url.value.trim().replace(/\/+$/,'');if(!/^https?:\/\//.test(u))u='https://'+u;
    const old=store.get('conn');store.set('conn',{url:u,pass:pass.value});
    try{await api({a:'bots'})}catch(e){store.set('conn',old||null);throw e}
    go({name:'bots'});
   }))));
 },
 async bots(n){
  if(!store.get('conn'))return go({name:'conn'});
  frame('qolk bot').append(el('div',{className:'scroll'},el('div',{className:'hint',textContent:'Загрузка…'})));
  const {bots}=await api({a:'bots'});if(n!==nav)return;
  frame('qolk bot').append(el('div',{className:'scroll'},
   ...bots.map(b=>el('div',{className:'card',onclick:()=>{bot={id:b.id};go({name:'bot',tab:'cmds'})}},el('b',{textContent:b.name}),el('span',{textContent:b.tg?'@'+b.tg:''}))),
   bots.length?null:el('div',{className:'hint',textContent:'Ботов пока нет.'}),
   btn('+ Новый бот',guard(async()=>{const name=await ask('Как назвать бота?');if(name===null)return;const {id}=await api({a:'create',name});bot={id};go({name:'bot',tab:'cmds'})}))));
 },
 async bot(n){
  const data=await api({a:'get',id:bot.id});if(n!==nav)return;
  Object.assign(bot,data);
  const m=frame(bot.name,true);
  m.append(el('nav',{},...[['cmds','Команды'],['chat','Чат'],['vars','Переменные'],['set','Настройки']].map(([t,l])=>el('button',{textContent:l,className:view.tab===t?'on':'',onclick:()=>go({name:'bot',tab:t})}))));
  tabs[view.tab](m);
 },
 edit(){
  const c=view.cmd;
  const name=el('input',{value:c.name,placeholder:'имя команды',autocapitalize:'off',spellcheck:false});
  const code=el('textarea',{value:c.code,spellcheck:false,autocapitalize:'off',autocomplete:'off',placeholder:'print("Привет")'});
  code.setAttribute('autocorrect','off');
  const dirty=()=>view.dirty=true;name.oninput=dirty;
  const insert=(t,back=0)=>{code.setRangeText(t,code.selectionStart,code.selectionEnd,'end');code.selectionStart=code.selectionEnd=code.selectionEnd-back;code.focus();dirty()};
  code.oninput=e=>{
   dirty();
   if(e.inputType==='insertLineBreak'||e.inputType==='insertParagraph'){
    const before=code.value.slice(0,code.selectionStart-1),line=before.slice(before.lastIndexOf('\n')+1);
    const pad=line.match(/^ */)[0]+(/:\s*$/.test(line)?'    ':'');
    if(pad)insert(pad);
   }
  };
  const keys=[['⇥','    '],['print()','print("")',2],['input()','input()'],['кнопка',', button=""',1],[':',':'],['()','()',1],['""','""',1],['=','='],['[]','[]',1],['_','_']];
  const save=guard(async()=>{const r=await api({a:'save',id:bot.id,name:name.value,old:c.old,code:code.value});c.old=r.name;name.value=r.name;view.dirty=false;toast('Сохранено')});
  frame('Код команды',true).append(el('div',{className:'editor'},
   el('div',{className:'row'},el('b',{textContent:'/'}),el('div',{className:'grow'},name)),code,
   el('div',{className:'keys'},...keys.map(([l,t,b])=>el('button',{textContent:l,onpointerdown:e=>e.preventDefault(),onclick:()=>insert(t,b)}))),
   el('div',{className:'row'},btn('Сохранить',save,'grow'),
    c.old?btn('Удалить',guard(async()=>{if(!confirm('Удалить команду /'+c.old+'?'))return;await api({a:'delcmd',id:bot.id,name:c.old});view.dirty=false;go({name:'bot',tab:'cmds'})}),'bad'):null)));
 }
};

const tabs={
 cmds(m){
  m.append(el('div',{className:'scroll'},
   ...bot.commands.map(c=>el('div',{className:'card',onclick:()=>go({name:'edit',cmd:{name:c.name,old:c.name,code:c.code}})},el('b',{textContent:'/'+c.name}),el('span',{textContent:c.code.split('\n').length+' стр.'}))),
   btn('+ Новая команда',()=>go({name:'edit',cmd:{name:'',old:'',code:''}})),
   el('div',{className:'hint',textContent:'print("текст") — бот пишет\ninput() — что написали после команды\nprint("текст", button="имя команды") — кнопка\nprint(photo, "подпись") — отправить файл из переменной\nuser_id, user_name — кто пишет\nПеременные общие для всех команд.'})));
 },
 vars(m){
  m.append(el('div',{className:'scroll'},
   ...bot.vars.map(v=>el('div',{className:'card'},el('b',{textContent:v.name}),el('span',{textContent:v.file?'📎 '+v.file:v.value.slice(0,24)}),
    btn('✕',guard(async()=>{if(!confirm('Удалить переменную '+v.name+'?'))return;await api({a:'delvar',id:bot.id,name:v.name});go(view)}),'bad'))),
   bot.vars.length?null:el('div',{className:'hint',textContent:'Пусто. Переменные появятся после команд или когда пришлёшь файл в чат.'})));
 },
 set(m){
  const token=el('input',{placeholder:'Токен из @BotFather',autocapitalize:'off',spellcheck:false});
  m.append(el('div',{className:'scroll'},
   el('div',{className:'hint',textContent:bot.tg?'Подключён к Telegram: @'+bot.tg:'Чтобы бот работал в Telegram, вставь токен. Без него он отвечает только в этом приложении.'}),
   token,btn(bot.tg?'Заменить токен':'Подключить Telegram',guard(async()=>{if(!token.value.trim())return toast('Вставь токен');await api({a:'tg',id:bot.id,token:token.value});toast('Подключено');go(view)})),
   bot.tg?btn('Отключить Telegram',guard(async()=>{await api({a:'tg',id:bot.id,token:''});go(view)}),'ghost'):null,
   bot.error?el('div',{className:'err',textContent:'Последняя ошибка в Telegram:\n'+bot.error}):null,
   btn('Удалить бота',guard(async()=>{if(!confirm('Удалить бота «'+bot.name+'» со всеми командами и файлами?'))return;await api({a:'delete',id:bot.id});store.set('chat:'+bot.id,[]);go({name:'bots'})}),'bad')));
 },
 chat(m){
  const id=bot.id,key='chat:'+id,list=el('div',{className:'scroll'});
  const draw=msg=>{
   list.querySelector(':scope>.hint')?.remove();
   if(msg.me){list.append(el('div',{className:'msg me',textContent:msg.text}));return}
   if(msg.error){list.append(el('div',{className:'msg err',textContent:msg.error}));return}
   const box=el('div',{className:'msg'});
   if(msg.file)box.append(fileView(id,msg));
   if(msg.text)box.append(document.createTextNode(msg.text));
   list.append(box);
   if(msg.buttons&&msg.buttons.length)list.append(el('div',{className:'inline'},...msg.buttons.map(([l,c])=>el('button',{textContent:l,onclick:()=>send(c,l)}))));
  };
  const add=(...msgs)=>{
   const h=store.get(key,[]).concat(msgs).slice(-100);store.set(key,h);
   if(list.isConnected){msgs.forEach(draw);list.scrollTop=list.scrollHeight}
  };
  const send=guard(async(text,shown)=>{
   text=text.trim();if(!text)return;
   if(busy)return toast('Подожди, предыдущая команда ещё выполняется');
   busy=true;add({me:true,text:shown||text});
   try{
    const r=await api({a:'run',id,text});
    if(r.missing!==undefined)return add({error:'Нет команды /'+r.missing});
    add(...r.out,...(r.error?[{error:r.error}]:[]));
    if(r.skipped&&r.skipped.length)toast('Не сохранились переменные: '+r.skipped.join(', '));
   }catch(e){add({error:e.message})}finally{busy=false}
  });
  const input=el('input',{placeholder:'/start'});
  const submit=()=>{if(busy)return toast('Подожди');send(input.value);input.value=''};
  input.onkeydown=e=>{if(e.key==='Enter')submit()};
  const picker=el('input',{type:'file',hidden:true});
  picker.onchange=guard(async()=>{
   const f=picker.files[0];picker.value='';if(!f)return;
   if(f.size>10*1024*1024)return toast('Файл больше 10 МБ');
   const name=await ask('Имя переменной для «'+f.name+'» (латиницей)','','Отправить');
   if(!name)return;
   const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(',')[1]||'');r.onerror=rej;r.readAsDataURL(f)});
   toast('Отправляю…');
   await api({a:'upload',id,var:name,name:f.name,mime:f.type,data});
   add({me:true,text:'📎 '+f.name+' → '+name});toast('Готово: переменная '+name);
  });
  m.append(list,el('div',{className:'bar'},btn('📎',()=>picker.click(),'ghost'),input,btn('➤',submit),picker));
  const h=store.get(key,[]);h.forEach(draw);
  if(!h.length)list.append(el('div',{className:'hint',textContent:'Напиши команду, например /start'}));
  list.scrollTop=list.scrollHeight;
 }
};

function fileView(id,msg){
 const box=el('div',{}),load=()=>api({a:'file',id,file:msg.file});
 const save=guard(async()=>{
  const f=await load();
  if(window.Android){Android.save(f.name,f.mime,f.data)}
  else el('a',{href:'data:'+f.mime+';base64,'+f.data,download:f.name}).click();
 });
 box.append(el('button',{className:'file',textContent:'📎 '+msg.name+' — скачать',onclick:save}));
 if(/^image\//.test(msg.mime))load().then(f=>box.prepend(el('img',{src:'data:'+f.mime+';base64,'+f.data}))).catch(()=>{});
 return box;
}
go({name:'bots'});
