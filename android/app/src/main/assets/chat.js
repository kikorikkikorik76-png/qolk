'use strict';
/* чат с ботом и его профиль — как в Telegram */
let findHook=null;
const uid=()=>Math.random().toString(36).slice(2,10);
const hhmm=t=>new Date(t).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const preview=x=>x.error||x.text||(x.file?'📎 '+x.name:'…');
function copyText(t){
 const a=el('textarea',{value:t,className:'offscreen'});document.body.append(a);a.select();
 let ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();toast(ok?'Скопировано':'Не получилось скопировать');
}

function chatScreen(m){
 const id=bot.id,name=bot.name,key='chat:'+id,pinKey='pin:'+id,list=el('div',{className:'scroll chat'});
 const hist=()=>store.get(key,[]),save=h=>store.set(key,h.slice(-200));
 const all=hist();if(all.some(x=>!x.k)){all.forEach(x=>x.k=x.k||uid());save(all)}
 const rows=()=>[...list.querySelectorAll(':scope>.mrow')];
 const rowOf=k=>list.querySelector(`:scope>.mrow[data-k="${k}"]`);
 const bottom=smooth=>list.scrollTo({top:list.scrollHeight,behavior:smooth?'smooth':'auto'});
 const selected=new Set();let selecting=false,reply=null,editing=null;

 /* пузырь */
 const bubble=msg=>{
  const meta=()=>msg.at?el('time',{},msg.edited?'изм. ':'',hhmm(msg.at),msg.me?icon('checks'):null):null;
  const box=el('div',{className:'msg'+(msg.me?' me':'')+(msg.error?' err':'')});
  if(msg.fwd)box.append(el('div',{className:'fwd',textContent:'Переслано от '+msg.fwd}));
  if(msg.reply)box.append(el('div',{className:'quote',onclick:e=>{e.stopPropagation();jump(msg.reply.k)}},el('b',{textContent:msg.reply.who}),el('span',{textContent:msg.reply.text})));
  if(msg.file)box.append(fileView(id,msg));
  if(msg.error)box.append(msg.error);else if(msg.text)box.append(document.createTextNode(msg.text));
  if(msg.react)box.append(el('span',{className:'react',textContent:msg.react,onclick:e=>{e.stopPropagation();update(msg.k,x=>delete x.react)}}));
  const t=meta();if(t)box.append(t);
  if(msg.buttons&&msg.buttons.length)return el('div',{className:'keyed'},box,el('div',{className:'inline'},...msg.buttons.map(([l,c])=>el('button',{type:'button',textContent:l,onclick:()=>selecting?toggle(msg.k):send(c,l)}))));
  return box;
 };
 const mrow=msg=>{const r=el('div',{className:'mrow'+(msg.me?' me':'')},bubble(msg));r.dataset.k=msg.k;gestures(r,msg.k);return r};
 let day='';
 const draw=msg=>{
  list.querySelector(':scope>.hint')?.remove();
  const d=msg.at?new Date(msg.at).toLocaleDateString('ru-RU',{day:'numeric',month:'long'}):'';
  if(d&&d!==day){day=d;list.append(el('div',{className:'date',textContent:d}))}
  const r=mrow(msg);list.append(r);return r;
 };
 const empty=()=>{if(!list.querySelector(':scope>.mrow')){list.textContent='';day='';list.append(el('div',{className:'hint',textContent:'Напиши команду, например /start'}))}};
 const update=(k,change)=>{
  const h=hist(),msg=h.find(x=>x.k===k);if(!msg)return;change(msg);save(h);
  const old=rowOf(k);if(old){const r=mrow(msg);if(selected.has(k))r.classList.add('on');old.replaceWith(r)}
  drawPin();
 };

 /* старые сообщения плавно уезжают вверх, новое вылетает из поля ввода */
 const add=(...msgs)=>{
  msgs.forEach(x=>{x.at=Date.now();x.k=uid()});
  save(hist().concat(msgs));
  if(!list.isConnected)return;
  const before=new Map([...list.children].map(e=>[e,e.getBoundingClientRect().top]));
  const fresh=msgs.map(draw);bottom();
  if(calm())return;
  for(const[e,top]of before){const d=top-e.getBoundingClientRect().top;if(e.isConnected&&d)e.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:260,easing:EASE})}
  fresh.forEach((r,i)=>{
   const x=msgs[i],node=r.firstChild,delay=i*70;
   if(x.me){
    const a=field.getBoundingClientRect(),b=node.getBoundingClientRect();
    node.animate([{transform:`translate(${a.left+44-b.left}px,${a.top+8-b.top}px) scale(1.04)`,opacity:.5},{transform:'none',opacity:1}],{duration:380,easing:EASE});
   }else{node.style.animationDelay=delay+'ms';node.classList.add('new')}
  });
 };

 const send=guard(async(text,shown,extra)=>{
  text=text.trim();if(!text)return;
  if(busy)return toast('Подожди, предыдущая команда ещё выполняется');
  busy=true;add({me:true,text:shown||text,...extra});
  const typing=el('div',{className:'msg typing new'},el('i'),el('i'),el('i')),sub=$('#sub');
  const wait=setTimeout(()=>{if(list.isConnected){list.append(typing);bottom(true);if(sub)sub.textContent='печатает…'}},150);
  const stop=()=>{clearTimeout(wait);typing.remove();if(sub)sub.textContent='бот'};
  try{
   const r=await api({a:'run',id,text});stop();
   if(r.missing!==undefined)return add({error:'Нет команды «'+r.missing+'»'});
   add(...r.out,...(r.error?[{error:r.error}]:[]));
   if(r.skipped&&r.skipped.length)toast('Не сохранились переменные: '+r.skipped.join(', '));
  }catch(e){stop();add({error:e.message})}finally{busy=false}
 });

 /* удаление, пересылка, закрепление */
 const remove=async keys=>{
  if(!await confirmBox(keys.length>1?'Удалить сообщения ('+keys.length+')':'Удалить сообщение','Убрать из переписки на телефоне?','Удалить',{bad:true,name}))return;
  select(false);
  save(hist().filter(x=>!keys.includes(x.k)));
  if(keys.includes(store.get(pinKey,null)))store.set(pinKey,null);
  keys.forEach(k=>{
   const r=rowOf(k);if(!r)return;dust(r);
   const h=r.offsetHeight;r.animate([{height:h+'px',opacity:0},{height:'0px',opacity:0,marginTop:'-5px'}],{duration:calm()?1:380,delay:calm()?0:220,easing:EASE,fill:'both'}).onfinish=()=>{r.remove();empty()};
  });
  drawPin();
 };
 const forward=guard(async keys=>{
  const msgs=hist().filter(x=>keys.includes(x.k)&&x.text);
  if(!msgs.length)return toast('Переслать можно только текст');
  const{bots}=await api({a:'bots'});
  chatPicker(bots,b=>{select(false);pending={id:b.id,text:msgs.map(x=>x.text).join('\n'),fwd:name};bot={id:b.id};if(b.id===id)flush();else go({name:'bot',tab:'chat'})});
 });
 const flush=()=>{if(pending&&pending.id===id){const p=pending;pending=null;send(p.text,null,{fwd:p.fwd})}};
 const jump=k=>{const r=rowOf(k);if(!r)return toast('Сообщение удалено');r.scrollIntoView({behavior:'smooth',block:'center'});r.classList.remove('flash');void r.offsetWidth;r.classList.add('flash')};
 const pinBar=el('div',{className:'pinned',hidden:true});
 const drawPin=()=>{
  const k=store.get(pinKey,null),msg=k&&hist().find(x=>x.k===k);
  pinBar.hidden=!msg;list.classList.toggle('has-pin',!!msg);
  if(!msg)return;
  pinBar.textContent='';pinBar.append(el('div',{onclick:()=>jump(k)},el('b',{textContent:'Закреплённое сообщение'}),el('span',{textContent:preview(msg)})),ib('close',()=>{store.set(pinKey,null);drawPin()},'Открепить'));
 };

 /* ответ и редактирование */
 const context=el('div',{className:'context',hidden:true});
 const setContext=(mode,msg)=>{
  reply=mode==='reply'?msg:null;editing=mode==='edit'?msg:null;
  if(!mode){if(!context.hidden){context.classList.add('closing');setTimeout(()=>{if(!reply&&!editing)context.hidden=true;context.classList.remove('closing')},160)}return}
  context.textContent='';context.classList.remove('closing');
  context.append(icon(mode==='edit'?'pen':'reply'),el('div',{},el('b',{textContent:mode==='edit'?'Редактирование':'В ответ '+(msg.me?'себе':name)}),el('span',{textContent:preview(msg)})),
   ib('close',()=>{if(editing){input.value='';morph()}setContext()},'Отмена'));
  context.hidden=false;
  if(mode==='edit'){input.value=msg.text;morph()}
  input.focus();
 };

 /* выбор нескольких */
 const header=$('header'),selBar=el('div',{className:'selbar'}),bottomBar=el('div',{className:'selbottom'});
 const select=(on,first)=>{
  if(!on&&!selecting)return;
  selecting=on;selected.clear();rows().forEach(r=>r.classList.remove('on'));
  list.classList.toggle('select',on);
  if(!on){backHook=null;[selBar,bottomBar].forEach(b=>{b.classList.add('closing');setTimeout(()=>{if(!selecting)b.remove();b.classList.remove('closing')},170)});return}
  backHook=()=>select(false);input.blur();buzz();
  header.append(selBar);bar.append(bottomBar);
  toggle(first);
 };
 const toggle=k=>{
  if(!k)return;
  selected.has(k)?selected.delete(k):selected.add(k);rowOf(k)?.classList.toggle('on',selected.has(k));
  if(!selected.size)return select(false);
  const keys=()=>[...selected],one=selected.size===1&&hist().find(x=>x.k===keys()[0]);
  const count=el('b',{textContent:'Выбрано '+selected.size});
  selBar.textContent='';selBar.append(ib('close',()=>select(false),'Отмена','round'),el('div',{className:'pill'},count),
   el('div',{className:'capsule'},
    one&&one.me&&one.text?ib('pen',()=>{select(false);setContext('edit',one)},'Изменить'):null,
    ib('copy',()=>{copyText(hist().filter(x=>selected.has(x.k)).map(preview).join('\n'));select(false)},'Копировать'),
    ib('forward',()=>forward(keys()),'Переслать'),
    ib('trash',()=>remove(keys()),'Удалить')));
  bottomBar.textContent='';bottomBar.append(
   one?el('button',{type:'button',onclick:()=>{select(false);setContext('reply',one)}},'Ответить',icon('reply')):el('i'),
   el('button',{type:'button',onclick:()=>forward(keys())},icon('forward'),'Переслать'));
 };

 /* нажатие — меню, долгое — выбор, свайп влево — ответ */
 const openMenu=(k,x,y)=>{
  const msg=hist().find(q=>q.k===k);if(!msg)return;
  contextMenu(x,y,(r,p)=>{update(k,q=>q.react=r);const t=rowOf(k)?.querySelector('.react');const b=t?t.getBoundingClientRect():p;buzz();burst(b.left+b.width/2,b.top+b.height/2,r)},[
   ['reply','Ответить',()=>setContext('reply',msg)],
   ['copy','Копировать',()=>copyText(preview(msg))],
   msg.me&&msg.text?['pen','Изменить',()=>setContext('edit',msg)]:null,
   msg.me&&msg.text?['send','Отправить ещё раз',()=>send(msg.text)]:null,
   ['forward','Переслать',()=>forward([k])],
   ['pin',store.get(pinKey,null)===k?'Открепить':'Закрепить',()=>{store.set(pinKey,store.get(pinKey,null)===k?null:k);drawPin()}],
   ['select','Выбрать',()=>select(true,k)],
   ['trash','Удалить',()=>remove([k]),true]]);
 };
 function gestures(r,k){
  let timer,x0,y0,dx=0,moved=false,long=false,mark=null;
  const own=e=>e.target.closest('.inline,.file,.quote,.react');
  r.addEventListener('pointerdown',e=>{
   x0=e.clientX;y0=e.clientY;dx=0;moved=false;long=false;clearTimeout(timer);
   if(!own(e))timer=setTimeout(()=>{long=true;if(!selecting)select(true,k);else toggle(k)},420);
  });
  r.addEventListener('pointermove',e=>{
   if(x0===undefined)return;
   const mx=e.clientX-x0,my=e.clientY-y0;
   if(Math.abs(mx)>8||Math.abs(my)>8){moved=true;clearTimeout(timer)}
   if(!selecting&&mx<-12&&Math.abs(my)<30){
    const was=dx;dx=Math.max(-72,mx);r.style.transform=`translateX(${dx}px)`;
    if(!mark){mark=el('i',{className:'swipe'},icon('reply'));r.append(mark)}
    mark.style.transform=`translateY(-50%) scale(${Math.min(1,-dx/50)})`;
    if(dx<=-50&&was>-50)buzz();
   }
  });
  const end=cancel=>{
   clearTimeout(timer);x0=undefined;
   if(dx){const from=r.style.transform;r.style.transform='';r.animate([{transform:from},{transform:'none'}],{duration:240,easing:EASE});mark?.remove();mark=null;
    if(dx<=-50&&!cancel){const msg=hist().find(q=>q.k===k);if(msg)setContext('reply',msg)}dx=0}
  };
  r.addEventListener('pointerup',()=>end(false));r.addEventListener('pointercancel',()=>end(true));
  r.addEventListener('contextmenu',e=>e.preventDefault());
  r.addEventListener('click',e=>{
   if(long||moved)return;
   if(selecting)return toggle(k);
   if(own(e)||!e.target.closest('.msg'))return;
   openMenu(k,e.clientX,e.clientY);
  });
 }

 /* поле ввода: значок справа превращается в самолётик */
 const input=el('input',{autocapitalize:'off',placeholder:'Сообщение'});
 const menu=()=>sheet(...bot.commands.filter(c=>c.name!=='*').map(c=>[c.name,()=>send(c.name)]),['Редактор команд',()=>openTab('cmds')],['Сделать через ИИ',()=>openTab('ai')]);
 const submit=()=>{
  const text=input.value.trim();
  if(editing){const k=editing.k;if(text)update(k,x=>{x.text=text;x.edited=true});input.value='';setContext();morph();return}
  if(!text)return menu();
  if(busy)return toast('Подожди');
  const extra=reply?{reply:{k:reply.k,who:reply.me?'Ты':name,text:preview(reply).slice(0,120)}}:undefined;
  input.value='';setContext();morph();send(text,null,extra);
 };
 const sendBtn=el('button',{type:'button',className:'send',onclick:submit,ariaLabel:'Отправить'},icon('cmd'),icon('send'));
 sendBtn.onpointerdown=e=>e.preventDefault();
 const morph=()=>{sendBtn.classList.toggle('typed',!!input.value.trim()||!!editing)};
 input.oninput=morph;
 input.onkeydown=e=>{if(e.key==='Enter')submit()};
 const picker=el('input',{type:'file',hidden:true});
 picker.onchange=guard(async()=>{
  const f=picker.files[0];picker.value='';if(!f)return;
  if(f.size>10*1024*1024)return toast('Файл больше 10 МБ');
  const v=await ask('Имя переменной для «'+f.name+'» (латиницей)','','Отправить');
  if(!v)return;
  const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(',')[1]||'');r.onerror=rej;r.readAsDataURL(f)});
  toast('Отправляю…');
  await api({a:'upload',id,var:v,name:f.name,mime:f.type,data});
  add({me:true,text:'📎 '+f.name+' → '+v});toast('Готово: переменная '+v);
 });
 const field=el('div',{className:'field'},ib('smile',menu,'Команды'),input,ib('clip',()=>picker.click(),'Файл'));
 const bar=el('div',{className:'composer'},context,el('div',{className:'bar'},field,sendBtn,picker));

 /* поиск по чату */
 findHook=()=>{
  const q=el('input',{className:'find',placeholder:'Поиск в чате'}),box=el('div',{className:'selbar'},ib('back',()=>close(),'Назад','round'),q);
  const close=()=>{box.remove();backHook=null;rows().forEach(r=>r.classList.remove('dim'))};
  q.oninput=()=>{
   const s=q.value.trim().toLowerCase(),h=hist();let last=null;
   rows().forEach(r=>{const x=h.find(y=>y.k===r.dataset.k),hit=!s||preview(x).toLowerCase().includes(s);r.classList.toggle('dim',!hit);if(s&&hit)last=r});
   last?.scrollIntoView({block:'center',behavior:'smooth'});
  };
  backHook=close;header.append(box);setTimeout(()=>q.focus(),200);
 };

 /* кнопка вниз и всплывающая дата */
 const down=ib('back',()=>bottom(true),'Вниз','down');
 const floating=el('div',{className:'date floating'});let fade;
 list.onscroll=()=>{
  down.classList.toggle('show',list.scrollHeight-list.scrollTop-list.clientHeight>220);
  const top=list.getBoundingClientRect().top+90;
  let label='';for(const d of list.querySelectorAll(':scope>.date')){if(d.getBoundingClientRect().top<top)label=d.textContent}
  if(!label)return floating.classList.remove('show');
  floating.textContent=label;floating.classList.add('show');clearTimeout(fade);fade=setTimeout(()=>floating.classList.remove('show'),900);
 };

 m.append(pinBar,floating,list,down,bar);
 hist().forEach(draw);empty();drawPin();bottom();
 flush();
}

