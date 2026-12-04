// Online levels and the level editor. Levels from the internet are never trusted:
// they are checked here too, and their text is only ever shown as plain text.
const ONLINE=(()=>{
const SERVER=(typeof DASHGEO_SERVER==='string'?DASHGEO_SERVER:'').replace(/\/+$/,'');
const SONG_LIST=[...document.querySelectorAll('.tune')].map(e=>[e.dataset.file.replace(/\.mp3$/,''),e.dataset.name]).filter(([f])=>/^[A-Za-z0-9]+$/.test(f));
// id: [name, height above the bottom of its square]
const PARTS=[[1,'Block',15],[7,'Grid block',15],[5,'Fill (not solid)',15],[40,'Slab',23],[8,'Spike',15],[39,'Small spike',6],[9,'Pit',2],[35,'Yellow pad',2],[140,'Pink pad',2],[67,'Blue pad',2],[36,'Yellow orb',15],[141,'Pink orb',15],[84,'Blue orb',15],[13,'Ship portal',15],[12,'Cube portal',15],[47,'Ball portal',15],[11,'Gravity up',15],[10,'Gravity down',15],[45,'Mirror on',15],[46,'Mirror off',15],[2,'Top edge',15],[3,'Corner',15],[4,'Inner corner',15],[6,'Side edge',15]];
const EXTRA=[[69,'Block piece'],[70,'Block piece'],[71,'Block piece'],[72,'Block piece'],[74,'Block piece'],[75,'Block piece'],[83,'Colored block'],[94,'Block piece'],[62,'Wavy slab',22],[65,'Wavy slab',22],[66,'Wavy slab',22],[68,'Wavy slab',22],[103,'Medium spike',10],[61,'Wavy pit',5],[15,'Rod'],[16,'Rod'],[17,'Rod'],[18,'Decoration'],[19,'Decoration'],[20,'Decoration'],[21,'Decoration'],[41,'Chain'],[110,'Chain'],[48,'Cloud'],[49,'Cloud'],[50,'Pulse'],[51,'Pulse'],[53,'Pulse'],[54,'Pulse'],[73,'Decoration']];
for(const[id,name,up]of EXTRA){
  const f=GD_DATA.frames[id];
  // decorations stand on the bottom of their square
  if(f)PARTS.push([id,name,up||(id>=69&&id<=94&&id!==73?15:Math.max(1,Math.round(f[3]/8-f[5])))]);
}
// the richer set of objects from the later levels: they sit in the middle of their square
const RICH_KINDS={solid:'Block',slope:'Slope',hazard:'Spike',saw:'Saw',pad:'Pad',pinkpad:'Pad',bluepad:'Pad',ring:'Orb',pinkring:'Orb',bluering:'Orb',coin:'Coin',brick:'Brick'};
const PORTAL_KINDS=['cube','ship','ball','ufo','wave','up','down','mirror','unmirror','mini','big','dual','undual','speed0','speed1','speed2','speed3'];
const RICH={};
if(typeof GD_MORE!=='undefined')for(const[key,t]of Object.entries(GD_MORE.types)){
  const id=Number(key);
  if(!Number.isInteger(id)||PARTS.some(q=>q[0]===id)||GD_DATA.frames[String(id)]||!t.s||!t.s.some(q=>q[8]!==3&&GD_MORE.frames[q[0]]))continue;
  const kind=t.h?t.h[0]:'deco';
  RICH[id]=kind;
  PARTS.push([id,(RICH_KINDS[kind]||(PORTAL_KINDS.includes(kind)?'Portal':'Decoration'))+' '+id,15]);
}
const IDS=new Set(PARTS.map(p=>p[0]));
const has=ids=>ids.filter(id=>IDS.has(id));
const richOf=(...kinds)=>Object.keys(RICH).map(Number).filter(id=>kinds.includes(RICH[id]));
const GROUPS=[['Blocks',has([1,2,3,4,5,6,7,69,70,71,72,74,75,83,94]).concat(richOf('solid'))],['Slabs',has([40,62,65,66,68])],['Slopes',richOf('slope')],['Spikes',has([8,39,103]).concat(richOf('hazard'))],['Saws',richOf('saw')],['Pads and orbs',has([36,35,141,140,84,67]).concat(richOf('pad','pinkpad','bluepad','ring','pinkring','bluering'))],['Portals',has([13,12,47,11,10,45,46]).concat(richOf(...PORTAL_KINDS))],['Pits',has([9,61])],['Special',richOf('coin','brick')],['Decorations',has([41,110,15,16,17,18,19,20,21,48,49,50,51,53,54,73]).concat(richOf('deco'))],['Colors',null]].filter(([,ids])=>ids===null||ids.length);
const plain=(s,n)=>String(s==null?'':s).replace(/[^ -~]/g,'').slice(0,n);
const whole=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const isColor=c=>Array.isArray(c)&&c.length===3&&c.every(v=>whole(v,0,255));
function checkLevel(l){
  if(!l||!songOK(l.song)||!isColor(l.sky)||!isColor(l.ground)||!Array.isArray(l.objects)||!l.objects.length||l.objects.length>4000)return null;
  for(const o of l.objects)if(!Array.isArray(o)||o.length!==6||!IDS.has(o[0])||!whole(o[1],0,60000)||!whole(o[2],0,1500)||!whole(o[3],0,1)||!whole(o[4],0,1)||![0,90,180,270].includes(o[5]))return null;
  return{v:1,song:l.song,sky:l.sky.slice(),ground:l.ground.slice(),set:cleanSet(l.set),objects:l.objects.map(o=>o.slice())};
}

// ---- talking to the server ----
// where online levels work; anywhere else the server refuses to answer
const HOME_SITE='https://nortghco.github.io/DashGeo/';
const wrongPlace=()=>Error(location.protocol==='file:'?'Online levels do not work from a file. Play at '+HOME_SITE:'Online levels only work at '+HOME_SITE);
async function api(path,options={}){
  if(!SERVER)throw Error('Online levels are not connected yet.');
  if(location.protocol==='file:')throw Object.assign(wrongPlace(),{known:true});
  let response;
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),30000);
  try{
    response=await fetch(SERVER+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:stop.signal,...options});
    const data=await response.json();
    if(!response.ok)throw Object.assign(data.notAllowed?wrongPlace():Error(plain(data.error,120)||'The server did not answer.'),{known:true});
    return data;
  }catch(e){throw e.known?e:Error(navigator.onLine===false?'You are offline. Check your internet.':e.name==='AbortError'?'The server took too long. Try again.':'Could not reach the server. An ad blocker or your network may be blocking it.')}finally{clearTimeout(timer)}
}
const send=(path,data)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})});

// ---- saved on this device only ----
const drafts=()=>{const d=readJSON('drafts',[]);return Array.isArray(d)?d.filter(x=>x&&typeof x==='object'&&typeof x.id==='string'):[]};
const keys=()=>{const k=readJSON('online-keys',{});return k&&typeof k==='object'&&!Array.isArray(k)?k:{}};
function keepDraft(d){
  const list=drafts().filter(x=>x.id!==d.id);
  list.unshift(d);
  try{localStorage.setItem('dashgeo-drafts',JSON.stringify(list))}catch{say('This browser has no room left to save.')}
}

// ---- small page builder: text always goes in as text, never as HTML ----
function el(tag,props={},...kids){
  const e=document.createElement(tag);
  for(const[k,v]of Object.entries(props)){
    if(k==='on')for(const[n,f]of Object.entries(v))e.addEventListener(n,f);
    else if(k==='class')e.className=v;
    else if(k in e&&k!=='list')e[k]=v;
    else e.setAttribute(k,v);
  }
  e.append(...kids);
  return e;
}
const button=(text,run,cls='')=>el('button',{class:'oBtn '+cls,type:'button',on:{click:run}},text);
let root,body,note,noteTimer,before;
function say(text){note.textContent=text;note.classList.add('on');clearTimeout(noteTimer);noteTimer=setTimeout(()=>note.classList.remove('on'),3500)}
function build(){
  note=el('div',{class:'oNote'});note.setAttribute('role','status');
  body=el('div',{class:'oBody'});
  root=el('div',{class:'oBox'},body,note);
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Online levels');
  root.hidden=true;
  root.addEventListener('keydown',e=>{
    e.stopPropagation(); // typing must not trigger the menu's keys
    if(e.key==='Escape'){e.preventDefault();back()}
    else if(view==='editor')editorKey(e);
  });
  // clicking a button that then disappears must not switch the keys off
  document.addEventListener('keydown',e=>{
    if(view!=='editor'||root.hidden||root.contains(e.target))return;
    if(e.key==='Escape'){e.preventDefault();back()}else editorKey(e);
    e.stopPropagation();
  },true);
  document.addEventListener('keyup',e=>{if(play&&[' ','arrowup','w'].includes(e.key.toLowerCase()))play.hold=false},true);
  document.querySelector('.game').append(root);
}
let view='',back=close;
function page(name,title,goBack,...kids){
  view=name;back=goBack;board=null;
  body.className='oBody o-'+name;
  body.replaceChildren(el('div',{class:'oTop'},button('Back',()=>back(),'small'),el('h2',{},title)),...kids);
  body.querySelector('button').focus({focusVisible:false});
}
function open(){
  if(!root)build();
  before=document.activeElement;
  root.hidden=false;$('menu').inert=true;
  home();
  syncName();
}
// a new name from Character Select goes onto the levels this browser published and onto its drafts
let syncing=false;
async function syncName(){
  const name=typeof KIT!=='undefined'?plain(KIT.data.name,16).trim():'';
  if(syncing||name.length<2||load('online-name','')===name)return;
  syncing=true;
  const all=keys();let done=0,failed=0;
  for(const[id,k]of Object.entries(all)){
    if(!whole(Number(id),1,999999999)||!k||typeof k.key!=='string')continue;
    try{await api(`/levels/${Number(id)}/author`,{method:'POST',headers:{'Content-Type':'application/json','X-Level-Key':k.key},body:JSON.stringify({author:name})});done++}
    catch(e){if(/cannot change/.test(e.message))continue;failed++}
  }
  const old=load('online-name','');
  const ds=drafts().map(d=>!d.author||d.author===old||d.author==='Player'?{...d,author:name}:d);
  try{localStorage.setItem('dashgeo-drafts',JSON.stringify(ds))}catch{}
  if(!failed)save('online-name',name);
  syncing=false;
  if(done)say(`Your ${done===1?'level now shows':done+' levels now show'} the name ${name}.`);
}
function close(){
  root.hidden=true;$('menu').inert=false;view='';
  if(before&&before.focus)before.focus({focusVisible:false});
}

