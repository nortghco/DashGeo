// Character select: icons, colors and name. Pictures are in main/assets/icons/
const KIT=(()=>{
const DIR='main/assets/icons/',PER=36;
const TABS=['cube','ship','ball','ufo','wave','robot','spider','swing','trail','death'].filter(t=>KIT_DATA[t]);
const NAMES={cube:'Cube',ship:'Ship',ball:'Ball',ufo:'UFO',wave:'Wave',robot:'Robot',spider:'Spider',swing:'Swing',trail:'Trail',death:'Crash effect'};
const COLORS='#7dff00 #00ff00 #00ff7d #00ffff #007dff #0000ff #7d00ff #ff00ff #ff007d #ff0000 #ff7d00 #ffff00 #ffffff #b900ff #ffb900 #000000 #00c8ff #afafaf #5a5a5a #ff7d7d #00af4b #007d7d #004baf #4b00af #7d007d #af004b #af4b00 #7d7d00 #4baf00 #ff4b00 #963200 #967000 #649600 #009664 #006496 #640096 #960064 #960000 #ffc0de #a1ffbf #ffe09a #c9a4ff #8ce6ff #ffb28a'.split(' ');
const saved=readJSON('kit',{})||{};
const ok=c=>COLORS.includes(c);
const kit={icons:{},c1:ok(saved.c1)?saved.c1:'#00ff00',c2:ok(saved.c2)?saved.c2:'#00ffff',glow:!!saved.glow,name:typeof saved.name==='string'?clean(saved.name):'Player'};
for(const t of TABS){const v=saved.icons&&saved.icons[t];kit.icons[t]=KIT_DATA[t].ids.includes(v)?v:KIT_DATA[t].ids[0]}
let tab='cube',page=0,target='c1';
function clean(s){return[...s].filter(c=>c>=' '&&c<='~').join('').slice(0,16)}
function keep(){save('kit',JSON.stringify(kit));apply()}

// One picture file holds four layers side by side: main color, second color, details, glow
const files={};
function layers(type,id){
  const key=type+id;
  return files[key]=files[key]||new Promise(done=>{const i=new Image();i.onload=()=>done(i);i.onerror=()=>{delete files[key];done(null)};i.src=DIR+type+'/'+id+'.png'});
}
function colored(i,n,color){
  const c=document.createElement('canvas');c.width=c.height=160;
  const x=c.getContext('2d');
  x.drawImage(i,160*n,0,160,160,0,0,160,160);
  x.globalCompositeOperation='multiply';x.fillStyle=color;x.fillRect(0,0,160,160);
  x.globalCompositeOperation='destination-in';x.drawImage(i,160*n,0,160,160,0,0,160,160);
  return c;
}
async function paint(type){
  const i=await layers(type,kit.icons[type]);
  const c=document.createElement('canvas');c.width=c.height=160;
  if(!i)return c;
  const x=c.getContext('2d');
  if(kit.glow)x.drawImage(colored(i,3,kit.c2),0,0);
  x.drawImage(colored(i,1,kit.c2),0,0);
  x.drawImage(colored(i,0,kit.c1),0,0);
  x.drawImage(i,320,0,160,160,0,0,160,160);
  return c;
}
let turn=0;
async function apply(){
  const me=++turn,[cube,ship,ball,ufo,wave]=await Promise.all(['cube','ship','ball','ufo','wave'].map(paint));
  if(me!==turn)return; // a newer choice was made while the pictures loaded
  GD_GAME.setKit({cube,ship,ball,ufo,wave,c1:kit.c1,c2:kit.c2,spark:kit.c1==='#00ff00'&&kit.c2==='#00ffff'?'#1effc0':kit.c2,trail:kit.icons.trail,death:kit.icons.death,frames:KIT_DATA.explosions});
}
let shown=0;
async function preview(){
  const me=++shown,type=tab==='trail'||tab==='death'?'cube':tab,c=await paint(type);
  if(me!==shown)return;
  const x=$('kitPreview').getContext('2d');
  x.clearRect(0,0,320,320);x.imageSmoothingQuality='high';x.drawImage(c,0,0,320,320);
}

// ---- the screen ----
const NS='http://www.w3.org/2000/svg';
const pic=(n,x,y,w,h,ex='')=>`<image href="${DIR}${n}.png" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"${ex}/>`;
const btn=(js,label,body,ex='')=>`<g class="hit corner" onclick="${js}" tabindex="0" role="button" aria-label="${label}"${ex}>${body}</g>`;
function build(){
  const side='main/assets/levels/side.png',art=t=>`<g transform="${t}"><image href="${side}" width="174" height="174"/></g>`;
  const tabs=TABS.map((t,i)=>btn(`KIT.open('${t}')`,NAMES[t],pic(`tab-${t}-off`,272+94.3*i,296,76,77,' class="tOff"')+pic(`tab-${t}-on`,272+94.3*i,296,76,77,' class="tOn"'),` data-tab="${t}"`)).join('');
  const swatches=COLORS.map((c,i)=>btn(`KIT.color('${c}')`,'Color '+(i+1),`<rect x="${317+76*(i%11)}" y="${300+76*Math.floor(i/11)}" width="66" height="66" rx="10" fill="${c}" stroke="#fff" stroke-width="3"/>`,` data-color="${c}"`)).join('');
  const g=document.createElementNS(NS,'g');
  g.id='kit';g.setAttribute('class','win page');g.style.display='none';
  for(const[k,v]of Object.entries({role:'dialog','aria-modal':'true','aria-label':'Character Select'}))g.setAttribute(k,v);
  g.innerHTML=`<rect class="block" width="345" height="219" fill="#979797"/><rect width="345" height="219" fill="url(#kitShade)" pointer-events="none"/><g class="winDim"></g>
<g class="winBody"><g transform="scale(.2352)">
 <g pointer-events="none">${art('translate(0 174) scale(1 -1)')}<g transform="translate(0 111)">${art('translate(0 646)')}${art('translate(1467 646) scale(-1 1)')}</g></g>
 <g id="kitName"></g><rect id="kitCaret" y="66" width="4" height="50" fill="#fff"/>
 <foreignObject x="400" y="46" width="667" height="90"><input id="kitInput" maxlength="16" aria-label="Your name" autocomplete="off" spellcheck="false"></foreignObject>
 <foreignObject x="659" y="132" width="150" height="150" pointer-events="none"><canvas id="kitPreview" width="320" height="320"></canvas></foreignObject>
 <rect x="190" y="263" width="1088" height="5" fill="url(#kitLine)"/>
 <g id="kitGold"></g>${pic('gold',1367,15,50,50)}<g id="kitSilver"></g>${pic('silver',1367,73,50,50)}
 ${btn("show('Shards are not in DashGeo yet')",'Shards',pic('shards',32,162,90,92),' style="filter:grayscale(1) brightness(.7)"')}
 ${btn('KIT.palette(true)','Colors',pic('palette',30,268,94,90))}
 ${btn('KIT.random()','Random character',pic('plus',36,372,82,84))}
 <g transform="translate(0 60)">${tabs}
  <rect x="167" y="409" width="1134" height="293" rx="16" fill="#000" fill-opacity=".32"/><g id="kitGrid"></g>
  ${btn('KIT.turn(-1)','Previous page',pic('left',44,510,80,94))}
  ${btn('KIT.turn(1)','Next page','<g transform="translate(1467 0) scale(-1 1)">'+pic('left',44,510,80,94)+'</g>')}
  <g id="kitDots"></g></g>
 <g id="kitColors" role="dialog" aria-label="Colors" style="display:none"><rect class="block" x="-10" y="-10" width="1500" height="960" fill="#000" fill-opacity=".6"/><rect x="270" y="170" width="927" height="540" rx="24" fill="#2b2b2b" stroke="#fff" stroke-width="4"/>
  ${[['c1','Color 1',330],['c2','Color 2',610]].map(([k,l,x])=>btn(`KIT.target('${k}')`,l,`<rect class="cTab" x="${x}" y="200" width="240" height="70" rx="14" fill="#444" stroke="#fff" stroke-width="3"/><g class="cLabel"></g>`,` data-target="${k}"`)).join('')}
  ${btn('KIT.glow()','Glow','<rect class="cTab" x="890" y="200" width="240" height="70" rx="14" fill="#444" stroke="#fff" stroke-width="3"/><g class="cLabel"></g>',' id="kitGlow" aria-pressed="false"')}
  ${swatches}${btn('KIT.palette(false)','Close colors','<image href="main/assets/levels/ok.png" x="668" y="616" width="130" height="78"/>',' id="kitOk"')}</g>
</g></g>
<g class="hit corner winBack" onclick="closeWindow()" tabindex="0" role="button" aria-label="Back">${pic('pink',5.9,3,19,21)}</g>`;
  $('bursts').before(g);
  const word=GD_GAME.svgWord;
  g.querySelectorAll('.cLabel').forEach((e,i)=>word(e,['Color 1','Color 2','Glow'][i],[450,730,1010][i],235,24));
  // buttons added here need the same Enter and Space keys as the rest of the menu
  g.addEventListener('keydown',e=>{const b=e.target.closest('[role=button]');if(b&&(e.key==='Enter'||e.key===' ')){e.preventDefault();b.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
  const input=$('kitInput');
  input.value=kit.name;
  input.addEventListener('keydown',e=>{if(e.key!=='Escape'&&e.key!=='Tab')e.stopPropagation()});
  input.addEventListener('input',()=>{const v=clean(input.value);if(v!==input.value)input.value=v;kit.name=v;keep();drawName()});
  for(const n of['focus','blur'])input.addEventListener(n,()=>{$('kitCaret').classList.toggle('on',n==='focus');input.setSelectionRange(99,99)});
}
function drawName(){
  const w=GD_GAME.wordWidth(kit.name,48),k=Math.min(1,640/Math.max(1,w));
  GD_GAME.svgWord($('kitName'),kit.name,733,91,48*k);
  $('kitCaret').setAttribute('x',733+w*k/2+4);
}
function grid(){
  const d=KIT_DATA[tab],pages=Math.ceil(d.ids.length/PER);
  page=Math.max(0,Math.min(pages-1,page));
  $('kitGrid').innerHTML=d.ids.slice(page*PER,page*PER+PER).map((id,i)=>{
    const n=page*PER+i,x=214+88.3*(i%12),y=433+88.5*Math.floor(i/12),on=kit.icons[tab]===id;
    return btn(`KIT.pick(${id})`,`${NAMES[tab]} ${id}`,`<rect x="${x-6}" y="${y-6}" width="80" height="80" fill="transparent"/><svg x="${x}" y="${y}" width="68" height="68" viewBox="${n%24*68} ${Math.floor(n/24)*68} 68 68"><image href="${DIR+tab}.png" width="${d.size[0]}" height="${d.size[1]}"/></svg>${on?pic('select',x-8,y-8,84,84):''}`,` aria-pressed="${on}"`);
  }).join('');
  $('kitDots').innerHTML=pages<2?'':Array.from({length:pages},(_,i)=>btn(`KIT.go(${i})`,`Page ${i+1}`,pic(i===page?'dot-on':'dot-off',733-(pages-1)*32.9+i*65.8-23,738,46,47))).join('');
  document.querySelectorAll('#kit [data-tab]').forEach(e=>{e.setAttribute('aria-pressed',e.dataset.tab===tab)});
}
// rebuilding the buttons drops the keyboard focus, so put it back
function redraw(){
  const a=document.activeElement,label=a&&a.closest&&a.closest('#kit')&&a.getAttribute('aria-label');
  grid();
  if(label&&!document.contains(a)){const b=[...document.querySelectorAll('#kit .hit')].find(e=>e.getAttribute('aria-label')===label);if(b)b.focus({focusVisible:false})}
}
function colorsUI(){
  document.querySelectorAll('#kit [data-target]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.target===target));
  document.querySelectorAll('#kit [data-color]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.color===kit[target]));
  $('kitGlow').setAttribute('aria-pressed',kit.glow);
}
build();apply();
return{
  show(){tab='cube';page=Math.floor(KIT_DATA.cube.ids.indexOf(kit.icons.cube)/PER);drawName();grid();preview();
    const coins=readStats().coins;
    GD_GAME.svgWord($('kitGold'),String(coins),1345,41,24);GD_GAME.svgWord($('kitSilver'),'0',1345,99,24);$('kitColors').style.display='none'},
  open(t){tab=t;page=Math.floor(KIT_DATA[t].ids.indexOf(kit.icons[t])/PER);redraw();preview()},
  turn(n){const pages=Math.ceil(KIT_DATA[tab].ids.length/PER);page=(page+n+pages)%pages;redraw()},
  go(n){page=n;redraw()},
  pick(id){kit.icons[tab]=id;keep();redraw();preview()},
  palette(on){$('kitColors').style.display=on?'':'none';colorsUI();(on?$('kitOk'):document.querySelector('#kit [aria-label="Colors"].hit')).focus({focusVisible:false})},
  paletteOpen:()=>$('kitColors').style.display==='',
  target(t){target=t;colorsUI()},
  color(c){kit[target]=c;keep();colorsUI();preview()},
  glow(){kit.glow=!kit.glow;keep();colorsUI();preview()},
  random(){const any=a=>a[Math.floor(Math.random()*a.length)];for(const t of TABS)kit.icons[t]=any(KIT_DATA[t].ids);kit.c1=any(COLORS);kit.c2=any(COLORS);keep();page=Math.floor(KIT_DATA[tab].ids.indexOf(kit.icons[tab])/PER);redraw();preview()},
  data:kit
};
})();
