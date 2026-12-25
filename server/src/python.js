import {loadMicroPython} from './vendor/micropython.mjs';
import {PRELUDE} from './prelude.js';

/* wasm: WebAssembly.Module (Cloudflare) или null + url (проверка в Node) */
export async function runPython(payload,wasm,url){
 const opts={heapsize:8*1024*1024,stdout:()=>{},stderr:()=>{}};
 if(wasm)opts.instantiateWasm=(imports,done)=>{WebAssembly.instantiate(wasm,imports).then(i=>done(i));return{}};
 else opts.url=url;
 const mp=await loadMicroPython(opts);
 mp.globals.set('_payload',JSON.stringify(payload));
 mp.runPython(PRELUDE);
 return JSON.parse(mp.globals.get('_result'));
}
