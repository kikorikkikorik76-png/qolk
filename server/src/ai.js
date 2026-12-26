/* Обращение к нейросети по ключу владельца. Ключ на сервере не хранится. */
const fail=m=>{throw Object.assign(new Error(m),{status:400})};
const PROVIDERS={
 anthropic:{base:'https://api.anthropic.com/v1',model:'claude-sonnet-5-6'},
 gemini:{base:'https://generativelanguage.googleapis.com/v1beta/openai',model:'gemini-flash-latest'},
 openrouter:{base:'https://openrouter.ai/api/v1',model:'openrouter/auto'},
 groq:{base:'https://api.groq.com/openai/v1',model:'llama-3.3-70b-versatile'},
 openai:{base:'https://api.openai.com/v1',model:'gpt-4o-mini'}
};
export function provider(key,base){
 const n=key.startsWith('sk-ant-')?'anthropic':key.startsWith('AIza')?'gemini':key.startsWith('sk-or-')?'openrouter':key.startsWith('gsk_')?'groq':'openai';
 const p={name:n,...PROVIDERS[n]};
 if(base){if(!/^https:\/\//.test(base))fail('Свой адрес API должен начинаться с https://');p.base=base.replace(/\/+$/,'');p.name='openai'}
 return p;
}
const headers=(p,key)=>p.name==='anthropic'?{'x-api-key':key,'anthropic-version':'2023-06-01','content-type':'application/json'}:{authorization:'Bearer '+key,'content-type':'application/json'};
async function read(r){
 const t=await r.text();let j;try{j=JSON.parse(t)}catch(e){fail('Нейросеть ответила непонятно ('+r.status+')')}
 if(!r.ok){const e=(Array.isArray(j)?j[0]:j)?.error;fail('Нейросеть: '+(e?.message||r.status))}
 return j;
}
export async function models(key,base){
 const p=provider(key,base);
 const j=await read(await fetch(p.base+'/models',{headers:headers(p,key)}));
 return (j.data||[]).map(m=>String(m.id).replace(/^models\//,'')).slice(0,400);
}
export async function chat({key,base,model},system,messages){
 const p=provider(key,base),m=model||p.model;
 if(p.name==='anthropic'){
  const j=await read(await fetch(p.base+'/messages',{method:'POST',headers:headers(p,key),body:JSON.stringify({model:m,max_tokens:12000,system,messages})}));
  return (j.content||[]).map(c=>c.text||'').join('');
 }
 const j=await read(await fetch(p.base+'/chat/completions',{method:'POST',headers:headers(p,key),body:JSON.stringify({model:m,messages:[{role:'system',content:system},...messages]})}));
 return j.choices?.[0]?.message?.content||'';
}

export const SYSTEM=`Ты программируешь Telegram-бота в приложении qolk bot. Каждая команда бота — отдельный кусок кода на MicroPython.
Правила:
- print("текст") отправляет сообщение от бота. Одно сообщение = один print. Максимум 30 print за команду.
- Имя команды — это ровно то, что пишет пользователь: "абоба" срабатывает на сообщение "абоба" (без /), а "/start" — на "/start". Слеш является частью имени. Точка входа — команда "/start".
- Команда с именем "*" срабатывает на любое сообщение, не совпавшее с другими командами; в ней input() — весь текст сообщения.
- input() в остальных командах — строка после имени команды ("bet 10" -> "10"). input() не ждёт следующее сообщение.
- Кнопка: print("текст", button=("Название","команда")). Первое — что написано на кнопке, второе — какая команда выполнится (можно с аргументом: "bet 10"). Несколько кнопок: button=[("A","a"),("B","b")].
- print(переменная_файл, "подпись") отправляет файл, загруженный владельцем.
- user_id (строка) и user_name — кто пишет.
- Глобальные переменные общие для всех команд и пользователей и сохраняются (числа, строки, списки, словари). Проверяй: if "coins" not in globals(): coins = {}. Данные игроков храни в словаре по user_id.
- Функции и классы между командами НЕ сохраняются: всё нужное объявляй внутри той же команды.
- Доступны модули random, time, math, json, re. Сети, файлов, pip, sleep-ожиданий и callback-ов нет. Не используй методы str.format с именами, zfill, ljust, rjust.
- Имена команд: без пробелов и двоеточий.
Ответь ТОЛЬКО JSON без пояснений вокруг:
{"reply":"коротко по-русски, что сделано","commands":[{"name":"/start","code":"..."}],"delete":[]}
В commands давай полный код каждой новой или изменённой команды. Неизменённые не повторяй. delete — только если владелец просит удалить.`;

export function parse(text){
 const a=text.indexOf('{'),b=text.lastIndexOf('}');
 let j;try{j=JSON.parse(text.slice(a,b+1))}catch(e){fail('Нейросеть ответила не по формату. Попробуй ещё раз или выбери модель посильнее.')}
 return{reply:String(j.reply||'Готово'),commands:Array.isArray(j.commands)?j.commands:[],delete:Array.isArray(j.delete)?j.delete:[]};
}
