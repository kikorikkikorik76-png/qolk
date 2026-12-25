import {runPython} from './src/python.js';
const url=new URL('./src/vendor/micropython.wasm',import.meta.url).pathname;
let vars={peremennaya:JSON.stringify({$:'f',id:'abc',name:'a.png',size:3,mime:'image/png'})};
const run=async(code,args='')=>{const r=await runPython({code,args,vars,user_id:'1',user_name:'Я'},null,url);vars=r.vars;console.log(JSON.stringify(r));return r};
await run('count=0\nprint("привет", input(), button="команда")','мир');
await run('import random\ncount+=1\nd={1:(2,3)}\ndef f(x): return x*2\nprint(f"n={count} {f(count)}")\nperemennaya\nprint(peremennaya,"hui")');
await run('print(count, d)\n1/0');
await run('def (');
