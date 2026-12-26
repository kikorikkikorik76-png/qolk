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
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),3500)}

async function api(body){
 const c=store.get('conn');
 let r;
 try{r=await fetch(c.url+'/api',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+encodeURIComponent(c.pass)},body:JSON.stringify(body)})}
 catch(e){throw new Error('Нет связи с сервером. Проверь интернет и адрес в ⚙')}
 let j;try{j=await r.json()}catch(e){throw new Error('Сервер ответил непонятно ('+r.status+'). Проверь адрес в ⚙')}
 if(!r.ok)throw new Error(j.error||'Ошибка '+r.status);
 return j;
}
function shut(d){if(!d.open||d.classList.contains('closing'))return;d.classList.add('closing');setTimeout(()=>d.close(),170)}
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

const COLORS=['#e17076','#7bc862','#65aadd','#a695e7','#ee7aae','#6ec9cb','#faa774'];
const letter=t=>([...String(t).trim()][0]||'?').toUpperCase();
const color=t=>COLORS[[...String(t)].reduce((a,c)=>a+c.codePointAt(0),0)%COLORS.length];
const avatar=name=>{const a=el('div',{className:'ava',textContent:letter(name)});a.style.background=color(name);return a};
/* значки, нарисованные линиями */
const ICONS={
 back:'M20 12H5M11 5l-7 7 7 7',
 more:'M12 5h.01M12 12h.01M12 19h.01',
 send:'M4 4l17 8-17 8 3-8zM7 12h8',
 clip:'M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.3 3.3 0 014.7 4.7l-8.5 8.5a1.7 1.7 0 01-2.4-2.4L14.5 7',
 pen:'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
 menu:'M4 6h16M4 12h16M4 18h16',
 chats:'M4 5h16v11H10l-5 4v-4H4z',
 ai:'M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM18 15l1 3 3 1-3 1-1 3',
 help:'M12 21a9 9 0 100-18 9 9 0 000 18zM9.500 9.500a2.500 2.500 0 114 2c-1 .8-1.500 1.200-1.500 2.500M12 17h.01',
 code:'M8 7l-5 5 5 5M16 7l5 5-5 5',
 tpl:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
 vars:'M5 4h14v16H5zM9 9h6M9 13h6',
 users:'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3 3 0 010 6M18 14c2 .7 3 2.700 3 6',
 logs:'M5 6h14M5 12h14M5 18h9',
 tg:'M4 12l16-7-3 15-5-4-3 3v-5z',
 search:'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L21 21',
 checks:'M2 13l4 4L16 7M11 16l1 1L22 7',
 smile:'M20 13a8 8 0 11-9-9c0 5 4 9 9 9zM20 13L11 4M8.5 14c1 1.5 4 1.5 5 0M8 10h.01',
 set:'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'
};
function icon(name){
 const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');
 s.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',ICONS[name]);s.append(p);return s;
}
const ib=(name,onclick,label,cls='')=>el('button',{type:'button',className:cls,onclick,ariaLabel:label},icon(name));

/* разделы бота: как строки в профиле Telegram */
const SECTIONS=[['cmds','Команды','code','#5b9ee1'],['ai','ИИ','ai','#a06ee1'],['tpl','Шаблоны','tpl','#e5a03c'],['vars','Переменные','vars','#4fae5b'],['users','Люди','users','#3fb0b8'],['logs','Логи','logs','#8a96a3'],['tg','Telegram','tg','#3a9be0'],['set','Настройки','set','#d9685f']];
const openTab=tab=>go({name:'bot',tab});
const row=(ic,bg,title,sub,onclick)=>{const i=el('i',{},icon(ic));i.style.background=bg;return el('button',{type:'button',className:'setrow',onclick},i,el('span',{textContent:title}),el('em',{textContent:sub||''}))};

