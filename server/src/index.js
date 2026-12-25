/* qolk — сервер ботов. Cloudflare Worker + Durable Object.
   Секрет PASSWORD задаётся только в панели Cloudflare. */
import wasm from './vendor/micropython.wasm';
import {Hub as Base} from './hub.js';
import {runPython} from './python.js';

export class Hub extends Base{
 constructor(ctx,env){super(ctx,env,p=>runPython(p,wasm))}
}

export default{
 async fetch(req,env){
  try{return await env.HUB.get(env.HUB.idFromName('main')).fetch(req)}
  catch(e){
   /* Telegram получает 200, чтобы не повторять зависшую команду бесконечно */
   if(new URL(req.url).pathname.startsWith('/tg/'))return new Response('ok');
   return new Response(JSON.stringify({error:'Команда зависла или сервер упал. Проверь, нет ли бесконечного цикла.'}),{status:500,headers:{'content-type':'application/json','access-control-allow-origin':'*'}});
  }
 }
};
