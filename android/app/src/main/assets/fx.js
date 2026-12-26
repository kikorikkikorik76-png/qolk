'use strict';
/* всплывающие меню, окна, эффекты и жесты как в Telegram */
const EASE='cubic-bezier(.22,.8,.24,1)';
const buzz=()=>{try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}};

function modal(cls,...kids){
 const d=el('dialog',{className:cls},...kids);
 d.onclose=()=>d.remove();d.onclick=e=>{if(e.target===d)shut(d)};d.oncancel=e=>{e.preventDefault();shut(d)};
 document.body.append(d);d.showModal();d.focus();return d;
}
/* ставит окно возле точки, не давая вылезти за экран, и растит его из этой точки */
function place(d,x,y){
 const w=d.offsetWidth,h=d.offsetHeight,left=Math.max(8,Math.min(x,innerWidth-w-8)),top=Math.max(8,Math.min(y,innerHeight-h-8));
 d.style.left=left+'px';d.style.top=top+'px';
 d.style.transformOrigin=`${Math.max(0,Math.min(w,x-left))}px ${Math.max(0,Math.min(h,y-top))}px`;
}
function menuList(d,items){
 return items.filter(Boolean).map(([ic,text,run,bad],i)=>{
  const b=el('button',{type:'button',className:bad?'mi bad':'mi',onclick:()=>{shut(d);run()}},icon(ic),el('span',{textContent:text}));
  b.style.animationDelay=40+i*22+'ms';return b;
 });
}
/* выпадающее меню из угла */
function popup(anchor,...items){
 const d=modal('pop'),r=anchor.getBoundingClientRect();
 d.append(el('div',{className:'menu-box'},...menuList(d,items)));
 place(d,r.right,r.top);
}
const REACTIONS=['👍','👎','❤️','🔥','❤️‍🔥','🍓','💩'];
/* меню сообщения: реакции сверху, действия снизу */
function contextMenu(x,y,onReact,items){
 const d=modal('pop ctx');
 const bar=el('div',{className:'reacts'},...REACTIONS.map((r,i)=>{
  const b=el('button',{type:'button',textContent:r,onclick:e=>{const p=e.currentTarget.getBoundingClientRect();shut(d);onReact(r,p)}});
  b.style.animationDelay=60+i*35+'ms';return b;
 }));
 d.append(bar,el('div',{className:'menu-box'},...menuList(d,items)));
 place(d,x-60,y-70);
}
function confirmBox(title,text,ok='OK',{bad=false,name=''}={}){
 return new Promise(res=>{
  let yes=false;
  const d=modal('confirm',
   el('div',{className:'confirm-head'},name?avatar(name):null,el('b',{textContent:title})),
   text?el('div',{className:'confirm-text',textContent:text}):null,
   el('div',{className:'confirm-row'},
    el('button',{type:'button',textContent:'Отмена',onclick:()=>shut(d)}),
    el('button',{type:'button',className:bad?'bad':'',textContent:ok,onclick:()=>{yes=true;shut(d)}})));
  d.onclose=()=>{d.remove();res(yes)};
 });
}
/* выбор чата для пересылки */
function chatPicker(bots,pick){
 const list=el('div',{className:'scroll chats'});
 const draw=q=>{
  list.textContent='';
  list.append(...bots.filter(b=>(b.name+' '+b.tg).toLowerCase().includes(q)).map((b,i)=>{
   const r=el('div',{className:'chatrow rise',onclick:()=>{shut(d);pick(b)}},avatar(b.name),el('div',{},el('b',{textContent:b.name}),el('span',{textContent:b.tg?'@'+b.tg:'бот'})));
   r.style.animationDelay=Math.min(i,12)*30+'ms';return r;
  }));
 };
 const find=el('input',{className:'find',placeholder:'Поиск чатов',oninput:()=>draw(find.value.trim().toLowerCase())});
 const d=modal('page',el('div',{className:'page-head'},ib('back',()=>shut(d),'Назад'),el('b',{textContent:'Переслать…'})),find,list);
 draw('');
}
/* сообщение рассыпается в пыль */
function dust(node){
 if(calm())return;
 const r=node.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return;
 const c=el('canvas',{className:'dust'}),dpr=Math.min(devicePixelRatio||1,2),pad=90;
 const W=r.width+pad*2,H=r.height+pad*2;
 c.width=W*dpr;c.height=H*dpr;c.style.cssText=`left:${r.left-pad}px;top:${r.top-pad}px;width:${W}px;height:${H}px`;
 document.body.append(c);
 const g=c.getContext('2d');g.scale(dpr,dpr);
 const me=!!node.querySelector('.msg.me'),colors=me?['#d9777f','#a95cb8','#6a55bd','#fff']:['#3a3a3d','#55555a','#8d8e93','#ddd'];
 const n=Math.min(700,Math.round(r.width*r.height/14));
 const p=Array.from({length:n},()=>{const x=Math.random()*r.width;return{x:pad+x,y:pad+Math.random()*r.height,vx:(Math.random()-.35)*60,vy:-20-Math.random()*70,d:x/r.width*.25+Math.random()*.1,s:1+Math.random()*1.8,c:colors[Math.random()*colors.length|0]}});
 const start=performance.now();
 const step=now=>{
  const t=(now-start)/1000;g.clearRect(0,0,W,H);
  for(const q of p){const a=Math.max(0,t-q.d);g.globalAlpha=Math.max(0,1-a/.75);g.fillStyle=q.c;g.fillRect(q.x+q.vx*a,q.y+q.vy*a+25*a*a,q.s,q.s)}
  t<1.1?requestAnimationFrame(step):c.remove();
 };
 requestAnimationFrame(step);
}
/* салют из реакции */
function burst(x,y,emoji){
 if(calm())return;
 for(let i=0;i<14;i++){
  const s=el('span',{className:'spark',textContent:i%2?emoji:'•'});
  s.style.left=x+'px';s.style.top=y+'px';s.style.color=COLORS[i%COLORS.length];s.style.fontSize=(i?10+Math.random()*12:44)+'px';
  document.body.append(s);
  const a=i/14*Math.PI*2,len=i?40+Math.random()*60:0;
  s.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:1},{transform:`translate(calc(-50% + ${Math.cos(a)*len}px),calc(-50% + ${Math.sin(a)*len}px)) scale(1.1)`,opacity:1,offset:.6},{transform:`translate(calc(-50% + ${Math.cos(a)*len*1.2}px),calc(-50% + ${Math.sin(a)*len*1.2+25}px)) scale(${i?.4:1.3})`,opacity:0}],{duration:650+Math.random()*250,easing:EASE,fill:'forwards'}).onfinish=()=>s.remove();
 }
}
/* обои чата: значки в клетках со случайным сдвигом и поворотом */
(function wallpaper(){
 const art=['M2 6h24v16H2zM9 2l5 4 5-4M20 11h.1M20 16h.1','M6 9h16a6 6 0 016 6c0 7-6 7-8 2H8c-2 5-8 5-8-2a6 6 0 016-6zM7 11v5M4.5 13.5h5M20 12h.1M23 14h.1','M14 24C-4 12 6-2 14 7c8-9 18 5 0 17z','M14 1l4 8 9 1-7 6 2 10-8-5-8 5 2-10-7-6 9-1z','M5 5h18v13H5zM1 22h26l-2-4H3z','M14 2a12 12 0 100 24 12 12 0 000-24zM2 14h24M14 2c-8 8-8 16 0 24M14 2c8 8 8 16 0 24','M4 2l20 10-9 3-3 9z','M9 4h10v8a5 5 0 01-10 0zM9 6H4c0 5 2 6 5 6M19 6h5c0 5-2 6-5 6M14 17v6M9 25h10','M3 8h5v5H3zM11 8h5v5h-5zM19 8h5v5h-5zM11 16h5v5h-5z','M6 3l16 22M22 3L6 25','M14 3c8 0 12 6 12 11s-6 5-7 8H9c-1-3-7-3-7-8S6 3 14 3zM9 14h.1M19 14h.1M12 19h4','M2 14c4-10 8 10 12 0s8 10 12 0'];
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 let body='';
 for(let y=0;y<7;y++)for(let x=0;x<6;x++){
  const i=(x*5+y*7+(rnd()*3|0))%art.length;
  body+=`<path transform="translate(${x*60+(y%2)*30+rnd()*14},${y*60+rnd()*14}) rotate(${(rnd()*60-30)|0} 14 14) scale(${(.75+rnd()*.35).toFixed(2)})" d="${art[i]}"/>`;
 }
 body+='<g font-family="monospace" font-weight="700" font-size="15" fill="#5b6cc0" stroke="none" fill-opacity=".35"><text x="40" y="150" transform="rotate(-18 60 150)">PRESS</text><text x="42" y="164" transform="rotate(-18 60 150)">START</text><text x="240" y="330" transform="rotate(12 260 330)">GAME</text><text x="242" y="344" transform="rotate(12 260 330)">OVER</text></g>';
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="420" fill="none" stroke="#9aa0c8" stroke-opacity=".13" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
 document.documentElement.style.setProperty('--wall',`url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
})();
/* свайп от левого края = назад, экран едет за пальцем */
(function edgeBack(){
 let x0=0,y0=0,on=false,drag=false,dx=0;
 const page=()=>[$('header'),$('#main')];
 addEventListener('touchstart',e=>{const t=e.touches[0];on=t.clientX<28&&view.name!=='bots'&&!document.querySelector('dialog');drag=false;x0=t.clientX;y0=t.clientY;dx=0},{passive:true});
 addEventListener('touchmove',e=>{
  if(!on)return;const t=e.touches[0];dx=t.clientX-x0;
  if(!drag){if(Math.abs(t.clientY-y0)>14){on=false;return}if(dx<12)return;drag=true}
  page().forEach(p=>p.style.transform=`translateX(${Math.max(0,dx)}px)`);
 },{passive:true});
 addEventListener('touchend',()=>{
  if(!on||!drag){on=false;return}on=false;
  const go_=dx>innerWidth*.28;
  page().forEach(p=>{const from=p.style.transform;p.style.transform='';if(!go_)p.animate([{transform:from},{transform:'none'}],{duration:220,easing:EASE})});
  if(go_)goBack();
 });
})();