// ---- screens drawn on a 1468 x 826 board that is scaled to fit the window ----
const ART='main/assets/online/',BW=1468,BH=826;
const at=(e,x,y,w,h)=>{Object.assign(e.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});return e};
const pic=(name,x,y,w,h,cls='')=>at(el('img',{class:'oPic '+cls,src:ART+name+'.png',alt:'',draggable:false}),x,y,w,h);
// text in the game's lettering; x is the middle, or the left end when left is true
function word(text,x,y,size,{left=false,max=0,cls=''}={}){
  const t=[...String(text)].filter(c=>GD_DATA.font[c]).join('');
  let w=GD_GAME.wordWidth(t,size);
  if(max&&w>max){size*=max/w;w=max}
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),h=size*2;
  svg.setAttribute('class','oWord '+cls);svg.setAttribute('viewBox',`0 0 ${Math.max(1,w)} ${h}`);
  svg.setAttribute('aria-hidden','true');
  at(svg,left?x:x-w/2,y-h/2,Math.max(1,w),h);
  GD_GAME.svgWord(svg,t,w/2,h/2,size);
  return svg;
}
function hot(label,x,y,w,h,run,...kids){
  const b=at(el('button',{class:'oHot',type:'button',on:{click:run||(()=>{})}},...kids),x,y,w,h);
  b.setAttribute('aria-label',label);
  if(!run){b.disabled=true;b.title='Not available yet'}
  return b;
}
const picHot=(label,name,x,y,w,h,run)=>hot(label,x,y,w,h,run,pic(name,0,0,w,h));
function textHot(text,x,y,w,h,run,kind='01'){
  const b=hot(text,x,y,w,h,run,word(text,w/2,h/2,h*.4,{max:w-44}));
  b.classList.add('oSkin');b.dataset.kind=kind;
  return b;
}
const panel=(x,y,w,h,cls='')=>at(el('div',{class:'oPanel '+cls}),x,y,w,h);
let board=null,resizer=null;
function fit(){
  if(!board)return;
  const k=Math.min(root.clientWidth/BW,root.clientHeight/BH);
  root.style.setProperty('--k',k);
}
function stage(name,title,goBack,corners,arrow,...kids){
  view=name;back=goBack;
  body.className='oBody o-stage';
  board=el('div',{class:'oBoard'},picHot('Back','back-'+arrow,24,17,81,98,()=>back()),...kids);
  const heading=el('h2',{class:'oHide'},title);
  body.replaceChildren(heading,...corners.map(c=>el('img',{class:'oCorner '+c,src:ART+'corner.png',alt:''})),board);
  if(!resizer){resizer=new ResizeObserver(()=>{fit();draw()});resizer.observe(root)}
  fit();
  board.querySelector('button').focus({focusVisible:false});
}
// green and cyan frame around a list
function frame(title,list,empty){
  if(!list.childElementCount&&empty)list.append(el('div',{class:'oEmpty'},word(empty,451,100,30,{max:820})));
  return[list,pic('t-side',243,130,59,580),pic('t-side',1165,130,59,580,'flip'),pic('t-bottom',233,688,1003,110),pic('t-top',227,53,1016,114),word(title,734,96,40,{max:700})];
}
const rowsBox=()=>at(el('div',{class:'oRows'}),283,138,902,578);
const lengthName=s=>s<10?'Tiny':s<30?'Short':s<60?'Medium':s<120?'Long':'XL';
// one brown row: name, three facts with small pictures, and View
function item(name,facts,run,sub){
  const r=el('div',{class:'oEntry'},word(name,34,sub?44:56,38,{left:true,max:650}));
  if(sub)r.append(word(sub,34,92,21,{left:true,max:600,cls:'gold'}));
  facts.forEach(([p,t],i)=>{const x=[32,182,502][i];r.append(pic(p,x,sub?115:107,46,46),word(t,x+54,sub?138:131,21,{left:true,max:[94,252,200][i]}))});
  const b=textHot('View',731,53,154,74,run);b.setAttribute('aria-label','View '+name);
  r.append(b);
  return r;
}

// ---- first screen ----
function home(){
  const tiles=[['Create','create',mine],['Saved','saved',saved],['Scores','highscore'],['Quests','challenge'],['Versus','versus'],
    ['The Map','map'],['Daily','daily',()=>pickOf('Daily level',1,'daily')],['Weekly','weekly',()=>pickOf('Weekly level',7,'weekly')],['Event','event',()=>pickOf('Event level',30,'event')],['Gauntlets','gauntlets'],
    ['Featured','featured',()=>browse('Featured','featured','',home)],['Lists','lists',()=>{const w=window.open('list/hardlist.html','_blank','noopener');if(!w)location.href='list/hardlist.html'}],['Paths','paths'],['Map Packs','mapPacks'],['Search','search',()=>search()]];
  stage('home','Online',close,['tl','bl'],'pink',
    ...tiles.map(([t,p,f],i)=>picHot(t,p,178+231*(i%5),86+231*(i/5|0),197,197,f)),
    picHot('Moderators','lock-open',1384,18,60,83,staffHome),word('Staff',1414,112,16),pic('door3',1372,722,82,110,'gray'));
}
// everyone gets the same pick: it only depends on the date and the most liked levels
async function pickOf(title,days,kind){
  say('Loading...');
  try{
    // a level chosen by a moderator comes first
    const picks=await api('/picks').catch(()=>({})),chosen=picks&&picks[kind];
    if(view!=='home')return;
    if(chosen&&whole(chosen.id,1,999999999)){say(title);return levelPage(chosen,home)}
    const d=await api('/levels?sort=likes&page=0&q='),rows=good(d);
    if(view!=='home')return;
    if(!rows.length)return say('No levels have been published yet.');
    say(title);
    levelPage(rows[Math.floor(Date.now()/864e5/days)%rows.length],home);
  }catch(e){say(e.message)}
}
const good=d=>Array.isArray(d.levels)?d.levels.filter(l=>l&&whole(l.id,1,999999999)):[];

// ---- search ----
let lastSearch='';
function search(){
  const input=at(el('input',{class:'oSearch',maxLength:30,value:lastSearch,autocomplete:'off'}),273,40,536,74);
  input.setAttribute('aria-label','Enter a level, user or ID');
  const hint=word('Enter a level, user or ID',289,78,25,{left:true,cls:'blue'});
  const show=()=>{lastSearch=input.value;hint.style.display=input.value?'none':''};
  input.addEventListener('input',show);
  const go=by=>{show();browse(by?'Users':'Search','new',input.value.trim(),search,by)};
  input.addEventListener('keydown',e=>{if(e.key==='Enter')go('')});
  const quick=[['Downloads','s-down','plays'],['Likes','s-like','likes'],['Sent','s-sent','sent'],['Trending','s-trend','trending'],['Recent','s-recent','new'],['Magic','s-magic','magic'],['Awarded','s-star','awarded'],['Followed','s-follow'],['Friends','s-friends']];
  const faces=[['NA','00'],['Easy','01'],['Normal','02'],['Hard','03'],['Harder','04'],['Insane','05'],['Demon','06'],['Auto','auto']];
  stage('search','Search',home,['bl','br'],'green',
    panel(260,27,940,99),input,hint,
    picHot('Search','long6',844,36,103,80,()=>go('')),picHot('Search users','long5',960,36,103,80,()=>go('author')),picHot('Clear','long7',1082,36,103,80,()=>{input.value='';show();input.focus()}),
    word('Quick Search',732,159,30),panel(260,190,940,297),
    ...quick.map(([t,p,s],i)=>{
      const tw=GD_GAME.wordWidth(t,27),scale=Math.min(1,178/tw),w=tw*scale,left=(292-w-52)/2;
      return hot(t,278+306*(i%3),208+92*(i/3|0),292,79,s?()=>browse(t,s,'',search):null,pic('long4',0,0,292,79),word(t,left,37,27*scale,{left:true}),pic(p,left+w+10,18,40,38));
    }),
    word('Filters',732,520,30),panel(260,545,940,131,'dark'),
    ...faces.flatMap(([t,p],i)=>{const x=318+117.6*i;return[pic('d'+p,x-(p==='06'?39:33),p==='06'?561:565,p==='06'?78:66,p==='06'?72:66,'dim'),word(t,x,649,18,{cls:'dim',max:104})]}),
    panel(260,700,940,90,'dark'),word('Coming Soon!',732,748,36,{cls:'blue'}));
}

// ---- lists from the server ----
let ask=0;
function browse(title,sort,q,from,by='',page=0){
  const list=rowsBox(),again=p=>browse(title,sort,q,from,by,p);
  const prev=picHot('Previous page','back-green',130,364,81,98,()=>again(page-1)),next=picHot('Next page','back-green',1257,364,81,98,()=>again(page+1));
  next.classList.add('flip');prev.hidden=page===0;next.hidden=true;
  list.append(el('div',{class:'oEmpty'},word('Loading...',451,100,30)));
  const me=++ask,num=word(String(page+1),34,34,28);
  stage('browse',title,from,['bl','br'],'green',...frame(title,list),prev,next,at(el('div',{class:'oNum'},num),1388,71,70,70));
  const message=t=>list.replaceChildren(el('div',{class:'oEmpty'},word(t,451,100,30,{max:820})));
  api(`/levels?sort=${sort}&page=${page}&q=${encodeURIComponent(q)}${by?'&by='+by:''}`).then(d=>{
    if(me!==ask||view!=='browse')return;
    const rows=good(d);
    next.hidden=!d.more;
    if(!rows.length)return message('No levels found.');
    list.replaceChildren(...rows.map(l=>onlineItem(l,()=>again(page))));
  }).catch(e=>{if(me===ask&&view==='browse')message(e.message)});
}
const songName=f=>{const s=SONG_LIST.find(x=>x[0]===f);return s?s[1]:isNG(f)?'NG '+f.slice(2):'Unknown song'};
const onlineItem=(l,from)=>{const r=item(plain(l.name,24),[['s-down',String(count(l.plays))],['note',songName(l.song)],['s-like',String(count(l.likes))]],()=>levelPage(l,from),'By '+plain(l.author,16));r.append(...faceOf(l,640,30,56));return r};
const ARTISTS={stereomadness:'ForeverBound',backontrack:'DJVI',polargeist:'Step',dryout:'DJVI',baseafterbase:'DJVI',cantletgo:'DJVI',jumper:'Waterflame',timemachine:'Waterflame',cycles:'DJVI',xstep:'DJVI',clutterfunk:'Waterflame',theoryofeverything:'DJ-Nate',electromanadventures:'Waterflame',clubstep:'DJ-Nate',electrodynamix:'DJ-Nate',hexagonforce:'Waterflame',blastprocessing:'Waterflame',theoryofeverything2:'DJ-Nate',geometricaldominator:'Waterflame',deadlocked:'F-777',fingerdash:'MDK',dash:'MDK'};
const artist=f=>isNG(f)?'Newgrounds':ARTISTS[String(f).toLowerCase()]||'Unknown';
const bestOf=(key,id)=>{const b=readJSON(key,{});return Math.min(100,count(b&&b['online-'+id]))};
const secondsOf=objects=>objects.reduce((n,o)=>Math.max(n,Array.isArray(o)&&Number(o[1])||0),0)/311.58;
const keep=l=>{save('online-saved',JSON.stringify([{id:l.id,name:plain(l.name,24),author:plain(l.author,16),song:plain(l.song,30),plays:count(l.plays),likes:count(l.likes),objects:count(l.objects)},...savedList().filter(x=>x.id!==l.id)].slice(0,50)))};
function levelPage(l,from){
  const name=plain(l.name,24),id=l.id,own=keys()[id],isSaved=savedList().some(x=>x.id===id),me={};
  const nums=v=>count(v).toLocaleString('en-US');
  const act=(kind,done)=>async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await send(`/levels/${id}/${kind}`);say(r.counted?done:'You already did that.');if(r.counted&&kind==='like'){l.likes=count(l.likes)+1;if(here())levelPage(l,from)}}catch(x){say(x.message);b.disabled=false}};
  const here=()=>view==='level'&&board&&board.level===me;
  const bar=(title,y,v,color)=>[word(title,740,y,25),at(el('div',{class:'oBar'},at(el('div',{class:'oFill '+color}),0,0,613*v/100,36)),434,y+20,613,36),word(v+'%',740,y+38,20)];
  const refresh=async e=>{
    const b=e&&e.currentTarget;if(b)b.disabled=true;
    try{const d=await levelInfo(id);if(!here())return;Object.assign(l,{plays:d.plays,likes:d.likes,song:d.song,objects:d.objects,seconds:d.seconds,difficulty:d.difficulty,stars:d.stars,featured:d.featured,sent:d.sent});levelPage(l,from);if(b)say('Updated.')}
    catch(x){if(b){say(x.message);b.disabled=false}}
  };
  // X forgets a saved level, or takes your own level off the server; both ask twice
  let sure=0;
  const remove=picHot(own?'Take down':'Remove from Saved','b-delete',1346,14,116,117,own||isSaved?async()=>{
    if(Date.now()>sure){sure=Date.now()+4000;return say(own?'Click again to take your level offline for everyone.':'Click again to remove it from Saved.')}
    sure=0;
    if(own){
      try{await api('/levels/'+Number(id),{method:'DELETE',headers:{'X-Level-Key':String(own.key)}});const all=keys();delete all[id];save('online-keys',JSON.stringify(all))}catch(e){return say(e.message)}
      for(const d of drafts())if(d.online===id)keepDraft({...d,online:0});
    }
    save('online-saved',JSON.stringify(savedList().filter(x=>x.id!==id)));
    from();say(own?'The level was taken down.':'Removed from Saved.');
  }:null);
  const info=at(el('div',{class:'oInfo',hidden:true},word('Level Info',290,50,36),word(`ID: ${id}`,290,120,26,{cls:'gold'}),word(`Objects: ${nums(l.objects)}`,290,170,26),textHot('Report',60,220,220,78,act('report','Thanks. The level was reported.'),'04'),textHot('OK',300,220,220,78,()=>{info.hidden=true})),444,250,580,330);
  const songButtons=el('div');
  if(isNG(l.song))(async()=>{
    const have=await getSong(l.song);
    songButtons.replaceChildren(...have?[picHot('Delete song','b-trash',692,122,102,103,async()=>{await dropSong(l.song);say('Song removed from this browser.');if(here())levelPage(l,from)})]:[textHot('Open Newgrounds',28,156,290,66,()=>songPage(l.song),'02'),textHot('Add MP3',340,156,250,66,()=>addSong(l.song,()=>{if(here())levelPage(l,from)}))]);
  })();else songButtons.append(picHot('Delete song','b-trash',692,122,102,103,null));
  stage('level',name,from,['bl','br'],'green',
    word(name,740,57,46,{max:1000}),word('By '+plain(l.author,16),740,114,34,{cls:'gold'}),
    ...faceOf(l,469,206,80),
    picHot('Play','b-play',642,183,200,203,()=>playOnline(l,()=>levelPage(l,from))),
    pic('s-down',942,178,56,56),word(nums(l.plays),1016,208,29,{left:true,max:300}),
    pic('s-like',942,250,54,54),word(nums(l.likes),1016,282,29,{left:true,max:300}),
    pic('time',944,328,54,54),word(l.seconds===undefined?'...':lengthName(l.seconds),1016,356,29,{left:true}),
    ...bar('Normal Mode',425,bestOf('online-best',id),'green'),...bar('Practice Mode',511,bestOf('online-practice',id),'cyan'),
    at(el('div',{class:'oSong'},word(songName(l.song),28,46,24,{left:true,max:720}),word('By: '+artist(l.song),28,108,34,{left:true,max:620,cls:'gold'}),songButtons),336,584,808,242),
    remove,picHot('Update','b-update',1346,146,116,117,refresh),picHot('Info','b-info',1346,278,116,117,null),picHot('Scores','b-board',1346,411,116,117,null),
    picHot('Like','b-like',1346,543,116,117,act('like','Thanks for the like!')),
    picHot(isSaved?'Saved':'Save level','b-folder-copy',18,333,116,117,()=>{keep(l);say('Added to Saved.');levelPage(l,from)}),
    ...staffKey()?[textHot('Rate',18,470,116,64,()=>ratePopup(l,from),'02')]:[],
    picHot('Level info','info',53,722,60,60,()=>{info.hidden=!info.hidden;if(!info.hidden)info.querySelector('button').focus({focusVisible:false})}),info);
  board.level=me;
  if(l.seconds===undefined)refresh();
}
async function playOnline(l,done){
  try{
    const d=await api('/levels/'+l.id),level=checkLevel(d.level);
    if(!level)return say('This level cannot be played in this version.');
    send(`/levels/${l.id}/play`).catch(()=>{});
    keep({...l,song:level.song,objects:level.objects.length});
    run(level,plain(d.name,24),'online-'+l.id,null,done);
  }catch(e){say(e.message)}
}

