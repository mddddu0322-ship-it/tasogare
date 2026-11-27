import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {join,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeFileSync,readFileSync,renameSync,unlinkSync,mkdirSync,readdirSync,existsSync,statSync} from 'node:fs';
const script=join(dirname(fileURLToPath(import.meta.url)),'storage-transfer.mjs');
export function createPersistence(dataDir){
 const enabled=!!process.env.TASOGARE_STORAGE_URL&&!!process.env.TASOGARE_STORAGE_KEY;
 if(process.env.NODE_ENV==='production'&&!enabled)throw Error('Production requires durable storage');
 function key(p){const rel=relative(dataDir,p).replaceAll('\\','/');if(rel==='.chatgpt-subscriptions.json')return 'subscriptions.json';if(/^[a-f0-9]{8}\.json$/.test(rel))return 'book-'+rel;if(/^pdfs\/[a-f0-9]{8}\.pdf$/.test(rel))return 'pdf-'+rel.slice(5);if(/^words\/[a-f0-9]{8}\.json$/.test(rel))return 'words-'+rel.slice(6);throw Error('Invalid persistent file');}
 function path(n){if(n==='subscriptions.json')return join(dataDir,'.chatgpt-subscriptions.json');if(/^book-[a-f0-9]{8}\.json$/.test(n))return join(dataDir,n.slice(5));if(/^pdf-[a-f0-9]{8}\.pdf$/.test(n))return join(dataDir,'pdfs',n.slice(4));if(/^words-[a-f0-9]{8}\.json$/.test(n))return join(dataDir,'words',n.slice(6));return null;}
 function call(op,name='',file=''){if(!enabled)return '';return execFileSync(process.execPath,[script,op,name,file],{encoding:'utf8',timeout:100000,maxBuffer:1024*1024,stdio:['ignore','pipe','pipe']});}
 function upload(p,src){if(enabled)call('put',key(p),src);}
 function write(p,data,opts){const tmp=p+'.persist-tmp';try{writeFileSync(tmp,data,opts);upload(p,tmp);renameSync(tmp,p);}catch(e){try{unlinkSync(tmp);}catch{}throw Error('Persistent write failed');}}
 function move(src,p){upload(p,src);renameSync(src,p);}
 function remove(p){if(enabled)call('delete',key(p));if(existsSync(p))unlinkSync(p);}
 function restore(){if(!enabled)return;call('setup');const probe='probe-'+randomUUID().replaceAll('-','')+'.txt',local=join(dataDir,'.storage-probe'),proof=randomUUID();writeFileSync(local,proof);try{call('put',probe,local);unlinkSync(local);call('get',probe,local);if(readFileSync(local,'utf8')!==proof)throw Error('Storage probe mismatch');call('delete',probe);}finally{try{unlinkSync(local);}catch{}}
 const names=JSON.parse(call('list')).names;const wanted=new Set();for(const name of names){const p=path(name);if(!p)continue;wanted.add(p);mkdirSync(dirname(p),{recursive:true});const tmp=p+'.restore-tmp';call('get',name,tmp);renameSync(tmp,p);}
 // Remote storage is authoritative. Remove stale persistent files, never unrelated files.
 for(const dir of [dataDir,join(dataDir,'pdfs'),join(dataDir,'words')])for(const n of readdirSync(dir)){const p=join(dir,n);if(!statSync(p).isFile())continue;try{key(p);}catch{continue;}if(!wanted.has(p))unlinkSync(p);}
 console.log('Persistent storage verified; restored '+wanted.size+' files');
 }
 return {write,move,remove,restore,enabled};
}
