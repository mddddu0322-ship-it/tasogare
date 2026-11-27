import {readFileSync,writeFileSync} from 'node:fs';
const [op,name,path]=process.argv.slice(2);
const endpoint=process.env.TASOGARE_STORAGE_URL,secret=process.env.TASOGARE_STORAGE_KEY;
const url=new URL(endpoint);url.searchParams.set('op',op);if(name)url.searchParams.set('name',name);
const opts={method:({setup:'POST',list:'GET',get:'GET',put:'PUT',delete:'DELETE'})[op],headers:{'x-tasogare-key':secret},signal:AbortSignal.timeout(90000)};
if(op==='put'){opts.body=readFileSync(path);opts.headers['content-type']='application/octet-stream';}
try{const r=await fetch(url,opts);if(!r.ok)throw Error(op+' failed HTTP '+r.status);if(op==='get')writeFileSync(path,Buffer.from(await r.arrayBuffer()));else if(op==='list')process.stdout.write(JSON.stringify(await r.json()));}catch(e){console.error('Persistent storage:',e.message);process.exitCode=1;}