/* ---- профиль ---- */
async function removeBot(){
 if(!await confirmBox('Удалить бота','Удалить «'+bot.name+'» со всеми командами и файлами?','Удалить',{bad:true,name:bot.name}))return;
 await api({a:'delete',id:bot.id});delete cache[bot.id];store.set('chat:'+bot.id,[]);go({name:'bots'});
}
function profile(m){
 const link=bot.tg?'https://t.me/'+bot.tg:'';
 const count={cmds:bot.commands.length,vars:bot.vars.length,tg:bot.tg?'@'+bot.tg:'не подключён'};
 const action=(ic,text,run)=>el('button',{type:'button',onclick:run},icon(ic),el('span',{textContent:text}));
 const who=el('div',{className:'who'},avatar(bot.name),el('h2',{textContent:bot.name}),el('div',{className:'hint',textContent:'бот'}));
 const box=el('div',{className:'scroll profile'},who,
  el('div',{className:'actions'},
   action('chats','Чат',()=>openTab('chat')),
   action('code','Код',()=>openTab('cmds')),
   action('link','Ссылка',()=>link?copyText(link):openTab('tg')),
   bot.tg?action('stop','Стоп',guard(async()=>{if(!await confirmBox('Отключить Telegram','Бот перестанет отвечать в Telegram. Токен придётся вставить заново.','Отключить',{bad:true,name:bot.name}))return;await api({a:'tg',id:bot.id,token:''});delete cache[bot.id];go(view)})):action('tg','Подключить',()=>openTab('tg'))),
  bot.tg?el('button',{type:'button',className:'username',onclick:()=>copyText('@'+bot.tg)},el('div',{},el('b',{textContent:'@'+bot.tg}),el('small',{textContent:'Имя пользователя'})),icon('copy')):null,
  el('div',{className:'group'},...SECTIONS.map(([t,title,ic,bg])=>row(ic,bg,title,count[t]===undefined?'':String(count[t]),()=>openTab(t)))));
 /* потянуть вниз или нажать на аватарку — она разворачивается на всю ширину */
 const grow=on=>{if(who.classList.contains('big')===on)return;who.classList.toggle('big',on);buzz()};
 who.firstChild.onclick=()=>grow(!who.classList.contains('big'));
 let y0=null;
 box.addEventListener('touchstart',e=>{y0=e.touches[0].clientY},{passive:true});
 box.addEventListener('touchmove',e=>{if(y0===null)return;const d=e.touches[0].clientY-y0;if(d>60&&box.scrollTop<=0){grow(true);y0=null}else if(d<-40&&who.classList.contains('big')){grow(false);y0=null}},{passive:true});
 const h=$('header');
 h.append(el('div',{className:'grow'}),el('div',{className:'capsule'},ib('pen',()=>openTab('set'),'Изменить'),
  ib('more',e=>popup(e.currentTarget,['ai','Сделать через ИИ',()=>openTab('ai')],link?['link','Копировать ссылку',()=>copyText(link)]:null,['logs','Логи',()=>openTab('logs')],['set','Настройки бота',()=>openTab('set')],['trash','Удалить бота',guard(removeBot),true]),'Меню')));
 h.querySelector('.head').hidden=true;
 m.append(box);
}