// ---- staff: the owner and moderators ----
// The key stays in this tab only (sessionStorage) and is sent only in the Authorization header.
const FACES=['00','01','02','03','04','05','06','auto'],FACE_NAMES=['NA','Easy','Normal','Hard','Harder','Insane','Demon','Auto'];
let staffMe=null;
const staffKey=()=>{try{return sessionStorage.getItem('dashgeo-staff')||''}catch{return''}};
function signOut(){try{sessionStorage.removeItem('dashgeo-staff')}catch{}staffMe=null}
async function staffApi(path,method='GET',data){
  const key=staffKey();
  if(!key)throw Error('Please sign in first.');
  const options={method,headers:{Authorization:'Bearer '+key}};
  if(data!==undefined){options.headers['Content-Type']='application/json';options.body=JSON.stringify(data)}
  try{return await api(path,options)}
  catch(e){if(/key is not right/.test(e.message))signOut();throw e}
}
async function whoAmI(){
  if(staffMe||!staffKey())return staffMe;
  try{const r=await staffApi('/staff/me');staffMe={role:r.role==='owner'?'owner':'mod',name:plain(r.name,16)}}catch{staffMe=null}
  return staffMe;
}
const faceOf=(l,x,y,size)=>{
  const d=whole(l.difficulty,0,7)?l.difficulty:0,stars=whole(l.stars,1,10)?l.stars:0,f=FACES[d],w=f==='06'?size*1.12:size;
  const out=[pic('d'+f,x-(w-size)/2,y,w,size*(f==='06'?1.03:1),l.featured?'oFeat':''),word(FACE_NAMES[d],x+size/2,y+size+size*.25,size*.3)];
  if(stars)out.push(word(String(stars),x+size/2-size*.12,y+size+size*.62,size*.3),pic('s-star',x+size/2+size*.08,y+size+size*.47,size*.3,size*.3));
  return out;
};
function staffHome(){
  if(!staffKey())return staffLogin();
  stage('staff','Moderators',home,['bl','br'],'green',word('Staff',734,90,56),word('Checking your key...',734,170,28,{cls:'gold'}));
  whoAmI().then(me=>{
    if(view!=='staff')return;
    if(!me)return staffLogin();
    const owner=me.role==='owner';
    stage('staff','Moderators',home,['bl','br'],'green',
      word(owner?'Owner':'Moderator',734,90,56),word('Signed in as '+me.name,734,160,28,{cls:'gold'}),
      word('Open any online level to rate it or pick it for Daily, Weekly or Event.',734,220,22,{max:1100}),
      textHot('Hidden levels',484,280,500,96,hiddenLevels),
      ...owner?[textHot('Moderators',484,396,500,96,modList),textHot('Activity log',484,512,500,96,activity)]:[],
      textHot('Sign out',584,owner?650:420,300,86,()=>{signOut();home();say('Signed out.')},'04'));
  });
}
function staffLogin(){
  const input=at(el('input',{class:'oSearch',type:'password',maxLength:200,autocomplete:'off',spellcheck:false}),334,330,800,84);
  input.setAttribute('aria-label','Your moderator or owner key');
  const go=async()=>{
    const key=input.value.trim();
    if(key.length<16)return say('This key is too short.');
    try{sessionStorage.setItem('dashgeo-staff',key)}catch{return say('This browser cannot keep the key.')}
    input.value='';staffMe=null;
    const me=await whoAmI().catch(()=>null);
    if(!me){signOut();return say('This key is not right.')}
    say('Signed in as '+me.name);staffHome();
  };
  input.addEventListener('keydown',e=>{if(e.key==='Enter')go()});
  stage('staff','Sign in',home,['bl','br'],'green',word('Staff Sign In',734,120,56),
    word('Paste your key. It stays in this tab only and is never shown.',734,250,24,{max:1100}),
    panel(320,316,828,112),input,textHot('Sign in',584,470,300,96,go));
  input.focus();
}
function staffRow(title,sub,...buttons){
  const r=el('div',{class:'oEntry oSmallRow'},word(title,34,44,32,{left:true,max:520}));
  if(sub)r.append(word(sub,34,92,20,{left:true,max:560,cls:'gold'}));
  r.append(...buttons);return r;
}
async function staffList(title,load,make,empty,...extra){
  const list=rowsBox();
  list.append(el('div',{class:'oEmpty'},word('Loading...',451,100,30)));
  stage('stafflist',title,staffHome,['bl','br'],'green',...frame(title,list),...extra);
  try{
    const rows=await load();
    if(view!=='stafflist')return;
    list.replaceChildren(...rows.length?rows.map(make):[el('div',{class:'oEmpty'},word(empty,451,100,30,{max:820}))]);
  }catch(e){if(view==='stafflist')list.replaceChildren(el('div',{class:'oEmpty'},word(e.message,451,100,26,{max:820})))}
}
function hiddenLevels(){
  staffList('Hidden Levels',async()=>(await staffApi('/staff/hidden')).levels.filter(l=>whole(l.id,1,999999999)),l=>staffRow(plain(l.name,24),`ID ${l.id}  by ${plain(l.author,16)}  ${count(l.reports)} reports`,
    textHot('Show',600,32,140,60,async e=>{e.currentTarget.disabled=true;try{await staffApi(`/levels/${l.id}/hide`,'POST',{hidden:false});say('The level is visible again.');hiddenLevels()}catch(x){say(x.message)}}),
    ...staffMe&&staffMe.role==='owner'?[textSure('Delete',752,32,140,60,async()=>{try{await staffApi('/levels/'+l.id,'DELETE');say('Deleted.');hiddenLevels()}catch(x){say(x.message)}})]:[]),
    'No hidden levels.');
}
function modList(){
  const name=at(el('input',{class:'oSearch',maxLength:16,autocomplete:'off',placeholder:'New moderator name'}),300,718,520,70);
  name.setAttribute('aria-label','New moderator name');
  const add=async e=>{
    const b=e.currentTarget;b.disabled=true;
    try{const r=await staffApi('/staff/mods','POST',{name:name.value});showKey(plain(r.name,16),String(r.key))}catch(x){say(x.message);b.disabled=false}
  };
  staffList('Moderators',async()=>(await staffApi('/staff/mods')).mods.filter(m=>whole(m.id,1,999999999)),m=>staffRow(plain(m.name,16),'Added '+new Date(count(m.added)*1000).toLocaleDateString(),
    textSure('Remove',730,32,150,60,async()=>{try{await staffApi('/staff/mods/'+m.id,'DELETE');say('Their key no longer works.');modList()}catch(x){say(x.message)}})),
    'No moderators yet.',name,textHot('Add',840,718,180,70,add));
}
// a new key is shown once: it is kept nowhere else
function showKey(name,key){
  const box=at(el('input',{class:'oSearch oKey',readOnly:true,value:key,spellcheck:false}),234,360,1000,84);
  box.setAttribute('aria-label','The new key for '+name);
  stage('stafflist','New Key',()=>{box.value='';modList()},['bl','br'],'green',word('Key for '+name,734,110,48,{max:1100}),
    word('Copy it now and send it to them privately.',734,210,26,{cls:'gold',max:1100}),word('It will never be shown again. Anyone with it can moderate.',734,260,22,{max:1100}),
    panel(220,346,1028,112),box,
    textHot('Copy',484,500,240,90,async()=>{try{await navigator.clipboard.writeText(key);say('Copied.')}catch{box.select();say('Press Ctrl + C to copy.')}}),
    textHot('Done',744,500,240,90,()=>{box.value='';modList()},'02'));
  box.select();
}
function activity(){
  staffList('Activity Log',async()=>(await staffApi('/staff/log')).log,a=>staffRow(`${plain(a.who,16)}: ${plain(a.action,20)}${whole(a.level_id,1,999999999)?' #'+a.level_id:''}`,`${new Date(count(a.at)*1000).toLocaleString()}  ${plain(a.detail,60)}`),'Nothing has happened yet.');
}
// the rate window on a level's page
function ratePopup(l,from){
  let d=whole(l.difficulty,0,7)?l.difficulty:0,stars=whole(l.stars,0,10)?l.stars:0,featured=!!l.featured;
  const top=board;
  const layer=popup(top,'Rate Level',1100,640,(x,y)=>{
    const faces=FACES.map((f,i)=>{
      const b=hot(FACE_NAMES[i],x+70+122*i,y+120,96,120,()=>{d=i;paint()},pic('d'+f,8,0,80,80),word(FACE_NAMES[i],48,104,18,{max:96}));
      b.classList.add('oChoice');b.dataset.face=i;return b;
    });
    const starText=el('div');at(starText,x+330,y+270,160,80);
    const step=n=>()=>{stars=Math.max(0,Math.min(10,stars+n));paint()};
    const feat=hot('Featured',x+720,y+276,330,70,()=>{featured=!featured;paint()},at(el('img',{class:'oPic',alt:''}),0,2,66,64),word('Featured',90,34,26,{left:true}));
    feat.setAttribute('role','checkbox');
    function paint(){
      faces.forEach(b=>{b.classList.toggle('on',+b.dataset.face===d);b.setAttribute('aria-pressed',+b.dataset.face===d)});
      starText.replaceChildren(word(stars+' stars',80,40,30));
      feat.firstChild.src='main/assets/settings/'+(featured?'check-on':'check-off')+'.png';feat.setAttribute('aria-checked',featured);
    }
    paint();
    const pick=kind=>async e=>{const b=e.currentTarget;b.disabled=true;try{await staffApi('/picks','POST',{kind,id:l.id});say(`Now the ${kind} level.`)}catch(x){say(x.message)}b.disabled=false};
    return[...faces,textHot('-',x+240,y+276,80,70,step(-1)),starText,textHot('+',x+500,y+276,80,70,step(1)),feat,
      // OK saves the rating; the X closes without saving
      textHot('OK',x+80,y+390,300,80,async e=>{const b=e.currentTarget;b.disabled=true;try{await staffApi(`/levels/${l.id}/rate`,'POST',{difficulty:d,stars,featured});Object.assign(l,{difficulty:d,stars,featured:featured?1:0});say(d||stars?`Rated ${FACE_NAMES[d]}, ${stars} stars.`:'Rating removed.');levelPage(l,from)}catch(x){say(x.message);b.disabled=false}}),
      textHot('Daily',x+400,y+390,190,80,pick('daily'),'02'),textHot('Weekly',x+610,y+390,190,80,pick('weekly'),'02'),textHot('Event',x+820,y+390,190,80,pick('event'),'02'),
      textHot(l.sent?'Unsend':'Send',x+400,y+500,190,80,async e=>{const b=e.currentTarget;b.disabled=true;try{await staffApi(`/levels/${l.id}/send`,'POST',{sent:!l.sent});l.sent=l.sent?0:1;say(l.sent?'Sent for rating.':'Removed from Sent.');levelPage(l,from)}catch(x){say(x.message);b.disabled=false}},'05'),
      textSure('Hide level',x+80,y+500,300,80,async()=>{try{await staffApi(`/levels/${l.id}/hide`,'POST',{hidden:true});say('The level is hidden.');from()}catch(x){say(x.message)}})];
  },{ok:false});
  return layer;
}
// asks a second time before doing something that cannot be undone
function textSure(text,x,y,w,h,run){
  let t=0;
  const b=textHot(text,x,y,w,h,()=>{
    const set=s=>{b.replaceChildren(word(s,w/2,h/2,h*.4,{max:w-44}));b.setAttribute('aria-label',s)};
    if(Date.now()<t){t=0;run();return}
    t=Date.now()+4000;set('Sure?');setTimeout(()=>set(text),4000);
  },'04');
  return b;
}