function sheet(...items){
 const d=el('dialog',{className:'sheet'},...items.map(([text,run],i)=>{const b=el('button',{textContent:text,onclick:()=>{shut(d);run()}});b.style.animationDelay=Math.min(i,10)*25+'ms';return b}));
 d.onclose=()=>d.remove();d.onclick=e=>{if(e.target===d)shut(d)};d.oncancel=e=>{e.preventDefault();shut(d)};document.body.append(d);d.showModal();
}
/* переходы как в Telegram: новый экран выезжает справа, старый уезжает */
let motion='',shown='';
const depth=v=>v.name==='edit'?3:v.name!=='bot'?0:v.tab==='chat'?1:v.tab==='info'?2:3;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function snapshot(){
 document.querySelectorAll('.ghost').forEach(g=>g.remove());
 const g=el('div',{className:'ghost'+(document.body.classList.contains('tg')?' tg':'')}),h=$('header'),m=$('#main');
 const hc=h.cloneNode(true),mc=m.cloneNode(true);
 for(const x of[hc,mc])for(const e of[x,...x.querySelectorAll('[id]')])if(e.id!=='sub')e.removeAttribute('id');
 g.append(hc,mc);g.inert=true;document.body.append(g);
 const from=m.querySelectorAll('.scroll');mc.querySelectorAll('.scroll').forEach((e,i)=>e.scrollTop=from[i].scrollTop);
 return g;
}
function animate(g,kind){
 const page=[$('header'),$('#main')],o={duration:340,easing:'cubic-bezier(.22,.8,.24,1)'};
 const done=()=>{g.remove();page.forEach(e=>e.classList.remove('over','under'))};
 if(kind==='fade'){
  g.animate([{opacity:1},{opacity:0}],{duration:180,fill:'forwards'});
  page.forEach(e=>e.animate([{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'none'}],{duration:240,easing:o.easing}));
  setTimeout(done,260);return;
 }
 const fwd=kind==='forward';
 g.style.zIndex=fwd?1:3;page.forEach(e=>e.classList.add(fwd?'over':'under'));
 g.animate([{transform:'none',filter:'brightness(1)'},{transform:fwd?'translateX(-28%)':'translateX(100%)',filter:fwd?'brightness(.6)':'brightness(1)'}],{...o,fill:'forwards'});
 page.forEach(e=>e.animate([{transform:fwd?'translateX(100%)':'translateX(-28%)'},{transform:'none'}],o));
 setTimeout(done,o.duration+20);
}
function frame(title,back){
 const kind=motion;motion='';
 if(kind&&!calm()&&$('#main').children.length){const g=snapshot();queueMicrotask(()=>animate(g,kind))}
 const chat=view.name==='bot'&&view.tab==='chat'&&!!bot.name,h=$('header');
 document.body.classList.toggle('tg',chat);
 h.textContent='';
 if(chat)h.append(
  Object.assign(ib('back',()=>goBack(),'Назад','round'),{id:'back'}),
  el('div',{className:'pill',onclick:()=>openTab('info')},avatar(bot.name),el('div',{className:'head'},el('h1',{textContent:bot.name}),el('div',{id:'sub',textContent:'бот'}))),
  ib('more',()=>sheet(['Профиль бота',()=>openTab('info')],['Редактор команд',()=>openTab('cmds')],['Сделать через ИИ',()=>openTab('ai')],['Очистить историю',()=>{store.set('chat:'+bot.id,[]);go(view)}]),'Ещё','round'));
 else{
  if(back)h.append(Object.assign(ib('back',()=>goBack(),'Назад'),{id:'back'}));
  h.append(el('div',{className:'head'},el('h1',{id:'title',textContent:title})));
 }
 const m=$('#main');m.textContent='';return m;
}
async function go(v){
 if(view.name==='edit'&&view.dirty&&!confirm('Выйти без сохранения кода?'))return;
 const key=v.name+':'+(v.tab||'');
 if(key!==shown){const a=depth(view),b=depth(v);motion=b>a?'forward':b<a?'back':'fade';shown=key}else motion='';
 view=v;const n=++nav;
 try{await screens[v.name](n)}catch(e){
  if(n!==nav)return;
  const m=frame('qolk bot',v.name!=='bots');
  m.append(el('div',{className:'scroll'},el('div',{className:'err',textContent:e.message}),btn('Повторить',()=>go(v)),/пароль/i.test(e.message)?btn('Ввести пароль',()=>go({name:'conn'}),'ghost'):null));
 }
}
window.goBack=()=>{
 const d=document.querySelector('dialog');
 if(d){shut(d);return true}
 if(view.name==='edit'){go({name:'bot',tab:'cmds'});return true}
 if(view.name==='bot'&&view.tab!=='chat'){openTab(view.tab==='info'?'chat':'info');return true}
 if(view.name!=='bots'){go({name:'bots'});return true}
 return false;
};
const goBack=()=>window.goBack();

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
    
