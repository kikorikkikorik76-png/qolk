'use strict';
/* редактор кода: подсветка, номера строк, подсказки, проверка ошибок, запуск */
const KW='False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' ');
const BUILTINS='print input len range int str float list dict set tuple bool sorted sum min max abs round enumerate zip any all map filter reversed isinstance type globals user_id user_name'.split(' ');
const TOKEN=/(#[^\n]*)|([rRbBfF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|\b(\d+(?:\.\d+)?)\b|([\p{L}_][\p{L}\p{N}_]*)/gu;
const esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;');

function highlight(code){
 let out='',last=0,prev='';
 for(const m of code.matchAll(TOKEN)){
  const[all,comment,string,number,word]=m;
  let cls='';
  if(comment)cls='c';else if(string)cls='s';else if(number)cls='n';
  else if(KW.includes(word))cls='k';
  else if(prev==='def'||prev==='class')cls='f';
  else if(/^\s*=(?!=)/.test(code.slice(m.index+all.length))&&/[(,]\s*$/.test(code.slice(0,m.index)))cls='a';
  else if(BUILTINS.includes(word))cls='b';
  prev=word||'';
  out+=esc(code.slice(last,m.index))+(cls?'<span class="t'+cls+'">'+esc(all)+'</span>':esc(all));
  last=m.index+all.length;
 }
 return out+esc(code.slice(last))+'\n';
}

/* [что ищем, что вставить (| — где окажется курсор), пояснение] */
const SNIPPETS=[
 ['print','print("|")','сообщение'],['input','input()|','текст после команды'],['button','button=("|", "")','кнопка'],
 ['if','if |:','условие'],['elif','elif |:',''],['else','else:\n    |',''],['for','for i in range(|):','цикл'],['while','while |:','цикл'],
 ['def','def |():','функция'],['try','try:\n    |\nexcept Exception as e:\n    print(e)',''],
 ['import random','import random\n|','случайные числа'],['random.randint','random.randint(|, 10)','число'],['random.choice','random.choice([|])','выбор'],
 ['import time','import time\n|',''],['time.time','time.time()|','секунды'],
 ['globals','if "|" not in globals():','проверка переменной'],['len','len(|)',''],['int','int(|)',''],['str','str(|)',''],['range','range(|)',''],
 ['user_id','user_id|','id пишущего'],['user_name','user_name|','имя пишущего']
];

function suggestions(code,pos){
 const before=code.slice(0,pos),line=before.slice(before.lastIndexOf('\n')+1);
 /* внутри кавычек после button= подсказываем имена команд */
 const open=line.match(/(["'])([^"']*)$/);
 if(open&&(line.match(new RegExp(open[1],'g')).length%2)){
  if(!/button\s*=/.test(line))return{len:0,list:[]};
  const part=open[2].toLowerCase();
  return{len:part.length,list:bot.commands.filter(c=>c.name!=='*'&&c.name.startsWith(part)&&c.name!==part).map(c=>[c.name,c.name+'|','команда'])};
 }
 if(line.includes('#'))return{len:0,list:[]};
 const word=(line.match(/[\p{L}_][\p{L}\p{N}_.]*$/u)||[''])[0];
 if(!word)return{len:0,list:[]};
 const seen=new Set(SNIPPETS.map(s=>s[0])),own=[];
 const add=(n,info)=>{if(!seen.has(n)){seen.add(n);own.push([n,n+'|',info])}};
 (bot.vars||[]).forEach(v=>add(v.name,v.file?'файл':'переменная'));
 (before.slice(0,-word.length)+code.slice(pos)).replace(TOKEN,(all,c,s,n,w)=>{if(w&&w.length>1&&!KW.includes(w))add(w,'из кода');return all});
 KW.forEach(k=>add(k,''));BUILTINS.forEach(k=>add(k,''));
 const low=word.toLowerCase();
 return{len:word.length,list:[...SNIPPETS,...own].filter(s=>s[0].toLowerCase().startsWith(low)&&s[1].replace('|','')!==word).slice(0,8)};
}

function editorScreen(){
 const c=view.cmd,botId=bot.id;
 const name=el('input',{className:'ed-name',value:c.old==='*'?'':c.name,placeholder:'пусто = любое сообщение',autocapitalize:'off',spellcheck:false});
 const area=el('textarea',{className:'ed-input',value:c.code,spellcheck:false,autocapitalize:'off',autocomplete:'off',wrap:'off'});
 area.setAttribute('autocorrect','off');
 const layer=el('pre',{className:'ed-layer'}),lines=el('pre',{className:'ed-lines'}),mark=el('div',{className:'ed-mark',hidden:true}),popup=el('div',{className:'ed-popup',hidden:true});
 const status=el('div',{className:'ed-status'}),out=el('div',{className:'ed-console',hidden:true});
 const LINE=21,TOP=8;
 let errorLine=0,timer,seq=0,history=[{v:c.code,p:0}],hi=0,stamp=0,prev=c.code;

 const sync=()=>{
  layer.style.transform=`translate(${-area.scrollLeft}px,${-area.scrollTop}px)`;
  lines.style.transform=`translateY(${-area.scrollTop}px)`;
  mark.style.transform=`translateY(${TOP+(errorLine-1)*LINE-area.scrollTop}px)`;
 };
 const paint=()=>{
  layer.innerHTML=highlight(area.value);
  const n=area.value.split('\n').length,cur=area.value.slice(0,area.selectionStart).split('\n').length;
  lines.innerHTML=Array.from({length:n},(_,i)=>`<span class="${i+1===errorLine?'bad':i+1===cur?'cur':''}">${i+1}</span>`).join('\n');
  mark.hidden=!errorLine;sync();
 };
 const showError=(text)=>{
  const m=text.match(/line (\d+)/g);
  errorLine=m?Number(m[m.length-1].slice(5)):0;
  status.className='ed-status bad';status.textContent=(errorLine?'Строка '+errorLine+': ':'')+text.split('\n').pop();
  paint();
 };
 const check=async()=>{
  const my=++seq;
  try{
   const r=await api({a:'check',id:botId,code:area.value});
   if(my!==seq||!area.isConnected)return;
   if(r.error)showError(r.error);else{errorLine=0;status.className='ed-status ok';status.textContent='✓ Ошибок нет';paint()}
  }catch(e){status.textContent=''}
 };
 const changed=(record=true)=>{
  view.dirty=true;prev=area.value;
  if(record){
   const now=Date.now(),item={v:area.value,p:area.selectionStart};
   history.length=hi+1;
   if(now-stamp<500&&hi>0)history[hi]=item;else{history.push(item);hi++}
   stamp=now;
  }
  errorLine=0;status.textContent='';clearTimeout(timer);timer=setTimeout(check,900);paint();
 };
 const jump=d=>{
  if(!history[hi+d])return;hi+=d;stamp=0;
  area.value=history[hi].v;area.selectionStart=area.selectionEnd=history[hi].p;popup.hidden=true;changed(false);
 };
 const put=(text,from=area.selectionStart,to=area.selectionEnd)=>{
  const at=text.indexOf('|'),clean=text.replace('|','');
  const pad=area.value.slice(area.value.lastIndexOf('\n',from-1)+1,from).match(/^ */)[0];
  const full=clean.replace(/\n/g,'\n'+pad);
  area.setRangeText(full,from,to,'end');
  if(at>=0){const p=from+clean.slice(0,at).replace(/\n/g,'\n'+pad).length;area.selectionStart=area.selectionEnd=p}
  stamp=0;area.focus();changed();
 };

 const suggest=()=>{
  const pos=area.selectionStart,s=suggestions(area.value,pos);
  popup.textContent='';popup.hidden=!s.list.length;
  if(popup.hidden)return;
  popup.append(...s.list.map(([label,text,info])=>el('button',{type:'button',onpointerdown:e=>e.preventDefault(),onclick:()=>{put(text,pos-s.len,pos);popup.hidden=true}},el('span',{textContent:label}),el('em',{textContent:info}))));
  const row=area.value.slice(0,pos).split('\n').length,box=area.parentElement.clientHeight,below=TOP+row*LINE-area.scrollTop,h=Math.min(popup.scrollHeight,168);
  popup.style.top=Math.max(0,below+h>box&&below-LINE-h>=0?below-LINE-h:below)+'px';
 };

 area.oninput=e=>{
  const p=area.selectionStart,v=area.value,ch=e.data,type=e.inputType;
  const pairs={'(':')','[':']','{':'}','"':'"',"'":"'"};
  if(type==='insertText'&&ch&&ch.length===1){
   if(')]}"\''.includes(ch)&&v[p]===ch&&prev[p-1]===ch)area.setRangeText('',p,p+1,'end');
   else if(pairs[ch]&&/^[\s)\]},:]?$/.test(v[p]||'')){area.setRangeText(pairs[ch],p,p,'start')}
  }else if(type==='deleteContentBackward'&&prev.length===v.length+1){
   const gone=prev[p];
   if(pairs[gone]&&v[p]===pairs[gone])area.setRangeText('',p,p+1,'end');
  }else if(type==='insertLineBreak'||type==='insertParagraph'){
   const line=v.slice(v.lastIndexOf('\n',p-2)+1,p-1),pad=line.match(/^ */)[0]+(/:\s*$/.test(line)?'    ':'');
   area.setRangeText(pad,p,p,'end');
  }
  changed();
  if(type&&type.startsWith('insert')&&type!=='insertLineBreak')suggest();else if(type==='deleteContentBackward'&&!popup.hidden)suggest();else popup.hidden=true;
 };
 area.onscroll=()=>{sync();popup.hidden=true};
 area.onclick=()=>{popup.hidden=true;paint()};
 area.onkeyup=e=>{if(e.key.startsWith('Arrow'))paint()};
 area.onkeydown=e=>{
  if(e.key==='Tab'){e.preventDefault();popup.hidden?put('    '):popup.firstChild.click()}
  else if(e.key==='Escape')popup.hidden=true;
  else if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();jump(e.shiftKey?1:-1)}
  else if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();save()}
 };

 /* отступ, убрать отступ, комментарий — для всех выделенных строк */
 const eachLine=fn=>{
  const v=area.value,a=v.lastIndexOf('\n',area.selectionStart-1)+1;
  let b=v.indexOf('\n',area.selectionEnd);if(b<0)b=v.length;
  const one=area.selectionStart===area.selectionEnd,pos=area.selectionStart,text=v.slice(a,b),next=text.split('\n').map(fn).join('\n');
  area.setRangeText(next,a,b,'select');
  if(one)area.selectionStart=area.selectionEnd=Math.max(a,pos+next.length-text.length);
  stamp=0;area.focus();changed();
 };
 const keys=[['⇥',()=>eachLine(l=>'    '+l)],['⇤',()=>eachLine(l=>l.replace(/^ {1,4}/,''))],['↶',()=>jump(-1)],['↷',()=>jump(1)],
  ['#',()=>eachLine(l=>/^\s*#/.test(l)?l.replace(/# ?/,''):'# '+l)],['( )',()=>put('(|)')],['" "',()=>put('"|"')],[':',()=>put(':')],['=',()=>put('=')],['[ ]',()=>put('[|]')],['_',()=>put('_')],
  ['print',()=>put('print("|")')],['кнопка',()=>put(', button=("|", "")')]];

 const save=async()=>{
  try{
   const r=await api({a:'save',id:botId,name:name.value,old:c.old,code:area.value});
   c.old=c.name=r.name;c.code=area.value;name.value=r.name==='*'?'':r.name;view.dirty=false;
   const found=bot.commands.find(x=>x.name===r.name);if(found)found.code=area.value;else bot.commands.push({name:r.name,code:area.value});
   toast('Сохранено: '+title(r.name));return true;
  }catch(e){toast(e.message);return false}
 };
 const args=el('input',{className:'ed-args',placeholder:'что вернёт input()',autocapitalize:'off'});
 const output=el('div',{className:'ed-out'});
 const print=(text,cls='')=>output.append(el('div',{className:cls,textContent:text}));
 const run=async()=>{
  if(!await save())return;
  popup.hidden=true;out.hidden=false;output.textContent='';print('▶ '+title(c.old)+' …','dim');
  try{
   const r=await api({a:'run',id:botId,command:c.old,text:args.value});
   output.textContent='';
   for(const m of r.out){print(m.file?'📎 '+m.name+' '+m.text:m.text);if(m.buttons.length)print(m.buttons.map(b=>'['+b[0]+' → '+b[1]+']').join(' '),'dim')}
   if(r.error){print(r.error,'bad');showError(r.error)}else print(r.out.length?'Выполнено без ошибок':'Выполнено, print не вызывался','dim');
  }catch(e){print(e.message,'bad')}
 };
 out.append(el('div',{className:'ed-row'},args,el('button',{type:'button',textContent:'▶',onclick:run,ariaLabel:'Запустить ещё раз'}),el('button',{type:'button',textContent:'✕',onclick:()=>out.hidden=true,ariaLabel:'Закрыть консоль'})),output);
 const tool=(text,label,onclick,cls='')=>el('button',{type:'button',className:cls,textContent:text,onclick,ariaLabel:label});
 frame('Редактор',true).append(el('div',{className:'ed'},
  el('div',{className:'ed-row ed-top'},name,tool('▶','Запустить',run,'run'),tool('✓','Сохранить',save,'save'),
   c.old?tool('🗑','Удалить',async()=>{if(!await confirmBox('Удалить команду',title(c.old),'Удалить',{bad:true}))return;try{await api({a:'delcmd',id:botId,name:c.old});view.dirty=false;go({name:'bot',tab:'cmds'})}catch(e){toast(e.message)}}):null),
  el('div',{className:'ed-body'},el('div',{className:'ed-gutter'},lines),el('div',{className:'ed-code'},mark,layer,area,popup)),
  status,out,
  el('div',{className:'keys'},...keys.map(([l,fn])=>el('button',{type:'button',textContent:l,onpointerdown:e=>e.preventDefault(),onclick:fn})))));
 name.oninput=()=>view.dirty=true;
 paint();check();
}
