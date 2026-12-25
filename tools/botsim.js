// node tools/botsim.js [matches=1000] [levelA=hard] [levelB=easy]
// Mirror matches: both sides get the SAME five characters and abilities; sides alternate every match.
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads');
const E=require('../src/engine'),Bot=require('../src/bot'),{chars,moves}=require('../src/data');
async function battle(ids,levels){
  const p=levels.map((l,i)=>{const s={name:'P'+i,team:ids.map(E.make),active:0};s.team.forEach(c=>Object.defineProperty(c,'team',{value:s.team}));return s;});
  const b={p,turn:1,afk:[0,0],need:[true,true],choice:[null,null],forced:false,over:false,arena:null,trickRoom:0,tailwind:[0,0]};
  E.begin(b,()=>{});
  const mem=[Bot.newMemory(),Bot.newMemory()];let switches=0,status=0;
  for(let g=0;g<400;g++){
    levels.forEach((l,i)=>{if(l!=='easy')Bot.observe(b,i,mem[i]);});
    const ch=[null,null];
    for(let i=0;i<2;i++)if(b.need[i]){ch[i]=await Bot.choose(b,i,levels[i],mem[i]);if(!b.forced&&ch[i].kind==='switch'&&levels[i]!=='easy')switches++;const a=b.p[i].team[b.p[i].active];if(levels[i]!=='easy'&&ch[i].kind==='move'&&ch[i].i>=0&&moves[a.moves[ch[i].i]].cat==='X')status++;}
    b.choice=ch;const r=await E.step(b);
    if(r.winner)return {w:r.winner==='draw'?-1:b.p.indexOf(r.winner),turns:b.turn,switches,status};
  }
  return {w:-1,turns:b.turn,switches,status};
}
const ABILITY=id=>{const l=chars[id].abilities;return id+':'+l[Math.floor(Math.random()*l.length)];};
if(!isMainThread){(async()=>{
  const {from,to,A,B}=workerData,r={w:0,l:0,d:0,turns:0,switches:0,status:0,n:0};
  for(let k=from;k<to;k++){
    const ids=Object.keys(chars).sort(()=>Math.random()-0.5).slice(0,5).map(ABILITY),flip=k%2;
    const x=await battle(ids,flip?[B,A]:[A,B]);
    r.n++;r.turns+=x.turns;r.switches+=x.switches;r.status+=x.status;
    if(x.w<0)r.d++;else if(x.w===flip)r.w++;else r.l++;
  }
  parentPort.postMessage(r);
})();}else{
  const n=+process.argv[2]||1000,A=process.argv[3]||'hard',B=process.argv[4]||'easy',cpu=require('os').cpus().length,t0=Date.now();
  Promise.all(Array.from({length:cpu},(_,i)=>new Promise((res,rej)=>new Worker(__filename,{workerData:{from:Math.floor(n*i/cpu),to:Math.floor(n*(i+1)/cpu),A,B}}).on('message',res).on('error',rej)))).then(rs=>{
    const s=rs.reduce((a,r)=>{for(const k in r)a[k]=(a[k]||0)+r[k];return a;},{});
    console.log(`${A} vs ${B}: ${s.n} matches | ${A} wins ${s.w} (${(s.w/s.n*100).toFixed(1)}%), ${B} wins ${s.l} (${(s.l/s.n*100).toFixed(1)}%), draws ${s.d} | avg turns ${(s.turns/s.n).toFixed(1)}, voluntary switches per match ${(s.switches/s.n).toFixed(2)} | status moves per match ${(s.status/s.n).toFixed(2)} | ${((Date.now()-t0)/1000).toFixed(0)} s`);
  });
}