// ---- saved: levels played on this device ----
const savedList=()=>{const s=readJSON('online-saved',[]);return Array.isArray(s)?s.filter(l=>l&&whole(l.id,1,999999999)):[]};
function saved(){
  const list=rowsBox();
  list.append(...savedList().map(l=>onlineItem(l,saved)));
  stage('saved','Saved Levels',home,['bl','br'],'green',...frame('Saved Levels',list,'Levels you play are saved here.'));
}

// ---- my levels ----
function mine(){
  const list=rowsBox(),ds=drafts(),own=Object.entries(keys()).filter(([id,k])=>k&&whole(Number(id),1,999999999));
  for(const d of ds){
    const objects=Array.isArray(d.objects)?d.objects:[],end=objects.reduce((n,o)=>Math.max(n,Array.isArray(o)&&Number(o[1])||0),0);
    list.append(item(plain(d.name,24)||'Unnamed',[['time',lengthName(end/311.58)],['note',songName(d.song)],['info',d.verified&&d.verified===print(d)?'Verified':'Unverified']],()=>draftPage(d)));
  }
  for(const[id,k]of own)list.append(item(plain(k.name,24),[['time','Online'],['note','ID '+id],['info','Published']],async()=>{
    try{levelPage(await levelInfo(Number(id)),mine)}catch(e){say(e.message)}}));
  const n=ds.length+own.length;
  const counter=word(n?`1 to ${n} of ${n}`:'0 levels',0,26,21,{left:true,cls:'gold'});
  counter.style.left='auto';counter.style.right='10px';
  stage('mine','My Levels',home,['bl','br'],'pink',...frame('My Levels',list,'Press New to make a level.'),counter,
    at(el('div',{class:'oNum'},word('1',34,34,28)),1388,71,70,70),
    picHot('Import a level file','import',42,600,68,69,importLevel),word('Import',76,682,18),picHot('Server','server',18,694,117,118,null),
    picHot('New level','new',1330,690,136,137,()=>{
      const names=new Set(drafts().map(d=>d.name));let i=0;
      while(names.has('Unnamed '+i))i++;
      const d={...newDraft(),name:'Unnamed '+i};keepDraft(d);edit(d);
    }));
}
async function levelInfo(id){const d=await api('/levels/'+id),o=d.level&&Array.isArray(d.level.objects)?d.level.objects:[];return{...d,id,song:d.level&&d.level.song,objects:o.length,seconds:secondsOf(o)}}
function draftPage(d){
  playSong();
  loadDraft(d);
  const here=()=>draftPage(ed),ok=ed.verified&&ed.verified===print(ed),own=ed.online&&keys()[ed.online];
  const name=at(el('input',{class:'oName',maxLength:24,value:plain(ed.name,24),autocomplete:'off'}),289,25,882,90);
  name.setAttribute('aria-label','Level name');
  // shown in the game's lettering, except while typing
  let shown=null;
  const draw=()=>{const w=word(plain(ed.name,24)||'Unnamed',730,70,44,{max:800});if(shown)shown.replaceWith(w);shown=w};
  draw();
  name.addEventListener('focus',()=>shown.style.display='none');
  name.addEventListener('input',()=>{ed.name=plain(name.value,24)});
  name.addEventListener('blur',()=>{ed.name=ed.name.trim()||'Unnamed';name.value=ed.name;keepDraft(ed);draw()});
  name.addEventListener('keydown',e=>{if(e.key==='Enter')name.blur()});
  const text=at(el('textarea',{class:'oDesc',maxLength:140,placeholder:'Description [Optional]',value:plain(ed.desc,140)}),289,152,882,154);
  text.setAttribute('aria-label','Description, kept on this device');
  text.addEventListener('input',()=>{ed.desc=plain(text.value.replace(/\s+/g,' '),140);keepDraft(ed)});
  let sure=0;
  stage('draft','My level',()=>{keepDraft(ed);mine()},['bl','br'],'pink',
    panel(289,25,882,90,'soft'),name,shown,panel(289,152,882,154,'soft'),text,
    picHot('Delete','b-delete',1354,12,94,95,()=>{
      if(Date.now()>sure){sure=Date.now()+4000;return say('Click again to delete this level from this device.')}
      try{localStorage.setItem('dashgeo-drafts',JSON.stringify(drafts().filter(x=>x.id!==ed.id)))}catch{}
      mine();
    }),
    picHot('Edit','b-edit',338,368,217,221,showEditor),picHot('Play','b-play',622,368,218,221,()=>test(here)),picHot('Share','b-share',906,368,217,221,publish),
    pic('time',247,663,62,62),word(lengthName(secondsOf(ed.objects)),334,695,29,{left:true,max:150}),
    pic('note',496,663,57,62),word(songName(ed.song),583,695,29,{left:true,max:350}),
    pic('info',957,663,62,62),word(ok?'Verified':'Unverified',1049,695,29,{left:true}),
    word('Version: '+Math.max(1,count(ed.version)),500,788,27,{cls:'gold'}),word('ID: '+(own?ed.online:'na'),964,788,27,{cls:'gold'}),
    hot('Export file',42,570,68,69,exportLevel,pic('import',0,0,68,69,'flip')),word('Export',76,656,20));
}
function exportLevel(){
  const level=checkLevel(ed);
  if(!level)return say('Add some objects first.');
  const a=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify({dashgeo:'level',name:plain(ed.name,24),desc:plain(ed.desc,140),level})],{type:'application/json'})),download:(plain(ed.name,24).replace(/[^A-Za-z0-9 _-]/g,'').trim()||'level')+'.json'});
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function importLevel(){
  const f=el('input',{type:'file',accept:'.json,application/json'});
  f.onchange=async()=>{
    try{
      const file=f.files[0];
      if(!file||file.size>400000)throw 0;
      const d=JSON.parse(await file.text()),level=checkLevel(d.level);
      if(!level)throw 0;
      keepDraft({...newDraft(),name:plain(d.name,24)||'Unnamed',song:level.song,sky:level.sky,ground:level.ground,set:level.set,objects:level.objects,desc:plain(d.desc,140)});
      mine();say('Level imported.');
    }catch{say('This is not a DashGeo level file.')}
  };
  f.click();
}
// ---- playing ----
async function run(level,name,key,onWin,done){
  let songUrl;
  if(isNG(level.song)){
    const file=await getSong(level.song);
    songUrl=file?URL.createObjectURL(file):'';
  }
  stopTune();song.pause();
  root.hidden=true;
  $('menu').style.display='none';document.querySelector('.overlay').style.display='none';
  const scores={progress:0,practice:0};
  const stored=readJSON('online-best',{}),all=stored&&typeof stored==='object'?stored:{};
  const tried=readJSON('online-practice',{}),allPractice=tried&&typeof tried==='object'?tried:{};
  if(key){scores.progress=Math.min(100,count(all[key]));scores.practice=Math.min(100,count(allPractice[key]))}
  GD_GAME.startCustom({name,song:level.song,songUrl,set:level.set,bg:level.set.bg,gr:level.set.gr,start:[level.sky,level.ground],objects:level.objects,colors:[]},{
    ...GAME_HOOKS,
    best:(i,k)=>scores[k],
    setBest(i,k,v){scores[k]=v;if(k==='progress'){if(key){all[key]=v;save('online-best',JSON.stringify(all))}if(v>=100&&onWin)onWin()}else if(key){allPractice[key]=v;save('online-practice',JSON.stringify(allPractice))}},
    addStats(i,add){const st=readJSON('stats',{})||{};for(const k of['jumps','attempts','deaths'])st[k]=count(st[k])+add[k];save('stats',JSON.stringify(st))},
    saveCoins(){},
    settings:go=>go()
  },()=>{
    $('menu').style.display='';document.querySelector('.overlay').style.display='';
    root.hidden=false;$('menu').inert=true;
    if(songUrl)URL.revokeObjectURL(songUrl);
    playSong();done();
  });
}

