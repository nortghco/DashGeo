// .dash files: saves and levels packed into a file that is not plain text.
// Layout: "DASH", version, kind, flags, 12-byte IV, then the AES-GCM sealed JSON (deflated when the browser can).
// The key ships with the game, so this stops files being read or edited by hand and makes any changed
// or damaged file refuse to open; it is not a secret from someone who reads this code.
// Old .json files still open, so saves made before .dash keep working.
const DASH_FILE=(()=>{
const MAGIC=[0x44,0x41,0x53,0x48]; // "DASH"
const VERSION=1;
const KINDS={save:1,level:2};
const DEFLATED=1;
const HEAD=MAGIC.length+3,IV=12;
const MAX_JSON=2e6; // a deflated file may not grow past this when opened
let keyPromise;
function key(){
  if(!globalThis.crypto||!crypto.subtle)return Promise.reject(new Error('locked files need https'));
  return keyPromise||=crypto.subtle.digest('SHA-256',new TextEncoder().encode('DashGeo .dash file key, version 1'))
    .then(raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']));
}
const canDeflate=typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
async function deflate(bytes){return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())}
async function inflate(bytes){
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts=[];let size=0;
  for(;;){
    const{done,value}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>MAX_JSON){reader.cancel();throw new Error('too big')}
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
// kind is 'save' or 'level'; gives a Blob ready to download
async function pack(kind,value){
  let body=new TextEncoder().encode(JSON.stringify(value));
  const flags=canDeflate?DEFLATED:0;
  if(flags&DEFLATED)body=await deflate(body);
  const head=new Uint8Array([...MAGIC,VERSION,KINDS[kind],flags]);
  const iv=crypto.getRandomValues(new Uint8Array(IV));
  // the header is sealed in too, so a level cannot be passed off as a save or the other way round
  const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:head},await key(),body);
  return new Blob([head,iv,sealed],{type:'application/octet-stream'});
}
// gives back the stored value, or throws if the file is not a good file of this kind
async function unpack(kind,file){
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!MAGIC.every((b,i)=>bytes[i]===b))return JSON.parse(new TextDecoder().decode(bytes)); // an old .json file
  const head=bytes.subarray(0,HEAD);
  if(head[4]!==VERSION||head[5]!==KINDS[kind]||bytes.length<HEAD+IV+16)throw new Error('not this kind of file');
  let body=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(HEAD,HEAD+IV),additionalData:head},await key(),bytes.subarray(HEAD+IV)));
  if(head[6]&DEFLATED)body=await inflate(body);
  return JSON.parse(new TextDecoder().decode(body));
}
function download(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
return{pack,unpack,download,accept:'.dash,.json'};
})();