/* волна от пальца */
document.addEventListener('pointerdown',e=>{
 const t=e.target.closest('button,.chatrow,.card,.pill');
 if(!t||t.disabled||calm())return;
 const r=t.getBoundingClientRect(),size=2.2*Math.max(r.width,r.height);
 if(getComputedStyle(t).position==='static')t.style.position='relative';
 t.style.overflow='hidden';
 const w=el('span',{className:'wave'});
 w.style.cssText=`width:${size}px;height:${size}px;left:${e.clientX-r.left-size/2}px;top:${e.clientY-r.top-size/2}px`;
 t.append(w);setTimeout(()=>w.remove(),550);
},{passive:true});
go({name:'bots'});   }))));
 },
 async bots(n){
  if(!store.get('conn'))return go({name:'conn'});
  frame('qolk bot').append(el('div',{className:'scroll'},el('div',{className:'hint',textContent:'Загрузка…'})),mainNav());
  const {bots}=await api({a:'bots'});if(n!==nav)return;
  const create=guard(async()=>{const name=await ask('Как назвать бота?');if(name===null)return;const {id}=await api({a:'create',name});bot={id};go({name:'bot',tab:'chat'})});
  const last=b=>(store.get('chat:'+b.id,[]).slice(-1)[0])||null;
  bots.sort((a,b)=>(last(b)?.at||0)-(last(a)?.at||0));
  const m=frame('qolk bot'),h=$('header');
  const list=el('div',{className:'scroll chats'});
  let folder='all',query='',rise=true;
  const folders=[['all','Все чаты',()=>true],['tg','Telegram',b=>b.tg],['app','Без Telegram',b=>!b.tg]];
  const tabsBar=el('div',{className:'folders'});
  const chatRow=b=>{
   const x=last(b),preview=el('span');
   if(!x)preview.textContent=b.tg?'@'+b.tg:'Напиши /start';
   else{
    if(x.me)preview.append('Вы: ');
    preview.append(el('q',{textContent:x.error?'Ошибка в команде':x.file&&!x.text?'📎 '+x.name:x.text||'…'}));
   }
   const meta=el('small',{},x&&x.me?icon('checks'):null,x&&x.at?shortDate(x.at):'');
   return el('div',{className:'chatrow',onclick:()=>{bot={id:b.id};go({name:'bot',tab:'chat'})}},avatar(b.name),
    el('div',{},el('b',{textContent:b.name}),meta,preview,
     b.tg?el('button',{type:'button',className:'open',textContent:'Открыть',onclick:e=>{e.stopPropagation();bot={id:b.id};openTab('info')}}):null));
  };
  const draw=()=>{
   tabsBar.textContent='';
   tabsBar.append(...folders.map(([k,title,f])=>el('button',{type:'button',className:folder===k?'on':'',onclick:()=>{folder=k;rise=true;draw()}},title,folder===k?el('i',{textContent:String(bots.filter(f).length)}):null)));
   const shown=bots.filter(folders.find(f=>f[0]===folder)[2]).filter(b=>(b.name+' '+b.tg).toLowerCase().includes(query));
   list.textContent='';list.append(...shown.map((b,i)=>{const r=chatRow(b);if(rise){r.classList.add('rise');r.style.animationDelay=Math.min(i,12)*30+'ms'}return r}));
   rise=false;
   if(!shown.length)list.append(el('div',{className:'hint',textContent:bots.length?'Ничего не найдено.':'Ботов пока нет. Нажми на карандаш внизу.'}));
  };
  const search=el('input',{className:'find',placeholder:'Поиск',hidden:true,oninput:()=>{query=search.value.trim().toLowerCase();draw()}});
  h.textContent='';
  h.append(el('div',{className:'me-ava'},el('div',{textContent:'q'})),el('div',{className:'head'},el('h1',{className:'brand',textContent:'qolk bot'})),search,
   ib('search',()=>{search.hidden=!search.hidden;h.querySelector('.head').hidden=!search.hidden;if(search.hidden){search.value='';query='';draw()}else search.focus()},'Поиск'),
   ib('more',()=>sheet(['Новый бот',create],['Настройки',()=>go({name:'settings'})],['Справка',()=>go({name:'help'})]),'Ещё'));
  draw();
  m.append(tabsBar,list,ib('pen',create,'Новый бот','fab'),mainNav());
 },
 async ai(n){
  const {bots}=await api({a:'bots'});if(n!==nav)return;
  const m=frame('ИИ');aiPanel(m,bots);m.append(mainNav());
 },
 settings(){
  const m=frame('Настройки');
  m.append(el('div',{className:'scroll'},el('div',{className:'group'},
   row('ai','#a06ee1','Ключ и модель нейросети','',()=>{store.set('ai',{...store.get('ai',{}),ready:false});go({name:'ai'})}),
   row('logs','#d9685f','Очистить историю чатов','',()=>{if(!confirm('Очистить историю всех чатов на телефоне?'))return;for(const k of Object.keys(localStorage))if(k.startsWith('chat:'))localStorage.removeItem(k);toast('Очищено')}))),mainNav());
 },
 help(){const m=frame('Справка');m.append(el('div',{className:'scroll'},el('div',{className:'card hint',textContent:HELP})),mainNav())},
 async bot(n){
  const data=await api({a:'get',id:bot.id});if(n!==nav)return;
  Object.assign(bot,data);
  const section=SECTIONS.find(x=>x[0]===view.tab);
  const m=frame(section?section[1]:'',true);
  await tabs[view.tab](m,n);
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
 info(m){
  const count={cmds:bot.commands.length,vars:bot.vars.length,tg:bot.tg?'@'+bot.tg:'не подключён'};
  m.append(el('div',{className:'scroll profile'},
   el('div',{className:'who'},avatar(bot.name),el('h2',{textContent:bot.name}),el('div',{className:'hint',textContent:bot.tg?'@'+bot.tg:'бот'})),
   el('div',{className:'group'},...SECTIONS.map(([t,title,ic,bg])=>row(ic,bg,title,count[t]===undefined?'':String(count[t]),()=>openTab(t))))));
 },
 ai(m){aiPanel(m,[{id:bot.id,name:bot.name,tg:bot.tg}])},
 tpl(m){
  m.append(el('div',{className:'scroll'},el('div',{className:'hint',textContent:'Добавляет готовые команды в этого бота. Команды с теми же именами заменятся (можно отменить).'}),
   ...TEMPLATES.map(t=>el('div',{className:'card'},el('b',{textContent:t.title}),btn('Добавить',guard(async()=>{
    if(!confirm('Добавить «'+t.title+'»? Команды: '+t.commands.map(c=>'/'+c.name).join(', ')))return;
    await api({a:'import',id:bot.id,commands:t.commands});toast('Добавлено');go({name:'bot',tab:'cmds'})})))),
   btn('↩ Отменить последнее изменение',guard(async()=>{await api({a:'undo',id:bot.id});toast('Отменено')}),'ghost')));
 },
 async users(m,n){
  const{users}=await api({a:'users',id:bot.id});if(n!==nav)return;
  const text=el('textarea',{rows:3,placeholder:'Текст рассылки всем'});
  m.append(el('div',{className:'scroll'},text,btn('Разослать',guard(async()=>{
    if(!text.value.trim()||!confirm('Отправить всем?'))return;
    let after='',sent=0;do{const r=await api({a:'cast',id:bot.id,text:text.value,after});sent+=r.sent;after=r.next}while(after);
    toast('Отправлено: '+sent)})),
   el('div',{className:'hint',textContent:'Всего людей: '+users.length}),
   ...users.map(u=>el('div',{className:'card'},el('b',{textContent:u.name+(u.username?' @'+u.username:'')}),el('span',{textContent:u.n+' команд · '+when(u.last)})))));
 },
 async logs(m,n){
  const{logs}=await api({a:'logs',id:bot.id});if(n!==nav)return;
  m.append(el('div',{className:'scroll'},
   el('div',{className:'row'},btn('Обновить',()=>go(view),'ghost grow'),btn('Очистить',guard(async()=>{await api({a:'clearlogs',id:bot.id});go(view)}),'bad grow')),
   ...logs.map(l=>el('div',{className:'card col'},el('span',{textContent:when(l.at)+' · '+l.source+' '+l.user}),el('div',{textContent:l.text}),l.error?el('div',{className:'err',textContent:l.error}):null)),
   logs.length?null:el('div',{className:'hint',textContent:'Пока пусто.'})));
 },
 tg(m){
  const token=el('input',{placeholder:'Токен из @BotFather',type:'password'}),info=el('div',{className:'hint'});
  const show=r=>info.textContent=(r.ok?'✅ Подключение в порядке':'❌ Telegram не шлёт сообщения сюда. Нажми «Починить».')+'\nВ очереди: '+r.pending+(r.error?'\nОшибка: '+r.error:'');
  m.append(el('div',{className:'scroll'},
   el('div',{className:'hint',textContent:bot.tg?'Подключён: @'+bot.tg:'Вставь токен, чтобы бот заработал в Telegram.'}),
   token,btn(bot.tg?'Заменить токен':'Подключить',guard(async()=>{if(!token.value.trim())return toast('Вставь токен');await api({a:'tg',id:bot.id,token:token.value});toast('Подключено');go(view)})),
   bot.tg?btn('Проверить подключение',guard(async()=>show(await api({a:'tgstatus',id:bot.id}))),'ghost'):null,
   bot.tg?btn('Починить',guard(async()=>show(await api({a:'tgfix',id:bot.id}))),'ghost'):null,info,
   bot.tg?btn('Показать команды в меню Telegram',guard(async()=>{const r=await api({a:'tgmenu',id:bot.id});toast('В меню команд: '+r.count)}),'ghost'):null,
   bot.tg?btn('Отключить Telegram',guard(async()=>{await api({a:'tg',id:bot.id,token:''});go(view)}),'bad'):null));
 },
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
  const name=el('input',{value:bot.name}),picker=el('input',{type:'file',hidden:true});
  picker.onchange=guard(async()=>{
   const f=picker.files[0];picker.value='';if(!f)return;
   let j;try{j=JSON.parse(await f.text())}catch(e){return toast('Это не файл бота')}
   await api({a:'import',id:bot.id,commands:j.commands});toast('Загружено');go({name:'bot',tab:'cmds'});
  });
  m.append(el('div',{className:'scroll'},name,
   btn('Переименовать',guard(async()=>{await api({a:'rename',id:bot.id,name:name.value});go(view)})),
   btn('Сохранить команды в файл',()=>{
    const text=JSON.stringify({name:bot.name,commands:bot.commands},null,1),file='qolk-bot.json';
    const data=btoa(String.fromCharCode(...new TextEncoder().encode(text)));
    if(window.Android)Android.save(file,'application/json',data);else el('a',{href:'data:application/json;base64,'+data,download:file}).click();
   },'ghost'),
   btn('Загрузить команды из файла',()=>picker.click(),'ghost'),picker,
   btn('Удалить бота',guard(async()=>{if(!confirm('Удалить бота «'+bot.name+'» со всеми командами и файлами?'))return;await api({a:'delete',id:bot.id});store.set('chat:'+bot.id,[]);go({name:'bots'})}),'bad')));
 },
 chat(m){
  const id=bot.id,key='chat:'+id,list=el('div',{className:'scroll chat'});
  let day='';
  const draw=(msg,fresh)=>{
   list.querySelector(':scope>.hint')?.remove();
   const d=msg.at?new Date(msg.at).toLocaleDateString('ru-RU',{day:'numeric',month:'long'}):'';
   if(d&&d!==day){day=d;list.append(el('div',{className:'date',textContent:d}))}
   const stamp=()=>msg.at?el('time',{textContent:new Date(msg.at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}):null;
   const pop=e=>{if(fresh===true)e.classList.add('new');return e};
   if(msg.me){const t=stamp();if(t)t.append(icon('checks'));list.append(pop(el('div',{className:'msg me'},document.createTextNode(msg.text),t)));return}
   if(msg.error){list.append(pop(el('div',{className:'msg err',textContent:msg.error})));return}
   const box=el('div',{className:'msg'});
   if(msg.file)box.append(fileView(id,msg));
   if(msg.text)box.append(document.createTextNode(msg.text));
   const t=stamp();if(t)box.append(t);
   if(msg.buttons&&msg.buttons.length)list.append(pop(el('div',{className:'keyed'},box,el('div',{className:'inline'},...msg.buttons.map(([l,c])=>el('button',{textContent:l,onclick:()=>send(c,l)}))))));
   else list.append(pop(box));
  };
  const add=(...msgs)=>{
   msgs.forEach(x=>x.at=Date.now());
   const h=store.get(key,[]).concat(msgs).slice(-100);store.set(key,h);
   if(list.isConnected){msgs.forEach(x=>draw(x,true));list.scrollTo({top:list.scrollHeight,behavior:'smooth'})}
  };
  const send=guard(async(text,shown)=>{
   text=text.trim();if(!text)return;
   if(busy)return toast('Подожди, предыдущая команда ещё выполняется');
   busy=true;add({me:true,text:shown||text});
   const typing=el('div',{className:'msg typing new'},el('i'),el('i'),el('i')),sub=$('#sub');
   const wait=setTimeout(()=>{if(list.isConnected){list.append(typing);list.scrollTo({top:list.scrollHeight,behavior:'smooth'});if(sub)sub.textContent='печатает…'}},150);
   const stop=()=>{clearTimeout(wait);typing.remove();if(sub)sub.textContent='бот'};
   try{
    const r=await api({a:'run',id,text});stop();
    if(r.missing!==undefined)return add({error:'Нет команды /'+r.missing});
    add(...r.out,...(r.error?[{error:r.error}]:[]));
    if(r.skipped&&r.skipped.length)toast('Не сохранились переменные: '+r.skipped.join(', '));
   }catch(e){stop();add({error:e.message})}finally{busy=false}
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
  const menu=()=>sheet(...bot.commands.map(c=>['/'+c.name,()=>send('/'+c.name)]),['Редактор команд',()=>openTab('cmds')],['Сделать через ИИ',()=>openTab('ai')]);
  input.placeholder='Сообщение';
  m.append(list,el('div',{className:'bar'},
   el('div',{className:'field'},ib('smile',menu,'Команды'),input,ib('clip',()=>picker.click(),'Файл')),
   ib('send',submit,'Отправить','send'),picker));
  const h=store.get(key,[]);h.forEach(x=>draw(x));
  if(!h.length)list.append(el('div',{className:'hint',textContent:'Напиши команду, например /start'}));
  list.scrollTop=list.scrollHeight;
 }
};

const shortDate=t=>{const d=new Date(t);return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('ru-RU',{day:'2-digit',month:'short'})};
const when=t=>new Date(t).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const mainNav=()=>el('nav',{className:'bottom'},...[['bots','Чаты','chats'],['ai','ИИ','ai'],['settings','Настройки','set'],['help','Справка','help']].map(([v,l,ic])=>el('button',{className:view.name===v?'on':'',onclick:()=>go({name:v})},icon(ic),l)));
const HELP='print("текст") — бот пишет\ninput() — текст после команды\nprint("текст", button="команда") — кнопка\nbutton=("Подпись","команда 10") — своя подпись\nprint(photo, "подпись") — отправить файл\nuser_id, user_name — кто пишет\nПеременные общие для всех команд.\n\nФайл: Чат → 📎 → имя латиницей.\nИИ: во вкладке «ИИ» вставь ключ, выбери модель, нажми «Продолжить» и напиши, что сделать.';

/* ИИ: сначала ключ и модель, потом задание */
function aiPanel(m,bots){
 const box=el('div',{className:'scroll'});m.append(box);
 const saved=()=>store.get('ai',{});
 const setup=()=>{
  const c=saved(),key=el('input',{type:'password',value:c.key||'',placeholder:'Вставь API-ключ'}),model=el('select',{disabled:true},el('option',{value:'',textContent:'Модель'})),info=el('div',{className:'hint',textContent:'Подойдёт ключ Claude, OpenAI, Gemini, OpenRouter или Groq.'});
  const next=btn('Продолжить',()=>{store.set('ai',{key:key.value.trim(),model:model.value,base:c.base||'',ready:true});work()});
  next.disabled=true;
  let timer,seq=0;
  const load=async()=>{
   const k=key.value.trim(),my=++seq;next.disabled=true;model.disabled=true;
   if(k.length<10)return;
   info.className='hint';info.textContent='Загружаю модели…';
   try{
    const{models}=await api({a:'models',key:k,base:c.base});if(my!==seq)return;
    model.textContent='';model.append(el('option',{value:'',textContent:'По умолчанию'}),...models.map(x=>el('option',{value:x,textContent:x})));
    if(k===c.key&&models.includes(c.model))model.value=c.model;
    model.disabled=false;next.disabled=false;info.textContent='Выбери модель и нажми «Продолжить».';
   }catch(e){if(my!==seq)return;info.className='err';info.textContent=e.message}
  };
  key.oninput=()=>{clearTimeout(timer);next.disabled=true;timer=setTimeout(load,500)};
  box.textContent='';box.append(el('div',{className:'who'},el('h2',{textContent:'Нейросеть'})),key,model,next,info);
  if(c.key)load();
 };
 const work=()=>{
  box.textContent='';
  const c=saved(),change=btn('Модель: '+(c.model||'по умолчанию')+' · изменить',setup,'ghost small');
  if(!bots.length){box.append(change,el('div',{className:'hint',textContent:'Сначала создай бота.'}));return}
  const pick=el('select',{},...bots.map(b=>el('option',{value:b.id,textContent:b.name+(b.tg?' @'+b.tg:'')})));
  const text=el('textarea',{rows:4,placeholder:'Например: сделай казино с монетами и кнопками'}),out=el('div',{className:'col'});
  const mentioned=()=>{const at=text.value.match(/@(\w+)/);return at&&{name:at[1],bot:bots.find(x=>(x.tg||'').toLowerCase()===at[1].toLowerCase())}};
  text.oninput=()=>{const at=mentioned();if(at&&at.bot)pick.value=at.bot.id};
  const run=btn('Сделать',guard(async()=>{
   const at=mentioned();
   if(at&&!at.bot)return toast('Бот @'+at.name+' здесь не найден. Подключи его в профиле бота → Telegram.');
   const id=pick.value;run.disabled=true;out.textContent='';out.append(el('div',{className:'hint',textContent:'Нейросеть пишет код, это может занять пару минут…'}));
   try{
    const r=await api({a:'ai',id,prompt:text.value,key:c.key,model:c.model,base:c.base});
    out.textContent='';out.append(el('div',{className:'card col'},el('div',{textContent:r.reply}),
     el('div',{className:'hint',textContent:(r.saved.length?'Записаны: '+r.saved.map(x=>'/'+x).join(', '):'Команды не менялись')+(r.removed.length?'\nУдалены: '+r.removed.join(', '):'')}),
     r.bad.length?el('div',{className:'err',textContent:'Есть ошибки в коде:\n'+r.bad.join('\n')}):null),
     btn('Открыть чат с ботом',()=>{bot={id};openTab('chat')}),
     btn('↩ Отменить',guard(async()=>{await api({a:'undo',id});toast('Отменено')}),'ghost'));
   }catch(e){out.textContent='';out.append(el('div',{className:'err',textContent:e.message}))}finally{run.disabled=false}
  }));
  box.append(change,bots.length>1?pick:'',text,run,
   el('div',{className:'row'},...['Казино с монетами','Викторина','Магазин'].map(x=>btn(x,()=>text.value='Сделай: '+x.toLowerCase(),'ghost grow small'))),out);
 };
 saved().ready&&saved().key?work():setup();
}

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
