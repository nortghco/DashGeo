// The game engine. Distances are game units: one block is 30.
const GD_GAME=(()=>{
const SPEED=311.58,STEP=1/240,UNIT=STEP*54,GRAV=.958199,JUMP=11.180032,FALL=1.916398;
const rad=Math.PI/180,SOLID=new Set([1,2,3,4,6,7,40,62,65,66,68,69,70,71,72,74,75,83,94]),HALF=new Set([62,65,66,68]),PORTAL={10:'down',11:'up',12:'cube',13:'ship',47:'ball',45:'mirror',46:'unmirror'};
const HAZARD={8:[6,12],9:[9,10.8],39:[6,5.6],103:[4,7.6],61:[9,7.2]};
// ---- level ----
let richNow=false;
function boxFor(o){
  const H=(GD_MORE.types[o.id]||{}).h;
  if(!H)return;
  let[k,w,h,ox,oy]=H;
  const c=Math.round(Math.cos(o.turn*rad)*1e6)/1e6,s=Math.round(Math.sin(o.turn*rad)*1e6)/1e6;
  if(o.fx)ox=-ox;if(o.fy)oy=-oy;
  const x=o.x+ox*c+oy*s,y=o.y-ox*s+oy*c;
  if(k==='saw'){boxes.push({k,l:x-w,r:x+w,b:y-w,t:y+w,x,y,rad:w,n:o.n});return}
  if(Math.abs(s)>.9)[w,h]=[h,w];
  const box={k,l:x-w/2,r:x+w/2,b:y-h/2,t:y+h/2,y,coin:o.coin,n:o.n};
  if(k==='slope'){
    // where the square corner of the triangle ends up after flipping and turning
    let cx=o.fx?-1:1,cy=o.fy?1:-1;
    [cx,cy]=[cx*c+cy*s,-cx*s+cy*c];
    box.under=cy<0;
    const up=box.under===(cx>0);
    box.m=(up?1:-1)*h/w;box.y0=up?box.b:box.t;
  }
  boxes.push(box);
}

let level=-1,lv,objs=[],deco=[],front=[],portals=[],END=0,cells=[],boxes=[];
const CELL=100,DECO=new Set([5,15,16,17,18,19,20,21,41,48,49,50,51,53,54,58,73,110]),isDeco=id=>DECO.has(id),SHINE=new Set([18,19,20,21,41,48,49,110]);
function load(n){
  if(level===n)return;
  level=n;lv=GD_DATA.levels[n];
  objs=lv.objects.map(([id,x,y,fx=0,fy=0,turn=0,coin=0,ch=0],n)=>({id,x,y,fx,fy,turn,coin,ch,n}));
  END=lv.endless?Infinity:objs.reduce((m,o)=>Math.max(m,o.x),0)+340;
  boxes=[];cells=[];
  // objects from the richer set (the later levels) can be used in any level
  const rich=new Set(lv.g?objs:objs.filter(o=>!GD_DATA.frames[o.id===9?'9_0':String(o.id)]&&GD_MORE.types[o.id]));
  richNow=!lv.g&&rich.size>0;
  if(lv.g)for(const o of objs)boxFor(o);
  else for(const o of objs){
    if(rich.has(o)){boxFor(o);continue}
    let k='',w=30,h=30;
    if(SOLID.has(o.id)){k='solid';if(o.id===40)h=15;if(HALF.has(o.id))h=16}
    else if(HAZARD[o.id]){k='hazard';[w,h]=HAZARD[o.id]}
    else if(PORTAL[o.id]){k=PORTAL[o.id];w=45;h=90}
    else if(o.id===35||o.id===67||o.id===140){k=o.id===35?'pad':o.id===140?'pinkpad':'bluepad';w=25;h=5}
    else if(o.id===36||o.id===84||o.id===141){k=o.id===36?'ring':o.id===84?'bluering':'pinkring';w=h=36}
    else if(o.id===142){k='coin';w=h=36}
    if(!k)continue;
    if(Math.abs(o.turn)%180===90)[w,h]=[h,w];
    boxes.push({k,l:o.x-w/2,r:o.x+w/2,b:o.y-h/2,t:o.y+h/2,y:o.y,coin:o.coin,n:o.n});
  }
  for(const b of boxes)for(let c=Math.max(0,Math.floor((b.l-25)/CELL));c<=Math.floor((b.r+25)/CELL);c++)(cells[c]=cells[c]||[]).push(b);
  // everything is ready before the level starts, so drawing only looks up what is on screen
  groups=[];tintCache.clear();
  if(lv.g){deco=[];front=[];portals=[];buildItems(objs);return}
  for(const o of objs){
    const f=GD_DATA.frames,key=o.id===9?'9_'+o.n%3:String(o.id);
    o.f=f[key];o.g=f['g'+o.id];o.back=PORTAL[o.id]?f[o.id+'b']:null;
    o.plain=!o.fx&&!o.fy&&!o.turn;
    o.cos=Math.cos(o.turn*rad);o.sin=Math.sin(o.turn*rad);
  }
  const order=[...objs].sort((a,b)=>a.x-b.x||a.n-b.n);
  if(richNow)buildItems(objs.filter(o=>rich.has(o)));
  deco=order.filter(o=>isDeco(o.id));front=order.filter(o=>!isDeco(o.id));portals=order.filter(o=>o.back);
}
function firstAt(list,x){let a=0,b=list.length;while(a<b){const m=a+b>>1;if(list[m].x<x)a=m+1;else b=m}return a}
// ---- physics (one step = 1/240 second) ----
// g is 1 for normal gravity and -1 upside down; v is the speed away from the ground
const SPEEDS=[251.16,311.58,387.42,468,576];
const broken=new Set(); // bricks that were smashed this attempt
const fresh=()=>({x:0,y:15,ly:15,v:0,g:1,t:0,speed:SPEED,ground:true,can:true,jumping:false,ship:false,ball:false,ufo:false,wave:false,mini:false,mirror:false,two:null,slope:0,floor:0,ceil:Infinity,rot:0,spin:0,dead:false,won:false,jumps:0,coins:0,used:-1,pad:-1,pad2:-1,pad3:-1,ring:-1,was:false,buf:false,change:null});
const clone=p=>({...p,two:p.two?{...p.two}:null});
function land(p){p.v=0;p.ground=p.can=true;p.jumping=false;p.spin=0}
// each pad works once; the last three are remembered because pads can overlap
function newPad(p,n){
  if(n===p.pad||n===p.pad2||n===p.pad3)return false;
  p.pad3=p.pad2;p.pad2=p.pad;p.pad=n;
  return true;
}
function launch(p,v){p.v=v;p.ground=p.can=p.jumping=false;p.spin=1;p.slope=0}
const flying=p=>p.ship||p.ufo||p.wave;
function limits(p,y){
  const tall=flying(p)?300:p.ball?240:p.two||p.isTwo?270:0;
  p.floor=tall?Math.max(0,Math.floor((y-tall/2)/30)*30):0;
  p.ceil=tall?p.floor+tall:Infinity;
}
function setMode(p,k,y){
  if(p.ship!==(k==='ship')||p.ball!==(k==='ball')||p.ufo!==(k==='ufo')||p.wave!==(k==='wave')){p.v*=.5;p.ground=p.can=p.jumping=false;p.spin=0;p.rot=0}
  p.ship=k==='ship';p.ball=k==='ball';p.ufo=k==='ufo';p.wave=k==='wave';
  limits(p,y);
}
// a level's own starting settings from the editor
function prepare(p,s){
  if(!s)return p;
  p.speed=SPEEDS[s.speed]||SPEED;
  if(s.mode&&s.mode!=='cube')setMode(p,s.mode,p.y);
  if(s.mini)p.mini=true;
  if(s.mirror)p.mirror=true;
  if(s.flip){p.g=-1;p.ground=p.can=false}
  if(s.dual&&!p.two){p.two={...p,two:null,isTwo:true,g:-p.g,v:0,jumps:0,coins:0,change:null};limits(p,p.y);limits(p.two,p.y)}
  return p;
}
function flip(p,to){if(p.g!==to){p.g=to;p.v*=-.5;p.ground=p.can=p.jumping=false}}
function step(p,hold){
  one(p,hold);
  p.t+=STEP;
  const q=p.two;
  if(q){
    q.speed=p.speed;q.change=null;
    one(q,hold);
    q.x=p.x;
    if(q.dead)p.dead=true;
    p.coins|=q.coins;
    // portals touched by either player count for both
    for(const[a,b]of[[p,q],[q,p]])if(a.change){
      const[k,y]=a.change;a.change=null;
      if(k==='undual')p.two=null;
      else if(k==='mini'||k==='big')b.mini=k==='mini';
      else if(k.startsWith('speed')){p.speed=q.speed=SPEEDS[+k[5]]}
      else setMode(b,k,y);
    }
    if(p.two)for(const[a,b]of[[p,q],[q,p]])if(a.flipped){a.flipped=false;if(b.g===a.g)flip(b,-a.g)}
    if(!p.two){p.isTwo=false;limits(p,p.y)}
  }else p.change=null;
  p.flipped=false;
  if(p.x>=END)p.won=true;
}
function one(p,hold){
  if(hold&&!p.was)p.buf=true;
  if(!hold)p.buf=false;
  p.was=hold;
  p.ly=p.y;
  const m=p.mini,half=p.wave?(m?3:5):m?9:15,size=m?.8:1;
  if(p.wave)p.v=(hold?1:-1)*p.speed/54*(m?2:1);
  else if(p.ship){
    const lift=hold?-1:(p.v<FALL?.8:1.2),k=hold&&p.v<FALL?.5:.4,s=m?1/.85:1;
    p.v=Math.min(8*s,Math.max(-6.4*s,p.v-GRAV*UNIT*lift*k*s));
    if(hold)p.ground=false;
  }else if(p.ufo){
    if(hold&&p.buf){p.buf=false;p.v=m?8*.8:7;p.ground=false;p.jumps++}
    else p.v=Math.min(8,Math.max(-6.4,p.v-GRAV*UNIT*(p.v<FALL?.8:1.2)*.5));
  }else if(p.ball){
    if(hold&&p.buf&&p.can){p.buf=false;p.g=-p.g;p.v=-3.354;p.ground=p.can=false;p.jumps++;p.flipped=true}
    else{
      p.v=Math.max(-15,p.v-GRAV*.6*UNIT);
      p.can=false;
      if(p.v<-2)p.ground=false;
    }
  }else if(hold&&p.can){
    p.jumping=true;p.ground=p.can=false;p.v=JUMP*size;p.spin=1;p.jumps++;p.buf=false;p.slope=0;
  }else{
    p.v-=GRAV*UNIT;
    if(p.jumping){if(p.v<FALL){p.jumping=false;p.ground=false}}
    else{
      if(p.v<FALL)p.can=false;
      p.v=Math.max(p.v,-15);
      if(p.v<-.125)p.spin=1;
      if(p.v<-2)p.ground=false;
    }
  }
  p.y+=p.g*p.v*UNIT;
  p.x+=p.speed*STEP;
  let onSolid=false,top=0,bottom=0,onSlope=0;
  const near=cells[Math.floor(p.x/CELL)],mid=half*.3;
  if(near)for(let i=0;i<near.length;i++){
    const o=near[i];
    if(p.x+half<=o.l||p.x-half>=o.r||p.y+half<=o.b||p.y-half>=o.t)continue;
    const g=p.g;
    switch(o.k){
      case'hazard':p.dead=true;return;
      case'saw':{
        const dx=Math.max(0,Math.abs(p.x-o.x)-half),dy=Math.max(0,Math.abs(p.y-o.y)-half);
        if(dx*dx+dy*dy<o.rad*o.rad){p.dead=true;return}
        continue;
      }
      case'coin':p.coins|=1<<(o.coin-1);continue;
      case'pad':if(newPad(p,o.n)){if(!p.wave)launch(p,(p.ship||p.ufo?8:p.ball?9.6:16)*size)}continue;
      case'pinkpad':if(newPad(p,o.n)){if(!p.wave)launch(p,(p.ship||p.ufo?5.6:p.ball?6.7:10.4)*size)}continue;
      case'bluepad':if(newPad(p,o.n)){launch(p,-6.4*size);p.g=-g;p.flipped=true}continue;
      case'ring':case'pinkring':
        if(hold&&p.buf&&p.ring!==o.n){p.ring=o.n;p.buf=false;launch(p,(p.ship||p.ufo?8:p.ball?JUMP*.7:JUMP)*(o.k==='ring'?1:.72)*size);p.jumping=!p.ball&&!flying(p);p.jumps++}
        continue;
      case'bluering':
        if(hold&&p.buf&&p.ring!==o.n){p.ring=o.n;p.buf=false;launch(p,(p.ball?-6.26:-8.94)*size);p.g=-g;p.jumps++;p.flipped=true}
        continue;
      case'mirror':p.mirror=true;continue;
      case'unmirror':p.mirror=false;continue;
      case'up':case'down':if(p.gp!==o.n){p.gp=o.n;const to=o.k==='up'?-1:1;if(to!==g){flip(p,to);p.flipped=true}}continue;
      case'mini':case'big':if(p.mini!==(o.k==='mini')){p.mini=o.k==='mini';p.change=[o.k,o.y]}continue;
      case'speed0':case'speed1':case'speed2':case'speed3':p.speed=SPEEDS[+o.k[5]];p.change=[o.k,o.y];continue;
      case'dual':
        if(!p.two&&!p.isTwo){p.two={...p,two:null,isTwo:true,g:-p.g,v:-p.v,jumps:0,coins:0,change:null};limits(p,o.y);limits(p.two,o.y)}
        continue;
      case'undual':p.change=['undual',o.y];continue;
      case'ship':case'cube':case'ball':case'ufo':case'wave':
        if(p.used===o.n)continue;
        p.used=o.n;setMode(p,o.k,o.y);p.change=[o.k,o.y];
        continue;
      case'slope':{
        // the sloped edge is the line y = o.y0 + (x-o.l)*o.m; "under" means solid below it
        const line=o.y0+(Math.min(o.r,Math.max(o.l,p.x))-o.l)*o.m;
        if(p.wave){if(o.under?p.y-half<line:p.y+half>line){if(p.x>o.l&&p.x<o.r){p.dead=true;return}}continue}
        const rest=half*Math.sqrt(1+o.m*o.m);
        if(p.x<o.l-half||p.x>o.r+half)continue;
        const free=o.y0+(p.x-o.l)*o.m;
        const floorSide=(g>0)===o.under;
        const want=o.under?Math.min(free+rest,o.t+half):Math.max(free-rest,o.b-half);
        const inside=o.under?p.y<want:p.y>want;
        if(!inside)continue;
        const deep=Math.abs(want-p.y);
        const limit=Math.max(8,Math.abs(p.y-p.ly)+Math.abs(o.m)*p.speed*STEP+6)*(deep>0?1:1);
        if(deep<limit&&(floorSide?(p.v<=Math.abs(o.m)*p.speed/54+.5):(p.ship||p.ufo||p.ball))){
          const edge=o.under?o.b+half:o.t-half;
          if(o.under?want>edge-.5:want<edge+.5){
            p.y=want;
            if(floorSide){land(p);onSolid=true;onSlope=o.m*(g>0?1:-1)}
            else p.v=Math.min(p.v,0);
          }
        }else if(p.x>o.l+2&&p.x<o.r-2&&(o.under?p.y-mid<line-4:p.y+mid>line+4)){p.dead=true;return}
        continue;
      }
    }
    if(p.wave){if(o.k==='brick'){broken.add(o.n);continue}p.dead=true;return}
    // solid block, seen so that "up" is always away from the ground
    const b=g>0?o.b:-o.t,t=g>0?o.t:-o.b,y=g*p.y,ly=g*p.ly;
    const inset=(p.ship||p.ufo?6:10)*(m?.6:1),feet=y-half+inset,feetWas=ly-half+inset,head=y+half-inset,headWas=ly+half-inset;
    const above=(p.v<=0||p.ground)&&(feet>=t||feetWas>=t);
    const below=(p.ship||p.ufo||p.ball)&&(p.v>=0||p.ground)&&(head<=b||headWas<=b);
    if(o.k==='brick'&&!above){if(p.x+mid>o.l&&p.x-mid<o.r)broken.add(o.n);continue}
    if(!above&&p.x+mid>o.l&&p.x-mid<o.r&&y+mid>b&&y-mid<t){p.dead=true;return}
    if(p.x+half*.83<=o.l||p.x-half*.83>=o.r)continue;
    if(above){p.y=g*(t+half);land(p);onSolid=true;bottom=t}
    else if(below){p.y=g*(b-half);if(p.ufo)p.v=Math.min(p.v,0);else land(p);top=b}
  }
  if(top&&bottom&&top-bottom<half*1.6){p.dead=true;return}
  if(p.y<=p.floor+half){
    if(p.wave)p.y=p.floor+half;
    else if(p.g>0){if(!onSolid&&(p.v<=0||p.ground)){p.y=p.floor+half;land(p)}}
    else{p.y=p.floor+half;if(p.ship)land(p);else p.v=Math.min(p.v,0)}
  }
  if(p.y>=p.ceil-half){
    p.y=p.ceil-half;
    if(p.wave){}
    else if(p.ship||p.g<0){if(p.ship||p.v<=0||p.ground)land(p)}
    else p.v=Math.min(p.v,0);
  }
  // sliding off the top of a ramp throws you up a little
  if(p.slope>0&&!onSlope&&!onSolid&&p.ground&&!p.wave)launch(p,Math.min(p.slope*p.speed/54,9)*.6);
  p.slope=onSlope;
  if(p.y>1800||p.y<-60){p.dead=true;return}
  if(flying(p)&&!p.ufo){
    const want=Math.atan2(-(p.y-p.ly),p.speed*STEP);
    p.rot+=(want-p.rot)*(p.wave?.2:.034);
  }else if(p.ufo)p.rot*=.9;
  else if(p.ball)p.rot+=p.g*p.speed*STEP/half;
  else if(p.spin&&!p.ground)p.rot+=p.g*Math.PI*STEP/.4333;
  else if(p.ground){const base=-Math.atan(onSlope)*p.g,q=Math.round((p.rot-base)/(Math.PI/2))*Math.PI/2+base;p.rot+=(q-p.rot)*.1}
}
// ---- colors ----
const now=[[0,0,0],[0,0,0]],chan={};
const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
function colorsAt(x){
  for(let k=0;k<2;k++)for(let i=0;i<3;i++)now[k][i]=lv.start[k][i];
  for(const k in chan)delete chan[k];
  for(const[tx,which,rgb,sec]of lv.colors){
    if(tx>x)break;
    const to=rgb==='p1'?hex(kit.c1||'#00ff00'):rgb==='p2'?hex(kit.c2):rgb;
    const t=sec?Math.min(1,(x-tx)/SPEED/sec):1,c=which<2?now[which]:chan[which]=chan[which]||[255,255,255];
    for(let i=0;i<3;i++)c[i]+=(to[i]-c[i])*t;
  }
}
// ---- screen ----
const OPTIONS=[['bar','Progress Bar',1],['percent','Percentage',1],['decimals','Decimals',1],['attempt','Attempt Text',1],['particles','Particles',1],['glow','Glow',1],['hitboxes','Show Hitboxes',0],['auto','Auto Checkpoints',0],['fps','FPS Counter',0],['sharp','High Quality',1]];
const opt={};
for(const[k,,d]of OPTIONS)opt[k]=!!d;
try{const v=JSON.parse(localStorage.getItem('dashgeo-game-options'));for(const k in opt)if(v&&typeof v[k]==='boolean')opt[k]=v[k]}catch{}
const DIR='main/game/',H=320,BASE=230;
let SX=0,pull=0,shrink=0,W,PX,cv,cx,box,hud,music,running=false,open=false,raf=0,last=0,left=0,p,cam,hold,tap=0,ring=1,away=false,synced=0,boost=false,lastRing=-1,lastPad=-1,attempt,practice=false,flags=[],parts=[],wait=0,onExit,hooks,sceneFloor,sceneCeil,best,firstSave,newBest=0;
const img={};
function pic(n){const i=new Image();i.src=DIR+n+'.png';return img[n]=i}
// ---- levels 11 and up: every picture is ready as an item, grouped by layer, sorted by x ----
let groups=[];
const tintCache=new Map();
function buildItems(list){
  const map=new Map();
  for(const o of list){
    const t=GD_MORE.types[o.id];
    if(!t)continue;
    for(const[fi,cx0,cy0,sx,sy,rot,fx,fy,type]of t.s){
      const f=GD_MORE.frames[fi];
      const ox=o.fx?-1:1,oy=o.fy?-1:1,c=Math.cos(o.turn*rad),s=Math.sin(o.turn*rad);
      const c2=Math.cos(rot*rad),s2=Math.sin(rot*rad),ax=(fx?-1:1)*sx,ay=(fy?-1:1)*sy;
      // object matrix (turn, then flip) times picture matrix, with y pointing down
      const A=c*ox,B=s*ox,Cc=-s*oy,Dd=c*oy;
      const a=c2*ax,b=s2*ax,cc=-s2*ay,dd=c2*ay;
      const lx=cx0,ly=-cy0;
      const it={x:o.x+A*lx+Cc*ly,y:o.y-(B*lx+Dd*ly),a:A*a+Cc*b,b:B*a+Dd*b,c:A*cc+Cc*dd,d:B*cc+Dd*dd,f,type,
        ch:type===2?-2:type===3?-3:type===1?(o.ch||t.d):(o.ch&&!t.s.some(q=>q[8]===1)?o.ch:t.c),coin:o.id===142?o.coin:0,brick:o.id===143?o.n:-1,spin:t.h&&t.h[0]==='saw'?1:0,ring:t.h&&/ring/.test(t.h[0])};
      it.plain=it.a===1&&it.b===0&&it.c===0&&it.d===1;
      if(it.ch>0&&it.ch<10)it.ch+=100;
      const z=t.z*4+(type===3?-2:0);
      if(!map.has(z))map.set(z,[]);
      map.get(z).push(it);
    }
  }
  groups=[...map].sort((p,q)=>p[0]-q[0]).map(([z,list])=>({z,list:list.sort((p,q)=>p.x-q.x)}));
}
function lighter(c){return c.map(v=>v+(255-v)*.35)}
// the color of a channel as a short key, or null for plain white
function channel(ch){
  let c;
  if(ch===1005)c=hex(kit.c1||'#00ff00');
  else if(ch===1006)c=hex(kit.c2);
  else if(ch===1007)c=lighter(now[0]);
  else c=chan[ch];
  if(!c||c[0]>247&&c[1]>247&&c[2]>247)return null;
  return(c[0]>>4)<<8|(c[1]>>4)<<4|c[2]>>4;
}
let tintBudget=0;
// A recolored copy of a picture. Making many at once causes a pause, so only a few are made per
// frame; until its turn comes a picture keeps the last color it had.
function tintPic(f,key){
  let m=tintCache.get(f);
  if(!m)tintCache.set(f,m={last:null,list:[]});
  for(const t of m.list)if(t.key===key){m.last=t;return t.cv}
  if(tintBudget<=0&&m.last)return m.last.cv;
  tintBudget--;
  let t;
  if(m.list.length<8){t={cv:document.createElement('canvas')};t.cv.width=f[2];t.cv.height=f[3];t.cx=t.cv.getContext('2d')}
  else t=m.list.shift();
  m.list.push(t);t.key=key;m.last=t;
  const g=t.cx;
  g.globalCompositeOperation='copy';
  g.drawImage(img.atlas2,f[0],f[1],f[2],f[3],0,0,f[2],f[3]);
  g.globalCompositeOperation='multiply';
  g.fillStyle=`rgb(${(key>>8&15)*17},${(key>>4&15)*17},${(key&15)*17})`;g.fillRect(0,0,f[2],f[3]);
  g.globalCompositeOperation='destination-in';
  g.drawImage(img.atlas2,f[0],f[1],f[2],f[3],0,0,f[2],f[3]);
  return t.cv;
}
// the colors that never change are made before the level starts
function warmUp(){
  if(!lv.g)return;
  tintBudget=1e9;
  colorsAt(0);
  const done=new Set();
  for(const{list}of groups)for(const o of list){
    if(o.ch!==-2&&!(o.ch>0))continue;
    const k=o.ch===-2?0:channel(o.ch);
    if(k===null||done.has(o.f[0]+','+o.f[1]+','+k))continue;
    done.add(o.f[0]+','+o.f[1]+','+k);
    tintPic(o.f,k);
  }
}
function drawItems(from,to,camX,Y,front,glow,pulse){
  let add=false;
  if(!front)tintBudget=5;
  const turn=p.t*6,cs=Math.cos(turn),sn=Math.sin(turn),keys={};
  for(const{z,list}of groups){
    if((z>=16000)!==front)continue;
    for(let i=firstAt(list,from);i<list.length;i++){
      const o=list[i];
      if(o.x>=to)break;
      if(o.coin&&p.coins>>(o.coin-1)&1)continue;
      if(o.type===3&&!glow||o.brick>=0&&broken.has(o.brick))continue;
      const x=o.x-camX,e=Math.min(x+15,W+15-x)/45;
      if(e<=0)continue;
      const want=o.type===3||o.ch===1005||o.ch===1006||o.ch===1007;
      if(want!==add){add=want;cx.globalCompositeOperation=add?'lighter':'source-over'}
      cx.globalAlpha=(e<1?e:1)*(o.type===3?.6:1);
      const f=o.f;
      let pic=img.atlas2,sx=f[0],sy=f[1];
      if(o.ch===-2||o.ch>0){
        if(!(o.ch in keys))keys[o.ch]=o.ch===-2?0:channel(o.ch);
        const k=keys[o.ch];
        if(k!==null){pic=tintPic(f,k);sx=sy=0}
      }
      const w=f[4],h=f[5],dx=f[6]-w/2,dy=-f[7]-h/2;
      if(o.spin)cx.setTransform((o.a*cs+o.c*sn)*K,(o.b*cs+o.d*sn)*K,(o.c*cs-o.a*sn)*K,(o.d*cs-o.b*sn)*K,x*K,Y(o.y)*K);
      else if(o.ring){const s=(.85+.2*pulse)*K;cx.setTransform(o.a*s,o.b*s,o.c*s,o.d*s,x*K,Y(o.y)*K)}
      else if(!o.plain)cx.setTransform(o.a*K,o.b*K,o.c*K,o.d*K,x*K,Y(o.y)*K);
      else{cx.drawImage(pic,sx,sy,f[2],f[3],x+dx,Y(o.y)+dy,w,h);continue}
      cx.drawImage(pic,sx,sy,f[2],f[3],dx,dy,w,h);
      cx.setTransform(K,0,0,K,0,0);
    }
  }
  cx.globalAlpha=1;cx.globalCompositeOperation='source-over';
}
function drawPlayer(q,Y,between){
  const turn=q.rot+shrink*Math.PI*3,c=Math.cos(turn)*K,n=Math.sin(turn)*K,fl=q.g,m=(q.mini?.6:1)*(1-.55*shrink);
  cx.setTransform(c*m,n*m,-n*fl*m,c*fl*m,SX*K,Y(q.y+(q.y-q.ly)*between+pull)*K);
  if(q.ship){
    if(kit.ship){cx.drawImage(kit.cube,-11,-20,22,22);cx.drawImage(kit.ship,-20,-16,40,40)}
    else{
      const u=GD_DATA.frames.cube,w=u[2]/4*.55,h=u[3]/4*.55;
      cx.drawImage(img.atlas,u[0],u[1],u[2],u[3],-w/2,-9-h/2,w,h);
      blit(GD_DATA.frames.ship,0,4);
    }
  }else if(q.ufo&&kit.ufo){cx.drawImage(kit.cube,-9,-17,18,18);cx.drawImage(kit.ufo,-20,-18,40,40)}
  else if(q.wave&&kit.wave)cx.drawImage(kit.wave,-20,-20,40,40);
  else if(q.ball&&kit.ball)cx.drawImage(kit.ball,-20,-20,40,40);
  else if(kit.cube)cx.drawImage(kit.cube,-20,-20,40,40);
  else blit(GD_DATA.frames.cube,0,0);
  cx.setTransform(K,0,0,K,0,0);
}
let K=1;
// the player's own look, chosen in Character Select
let kit={spark:'#1effc0',c2:'#00ffff',trail:1,death:1,frames:[]};
const boom=new Image();boom.src='main/assets/icons/explosions.png';
// ribbon behind the player: [half width, see-through, number of lines]
const TRAILS=[[5,.5,1],[3,.8,1],[8,.35,1],[2,.9,2],[6,.6,3],[10,.25,1],[4,1,1]];
let path=[],dead=0,wonAt=0,bits=[],bitsAt=0,pops=[],shown=false;
// the end of the level: a glowing wall with a grid behind it, and light when the level is beaten
function endWall(ex){
  if(ex<W){
    cx.fillStyle='#030a22';cx.fillRect(ex,0,W-ex,H);
    cx.strokeStyle='#2b62ff70';cx.lineWidth=1;cx.beginPath();
    for(let x=ex+15;x<W;x+=15){cx.moveTo(x,0);cx.lineTo(x,H)}
    for(let y=H%15;y<H;y+=15){cx.moveTo(ex,y);cx.lineTo(W,y)}
    cx.stroke();
  }
  const g=cx.createLinearGradient(ex-80,0,ex,0);
  g.addColorStop(0,'#00ff6a00');g.addColorStop(.65,'#1cff8a70');g.addColorStop(1,'#9dffe0');
  cx.fillStyle=g;cx.fillRect(ex-80,0,80,H);
  cx.fillStyle='#fff';cx.fillRect(ex-1.5,0,3,H);
  const calm=hooks.calm(),now=performance.now(),dt=Math.min(.05,(now-bitsAt)/1000);bitsAt=now;
  // small green squares float up in front of the wall
  if(!calm&&opt.particles){
    for(let k=0;k<2;k++)if(bits.length<70)bits.push({x:Math.random()*90,y:H*(.35+Math.random()*.75),v:20+Math.random()*45,s:1.5+Math.random()*2.5,life:1});
    cx.fillStyle='#6dff8c';
    let keep=0;
    for(const b of bits){b.y-=b.v*dt;b.x+=b.v*.15*dt;b.life-=dt*.55;if(b.life<=0||b.y<0)continue;cx.globalAlpha=Math.min(1,b.life*1.5);cx.fillRect(ex-b.x,b.y,b.s,b.s);bits[keep++]=b}
    bits.length=keep;cx.globalAlpha=1;
  }
  if(!p.won||calm)return;
  const t=(now-wonAt)/1000,mid=H/2;
  // first a big flash that grows out of the wall
  if(t<.55){cx.globalAlpha=.8*(1-t/.55);cx.fillStyle='#55ff95';cx.beginPath();cx.arc(ex,mid,30+t*900,0,7);cx.fill();cx.globalAlpha=1}
  // then a fan of beams that opens up and sways
  const open=Math.min(1,t/1.1);
  for(let i=0;i<9;i++){
    const a=Math.PI+(i-4)*.2*open+Math.sin(t*1.1+i*1.7)*.05,w=.012+.012*open;
    cx.fillStyle=`rgba(70,255,150,${.3+.08*(i%3)})`;cx.beginPath();cx.moveTo(ex,mid);
    cx.lineTo(ex+Math.cos(a-w)*1800,mid+Math.sin(a-w)*1800);cx.lineTo(ex+Math.cos(a+w)*1800,mid+Math.sin(a+w)*1800);cx.fill();
  }
  cx.lineWidth=2;
  for(let i=0;i<4;i++){
    const r=(Math.max(0,t-.2)*260+i*130)%520;
    cx.strokeStyle=`rgba(90,255,170,${(1-r/520)*.8})`;cx.beginPath();cx.arc(ex,mid,r,Math.PI/2,Math.PI*1.5);cx.stroke();
  }
  // "Level complete" drops in with a flash and cyan bubbles
  const tt=t-1.2;
  if(tt>0){
    if(tt<.45){cx.globalAlpha=.55*(1-tt/.45);cx.fillStyle='#46ff7a';cx.fillRect(0,0,W,H);cx.globalAlpha=1}
    if(!pops.length)for(let i=0;i<7;i++)pops.push({x:W*(.28+Math.random()*.44),y:H*(.35+Math.random()*.4),r:18+Math.random()*30,d:Math.random()*.5});
    cx.globalCompositeOperation='lighter';
    for(const b of pops){const q=(tt-b.d)/1.4;if(q<0||q>1)continue;cx.globalAlpha=.75*(1-q);cx.fillStyle='#3df0ff';cx.beginPath();cx.arc(b.x,b.y,b.r*(.5+q*1.4),0,7);cx.fill()}
    cx.globalAlpha=1;
  }
  cx.globalCompositeOperation='source-over';
  if(tt>0&&!shown&&img.complete&&img.complete.naturalWidth){
    const k=tt<.25?1.6-2.4*tt:1,w=Math.min(W*.62,330)*k,h=w*img.complete.naturalHeight/img.complete.naturalWidth;
    cx.drawImage(img.complete,W/2-w/2,H/2-h/2,w,h);
  }
}
function drawTrail(camX,Y){
  const n=path.length;
  if(n<2||!opt.particles||hooks.calm())return;
  const[w,a,lines]=TRAILS[kit.trail-1]||TRAILS[0];
  cx.strokeStyle=kit.c2;cx.lineCap='round';cx.globalCompositeOperation='lighter';
  for(let l=0;l<lines;l++){
    const off=lines>1?(l-(lines-1)/2)*7:0;
    for(let i=1;i<n;i++){
      if(path[i].cut)continue;
      const k=i/n;
      cx.globalAlpha=a*k;cx.lineWidth=Math.max(.5,w*k);
      cx.beginPath();cx.moveTo(path[i-1].x-camX,Y(path[i-1].y+off));cx.lineTo(path[i].x-camX,Y(path[i].y+off));cx.stroke();
    }
  }
  cx.globalAlpha=1;cx.globalCompositeOperation='source-over';
}
let sheet=null,objSheet=null,lineColor='';
// a copy of the block pictures in the level's object color
function colorSheet(c){
  const a=img.atlas,t=document.createElement('canvas'),g=t.getContext('2d');
  t.width=a.naturalWidth;t.height=a.naturalHeight;
  g.drawImage(a,0,0);g.globalCompositeOperation='multiply';g.fillStyle=`rgb(${c})`;g.fillRect(0,0,t.width,t.height);
  g.globalCompositeOperation='destination-in';g.drawImage(a,0,0);
  return t;
}
function blit(f,x,y){cx.drawImage(sheet||img.atlas,f[0],f[1],f[2],f[3],x+f[4]-f[2]/8,y-f[5]-f[3]/8,f[2]/4,f[3]/4)}
// moves the pen only when a picture is turned or flipped
function place(o,f,x,y){
  if(o.plain){blit(f,x,y);return}
  const a=o.fx?-K:K,d=o.fy?-K:K;
  cx.setTransform(o.cos*a,o.sin*a,-o.sin*d,o.cos*d,x*K,y*K);
  blit(f,0,0);
  cx.setTransform(K,0,0,K,0,0);
}
let quality=1,slow=0,shade,line,tints=[];
function strip(stops){
  const c=document.createElement('canvas');c.width=512;c.height=1;
  const g=c.getContext('2d'),q=g.createLinearGradient(0,0,512,0);
  for(const[at,color]of stops)q.addColorStop(at,color);
  g.fillStyle=q;g.fillRect(0,0,512,1);
  return c;
}
function size(){
  const d=Math.min(opt.sharp?(full?2:1.25):.85,devicePixelRatio||1)*quality;
  const cw=Math.max(1,Math.round(cv.clientWidth*d)),ch=Math.max(1,Math.round(cv.clientHeight*d));
  if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch}
  cx.imageSmoothingQuality='medium';
  K=ch/H;W=cw/K;PX=Math.max(90,W/2-75);
  // the ground line and the dark ends are drawn once and reused
  shade=shade||strip([[0,'#000b'],[.16,'#0000'],[.84,'#0000'],[1,'#000b']]);
  const lc=lv.set?lv.set.line.join():'255,255,255';
  if(!line||lineColor!==lc){lineColor=lc;line=strip([[0,`rgba(${lc},0)`],[.3,`rgb(${lc})`],[.7,`rgb(${lc})`],[1,`rgba(${lc},0)`]])}
}
// colored copies of the sky and ground, remade only when the color changes
function tinted(which,pic,n){
  const c=now[which],key=(c[0]>>1)<<16|(c[1]>>1)<<8|(c[2]>>1);
  let t=tints[which];
  if(!t){t=tints[which]={key:-1,cv:document.createElement('canvas')};t.cv.width=t.cv.height=n;t.cx=t.cv.getContext('2d',{alpha:false})}
  if((t.key!==key||t.pic!==pic)&&(t.key<0||t.pic!==pic||(frames&1)===which)&&pic.complete&&pic.naturalWidth){
    t.key=key;t.pic=pic;
    t.cx.globalCompositeOperation='source-over';t.cx.drawImage(pic,0,0,n,n);
    t.cx.globalCompositeOperation='multiply';t.cx.fillStyle=`rgb(${c[0]|0},${c[1]|0},${c[2]|0})`;t.cx.fillRect(0,0,n,n);
  }
  return t.cv;
}
function ground(y,camX,ceiling){
  if(ceiling?y<=0:y>=H)return;
  const t=tinted(1,img['ground'+(lv.gr||'')]||img.ground,256);
  for(let x=-(((camX%128)+128)%128);x<W;x+=128){
    if(ceiling){cx.setTransform(K,0,0,-K,x*K,y*K);cx.drawImage(t,0,0,128.3,128);cx.setTransform(K,0,0,K,0,0)}
    else cx.drawImage(t,x,y,128.3,128);
  }
  if(ceiling)cx.drawImage(shade,0,0,W,y);else cx.drawImage(shade,0,y,W,H-y);
  cx.drawImage(line,0,y-.5,W,1);
}
let full=false,good=0,tooMuch=false,tuned=false,before=0,beat=1/60,late=0,frames=0,mirrored=false,fpsShown=60,fpsCount=0,fpsTime=0;
function draw(){
  if(mirrored!==p.mirror){mirrored=p.mirror;cv.style.transform=mirrored?'scaleX(-1)':''}
  const px=p.x+(running&&!p.dead&&!p.won?(left-STEP)*p.speed:0),Y=y=>BASE+cam-y,calm=hooks.calm();
  // like GD: near the end the screen stops, so the wall waits at the right edge and the player runs into it
  const camX=Math.min(px-PX,END-W+28),near=Math.max(0,Math.min(1,(px-(END-(W-PX)*.9))/((W-PX)*.9)));
  SX=px-camX;pull=Math.sin(near*Math.PI/2)*(BASE+cam-H/2-p.y)+Math.sin(near*Math.PI)*40;shrink=near*near;
  frames++;
  colorsAt(p.x);
  cx.setTransform(K,0,0,K,0,0);cx.globalAlpha=1;cx.globalCompositeOperation='source-over';
  const sky=tinted(0,img['bg'+(lv.bg||'')]||img.bg,512),by=Math.min(0,H-460+cam*.1);
  for(let x=-(((camX*.1)%512+512)%512);x<W;x+=512)cx.drawImage(sky,x,by,512.5,512);
  const pulse=.75+.25*Math.sin(p.t*Math.PI*2*160/60),glow=opt.glow&&!calm;
  const fade=x=>{const e=Math.min(x+15,W+15-x)/45;return e<=0?0:e<1?e:1};
  const from=camX-90,to=camX+W+90;
  for(let i=firstAt(deco,from);i<deco.length&&deco[i].x<to;i++){
    const o=deco[i],x=o.x-camX,a=fade(x);
    if(!a||!o.f)continue;
    const shine=SHINE.has(o.id);
    cx.globalAlpha=shine?a*.45:a;
    if(shine)cx.globalCompositeOperation='lighter';
    place(o,o.f,x,Y(o.y));
    if(shine)cx.globalCompositeOperation='source-over';
    if(o.id>=15&&o.id<=17){
      const b=GD_DATA.frames.ball,up=(o.id===15?31:o.id===16?23:16)*(o.fy?-1:1),s=15*pulse;
      cx.drawImage(img.atlas,b[0],b[1],b[2],b[3],x-s/2,Y(o.y)-up-s/2,s,s);
    }
  }
  cx.globalAlpha=1;
  for(const o of portals)if(o.x>from&&o.x<to)place(o,o.back,o.x-camX,Y(o.y));
  if(groups.length)drawItems(from-60,to+60,camX,Y,false,glow,pulse);
  const flag=GD_DATA.frames.flag;
  for(const f of flags)if(f.x>from&&f.x<to)blit(flag,f.x-camX,Y(f.y));
  for(const q of parts){
    cx.globalAlpha=q.life>0?q.life/q.max:0;cx.fillStyle=q.color;
    cx.fillRect(q.x-camX-q.s/2,Y(q.y)-q.s/2,q.s,q.s);
  }
  drawTrail(camX,Y);
  if(p.dead&&kit.death>1){
    const f=Math.floor(dead*24),row=kit.death-2;
    if(f<(kit.frames[row]||0)){cx.globalAlpha=1;cx.drawImage(boom,f*128,row*128,128,128,SX-60,Y(p.y)-60,120,120)}
  }else if(p.dead&&ring<1&&!calm){
    cx.globalAlpha=1-ring;cx.globalCompositeOperation='lighter';cx.fillStyle=kit.spark;
    cx.beginPath();cx.arc(SX,Y(p.y),12+70*ring,0,7);cx.fill();
    cx.globalCompositeOperation='source-over';
  }
  cx.globalAlpha=1;
  const between=running&&!p.dead?left/STEP-1:0;
  if(!p.dead&&!p.won){drawPlayer(p,Y,between);if(p.two)drawPlayer(p.two,Y,between)}
  if(groups.length)drawItems(from-60,to+60,camX,Y,true,glow,pulse);
  const a0=firstAt(front,from);
  if(glow){
    // all glow in one go: switching blend modes for every block is slow
    cx.globalCompositeOperation='lighter';
    for(let i=a0;i<front.length&&front[i].x<to;i++){
      const o=front[i];if(!o.g)continue;
      const x=o.x-camX,a=fade(x);
      if(a){cx.globalAlpha=a*.65;place(o,o.g,x,Y(o.y))}
    }
    cx.globalCompositeOperation='source-over';
  }
  for(let i=a0;i<front.length&&front[i].x<to;i++){
    const o=front[i],x=o.x-camX,a=fade(x);
    if(!a||!o.f||o.id===142&&p.coins>>(o.coin-1)&1)continue;
    cx.globalAlpha=a;
    if(o.id===36||o.id===84||o.id===141){const s=o.f[2]/4*(.85+.2*pulse);cx.drawImage(img.atlas,o.f[0],o.f[1],o.f[2],o.f[3],x-s/2,Y(o.y)-s/2,s,s)}
    else{if(objSheet&&(SOLID.has(o.id)||HAZARD[o.id]))sheet=objSheet;place(o,o.f,x,Y(o.y));sheet=null}
  }
  cx.globalAlpha=1;
  ground(Y(sceneFloor),camX,false);
  if(sceneCeil<sceneFloor+600)ground(Y(sceneCeil),camX,true);
  if(opt.hitboxes){
    cx.lineWidth=.8;
    for(let c=Math.max(0,Math.floor(from/CELL));c<=to/CELL;c++)for(const o of cells[c]||[]){
      cx.strokeStyle=o.k==='hazard'?'#f33':o.k==='solid'?'#39f':'#3f3';
      cx.strokeRect(o.l-camX,Y(o.t),o.r-o.l,o.t-o.b);
    }
    cx.strokeStyle='#ff0';cx.strokeRect(SX-15,Y(p.y+15),30,30);cx.strokeRect(SX-4.5,Y(p.y+4.5),9,9);
  }
  const ex=END-camX;
  if(ex<W+80)endWall(ex);
  const pc=p.won?100:Math.min(99.99,Math.max(0,p.x/END*100)),text=p.won||!opt.decimals?Math.floor(pc)+'%':pc.toFixed(2)+'%';
  if(opt.bar){
    const w=Math.min(190,W*.4),x=W/2-w/2;
    cx.fillStyle='#000a';cx.fillRect(x-1,8,w+2,9);
    cx.fillStyle=practice?'#0ff':'#0f0';cx.fillRect(x,9,w*pc/100,7);
    cx.strokeStyle='#fff';cx.lineWidth=.8;cx.strokeRect(x-1,8,w+2,9);
    if(opt.percent)word(text,x+w+30,12.5,8);
  }else if(opt.percent)word(text,W/2,14,10);
  if(opt.attempt&&p.x<900&&!p.won)word('Attempt '+attempt,(attempt>1?290:330)-camX,Y(158),22);
  if(p.dead&&newBest)word(percent()+'%',W/2,H*.5,24);
  if(practice&&running)word('Z checkpoint   X remove',W/2,H-12,8);
  if(opt.fps)word(fpsShown+' FPS',32,12,8);
}
// Text in the game's own lettering; size is the height of a capital letter
const FONT_CAP=GD_DATA.font.A[3];
function word(text,x,y,size){
  if(p.mirror&&K){cx.setTransform(-K,0,0,K,2*x*K,0)}
  const k=size/FONT_CAP,chars=[...text].map(c=>GD_DATA.font[c]).filter(Boolean),a=GD_DATA.font.A;
  let at=x-chars.reduce((n,c)=>n+c[6],0)*k/2;
  for(const c of chars){
    if(c[2])cx.drawImage(img.font,c[0],c[1],c[2],c[3],at+c[4]*k,y+(c[5]-a[5]-a[3]/2)*k,c[2]*k,c[3]*k);
    at+=c[6]*k;
  }
  if(p.mirror)cx.setTransform(K,0,0,K,0,0);
}
const percent=()=>p.won?100:Math.min(99,Math.max(0,Math.floor(p.x/END*100)));
function spray(n,x,y,color,power,max=.6){
  if(hooks.calm()||!opt.particles)return;
  for(let i=0;i<n&&parts.length<200;i++){const a=Math.random()*6.28,s=Math.random()*power;parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,s:1.5+Math.random()*3,life:max,max,color})}
}
function frame(t){
  raf=0;
  if(!running)return;
  const raw=Math.max(0,(t-last)/1000);last=t;
  let dt=Math.min(.1,raw);
  if(raw>.004&&raw<.04){
    beat+=(raw-beat)*.05;
    const steps=Math.max(1,Math.round(raw/beat));
    late+=raw-steps*beat;
    const fix=late*.08;late-=fix;
    dt=steps*beat+fix;
  }else late=0;
  fpsCount++;fpsTime+=raw;
  if(fpsTime>=.5){
    fpsShown=Math.round(fpsCount/fpsTime);fpsCount=fpsTime=0;
    // slow computer: draw fewer pixels until it runs smoothly
    // slow computer: draw fewer pixels. If that does not help, something else limits the speed
    // (like a battery saver), so go back to the sharp picture and leave it alone
    slow=fpsShown<54?slow+1:0;
    good=fpsShown>=57?good+1:0;
    if(full&&slow>=2){full=false;tooMuch=true;slow=good=0;size()} // full sharpness was too much for this computer
    if(slow>=3&&!tuned&&!document.hidden){
      slow=0;
      if(!before){before=fpsShown;quality=.7;size()}
      else{if(fpsShown<before+5)quality=1;else if(quality>.5&&fpsShown<54)quality=.5;tuned=true;size()}
    }
  }
  if(p.dead||p.won){
    wait-=dt;ring+=dt*2.5;dead+=dt;
    if(wait<=0&&p.dead){begin();return}
  }else{
    left+=dt;
    while(left>=STEP&&!p.dead&&!p.won){
      left-=STEP;
      const jumps=p.jumps,air=!p.ground,coins=p.coins;
      const ringWas=p.ring,padWas=p.pad;step(p,hold||tap>0);if(tap>0)tap--;
      if(p.jumps>jumps)firstSave.jumps++;
      if(air&&p.ground&&!flying(p)&&!p.ball)spray(6,p.x,p.y-15,kit.spark,60,.3);
      if(p.coins!==coins)spray(20,p.x,p.y,'#ffd83a',140);
      if(p.ring!==ringWas||p.pad!==padWas&&p.pad>=0)spray(10,p.x,p.y-10,'#ffe14a',120,.4);
      if(practice&&opt.auto&&p.ground&&!p.dead&&p.x-(flags.length?flags[flags.length-1].x:0)>900)flags.push({x:p.x,y:p.y,cam,p:clone(p)});
      const target=p.ceil<Infinity?p.floor+(p.ceil-p.floor)/2-70:(p.y>cam+140?p.y-140:p.y<cam+30?p.y-30:cam);
      cam=Math.max(0,cam+(target-cam)*STEP*6);
      sceneFloor+=(p.floor-sceneFloor)*.02;
      const c=p.ceil===Infinity?cam+420:p.ceil;sceneCeil+=(c-sceneCeil)*.02;
    }
    if(flying(p))spray(1,p.x-16,p.y-5,'#ffa726',30,.4);
    else if((p.ground||p.ball)&&Math.random()<.5)spray(1,p.x-14,p.y-13,kit.spark,35,.35);
    // the ribbon shows while flying and after pads and orbs
    if(p.ring!==lastRing||p.pad!==lastPad){lastRing=p.ring;lastPad=p.pad;boost=true}
    if(p.ground&&!flying(p))boost=false;
    if(flying(p)||boost)path.push({x:p.x,y:p.y,cut:!path.length||p.x-path[path.length-1].x>40});
    while(path.length&&(path[0].x<p.x-110||path.length>40))path.shift();
    if(p.dead)die();
    if(p.won)win();
    // keep the song and the level together; moving around in the song makes a tiny gap, so do it rarely
    if(t-synced>1500&&!music.paused&&music.duration>p.t&&Math.abs(music.currentTime-p.t)>.2){synced=t;music.currentTime=p.t}
  }
  let keep=0;
  for(const q of parts){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy-=120*dt;q.life-=dt;if(q.life>0)parts[keep++]=q}
  parts.length=keep;
  draw();
  if(running)raf=requestAnimationFrame(frame);
}
function go(){if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}}
function saveBest(){
  const pc=percent(),key=practice?'practice':'progress';
  const old=hooks.best(level,key);
  if(pc>old){hooks.setBest(level,key,pc);return true}
  return false;
}
function flush(){hooks.addStats(level,firstSave);firstSave={jumps:0,attempts:0,deaths:0}}
function die(){
  firstSave.deaths++;ring=0;dead=0;
  spray(40,p.x,p.y,kit.spark,220,.8);
  music.pause();
  newBest=saveBest()&&!practice;
  note(newBest?' ':'',newBest);
  wait=newBest?1.4:1;
  flush();
}
function win(){
  wonAt=performance.now();pops=[];shown=false;
  spray(80,p.x,p.y+pull,'#8dff3a',260,1);
  saveBest();
  if(!practice)hooks.saveCoins(level,p.coins);
  flush();
  wait=9;
  const token=attempt;
  setTimeout(()=>{if(open&&p.won&&attempt===token){running=false;music.pause();shown=true;panel('win');afterglow(token)}},2700);
}
// keeps the beams moving under the win panel
function afterglow(token){
  if(!open||!p.won||attempt!==token||running||hud.querySelector('.gPanel').style.display==='none')return;
  draw();requestAnimationFrame(()=>afterglow(token));
}
function begin(){
  bits=[];
  note('');
  attempt++;firstSave.attempts++;
  const f=practice&&flags.length?flags[flags.length-1]:null;
  p=f?clone(f.p):fresh();
  if(!f)prepare(p,lv.set);
  cam=f?f.cam:0;sceneFloor=p.floor;sceneCeil=p.ceil===Infinity?cam+420:p.ceil;
  // running well: use the screen's full sharpness from the next attempt on
  if(opt.sharp&&!full&&!tooMuch&&good>=6&&quality===1){full=true;good=0;size()}
  broken.clear();parts=[];path=[];boost=false;lastRing=p.ring;lastPad=p.pad;left=0;hold=false;tap=0;
  running=true;panel('');
  startMusic();
  go();
}
function startMusic(){
  music.volume=hooks.volume();
  try{music.currentTime=p.t}catch{}
  if(hooks.musicOn()&&music.hasAttribute('src'))music.play().catch(()=>{});
}
function note(text,nb){
  const n=hud.querySelector('.gNote');
  n.style.display=text?'':'none';
  n.querySelector('b').textContent=text;n.querySelector('img').style.display=nb?'':'none';
}
const WIN_WORDS=['Skillful!','Well done!','Awesome!','Good job!','Impressive!','Nice one!','Amazing!'];
function panel(kind){
  const el=hud.querySelector('.gPanel'),menu=hud.querySelector('.gPaused');
  el.style.display=kind==='win'?'':'none';
  menu.style.display=kind==='pause'?'':'none';
  hud.querySelector('.gOptions').style.display='none';
  hud.querySelector('.gPause').style.display=kind?'none':'';
  if(!kind){cv.focus({preventScroll:true});return}
  if(kind==='pause'){
    for(const mode of['progress','practice']){
      const v=hooks.best(level,mode);
      menu.querySelector(`[data-bar=${mode}]`).setAttribute('width',876*v/100);
      svgWord(menu.querySelector(`[data-pct=${mode}]`),v+'%',731,mode==='progress'?211:321,21);
    }
    menu.querySelector('[data-a=practice]').setAttribute('aria-pressed',practice);
    showSliders();
    menu.querySelector('[data-a=resume]').focus({focusVisible:false});
    return;
  }
  const sec=Math.floor(p.t),time=String(sec/60|0).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
  const lines=[`Attempts: ${attempt}`,`Jumps: ${p.jumps}`,`Time: ${time}`],message=WIN_WORDS[Math.random()*WIN_WORDS.length|0];
  // drawn in the game's lettering; the hidden heading keeps the text for screen readers
  el.querySelector('h2').textContent=lines.join(', ')+'. '+message;
  el.querySelectorAll('.gStats g').forEach((g,k)=>svgWord(g,lines[k],450,46+78*k,64));
  svgWord(el.querySelector('.gMsg g'),message,450,45,58);
  el.querySelector('p').textContent=practice?'Practice finished!':'';
  el.querySelector('[data-a=replay]').focus({focusVisible:false});
}
const wordWidth=(text,size)=>[...text].reduce((n,c)=>n+GD_DATA.font[c][6],0)*size/FONT_CAP;
function showOptions(on){
  const o=hud.querySelector('.gOptions');
  if(on&&!o.dataset.ready){
    o.dataset.ready=1;
    svgWord(o.querySelector('.gTitle'),'Options',732,92,44);
    svgWord(o.querySelector('.gMore'),'All Settings',732,716,24);
    const labels=o.querySelectorAll('.gLabel');
    OPTIONS.forEach(([,label],i)=>svgWord(labels[i],label,(i%2?890:240)+wordWidth(label,24)/2,204+96*(i>>1),24));
  }
  o.style.display=on?'':'none';
  hud.querySelector('.gPaused').style.display=on?'none':'';
  o.querySelectorAll('[data-a^="opt:"]').forEach(e=>e.setAttribute('aria-checked',opt[e.dataset.a.slice(4)]));
  (on?o.querySelector('[data-a=closeOptions]'):hud.querySelector('.gPaused [data-a=settings]')).focus({focusVisible:false});
}
function optionsHTML(){
  const S='main/assets/settings/';
  const rows=OPTIONS.map(([k,label],i)=>{const x=i%2?800:150,y=172+96*(i>>1);
    return `<g class="gBtn" data-a="opt:${k}" tabindex="0" role="checkbox" aria-checked="false" aria-label="${label}"><rect x="${x}" y="${y-8}" width="520" height="80" fill="transparent"/><image class="off" href="${S}check-off.png" x="${x}" y="${y}" width="66" height="64"/><image class="on" href="${S}check-on.png" x="${x}" y="${y}" width="66" height="64"/><g class="gLabel"></g></g>`}).join('');
  return `<svg class="gMenu gOptions" viewBox="0 0 1465 793" role="dialog" aria-modal="true" aria-label="Options" style="display:none"><rect x="22" y="17" width="1416" height="774" rx="90" fill="#000" fill-opacity=".82"/><g class="gTitle"></g>${rows}<g class="gBtn" data-a="allSettings" tabindex="0" role="button" aria-label="All settings"><rect x="560" y="676" width="344" height="80" rx="18" fill="#3b9a16" stroke="#fff" stroke-width="4"/><g class="gMore"></g></g><g class="gBtn" data-a="closeOptions" tabindex="0" role="button" aria-label="Back"><image href="${S}back.png" x="60" y="50" width="76" height="86"/></g></svg>`;
}
function svgWord(g,text,x,y,size){
  const NS='http://www.w3.org/2000/svg',k=size/FONT_CAP,a=GD_DATA.font.A,chars=[...text].map(c=>GD_DATA.font[c]);
  let at=x-chars.reduce((n,c)=>n+c[6],0)*k/2;
  g.replaceChildren(...chars.map(c=>{
    const cell=document.createElementNS(NS,'svg'),im=document.createElementNS(NS,'image');
    for(const[n,v]of Object.entries({x:at+c[4]*k,y:y+(c[5]-a[5]-a[3]/2)*k,width:c[2]*k,height:c[3]*k,viewBox:c.slice(0,4).join(' ')}))cell.setAttribute(n,v);
    for(const[n,v]of Object.entries({href:DIR+'font.png',width:1024,height:1024}))im.setAttribute(n,v);
    cell.append(im);at+=c[6]*k;return cell;
  }));
}
const SLIDE={music:285,sfx:822};
function showSliders(){
  for(const n in SLIDE){
    const v=hooks.getVolume(n),g=hud.querySelector(`[data-slide=${n}]`);
    g.querySelector('.knob').setAttribute('transform',`translate(${SLIDE[n]+352*v} 676)`);
    g.querySelector('clipPath rect').setAttribute('width',352*v);
    g.setAttribute('aria-valuenow',Math.round(v*100));
  }
}
function setSlider(n,v){hooks.setVolume(n,Math.min(1,Math.max(0,v)));showSliders();music.volume=hooks.volume()}
function menuHTML(){
  const pic=(f,x,y,w,h,par='xMidYMid meet')=>`<image href="${f}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${par}"/>`;
  const b=(a,label,body)=>`<g class="gBtn" data-a="${a}" tabindex="0" role="button" aria-label="${label}">${body}</g>`;
  const L='main/assets/levels/',S='main/assets/settings/';
  const bar=(k,title,y,c)=>`${pic(L+title+'.png',581,y-50,300,28)}<rect x="293" y="${y-25}" width="876" height="50" rx="22" fill="#000" fill-opacity=".5"/><clipPath id="gp_${k}"><rect x="294" y="${y-23}" width="0" height="46" data-bar="${k}"/></clipPath><rect x="294" y="${y-23}" width="874" height="46" rx="21" fill="${c}" clip-path="url(#gp_${k})"/><g data-pct="${k}"></g>`;
  const slide=(n,x,label)=>`<g class="gSlide" data-slide="${n}" tabindex="0" role="slider" aria-label="${label} volume" aria-valuemin="0" aria-valuemax="100"><rect x="${x-30}" y="645" width="412" height="62" fill="transparent"/>${pic(S+'slider-bar.png',x-22,666,397,20,'none')}<clipPath id="gs_${n}"><rect x="${x}" y="660" width="0" height="32"/></clipPath><clipPath id="gs2_${n}"><rect x="${x-22}" y="660" width="22" height="32"/></clipPath><g clip-path="url(#gs_${n})">${pic(S+'slider-fill.png',x-22,666,397,20,'none')}</g><g clip-path="url(#gs2_${n})">${pic(S+'slider-fill.png',x-22,666,397,20,'none')}</g><g class="knob">${pic(S+'slider-knob.png',-23,-23,46,46)}</g></g>`;
  return `<svg class="gMenu gPaused" viewBox="0 0 1465 793" role="dialog" aria-modal="true" aria-label="Paused" style="display:none"><rect x="22" y="17" width="1416" height="774" rx="90" fill="#000" fill-opacity=".74"/>
  ${pic(L+'name0.png',481,58,500,40).replace('<image','<image class="gName"')}<g class="gNameText"></g>${bar('progress','normal-mode',211,'#0f0')}${bar('practice','practice-mode',321,'#0ff')}
  ${b('practice','Practice mode',pic(DIR+'practice.png',323,420,150,154))}${b('resume','Resume',pic(DIR+'resume.png',528,397,196,199))}${b('menu','Back to levels',pic(DIR+'menu.png',779,420,150,154))}${b('replay','Restart',pic(DIR+'replay.png',986,420,150,154))}
  ${b('full','Fullscreen','<rect x="46" y="42" width="54" height="54" fill="transparent"/><path d="M56 64V53H67M78 53H89V64M89 75V86H78M67 86H56V75" fill="none" stroke="#fff" stroke-width="4"/>')}
  ${b('settings','Settings',pic(DIR+'gear.png',1322,55,78,81))}
  ${pic(DIR+'music-icon.png',210,652,44,48)}${slide('music',SLIDE.music,'Music')}${pic(DIR+'sfx-icon.png',726,652,46,48)}${slide('sfx',SLIDE.sfx,'SFX')}</svg>`;
}
function pause(){
  if(!running||p.won)return;
  if(p.dead)return;
  running=false;hold=false;music.pause();panel('pause');
}
function resume(){running=true;panel('');startMusic();go()}
function action(a){
  if(a==='pause')pause();
  if(a==='resume')resume();
  if(a==='replay'){flags=[];begin()}
  if(a==='practice'){practice=!practice;flags=[];begin()}
  if(a==='menu')exit();
  if(a==='full')hooks.fullscreen();
  if(a==='settings')showOptions(true);
  if(a==='closeOptions')showOptions(false);
  if(a==='allSettings'){
    away=true;box.style.visibility='hidden';
    hooks.settings(()=>{away=false;box.style.visibility='';music.volume=hooks.volume();panel('pause')});
  }
  if(a.startsWith('opt:')){
    const k=a.slice(4);opt[k]=!opt[k];
    try{localStorage.setItem('dashgeo-game-options',JSON.stringify(opt))}catch{}
    hud.querySelector(`[data-a="${a}"]`).setAttribute('aria-checked',opt[k]);
    size();draw();
  }
}
function exit(){
  open=running=false;music.pause();
  if(raf){cancelAnimationFrame(raf);raf=0}
  flush();
  box.style.display='none';
  onExit();
}
function build(){
  box=document.createElement('div');box.className='gBox';
  const b=(a,l)=>`<button data-a="${a}" aria-label="${l}"><img src="${DIR+a}.png" alt=""></button>`;
  box.innerHTML=`<canvas tabindex="0" role="img" aria-label="Stereo Madness. Press Space to jump, Escape to pause."></canvas><div class="gHud"><div class="gPause">${b('pause','Pause')}</div><div class="gNote"><img src="${DIR}newbest.png" alt="New best"><b></b></div><div class="gPanel"><div class="gWin"><img class="gFrame gTop" src="main/assets/online/t-top.png" alt=""><img class="gFrame gLeft" src="main/assets/online/t-side.png" alt=""><img class="gFrame gRight" src="main/assets/online/t-side.png" alt=""><img class="gFrame gBottom" src="main/assets/online/t-bottom.png" alt=""><img class="gDone" src="${DIR}complete.png" alt="Level complete"><h2 class="gHide"></h2><svg class="gStats" viewBox="0 0 900 240" aria-hidden="true"><g></g><g></g><g></g></svg><svg class="gMsg" viewBox="0 0 900 90" aria-hidden="true"><g></g></svg><p></p><div>${b('replay','Restart')}${b('menu','Back to levels')}</div></div></div>${menuHTML()}${optionsHTML()}</div>`;
  document.querySelector('.game').append(box);
  cv=box.querySelector('canvas');cx=cv.getContext('2d',{alpha:false});hud=box.querySelector('.gHud');
  music=new Audio();music.preload='auto';
  for(const n of['atlas','bg','ground','font','complete'])pic(n);
  box.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(a)action(a.dataset.a)});
  for(const g of hud.querySelectorAll('.gSlide')){
    const n=g.dataset.slide,move=e=>setSlider(n,(new DOMPoint(e.clientX,e.clientY).matrixTransform(g.getScreenCTM().inverse()).x-SLIDE[n])/352);
    g.addEventListener('pointerdown',e=>{g.setPointerCapture(e.pointerId);move(e)});
    g.addEventListener('pointermove',e=>{if(g.hasPointerCapture(e.pointerId))move(e)});
  }
  cv.addEventListener('pointerdown',e=>{e.preventDefault();cv.focus({preventScroll:true});hold=true;tap=4});
  for(const n of['pointerup','pointercancel','blur'])window.addEventListener(n,()=>hold=false);
  window.addEventListener('blur',()=>open&&!away&&pause());
  document.addEventListener('visibilitychange',()=>{if(open&&document.hidden)pause()});
  window.addEventListener('resize',()=>{if(open){size();if(p)draw()}});
  new ResizeObserver(()=>{if(open){size();if(p)draw()}}).observe(box);
  // runs before the menu's own keys
  window.addEventListener('keydown',e=>{
    if(!open||away)return;
    const k=e.key.toLowerCase();
    if(k==='f'&&!e.ctrlKey)return;
    e.stopPropagation();
    const jump=k===' '||k==='arrowup'||k==='w';
    if(jump&&running){e.preventDefault();if(!e.repeat){hold=true;tap=4}return}
    if(e.repeat&&!(e.target.closest&&e.target.closest('.gSlide')))return;
    if(k==='escape'||k==='p'){
      if(running)pause();
      else if(hud.querySelector('.gOptions').style.display==='')showOptions(false);
      else if(p.won)exit();
      else resume();
    }
    if(k==='enter'||k===' '){
      const g=e.target.closest&&e.target.closest('g[data-a]');
      if(g){e.preventDefault();action(g.dataset.a);return}
    }
    const sl=e.target.closest&&e.target.closest('.gSlide'),d={arrowleft:-.05,arrowdown:-.05,arrowright:.05,arrowup:.05}[k];
    if(sl&&d){e.preventDefault();setSlider(sl.dataset.slide,hooks.getVolume(sl.dataset.slide)+d);return}
    if(k==='enter'||k===' ')return; // pressed buttons work by themselves
    if(practice&&running&&!p.dead&&!p.won){
      if(k==='z')flags.push({x:p.x,y:p.y,cam,p:clone(p)});
      if(k==='x')flags.pop();
    }
  },true);
  window.addEventListener('keyup',e=>{if(open&&[' ','arrowup','w'].includes(e.key.toLowerCase()))hold=false},true);
}
// levels made by players use this place in the list
const CUSTOM=900;
function startCustom(data,h,done){GD_DATA.levels[CUSTOM]=data;level=-1;return start(CUSTOM,h,done)}
async function start(n,h,done){
  hooks=h;onExit=done;
  if(!box)build();
  load(n);
  for(const n of(lv.g||richNow?['atlas2']:[]).concat(lv.bg?['bg'+lv.bg]:[]).concat(lv.gr?['ground'+lv.gr]:[]))if(!img[n])pic(n);
  if(lv.songUrl===undefined)music.src='main/song/'+lv.song+'.mp3';else if(lv.songUrl)music.src=lv.songUrl;else{music.removeAttribute('src');music.load()}
  const custom=n===CUSTOM,title=hud.querySelector('.gName');
  title.style.display=custom?'none':'';
  if(!custom)title.setAttribute('href',`main/assets/levels/name${n}.png`);
  svgWord(hud.querySelector('.gNameText'),custom?[...lv.name].filter(c=>GD_DATA.font[c]).join(''):'',731,80,Math.min(40,900/Math.max(1,lv.name.length)));
  cv.setAttribute('aria-label',lv.name+'. Press Space to jump, Escape to pause.');
  slow=fpsCount=fpsTime=0;
  open=true;practice=false;flags=[];attempt=0;firstSave={jumps:0,attempts:0,deaths:0};
  box.style.display='';size();
  await Promise.all(Object.values(img).map(i=>i.decode().catch(()=>{})));
  if(!open)return;
  objSheet=lv.set&&lv.set.obj.some(v=>v<255)?colorSheet(lv.set.obj):null;
  warmUp();
  begin();
}
return{loadCustom:data=>{GD_DATA.levels[CUSTOM]=data;level=-1;load(CUSTOM);return END},startState:s=>prepare(fresh(),s),startCustom,clone,svgWord,wordWidth,setKit:k=>{kit=k},start,load,step,fresh,get END(){return END},opt,isOpen:()=>open,debug:()=>({p,attempt,running,practice,flags:flags.length,music,hold}),set:v=>Object.assign(p,v)};
})();
