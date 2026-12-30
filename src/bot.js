// Computer opponent: easy (the original bot), normal and hard.
// Rules are never re-implemented here: every move is tried with the REAL engine on a COPY of the battle.
// Fair play: the copy of the foe is built only from what a player can see (see observe/foeCopy): the active
// character, characters already sent out and moves already used. b.choice of the foe is never read.
const E=require('./engine'),{chars,moves,CHART,TITANS}=require('./data');
const LEVELS=['easy','normal','hard'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const alive=c=>c.hp>0;

// ---------- random numbers of the bot's own simulations (never predicts the real rolls) ----------
function seeded(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// swaps Math.random only for a synchronous call
function withRng(f,fn){const o=Math.random;Math.random=f;try{return fn();}finally{Math.random=o;}}

// ---------- EASY: the original bot, unchanged ----------
function easy(b,i){
  const s=b.p[i],a=s.team[s.active],f=b.p[1-i],d=f.team[f.active];
  if(a.hp<=0)return {kind:'switch',i:s.team.findIndex(alive)};
  const score=n=>{const v=moves[n];if(v.cat==='S'&&d.ability==='Anti-Magic')return 0;if(v.cat!=='X'&&v.type==='Lightning'&&d.ability==='Rubber Body')return 0;if(v.fx==='sand')return f.sand?0:60;return v.cat==='X'?30+E.rnd(30):(v.power||90)*E.eff(v.type,d)*(a.types.includes(v.type)?1.5:1)*(0.8+E.rnd(0.4));};
  const ok=new Set(E.usable(a));
  const best=a.moves.map((n,k)=>({k,v:ok.has(k)?score(n):-1})).sort((p,q)=>q.v-p.v)[0];
  return {kind:'move',i:best.v<0?-1:best.k};
}

// ---------- what the bot is allowed to know ----------
const newMemory=()=>({seen:{},history:[],streak:0});
// public fields only (bench, unused moves, PP and the sleep counter stay hidden)
const PUBLIC=['hp','max','status','mod','ability','perish','intim','form','tired','voided','bored','stacks','sub','types','trap','ev','ac','prot','infUsed','sprung','guard','opening','tox','tailwind','mastered','frozen','chill','gear','ward','exited'];
function observe(b,i,mem){
  const f=b.p[1-i],c=f.team[f.active];
  const rec=mem.seen[c.id]||(mem.seen[c.id]={moves:[]});
  rec.pub={};for(const k of PUBLIC)if(c[k]!==undefined)rec.pub[k]=c[k];
  // a move with spent PP is exactly a move that was announced in the battle log
  for(const m of f.team){const r=mem.seen[m.id];if(!r)continue;m.moves.forEach((n,k)=>{if(m.pp[k]<moves[n].pp&&!r.moves.includes(n))r.moves.push(n);});if(m.hp<=0)r.pub.hp=0;}
}
// a plain attack standing in for a move the foe has not shown yet
const PROXY={};
function proxy(type,cat){
  const key=type+cat;if(PROXY[key]!==undefined)return PROXY[key];
  const l=Object.values(moves).filter(m=>m.type===type&&m.cat!=='X'&&m.power>=60&&m.power<=120);
  const rank=m=>(m.cat===cat?0:100)+(m.fx?50:0)+Math.abs(m.power-90);
  return PROXY[key]=l.sort((p,q)=>rank(p)-rank(q))[0]?.name||null;
}
function foeCopy(id,rec){
  const c=E.make(id+':'+rec.pub.ability);Object.assign(c,rec.pub);c.sleep=1;c.sub=rec.pub.sub||null;
  const list=rec.moves.slice();
  const cat=c.stats[1]>=c.stats[3]?'P':'S';
  if(list.length<4)for(const t of c.types){
    if(list.some(n=>moves[n].type===t&&moves[n].cat!=='X'))continue;
    const p=proxy(t,cat);if(p&&!list.includes(p))list.push(p);
  }
  if(!list.length)list.push('Bored Jab');
  c.moves=list;c.pp=list.map(n=>Math.max(1,moves[n].pp));return c;
}
const clone=c=>({...c,pp:c.pp.slice()});
const link=side=>{side.team.forEach(c=>Object.defineProperty(c,'team',{value:side.team,configurable:true}));return side;};
// the battle as the bot sees it: index 0 = bot, index 1 = foe
function view(b,i,mem){
  observe(b,i,mem);
  const s=b.p[i],f=b.p[1-i],act=f.team[f.active];
  const team=[foeCopy(act.id,mem.seen[act.id])];
  for(const id in mem.seen)if(id!==act.id&&mem.seen[id].pub.hp>0)team.push(foeCopy(id,mem.seen[id]));
  const left=E.left(f),hidden=Math.max(0,left-team.filter(alive).length);
  for(let k=left;k<f.team.length;k++){const dead=clone(team[0]);dead.hp=0;team.push(dead);}
  return {hidden,turn:b.turn,forced:!!b.forced,arena:b.arena&&{...b.arena},trickRoom:b.trickRoom,tailwind:[b.tailwind[i],b.tailwind[1-i]],
    p:[link({name:'Me',active:s.active,sand:s.sand||0,team:s.team.map(clone)}),link({name:'Foe',active:0,sand:f.sand||0,team})]};
}
const copy=v=>({...v,arena:v.arena&&{...v.arena},tailwind:v.tailwind.slice(),choice:[null,null],need:[true,true],forced:false,counted:false,
  p:v.p.map(s=>link({...s,team:s.team.map(clone)}))});
const act=(v,i)=>v.p[i].team[v.p[i].active];

// ---------- damage estimate (engine with average rolls) ----------
function hitChance(a,d,m){
  if(!m.acc)return 1;
  const acc=(m.acc+(E.has(a,'Deadeye')?10:0)-(a.status==='bln'?25:0)-(E.has(d,'Mistaken Legend')?10:0))*(1+0.15*clamp(a.ac-(E.has(a,'Poker Face')?0:d.ev),-3,3));
  return clamp(acc/100,0,1);
}
const freeToAct=(a,d)=>({par:0.75,cnf:0.8,frz:0.4,slp:0.35}[a.status]||1)*(E.has(d,'King Engine')&&!E.has(a,'Unbroken Soul')?0.8:1);
function damage(v,side,k){
  const a0=act(v,side),d0=act(v,1-side),n=k<0?null:a0.moves[k],m=n?moves[n]:{cat:'P',acc:100};
  if(m.cat==='X')return 0;
  const w=copy(v),a=act(w,side),d=act(w,1-side);
  if(a.status==='frz'||a.status==='slp')a.status=null;
  a.tired=a.flinch=false;a.voided=0;d.shield=false;d.acted=false;
  const hp=d.hp;
  withRng(()=>0.5,()=>E.attack(a,d,k,()=>{},w,side));
  return (hp-d.hp)*hitChance(a0,d0,m);
}
// best share of the foe's max HP that the active character of `side` takes per turn
function pressure(v,side){
  const a=act(v,side),d=act(v,1-side);let best=0;
  for(const k of E.usable(a)){const m=moves[a.moves[k]];if(m.cat==='X'||m.fx==='snore')continue;
    let x=damage(v,side,k)/d.max;if(m.fx==='exhaust')x*=0.6;best=Math.max(best,x);}
  best*=freeToAct(a,d);
  if(['psn','brn','bld','seal'].includes(d.status)&&!E.has(d,'Spirit Ward'))best+=d.status==='psn'?0.12:0.06;
  return best;
}
const faster=v=>{const x=E.stat(act(v,0),'spe'),y=E.stat(act(v,1),'spe');return x===y?0.5:(x>y)!==(v.trickRoom>0)?1:0;};
// who wins if the two active characters keep attacking: -1 .. 1
function matchup(v){
  const a=act(v,0),d=act(v,1);if(!alive(a)||!alive(d))return alive(a)?0.5:alive(d)?-0.5:0;
  const ha=a.hp/a.max,hd=d.hp/d.max,p=pressure(v,0),q=pressure(v,1),first=faster(v);
  const n=p>0?Math.ceil(hd/p):99,m=q>0?Math.ceil(ha/q):99;
  const edge=clamp((m-n+(first-0.5))/2,-1,1);
  return 0.7*edge+0.3*clamp(p-q,-1,1);
}

// ---------- value of a position ----------
const STATUS={brn:0.22,psn:0.22,frz:0.3,par:0.2,slp:0.35,bld:0.18,seal:0.2,cnf:0.12,chl:0.1,bln:0.14,fear:0.14};
function evaluate(v){
  let s=-v.hidden*1.7;
  for(let side=0;side<2;side++){
    const sign=side?-1:1,team=v.p[side].team;
    for(const c of team){if(!alive(c))continue;
      let x=0.7+c.hp/c.max;
      if(c.status)x-=STATUS[c.status]||0.1;
      if(c.perish>0)x-=0.45;
      if(c.voided>0)x-=0.2*c.voided;
      if(c.tired)x-=0.15;
      if(c.trap>0)x-=0.08;
      s+=sign*x;}
    if(v.p[side].sand>0)s-=sign*0.06*team.filter(alive).length;
  }
  if(!v.p[0].team.some(alive))s-=10;
  if(!v.p[1].team.some(alive)&&!v.hidden)s+=10;
  return s+0.5*matchup(v);
}

// ---------- which moves make no sense now (covers every move effect; the rest is judged by simulation) ----------
const immune=(d,st)=>(E.has(d,'Unbroken Soul')&&['fear','cnf'].includes(st))||(E.has(d,'Holy Vessel')&&['brn','psn','bld','seal'].includes(st))||(E.has(d,'Snow Reindeer')&&['frz','chl'].includes(st));
const STATUS_FX=/^(chl|brn|par|frz|psn|bld|seal|cnf|slp|fear|bln)\d*$/;
function useless(v,k){
  const a=act(v,0),d=act(v,1),m=moves[a.moves[k]],fx=m.fx.split(' ')[0];
  if(fx==='talk'||fx==='snore')return a.status!=='slp';
  if(fx==='sacko')return a.hp/a.max>0.35;   // self-KO move: only worth it when nearly down
  if(m.cat!=='X')return (m.cat==='S'&&E.has(d,'Anti-Magic'))||(m.type==='Lightning'&&E.has(d,'Rubber Body'));
  const st=fx.match(STATUS_FX),hp=a.hp/a.max,mir=E.has(d,'Mirror Counter');
  if(st)return mir||!!d.status||immune(d,st[1]);
  if(fx==='sacbld')return mir||!!d.status||immune(d,'bld')||hp>0.3;
  if(fx==='smoke')return a.ev>=3;
  if(fx==='eva+1')return a.ev>=2;
  let q=fx.match(/^\+(atk|def|spa|spd|spe)(\d)$/);
  if(q||fx==='wall'){const key=q?q[1]:'def',cur=a.mod&&a.mod.stat===key?a.mod.stage:0;
    if(E.has(a,'Twisted Fate'))return true;                      // a boost would turn into a drop
    if(fx==='wall'&&hp<0.6)return false;
    if(cur>=2||(a.form==='titan'&&TITANS[a.ability]===key))return true;
    if(a.mod&&a.mod.stat!==key&&a.mod.stage>0)return true;      // only one stat at a time: do not replace a boost
    if(key==='atk'||key==='spa')return !a.moves.some(n=>moves[n].cat===(key==='atk'?'P':'S'));
    return false;}
  q=fx.match(/^(atk|def|spa|spd|spe|accu)-(\d)$/);
  if(q){if(mir)return true;if(q[1]==='accu')return d.ac<=-2;
    return !!(d.mod&&d.mod.stat===q[1]&&d.mod.stage<0)||E.has(d,'Twisted Fate')||(E.has(d,'Calm Flow')&&(q[1]==='spa'||q[1]==='spd'));}
  if(fx==='heal25')return hp>0.8;
  if(fx==='snap'){
    if(hp<=0.9)return false;
    const p=E.stat(d,'atk'),s=E.stat(d,'spa'),key=p>s?'def':'spd';
    return !E.has(a,'Reality Snap')||p===s||!!(a.mod&&a.mod.stat===key&&a.mod.stage>=3);
  }
  if(fx==='heal'||fx==='mana'||fx==='sale')return hp>0.65;
  if(fx==='shield')return !!a.prot;
  if(fx==='sand')return v.p[E.has(d,'Mirror Counter')?0:1].sand>0||v.p[1].team.filter(alive).length+v.hidden<2;
  if(fx==='lightfield'||fx==='darkfield')return v.arena?.kind===(fx==='lightfield'?'Light':'Dark');
  if(fx==='tailwind')return v.tailwind[0]>0;
  if(fx==='trickroom')return faster(v)===1;   // only when we are the one being outsped (casts it, or ends the foe's)
  if(fx==='trap')return mir||d.trap>0;
  if(fx==='void')return mir||d.voided>0;
  if(fx==='perish')return mir||d.perish>0;
  return false;
}

// ---------- one simulated turn ----------
async function turn(v,mine,theirs,seed){
  const w=copy(v);w.choice=[mine,theirs];
  await withRng(seeded(seed),()=>E.step(w));   // step() runs synchronously when it has no animation hook
  return w;
}
function replies(v){
  const d=act(v,1),list=E.usable(d).map(k=>({c:{kind:'move',i:k},w:0.08+damage(v,1,k)/act(v,0).max}));
  if(!list.length)list.push({c:{kind:'move',i:-1},w:1});
  list.sort((p,q)=>q.w-p.w);
  const top=list.slice(0,4),sum=top.reduce((t,x)=>t+x.w*x.w,0);
  top.forEach(x=>x.w=x.w*x.w/sum);
  return top;
}
// send in the character with the best result against the current foe
function bestEntry(v){
  let best=null;
  v.p[0].team.forEach((c,k)=>{if(!alive(c))return;const w=copy(v);E.enter(w.p[0],k,w.p[1],()=>{});const x=evaluate(w);if(!best||x>best.x)best={x,k};});
  return {kind:'switch',i:best.k};
}

async function think(b,i,mem,level){
  const v=view(b,i,mem),a=act(v,0),hard=level==='hard';
  if(a.hp<=0)return bestEntry(v);
  if(!alive(act(v,1)))return {kind:'move',i:E.fallback(a)};
  const foe=replies(v),seed=(v.turn*7919+a.hp*31+act(v,1).hp)|0;
  const usable=E.usable(a);
  // 1) knock-out: the most reliable way, priority and Speed included (the real turn order is simulated)
  const tries=hard?16:8;let ko=null;
  for(const k of usable){
    if(damage(v,0,k)<act(v,1).hp*0.9)continue;
    let p=0,val=0;
    for(let s=0;s<tries;s++){const w=await turn(v,{kind:'move',i:k},foe[0].c,seed+s*101);if(!alive(w.p[1].team[0])){p++;}val+=evaluate(w);}
    p/=tries;val/=tries;
    if(!ko||p>ko.p||(p===ko.p&&val>ko.val))ko={k,p,val};
  }
  if(ko&&ko.p>=(hard?0.6:0.75))return {kind:'move',i:ko.k};
  // 2) otherwise compare every sensible move and switch
  let options=usable.filter(k=>!useless(v,k)).map(k=>({kind:'move',i:k}));
  if(!options.length)options=[{kind:'move',i:usable.length?usable[0]:-1}];
  const now=matchup(v);
  if(!(a.trap>0)&&(hard||now<-0.5))a.team.forEach((c,k)=>{if(k!==v.p[0].active&&alive(c))options.push({kind:'switch',i:k});});
  const samples=hard?5:2;let best=null;
  for(const o of options){
    let mean=0,worst=Infinity;
    for(let r=0;r<(hard?foe.length:1);r++){
      let x=0;for(let s=0;s<samples;s++)x+=evaluate(await turn(v,o,foe[r].c,seed+s*101+r));
      x/=samples;mean+=x*(hard?foe[r].w:1);if(foe[r].w>0.15||!hard)worst=Math.min(worst,x);
    }
    let score=hard?0.8*mean+0.2*Math.min(worst,mean):mean+Math.random()*0.25;
    // anti-loop: a switch must pay for itself, more so when repeated or when it undoes the last one
    if(o.kind==='switch')score-=0.35+0.4*mem.streak+(mem.history.includes(v.p[0].team[o.i].id)?0.35:0);
    if(!best||score>best.score)best={o,score};
  }
  return best.o;
}

// The only entry point. Always returns a legal choice.
async function choose(b,i,level,mem){
  if(level!=='normal'&&level!=='hard')return easy(b,i);
  const s=b.p[i],a=s.team[s.active];
  try{
    const c=await think(b,i,mem,level);
    if(c.kind==='switch'&&a.hp>0){mem.streak++;mem.history=[a.id,...mem.history].slice(0,2);}
    else{mem.streak=0;if(mem.history.length)mem.history.pop();}
    return c;
  }catch(e){console.error('bot error:',e);return easy(b,i);}
}

// ---------- teams ----------
const shuffle=l=>{for(let k=l.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[l[k],l[j]]=[l[j],l[k]];}return l;};
const hits=c=>new Set(c.moves.filter(n=>moves[n].cat!=='X').flatMap(n=>CHART[moves[n].type][0].split(' ')));
const weak=c=>Object.keys(CHART).filter(t=>E.eff(t,c)>1);
const quality=c=>c.stats.reduce((x,y)=>x+y,0)/100+c.moves.reduce((x,n)=>{const m=moves[n],h=m.fx.match(/^hit(\d)-(\d)/);return x+(m.cat==='X'?0.25:m.power*(h?(+h[1]+ +h[2])/2:1)*m.acc/100/200*(c.types.includes(m.type)?1.4:1));},0)/2;
function team(level){
  const ids=shuffle(Object.keys(chars));
  if(level!=='hard')return ids.slice(0,5);
  const out=[],cover=new Set(),weaks={},names=new Set();
  while(out.length<5){
    let best=null;
    for(const id of shuffle(ids.slice()).slice(0,50)){const c=chars[id];if(names.has(c.name.toLowerCase()))continue;
      const x=quality(c)+0.45*[...hits(c)].filter(t=>t&&!cover.has(t)).length-0.6*weak(c).reduce((s,t)=>s+(weaks[t]||0),0)-(out.some(o=>chars[o].types.some(t=>c.types.includes(t)))?0.8:0);
      if(!best||x>best.x)best={x,id,c};}
    out.push(best.id);names.add(best.c.name.toLowerCase());hits(best.c).forEach(t=>cover.add(t));weak(best.c).forEach(t=>weaks[t]=(weaks[t]||0)+1);
  }
  return out;
}

module.exports={LEVELS,choose,newMemory,observe,view,useless,damage,team,easy};