// ---- editor ----
const BAR=251; // height of the bar at the bottom, on the 1468-wide board
let ed,mode='build',part=1,tab=0,pageNo=0,swipe=false,zoom=1,turn=0,ghost=null,cv,cx,camX=0,camY=0,K=1,undo=[],redo=[],picked=new Set(),box=null,frameId=0,edUI=null,original='';
const atlas=new Image(),backdrop=new Image(),floorPic=new Image();
function newDraft(){return{id:'d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:'My level',author:typeof KIT!=='undefined'?KIT.data.name:'Player',song:SONG_LIST[0][0],sky:[40,62,255],ground:[0,19,200],objects:[],verified:''}}
const print=d=>{const s=cleanSet(d.set),extra=[s.speed,s.mode,...FLAGS.map(f=>s[f[0]])];return JSON.stringify(extra.join()==='1,cube,false,false,false,false'?[d.song,d.objects]:[d.song,d.objects,...extra])}; // what must be beaten before publishing
function edit(d){loadDraft(d);showEditor()}
function loadDraft(d){
  ed={...newDraft(),...d};
  if(!songOK(ed.song))ed.song=SONG_LIST[0][0];
  ed.set=cleanSet(ed.set);
  if(!isColor(ed.sky))ed.sky=[40,62,255];
  if(!isColor(ed.ground))ed.ground=[0,19,200];
  ed.objects=(Array.isArray(ed.objects)?ed.objects:[]).filter(o=>checkLevel({...ed,objects:[o]}));
  undo=[];redo=[];picked=new Set();zoom=1;turn=0;ghost=null;camX=-150;camY=-30;
}
const E='main/assets/editor/';
const epic=(n,x,y,w,h)=>{const p=pic('',x,y,w,h);p.src=E+n+'.png';return p};
const eHot=(label,n,x,y,w,h,run)=>hot(label,x,y,w,h,run,epic(n,0,0,w,h));
function showEditor(){
  if(play)stopTest();
  stopTune();song.pause(); // no menu music while editing
  view='editor';back=()=>play?stopTest():pauseMenu();edUI=null;lastTrail=[];
  cv=el('canvas',{class:'oEdit',tabIndex:0});
  cv.setAttribute('role','img');cv.setAttribute('aria-label','Level editor. Arrow keys move the view.');
  cx=cv.getContext('2d');
  const u={};
  u.trash=eHot('Delete selected','trash',15,0,100,101,()=>removeObjects(picked));
  u.undo=eHot('Undo','undo',138,6,84,85,()=>travel(undo,redo));
  u.redo=eHot('Redo','redo',234,6,84,85,()=>travel(redo,undo));
  u.slider=at(el('input',{class:'oSlide',type:'range',min:0,max:1000,value:0}),456,10,530,72);
  u.slider.setAttribute('aria-label','Position in the level');
  u.slider.addEventListener('input',()=>{camX=-150+u.slider.value/1000*reach();draw()});
  u.count=at(el('div',{class:'oCount'}),556,84,330,30);
  u.play=eHot('Playtest','playtest',18,213,102,103,playtest);
  u.copy=eHot('Copy and paste','copy',1362,108,82,83,duplicate);
  u.deselect=eHot('Deselect','deselect',1362,301,82,83,()=>{picked=new Set();changed()});
  const top=el('div',{class:'oBoard oEdTop'},u.trash,u.undo,u.redo,u.slider,u.count,
    eHot('Level settings','gear',1256,0,92,93,()=>settings()),eHot('Pause','pause',1368,0,92,93,pauseMenu),
    u.copy,eHot('Edit group','group',1266,204,82,83,null),eHot('Edit object','object',1362,204,82,83,null),u.deselect,
    u.play,eHot('Zoom in','zoomin',26,337,84,85,()=>zoomBy(1.25)),eHot('Zoom out','zoomout',26,433,84,85,()=>zoomBy(.8)));
  u.modes=[['build','Build'],['edit','Edit'],['delete','Delete']].map(([k,t],i)=>{
    const b=at(el('button',{class:'oHot oMode',type:'button',on:{click:()=>setMode(k)}},epic('m-'+k,9,6,94,94)),[12,137,12][i],[585,585,715][i],112,108);
    b.setAttribute('aria-label',t);b.dataset.mode=k;return b;
  });
  u.swipe=at(el('button',{class:'oHot oMode',type:'button',on:{click:()=>{swipe=!swipe;mark()}}},word('Swipe',41,41,20,{max:60})),1272,664,82,82);
  u.swipe.setAttribute('aria-label','Swipe');
  u.panel=at(el('div',{class:'oParts2'}),285,585,920,241);
  u.tabs=at(el('div',{class:'oTabs'}),309,522,880,53);
  const line=x=>at(el('div',{class:'oLine'}),x,605,3,200);
  u.layer=at(el('div',{class:'oLayer'}),1176,478,270,60);
  u.layer.append(epic('arrow-cyan',2,10,32,40),epic('arrow-pink',42,6,42,50),at(el('div',{class:'oPanel dark'},word('All',39,28,27)),94,0,78,56),epic('arrow-pink',182,6,42,50),epic('arrow-cyan',234,10,32,40));
  u.layer.children[3].classList.add('flip');u.layer.children[4].classList.add('flip');
  const low=el('div',{class:'oBoard oEdLow'},u.tabs,u.layer,...u.modes,line(264),line(1218),u.panel,u.swipe);
  body.className='oBody o-stage o-ed';
  body.replaceChildren(el('h2',{class:'oHide'},'Editor'),cv,el('div',{class:'oEdBar'}),top,low);
  board=top;edUI=u;
  if(!resizer){resizer=new ResizeObserver(()=>{fit();draw()});resizer.observe(root)}
  fit();setMode(mode);pointer();
  const ready=()=>{if(edUI===u){showPanel();draw()}};
  loadScene();
  if(!(atlas.complete&&atlas.naturalWidth)){atlas.onload=ready;if(!atlas.src)atlas.src='main/game/atlas.png'}
  if(!(atlas2.complete&&atlas2.naturalWidth)){atlas2.onload=ready;if(!atlas2.src)atlas2.src='main/game/atlas2.png'}
  new ResizeObserver(draw).observe(cv);
  changed();cv.focus({preventScroll:true,focusVisible:false});
}
function setMode(m){mode=m;box=null;showPanel();mark();draw()}
function mark(){
  if(!edUI)return;
  edUI.modes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
  edUI.swipe.setAttribute('aria-pressed',swipe);
  for(const b of[edUI.trash,edUI.copy,edUI.deselect])b.disabled=!picked.size;
  edUI.undo.disabled=!undo.length;edUI.redo.disabled=!redo.length;
  if(mode==='edit')edUI.panel.querySelectorAll('button').forEach(b=>b.disabled=!picked.size);
}
function partIcon(id,size){
  const c=at(el('canvas',{width:120,height:120,class:'oPic'}),0,0,size,size),f=GD_DATA.frames[id===9?'9_0':String(id)];
  if(RICH[id]){const[w,h]=richSize(id),k=Math.min(100/w,100/h,3.2);drawRich(c.getContext('2d'),id,60,60,0,0,0,k);return c}
  if(f&&atlas.naturalWidth){const k=Math.min(112/(f[2]/4),112/(f[3]/4),4);sprite(c.getContext('2d'),id,0,60-f[4]*k,60+f[5]*k,0,0,0,k)}
  return c;
}
function cell(label,i,run,...kids){
  const b=at(el('button',{class:'oHot oCell',type:'button',on:{click:run}},...kids),116+115.5*(i%6),3+104*(i/6|0),96,96);
  b.setAttribute('aria-label',label);b.title=label;return b;
}
const EDITS=[['Up','up2',()=>shift(0,30)],['Down','down2',()=>shift(0,-30)],['Left','left2',()=>shift(-30,0)],['Right','right2',()=>shift(30,0)],['Flip sideways','flipX',()=>flip(3)],['Flip up and down','flipY',()=>flip(4)],['A little up','up',()=>shift(0,2)],['A little down','down',()=>shift(0,-2)],['A little left','left',()=>shift(-2,0)],['A little right','right',()=>shift(2,0)],['Turn left','ccw',()=>turnBy(-90)],['Turn right','cw',()=>turnBy(90)]];
function showPanel(){
  const u=edUI;
  if(!u)return;
  u.tabs.style.display=mode==='build'?'':'none';
  if(mode==='edit')u.panel.replaceChildren(...EDITS.map(([t,n,f],i)=>{const im=epic('e-'+n,20,20,56,56);im.style.objectFit='contain';const key={Up:'W',Down:'S',Left:'A',Right:'D','Turn left':'Q','Turn right':'E'}[t],b=cell(t+(key?' ('+key+')':''),i,f,im);if(key)b.append(word(key,80,20,16,{cls:'gold'}));return b}));
  else if(mode==='delete')u.panel.replaceChildren(word('Click an object to delete it',460,70,28,{max:760}),word('Turn on Swipe to delete many',460,130,22,{max:760,cls:'blue'}));
  else{
    u.tabs.replaceChildren(...GROUPS.map(([name,ids],i)=>{
      const icon=ids?partIcon(ids[0],34):word('Col',45,28,20);
      if(ids){icon.style.left=Math.round((Math.floor(880/GROUPS.length)-8-34)/2)+'px';icon.style.top='9px'}
      const b=at(el('button',{class:'oHot oTab',type:'button',on:{click:()=>{if(!ids)return settings();tab=i;pageNo=0;part=ids[0];showPanel()}}},icon),Math.floor(880/GROUPS.length)*i,0,Math.floor(880/GROUPS.length)-8,53);
      b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',i===tab);return b;
    }));
    const ids=GROUPS[tab][1],pages=Math.ceil(ids.length/12);
    const go=n=>{pageNo=(pageNo+n+pages)%pages;showPanel()};
    const arrow=(label,x,n)=>{const b=eHot(label,'arrow-cyan',x,66,54,65,pages>1?()=>go(n):null);if(n>0)b.classList.add('flip');return b};
    u.panel.replaceChildren(arrow('Previous page',2,-1),arrow('Next page',850,1),
      ...ids.slice(pageNo*12,pageNo*12+12).map((id,i)=>{const c=partIcon(id,60);c.style.left=c.style.top='18px';const b=cell(PARTS.find(p=>p[0]===id)[1],i,()=>{part=id;showPanel()},c);b.setAttribute('aria-pressed',id===part);return b}),
      ...Array.from({length:pages},(_,i)=>at(el('div',{class:'oDot'+(i===pageNo?' on':'')}),460-12*pages+24*i,216,12,12)));
  }
  mark();
}
// ---- changing the level ----
function remember(){undo.push(ed.objects);if(undo.length>60)undo.shift();redo=[]}
function travel(from,to){if(!from.length)return;to.push(ed.objects);ed.objects=from.pop();picked=new Set(ed.objects.filter(o=>picked.has(o)));changed()}
function changed(){mark();draw()}
function replace(make){
  const next=new Map();
  for(const o of picked){const n=make(o.slice());if(!whole(n[1],0,60000)||!whole(n[2],0,1500))return say('That is outside the level.');next.set(o,n)}
  if(!next.size)return;
  remember();ed.objects=ed.objects.map(o=>next.get(o)||o);picked=new Set(next.values());changed();
}
const shift=(x,y)=>replace(o=>{o[1]+=x;o[2]+=y;return o});
function middle(){const xs=[...picked].map(o=>o[1]),ys=[...picked].map(o=>o[2]),m=a=>Math.round((a.reduce((n,v)=>Math.min(n,v))+a.reduce((n,v)=>Math.max(n,v)))/2);return picked.size?[m(xs),m(ys)]:[0,0]}
function flip(i){const[mx,my]=middle();replace(o=>{o[i]=1-o[i];if(i===3)o[1]=2*mx-o[1];else o[2]=2*my-o[2];if(o[5]%180){o[5]=(360-o[5])%360}return o})}
function turnBy(a){const[mx,my]=middle(),s=a>0?1:-1;replace(o=>{const x=o[1]-mx,y=o[2]-my;o[1]=mx+s*y;o[2]=my-s*x;o[5]=(o[5]+a+360)%360;return o})}
function removeObjects(set){if(!set.size)return;remember();ed.objects=ed.objects.filter(o=>!set.has(o));picked=new Set([...picked].filter(o=>!set.has(o)));changed()}
function duplicate(){
  if(!picked.size)return;
  if(ed.objects.length+picked.size>4000)return say('A level can have at most 4000 objects.');
  const add=[...picked].map(o=>{const n=o.slice();n[1]=Math.min(60000,n[1]+30);return n});
  remember();ed.objects=ed.objects.concat(add);picked=new Set(add);setMode('edit');changed();
}
function place(x,y){
  if(x<0||y<0||x>=60000||y>1470)return;
  const gx=Math.floor(x/30)*30,gy=Math.floor(y/30)*30,o=[part,gx+15,gy+PARTS.find(p=>p[0]===part)[2],0,0,turn];
  if(o[2]>1500||ed.objects.some(q=>q[0]===o[0]&&q[1]===o[1]&&q[2]===o[2]&&q[5]===o[5]))return;
  if(ed.objects.length>=4000)return say('A level can have at most 4000 objects.');
  ed.objects=ed.objects.concat([o]);picked=new Set([o]);changed();
}
function touched(o,x,y){
  const f=GD_DATA.frames[o[0]===9?'9_0':String(o[0])];
  let[w,h]=RICH[o[0]]?richSize(o[0]):[Math.max(20,f[2]/4),Math.max(20,f[3]/4)];
  if(o[5]%180)[w,h]=[h,w];
  return Math.abs(x-o[1])<=w/2&&Math.abs(y-o[2])<=h/2;
}
const under=(x,y)=>{for(let i=ed.objects.length-1;i>=0;i--)if(touched(ed.objects[i],x,y))return ed.objects[i];return null};
function pointer(){
  let d=null;
  const spot=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/K+camX,(baseY()-(e.clientY-r.top))/K+camY]};
  const act=e=>{
    const[x,y]=spot(e);
    if(mode==='build')place(x,y);
    else if(mode==='delete'){const o=under(x,y);if(o){ed.objects=ed.objects.filter(q=>q!==o);picked.delete(o);changed()}}
    else if(!swipe){const o=under(x,y);picked=new Set(o?(e.shiftKey?[...picked,o]:[o]):[]);changed()}
  };
  cv.addEventListener('pointerdown',e=>{
    e.preventDefault();cv.focus({preventScroll:true,focusVisible:false});
    if(play){play.hold=true;return}
    if(d)return;
    cv.setPointerCapture(e.pointerId);
    d={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button>0,moved:false,from:spot(e),old:ed.objects};
    if(swipe&&!d.pan&&mode!=='edit')act(e);
  });
  cv.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'){ghost=spot(e);draw()}
    if(!d||e.pointerId!==d.id)return;
    if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<7)return;
    d.moved=true;
    if(swipe&&!d.pan){if(mode==='edit'){box=[...d.from,...spot(e)];draw()}else act(e);return}
    pan((d.x-e.clientX)/K,(e.clientY-d.y)/K);d.x=e.clientX;d.y=e.clientY;
  });
  const end=ok=>e=>{
    if(play){play.hold=false;return}
    if(!d||e.pointerId!==d.id)return;
    if(ok&&!d.pan){
      if(!swipe&&!d.moved)act(e);
      else if(swipe&&mode==='edit'){
        if(box){const[a,b,x,y]=box,l=Math.min(a,x),r=Math.max(a,x),t=Math.max(b,y),s=Math.min(b,y);picked=new Set(ed.objects.filter(o=>o[1]>=l&&o[1]<=r&&o[2]>=s&&o[2]<=t))}
        else{const o=under(...spot(e));if(o)picked.add(o);else picked=new Set()}
      }
    }
    box=null;
    if(d.old!==ed.objects){undo.push(d.old);if(undo.length>60)undo.shift();redo=[]}
    d=null;changed();
  };
  cv.addEventListener('pointerup',end(true));cv.addEventListener('pointercancel',end(false));
  cv.addEventListener('pointerleave',()=>{ghost=null;draw()});
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  cv.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey)return zoomBy(e.deltaY<0?1.1:.9);pan((e.shiftKey?0:e.deltaY+e.deltaX)*.8,e.shiftKey?-e.deltaY*.5:0)},{passive:false});
}
// ---- the view ----
const reach=()=>Math.max(1500,ed.objects.reduce((n,o)=>Math.max(n,o[1]),0)+600);
const boardK=()=>Math.min(root.clientWidth/BW,root.clientHeight/BH);
const baseY=()=>cv.clientHeight-BAR*boardK();
function pan(x,y){camX=Math.max(-300,Math.min(60000,camX+x));camY=Math.max(-90,Math.min(1400,camY+y));draw()}
function zoomBy(n){
  const w=cv.clientWidth/2/K,old=zoom;
  zoom=Math.max(.25,Math.min(3,zoom*n));
  camX=Math.max(-300,camX+w-w*old/zoom);draw();
}
function editorKey(e){
  if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||body.querySelector('.oPause'))return;
  if(play){if([' ','arrowup','w'].includes(e.key.toLowerCase())){e.preventDefault();play.hold=true}return}
  // other alphabets: use the place of the key instead
  const k=/^[^\x00-\x7F]$/.test(e.key)?e.code.replace(/^Key|^Digit/,'').toLowerCase():e.key.toLowerCase(),c=e.ctrlKey||e.metaKey;
  const go=f=>{e.preventDefault();f()};
  if(c){if(k==='z')go(()=>e.shiftKey?travel(redo,undo):travel(undo,redo));else if(k==='y')go(()=>travel(redo,undo));else if(k==='d')go(duplicate);return}
  const m={arrowleft:[-60,0],arrowright:[60,0],arrowup:[0,60],arrowdown:[0,-60]}[k];
  if(m)return go(()=>pan(...m));
  const n=e.shiftKey?2:30,s={a:[-1,0],d:[1,0],w:[0,1],s:[0,-1]}[k];
  if(s)return go(()=>picked.size?shift(s[0]*n,s[1]*n):pan(s[0]*60,s[1]*60));
  if(k==='q'||k==='e')return go(()=>{
    if(picked.size)return turnBy(k==='q'?-90:90);
    turn=(turn+(k==='q'?270:90))%360;say('New parts are turned '+turn+' degrees');draw();
  });
  if(k==='1'||k==='2'||k==='3')return go(()=>setMode(['build','edit','delete'][k-1]));
  if((k==='delete'||k==='backspace')&&picked.size)go(()=>removeObjects(picked));
}
const atlas2=new Image(),blackPics=new Map();
function blackOf(f){
  let b=blackPics.get(f);
  if(!b){b=el('canvas',{width:f[2],height:f[3]});const g=b.getContext('2d');g.drawImage(atlas2,f[0],f[1],f[2],f[3],0,0,f[2],f[3]);g.globalCompositeOperation='source-in';g.fillStyle='#000';g.fillRect(0,0,f[2],f[3]);blackPics.set(f,b)}
  return b;
}
function drawRich(c,id,x,y,fx,fy,angle,k){
  const t=GD_MORE.types[id];
  if(!t||!atlas2.naturalWidth)return;
  const r=Math.PI/180,co=Math.round(Math.cos(angle*r)*1e6)/1e6,si=Math.round(Math.sin(angle*r)*1e6)/1e6,ox=fx?-1:1,oy=fy?-1:1;
  const A=co*ox,B=si*ox,C=-si*oy,D=co*oy;
  for(const[fi,cx0,cy0,sx,sy,rot,pfx,pfy,type]of t.s){
    const f=GD_MORE.frames[fi];
    if(type===3||!f)continue; // 3 is glow
    const c2=Math.cos(rot*r),s2=Math.sin(rot*r),ax=(pfx?-1:1)*sx,ay=(pfy?-1:1)*sy;
    const a=c2*ax,b=s2*ax,cc=-s2*ay,dd=c2*ay,lx=cx0,ly=-cy0;
    c.save();
    c.transform((A*a+C*b)*k,(B*a+D*b)*k,(A*cc+C*dd)*k,(B*cc+D*dd)*k,x+(A*lx+C*ly)*k,y+(B*lx+D*ly)*k);
    if(type===2)c.drawImage(blackOf(f),0,0,f[2],f[3],f[6]-f[4]/2,-f[7]-f[5]/2,f[4],f[5]);
    else c.drawImage(atlas2,f[0],f[1],f[2],f[3],f[6]-f[4]/2,-f[7]-f[5]/2,f[4],f[5]);
    c.restore();
  }
}
const richSize=id=>{const h=GD_MORE.types[id].h;return h?[Math.max(20,h[0]==='saw'?h[1]*2:h[1]),Math.max(20,h[0]==='saw'?h[1]*2:h[2])]:[30,30]};
function sprite(c,id,n,x,y,fx,fy,angle,k){
  if(RICH[id])return drawRich(c,id,x,y,fx,fy,angle,k);
  const f=GD_DATA.frames[id===9?'9_'+n%3:String(id)];
  if(!f||!atlas.naturalWidth)return;
  c.save();c.translate(x,y);c.rotate(angle*Math.PI/180);c.scale(fx?-k:k,fy?-k:k);
  c.drawImage(c===cx&&!NOTINT.has(id)?colored():atlas,f[0],f[1],f[2],f[3],f[4]-f[2]/8,-f[5]-f[3]/8,f[2]/4,f[3]/4);c.restore();
}
const NOTINT=new Set([35,36,67,84,140,141,10,11,12,13,45,46,47,5,15,16,17,18,19,20,21,41,48,49,50,51,53,54,73,110]);
let sheet=null;
function colored(){
  const c=ed.set.obj,key=c.join();
  if(key==='255,255,255')return atlas;
  if(sheet&&sheet.key===key)return sheet;
  const t=el('canvas',{width:atlas.naturalWidth,height:atlas.naturalHeight}),g=t.getContext('2d');
  g.drawImage(atlas,0,0);g.globalCompositeOperation='multiply';g.fillStyle=`rgb(${c})`;g.fillRect(0,0,t.width,t.height);g.globalCompositeOperation='destination-in';g.drawImage(atlas,0,0);
  t.key=key;return sheet=t;
}
function loadScene(){
  for(const[im,src]of[[backdrop,'main/game/bg'+ed.set.bg+'.png'],[floorPic,'main/game/ground'+ed.set.gr+'.png']]){im.onload=draw;if(im.getAttribute('src')!==src)im.src=src}
}
const tints={};
function tint(im,c,slot){
  const key=c.join()+im.src;
  if(tints[slot]&&tints[slot].key===key)return tints[slot];
  const t=el('canvas',{width:512,height:512}),g=t.getContext('2d');
  g.drawImage(im,0,0,512,512);g.globalCompositeOperation='multiply';g.fillStyle=`rgb(${c})`;g.fillRect(0,0,512,512);
  t.key=key;return tints[slot]=t;
}
// a green copy of one object, to show that it is selected
const glow=el('canvas'),gg=glow.getContext('2d');
function green(o,n,x,y,k){
  const s=Math.ceil(80*k);
  if(glow.width!==s){glow.width=glow.height=s}
  gg.globalCompositeOperation='source-over';gg.clearRect(0,0,s,s);
  sprite(gg,o[0],n,s/2,s/2,o[3],o[4],o[5],k);
  gg.globalCompositeOperation='source-atop';gg.fillStyle='#00ff30a0';gg.fillRect(0,0,s,s);
  cx.drawImage(glow,x-s/2,y-s/2);
}
function draw(){
  if(frameId||view!=='editor')return;
  frameId=requestAnimationFrame(()=>{
    frameId=0;
    if(view!=='editor'||!cv.clientHeight)return;
    const d=Math.min(1.5,devicePixelRatio||1),w=Math.round(cv.clientWidth*d),h=Math.round(cv.clientHeight*d),bk=boardK();
    if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
    K=2.58*bk*zoom;
    const k=K*d,base=baseY()*d,X=x=>(x-camX)*k,Y=y=>base-(y-camY)*k;
    const sky=ed.sky.map(v=>v*.8|0);
    cx.fillStyle=`rgb(${sky})`;cx.fillRect(0,0,w,h);
    if(backdrop.naturalWidth){
      const t=tint(backdrop,sky,'sky'),s=Math.round(1060*bk*d),y=base-s+camY*.1*k;
      for(let x=-(((camX*.1*k)%s)+s)%s;x<w;x+=s){cx.drawImage(t,x,y,s+1,s);if(y>0)cx.drawImage(t,x,y-s,s+1,s+1)}
    }
    cx.strokeStyle='#0005';cx.lineWidth=Math.max(1,d);cx.beginPath();
    for(let x=Math.floor(camX/30)*30;X(x)<w;x+=30){const p=Math.round(X(x))+.5;cx.moveTo(p,0);cx.lineTo(p,h)}
    for(let y=Math.floor(camY/30)*30-30;Y(y)>0;y+=30){const p=Math.round(Y(y))+.5;cx.moveTo(0,p);cx.lineTo(w,p)}
    cx.stroke();
    if(Y(0)<h){
      cx.fillStyle=`rgb(${ed.ground.map(v=>v*.5|0)})`;cx.fillRect(0,Y(0),w,h-Y(0));
      if(floorPic.naturalWidth){const t=tint(floorPic,ed.ground,'floor'),s=128*k;for(let x=-(((camX*k)%s)+s)%s;x<w;x+=s)cx.drawImage(t,x,Y(0),s+1,s)}
    }
    cx.fillStyle=`rgb(${ed.set.line})`;cx.fillRect(0,Y(0)-d,w,2*d);
    cx.fillStyle='#0f0a';cx.fillRect(X(0),0,d*2,h); // where the level starts
    const to=camX+w/k+80;
    ed.objects.forEach((o,n)=>{
      if(o[1]<camX-80||o[1]>to)return;
      if(picked.has(o))green(o,n,X(o[1]),Y(o[2]),k);else sprite(cx,o[0],n,X(o[1]),Y(o[2]),o[3],o[4],o[5],k);
    });
    if(ghost&&!play&&mode==='build'&&ghost[0]>=0&&ghost[1]>=0){
      cx.globalAlpha=.45;
      sprite(cx,part,0,X(Math.floor(ghost[0]/30)*30+15),Y(Math.floor(ghost[1]/30)*30+PARTS.find(q=>q[0]===part)[2]),0,0,turn,k);
      cx.globalAlpha=1;
    }
    drawTester(k,X,Y);
    if(box){cx.strokeStyle='#0f0';cx.lineWidth=2*d;cx.strokeRect(X(box[0]),Y(box[1]),(box[2]-box[0])*k,(box[1]-box[3])*k)}
    if(edUI)edUI.count.textContent=`${ed.objects.length} objects   ${Math.round(secondsOf(ed.objects))} s`+(picked.size?`   ${picked.size} selected`:'');
    if(edUI&&document.activeElement!==edUI.slider)edUI.slider.value=(camX+150)/reach()*1000;
  });
}
function pauseMenu(){
  if(play)stopTest();
  const open=body.querySelector('.oPause');
  if(open){open.remove();cv.focus({preventScroll:true,focusVisible:false});return}
  let sure=0;
  const keepIt=()=>keepDraft(ed);
  const list=[['Resume',pauseMenu],['Save and Play',()=>{keepIt();test(showEditor)}],['Save and Exit',()=>{keepIt();draftPage(ed)}],['Save',()=>{keepIt();pauseMenu();say('Saved on this device')}],['Export file',exportLevel],['Exit',()=>{
    if(Date.now()>sure){sure=Date.now()+4000;return say('Click again to exit without saving.')}
    const d=drafts().find(x=>x.id===ed.id);d?draftPage(d):mine();
  }]];
  const m=el('div',{class:'oPause'},el('div',{class:'oBoard'},word(plain(ed.name,24)||'Unnamed',734,90,46,{max:900}),...list.map(([t,f],i)=>textHot(t,514,140+96*i,440,80,f)),word(`${ed.objects.length} of 4000 objects   ${Math.round(secondsOf(ed.objects))} seconds`,734,752,24,{cls:'gold'})));
  body.append(m);m.querySelector('button').focus({focusVisible:false});
}
const toHex=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
const fromHex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function field(label,input){return el('label',{class:'oField'},el('span',{},label),input)}
// the settings window, shown over the editor
const SPEED_NAMES=['Slow','Normal','Fast','Very fast','Fastest'],MODES=['cube','ship','ball','ufo','wave'],ALL_MODES=[...MODES,'robot','spider','swing'];
const SCENES=['',...Array.from({length:58},(_,i)=>String(i+2))],GROUNDS=['',...Array.from({length:21},(_,i)=>String(i+2))];
const FLAGS=[['mini','Mini Mode'],['flip','Flip Gravity'],['dual','Dual Mode'],['mirror','Mirror Mode']];
const WHITE=[255,255,255];
function cleanSet(s){
  s=s&&typeof s==='object'?s:{};
  const out={speed:whole(s.speed,0,4)?s.speed:1,mode:MODES.includes(s.mode)?s.mode:'cube',bg:SCENES.includes(s.bg)?s.bg:'',gr:GROUNDS.includes(s.gr)?s.gr:'',line:isColor(s.line)?s.line.slice():WHITE.slice(),obj:isColor(s.obj)?s.obj.slice():WHITE.slice()};
  for(const[k]of FLAGS)out[k]=s[k]===true;
  return out;
}
const isNG=s=>/^NG[0-9]{1,10}$/.test(s);
const songOK=s=>typeof s==='string'&&(isNG(s)||SONG_LIST.some(x=>x[0]===s));
// songs from Newgrounds: the player's own MP3 files, kept only in this browser
function songBox(kind,run){
  return new Promise((done,fail)=>{
    const open=indexedDB.open('dashgeo-songs',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('songs');
    open.onerror=()=>fail(open.error);
    open.onsuccess=()=>{
      const db=open.result,t=db.transaction('songs',kind),r=run(t.objectStore('songs'));
      t.oncomplete=()=>{db.close();done(r.result)};t.onerror=t.onabort=()=>{db.close();fail(t.error)};
    };
  });
}
const getSong=id=>songBox('readonly',s=>s.get(id)).catch(()=>null);
const dropSong=id=>songBox('readwrite',s=>s.delete(id)).catch(()=>{});
function addSong(id,done){
  const f=el('input',{type:'file',accept:'audio/mpeg,.mp3'});
  f.onchange=async()=>{
    const file=f.files[0];
    if(!file)return;
    if(file.size>30e6)return say('This file is too big. The limit is 30 MB.');
    const url=URL.createObjectURL(file),ok=await new Promise(y=>{const a=new Audio();a.onloadedmetadata=()=>y(true);a.onerror=()=>y(false);a.src=url});
    URL.revokeObjectURL(url);
    if(!ok)return say('This file is not a song the browser can play.');
    try{await songBox('readwrite',s=>s.put(file,id));say('Song added.');done()}catch{say('This browser has no room left for the song.')}
  };
  f.click();
}
const songPage=id=>window.open('https://www.newgrounds.com/audio/listen/'+id.slice(2),'_blank','noopener,noreferrer');
const thumb=(kind,v)=>`${E}${kind}/${v||1}.png`;
const speedPic=(n,x,y,h,cls='')=>{const w=[140,132,202,260,276][n]*h/226,p=epic('speed'+n,x-w/2,y,w,h);if(cls)p.classList.add(cls);return p};
// a smaller window on top of the settings window
function popup(top,title,w,h,kids,{ok=true,after}={}){
  const x=(BW-w)/2,y=(BH-h)/2,layer=at(el('div',{class:'oPop'}),0,0,BW,BH);
  const shut=()=>{layer.remove();if(after)after();top.querySelector('button').focus({focusVisible:false})};
  layer.append(at(el('div',{class:'oInfo oSheet'}),x,y,w,h),...title?[word(title,734,y+64,44)]:[],...kids(x,y));
  if(ok)layer.append(textHot('OK',656,y+h-104,156,76,shut));
  else layer.append(hot('Close',x-40,y-40,92,93,shut,epic('close',0,0,92,93)));
  top.append(layer);
  layer.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();shut()}});
  layer.querySelector('button').focus({focusVisible:false});
  return layer;
}
function settings(){
  if(body.querySelector('.oPause'))return;
  const set=ed.set,gold={cls:'gold'};
  const shut=()=>{keepDraft(ed);m.remove();changed();cv.focus({preventScroll:true,focusVisible:false})};
  const swatch=(label,i,get,put)=>{
    const x=366+103.4*i,b=at(el('input',{type:'color',class:'oSwatch'}),x-34,153,68,68);
    b.setAttribute('aria-label',label+' color');
    if(get){b.value=toHex(get());b.addEventListener('input',()=>{put(fromHex(b.value));draw()})}
    else{b.disabled=true;b.value='#888888';b.title='Not available yet'}
    return[word(label,x,130,21),b];
  };
  // the buttons that open the smaller windows
  const speedBtn=hot('',150,104,102,120,()=>pickSpeed()),modeBtn=hot('',158,312,86,86,()=>pickMode());
  const bgBtn=hot('',1200,103,116,116,()=>pickScene('bg')),grBtn=hot('',1200,297,116,116,()=>pickScene('gr'));
  function show(){
    speedBtn.replaceChildren(speedPic(set.speed,51,8,104));speedBtn.setAttribute('aria-label','Speed: '+SPEED_NAMES[set.speed]);
    modeBtn.replaceChildren(epic('mode-'+set.mode+'-on',0,0,86,86));modeBtn.setAttribute('aria-label','Mode: '+set.mode);
    bgBtn.replaceChildren(at(el('img',{class:'oPic oShot',src:thumb('bg',set.bg),alt:''}),0,0,116,116));bgBtn.setAttribute('aria-label','Background '+(set.bg||1));
    grBtn.replaceChildren(at(el('img',{class:'oPic oShot',src:thumb('gr',set.gr),alt:''}),0,0,116,116));grBtn.setAttribute('aria-label','Ground '+(set.gr||1));
    loadScene();draw();
  }
  const board=el('div',{class:'oBoard'}),top=board;
  function pickSpeed(){
    const layer=popup(top,'Select Speed',1020,440,(x,y)=>[0,1,2,3,4].map(n=>{
      const b=hot(SPEED_NAMES[n]+' speed',x+30+192*n,y+140,180,150,()=>{set.speed=n;layer.querySelectorAll('[data-speed]').forEach(q=>{q.classList.toggle('on',+q.dataset.speed===n);q.setAttribute('aria-pressed',+q.dataset.speed===n)});show()},speedPic(n,90,10,130));
      b.dataset.speed=n;b.classList.add('oChoice');if(n===set.speed)b.classList.add('on');b.setAttribute('aria-pressed',n===set.speed);return b;
    }),{after:show});
  }
  function pickMode(){
    const layer=popup(top,'Select Mode',980,440,(x,y)=>ALL_MODES.map((k,i)=>{
      const ok=MODES.includes(k),b=hot(ok?'Start as '+k:k+' (not available yet)',x+80+108*i,y+176,86,86,ok?()=>{set.mode=k;mark()}:null,epic('mode-'+k+(k===set.mode?'-on':''),0,0,86,86));
      b.dataset.mode=k;return b;
    }),{after:show});
    function mark(){layer.querySelectorAll('[data-mode]').forEach(b=>{b.firstChild.src=E+'mode-'+b.dataset.mode+(b.dataset.mode===set.mode?'-on':'')+'.png';b.setAttribute('aria-pressed',b.dataset.mode===set.mode)})}
    mark();
  }
  function pickOptions(){
    const S='main/assets/settings/';
    popup(top,'',660,540,(x,y)=>{
      const rows=FLAGS.map(([k,label],i)=>{
        const b=hot(label,x+100,y+56+96*i,460,76,()=>{set[k]=!set[k];paint()},at(el('img',{class:'oPic',alt:'',src:S+(set[k]?'check-on':'check-off')+'.png'}),0,4,70,68),word(label,100,38,26,{left:true}));
        b.setAttribute('role','checkbox');const paint=()=>{b.setAttribute('aria-checked',set[k]);b.firstChild.src=S+(set[k]?'check-on':'check-off')+'.png'};paint();return b;
      });
      const who=at(el('input',{class:'oId',maxLength:16,value:plain(ed.author,16),autocomplete:'off'}),x+300,y+440,300,64);
      who.setAttribute('aria-label','Your name');who.addEventListener('input',()=>ed.author=plain(who.value,16));
      return[...rows,word('Your name:',x+190,y+472,25,gold),who];
    },{ok:false});
  }
  function pickScene(kind){
    const list=kind==='bg'?SCENES:GROUNDS,per=10;
    popup(top,kind==='bg'?'Select Background':'Select Ground',1100,kind==='bg'?760:540,(x,y)=>list.map((v,i)=>{
      const row=i/per|0,inRow=Math.min(per,list.length-row*per),left=x+(1100-inRow*98)/2;
      const b=hot((kind==='bg'?'Background ':'Ground ')+(v||1),left+98*(i%per)+8,y+112+90*row,72,72,()=>{set[kind]=v;b.parentNode.querySelectorAll('.oChoice').forEach(q=>q.classList.toggle('on',q===b));show()},at(el('img',{class:'oPic oShot',src:thumb(kind,v),alt:'',loading:'lazy'}),0,0,72,72));
      b.classList.add('oChoice','oTile');if(v===set[kind])b.classList.add('on');return b;
    }),{after:show});
  }
  const song=at(el('div',{class:'oSongBox'}),321,459,814,226);
  const normal=textHot('Normal',780,402,140,48,()=>{custom=false;if(isNG(ed.song))ed.song=SONG_LIST[0][0];showSong()}),other=textHot('Custom',940,402,140,48,()=>{custom=true;showSong()});
  let custom=isNG(ed.song);
  async function showSong(){
    normal.dataset.kind=custom?'04':'01';other.dataset.kind=custom?'01':'04';
    if(!custom){
      const i=Math.max(0,SONG_LIST.findIndex(s=>s[0]===ed.song)),go=n=>{ed.song=SONG_LIST[(i+n+SONG_LIST.length)%SONG_LIST.length][0];showSong()};
      const l=hot('Previous song',60,82,46,66,()=>go(-1),epic('e-left',0,0,46,66)),r=hot('Next song',706,82,46,66,()=>go(1),epic('e-right',0,0,46,66));
      return song.replaceChildren(l,r,word(String(i+1).padStart(2,'0')+': '+SONG_LIST[i][1],407,115,38,{max:560}));
    }
    const id=at(el('input',{class:'oId',inputMode:'numeric',maxLength:10,autocomplete:'off',placeholder:'Newgrounds Song ID',value:isNG(ed.song)?ed.song.slice(2):''}),190,22,434,78);
    id.setAttribute('aria-label','Newgrounds song ID');
    const state=at(el('div',{class:'oState'}),20,104,774,30),page=textHot('Open Newgrounds',130,144,270,62,()=>songPage(ed.song),'02'),file=textHot('Add MP3',430,144,250,62,()=>addSong(ed.song,check));
    async function check(){
      const ok=isNG(ed.song),now=ed.song;
      page.disabled=file.disabled=!ok;
      const have=ok&&await getSong(now);
      if(now===ed.song)state.textContent=!ok?'Type the number from the song\'s Newgrounds page.':have?'Song ready!':'Download the song from Newgrounds, then add the MP3 here.';
    }
    id.addEventListener('input',()=>{id.value=id.value.replace(/\D/g,'');const n=Number(id.value);ed.song=n?'NG'+n:SONG_LIST[0][0];check()});
    song.replaceChildren(id,state,page,file);check();
  }
  board.append(at(el('div',{class:'oInfo oSheet'}),84,20,1288,774),
    word('Speed:',201,72,27,gold),speedBtn,word('Mode:',201,275,27,gold),modeBtn,
    word('Options:',201,470,27,gold),eHot('Options','gear2',154,508,92,95,pickOptions),
    word('Select Color',732,78,40,gold),
    ...swatch('BG:',0,()=>ed.sky,c=>ed.sky=c),...swatch('G1:',1,()=>ed.ground,c=>ed.ground=c),...swatch('G2:',2),...swatch('Line:',3,()=>set.line,c=>set.line=c),...swatch('3DL:',4),...swatch('Obj:',5,()=>set.obj,c=>set.obj=c),...swatch('MG:',6),...swatch('MG2:',7),
    word('BG:',1258,72,27,gold),bgBtn,word('G:',1258,266,27,gold),grBtn,
    word('Select Song:',553,430,38,gold),normal,other,song,textHot('OK',650,698,156,76,shut));
  const m=el('div',{class:'oPause'},board);
  body.append(m);show();showSong();m.querySelector('button').focus({focusVisible:false});
}
// ---- playing the level inside the editor ----
let play=null;
function playtest(){
  if(play)return stopTest();
  // an empty level can be tried too: the player runs until you stop
  const level=ed.objects.length?checkLevel(ed):{song:ed.song,sky:ed.sky,ground:ed.ground,set:cleanSet(ed.set),objects:[]};
  if(!level)return say('This level has a problem. Try removing the last object.');
  GD_GAME.loadCustom({name:'Test',song:level.song,start:[level.sky,level.ground],objects:level.objects,colors:[],set:level.set,endless:!level.objects.length});
  stopTune();song.pause();
  play={p:GD_GAME.startState(level.set),hold:false,left:0,last:performance.now(),trail:[],music:new Audio(),url:'',end:0,keep:[camX,camY],steps:0};
  const tune=play,start=src=>{if(play!==tune||!src)return;tune.music.src=src;tune.music.volume=typeof GAME_HOOKS.volume==='function'?GAME_HOOKS.volume():1;if(typeof GAME_HOOKS.musicOn!=='function'||GAME_HOOKS.musicOn())tune.music.play().catch(()=>{})};
  if(isNG(level.song))getSong(level.song).then(f=>{if(f&&play===tune){tune.url=URL.createObjectURL(f);start(tune.url)}});
  else start('main/song/'+level.song+'.mp3');
  picked=new Set();box=null;ghost=null;
  body.classList.add('oTesting');
  edUI.play.firstChild.src=E+'stop.png';edUI.play.setAttribute('aria-label','Stop playtest');
  cv.focus({preventScroll:true,focusVisible:false});
  requestAnimationFrame(tick);
}
function tick(now){
  const t=play;
  if(!t||view!=='editor')return;
  const p=t.p;
  t.left+=Math.min(.1,(now-t.last)/1000);t.last=now;
  while(t.left>=1/240&&!p.dead&&!p.won){
    GD_GAME.step(p,t.hold);t.left-=1/240;
    if(++t.steps%6===0){t.trail.push([p.x,p.y]);if(t.trail.length>900)t.trail.shift()}
  }
  // the view follows the player
  const vw=cv.clientWidth/K,vh=baseY()/K;
  camX=p.x-vw*.35;
  if(p.y-camY>vh-90)camY=p.y-vh+90;else if(p.y-camY<60)camY=Math.max(-90,p.y-60);
  if(p.dead||p.won){if(!t.end)t.end=now;if(now-t.end>(p.won?1200:600))return stopTest(true)}
  draw();
  requestAnimationFrame(tick);
}
function stopTest(keepView){
  const t=play;
  if(!t)return;
  play=null;t.music.pause();if(t.url)URL.revokeObjectURL(t.url);
  if(!keepView)[camX,camY]=t.keep;
  lastTrail=t.trail;
  body.classList.remove('oTesting');
  edUI.play.firstChild.src=E+'playtest.png';edUI.play.setAttribute('aria-label','Playtest');
  if(t.p.won)say('You reached the end!');
  changed();
}
let lastTrail=[];
function drawTester(k,X,Y){
  const t=play,trail=t?t.trail.concat([[t.p.x,t.p.y]]):lastTrail;
  if(trail.length>1){
    cx.strokeStyle=t?'#ffffffaa':'#ffffff66';cx.lineWidth=2*Math.min(1.5,devicePixelRatio||1);cx.beginPath();
    trail.forEach(([x,y],i)=>i?cx.lineTo(X(x),Y(y)):cx.moveTo(X(x),Y(y)));cx.stroke();
  }
  if(!t||t.p.dead)return;
  for(const q of[t.p,t.p.two].filter(Boolean)){
    const f=GD_DATA.frames[q.ship?'ship':q.ball?'ball':'cube'],s=(q.mini?.6:1)*k;
    cx.save();cx.translate(X(q.x),Y(q.y));cx.rotate(q.rot||0);cx.scale(s,s*q.g);
    if(q.ship){const c=GD_DATA.frames.cube;cx.drawImage(atlas,c[0],c[1],c[2],c[3],-c[2]/16,-9-c[3]/16,c[2]/8,c[3]/8)}
    cx.drawImage(atlas,f[0],f[1],f[2],f[3],f[4]-f[2]/8,(q.ship?4:0)-f[5]-f[3]/8,f[2]/4,f[3]/4);
    cx.restore();
  }
}
function test(done){
  if(!ed.objects.length)return say('Add some objects first.');
  keepDraft(ed);
  const d=ed,mark=print(d);
  run(checkLevel(d),plain(d.name,24)||'My level','',()=>{d.verified=mark;keepDraft(d)},()=>{done();if(d.verified===print(d))say('You beat it! You can publish it now.')});
}
async function publish(e){
  const level=checkLevel(ed);
  if(!level)return say('Add some objects first.');
  if(ed.verified!==print(ed))return say('Beat your level in Test (not practice) before publishing.');
  if(!SERVER)return say('Online levels are not connected yet.');
  const b=e.currentTarget;b.disabled=true;
  try{
    const r=await send('/levels',{name:plain(ed.name,24),author:plain(ed.author,16),level});
    const all=keys();all[r.id]={name:plain(ed.name,24),key:plain(r.key,64)};save('online-keys',JSON.stringify(all));
    ed.version=ed.online?Math.max(1,count(ed.version))+1:1;ed.online=count(r.id);keepDraft(ed);
    if(view==='draft')draftPage(ed);
    say(`Published as level #${r.id}!`);
  }catch(x){say(x.message)}
  b.disabled=false;
}
// the menu song stays off while the editor is open
return{open,quiet:()=>view==='editor'&&root&&!root.hidden};
})();
