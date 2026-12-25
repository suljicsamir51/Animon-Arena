// `npm run test:tournament`: tournament rules with fake battles (3, 4, 7, 8 players), then the real server over WebSockets.
const {spawn}=require('child_process'),net=require('net'),path=require('path'),WebSocket=require('ws');
const {runner,chars}=require('./testkit'),T=require('../src/tournament');
const t=runner('Tournament test'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function world(){
  let code=0;const w={live:new Map(),played:[]};
  w.tours=T.create({send(){},detach(){},
    play(a,b,tm){const g={a,b,tm};w.live.set(a.ws,g);w.live.set(b.ws,g);a.ws.b=b.ws.b=g;w.played.push([a.id,b.id].sort().join('-'));return 'm'+w.played.length;},
    abort(ws){const g=w.live.get(ws);if(g)w.end(g,g.a.ws===ws?1:0,3,true);}},{nextMs:0,newCode:()=>'T'+(++code)});
  w.end=(g,winner,turns=10,ff=false)=>{for(const p of[g.a,g.b]){w.live.delete(p.ws);p.ws.b=null;}g.tm.done(winner,turns,[100,50],ff);};
  w.games=()=>[...new Set(w.live.values())];
  return w;
}
function lobby(n){
  const w=world(),ws=Array.from({length:n},(_,i)=>({token:'k'+i,readyState:1}));
  ws.forEach((s,i)=>w.tours.handle(s,{a:i?'join':'create',code:'T1',uid:'u'+i},'P'+i,['x']));
  return {w,ws,t:ws[0].tour};
}
async function playOut(w,tour){for(let i=0;i<50&&!tour.over;i++){for(const g of w.games())w.end(g,g.a.id<g.b.id?0:1);await sleep(2);}}
async function unit(){
  for(const n of[3,4,7,8]){
    const {w,ws,t:tr}=lobby(n);
    t.ok(w.tours.handle(ws[1],{a:'start'}),n+': only the admin starts');
    w.tours.handle(ws[0],{a:'start'});
    t.eq(w.games().length,Math.floor(n/2),n+': a whole round runs at once');
    await playOut(w,tr);
    t.eq([tr.over,w.played.length,new Set(w.played).size],[true,n*(n-1)/2,n*(n-1)/2],n+': every pair exactly once');
    t.eq(tr.rounds,n%2?n:n-1,n+': rounds');
    t.eq(T.standings(tr.players,tr.matches).map(r=>r.wins),Array.from({length:n},(_,i)=>n-1-i),n+': table order');
  }
  let {w,ws}=lobby(8);
  t.ok(w.tours.handle({token:'z',readyState:1},{a:'join',code:'T1'},'Ninth',['x']),'a 9th player is refused');
  ({w,ws}=lobby(2));t.ok(w.tours.handle(ws[0],{a:'start'}),'2 players cannot start');
  {const x=lobby(4),tr=x.t,k=x.ws[1];
    t.ok(x.w.tours.handle(x.ws[2],{a:'kick',id:1}),'only the admin kicks');
    x.w.tours.handle(x.ws[0],{a:'start'});x.w.tours.handle(x.ws[0],{a:'kick',id:2});
    t.ok(x.w.tours.handle(k,{a:'join',code:'T1',uid:'u1'},'Other',['x']),'kicked player cannot return');
    t.ok(x.w.tours.handle({token:'new',readyState:1},{a:'join',code:'T1'},'Late',['x']),'nobody joins after the start');
    await playOut(x.w,tr);
    t.eq(T.standings(tr.players,tr.matches).find(r=>r.id===2).losses,3,'kick: all remaining matches lost');}
  {const x=lobby(3),tr=x.t;x.w.tours.handle(x.ws[0],{a:'start'});
    for(const g of x.w.games())x.w.end(g,0,12);
    x.w.tours.drop(x.ws[0]);
    t.eq([tr.admin,tr.matches[0].done,tr.matches[0].forfeit],[2,true,false],'admin leaves: next is admin, played result stays');
    await playOut(x.w,tr);t.ok(tr.over,'tournament still finishes');}
  const P=[1,2,3].map(id=>({id}));
  const M=(a,b,winner,turns,forfeit=false,hp=[0,0])=>({p:[a,b],done:true,winner,turns,forfeit,hp});
  t.eq(T.standings(P,[M(1,2,1,20),M(1,3,1,0,true)])[0].turns,40,'forfeit win = average of the other wins');
  t.eq(T.standings(P,[M(1,2,1,0,true)])[0].turns,T.MAX_TURNS,'only forfeit wins = maximum turns');
  t.eq(T.standings(P,[M(1,2,1,30),M(2,3,2,10)])[0].id,2,'tie on wins: fewer turns is better');
  t.eq(T.standings(P.slice(0,2).concat({id:3},{id:4}),[M(2,1,2,10),M(1,3,1,10),M(2,4,4,9)]).filter(r=>r.wins===1&&r.turns===10).map(r=>r.id),[2,1],'then head to head');
  t.eq(T.standings(P,[M(1,2,1,10,false,[10,0]),M(2,3,2,10,false,[0,0]),M(3,1,3,10,false,[500,0])]).map(r=>r.id),[3,1,2],'circle: then total remaining HP');
}
async function server(){
  const port=await new Promise(r=>{const s=net.createServer().listen(0,()=>{const p=s.address().port;s.close(()=>r(p));});});
  const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:port,IMAGE_LOOKUP:'off',RATE_LIMIT:'off',TOUR_GRACE_MS:'700',TOUR_NEXT_MS:'50'},stdio:'ignore'});
  try{
    for(let i=0;i<80;i++){try{await fetch(`http://127.0.0.1:${port}/health`);break;}catch{await sleep(100);}}
    const team=Object.keys(chars).slice(0,5);
    const open=()=>new Promise(res=>{const w=new WebSocket(`ws://127.0.0.1:${port}`),c={w,log:[],tour:null,send:o=>w.send(JSON.stringify(o))};
      w.on('message',raw=>{const m=JSON.parse(raw);c.log.push(m);if(m.t==='hello'){c.token=m.token;res(c);}if(m.t==='tour')c.tour=m.s;});});
    const c=[await open(),await open(),await open()];
    c[0].send({t:'tour',a:'create',name:'A',team,uid:'a'});await sleep(100);
    const code=c[0].tour.code;
    c[1].send({t:'tour',a:'join',code,name:'B',team:['nope'],uid:'b'});await sleep(100);
    t.ok(!c[1].tour,'server rejects an invalid deck');
    for(const i of[1,2])c[i].send({t:'tour',a:'join',code,name:'P'+i,team,uid:'u'+i});
    await sleep(150);t.eq(c[0].tour.players.length,3,'three players in the lobby');
    c[1].send({t:'tour',a:'start'});await sleep(100);t.ok(!c[0].tour.started,'non-admin cannot start');
    c[0].send({t:'tour',a:'start'});await sleep(200);
    const live=c[0].tour.matches.find(m=>m.live),idle=c.find((x,i)=>!live.p.includes(i+1));
    idle.send({t:'watch',id:live.live});await sleep(150);t.ok(idle.log.some(m=>m.t==='spec'),'waiting player can watch');
    // drop one playing client, come back in time, then disappear for good
    const gone=live.p.find(id=>id!==1)-1,old=c[gone];old.w.terminate();await sleep(150);
    const back=await open();back.send({t:'resume',token:old.token});await sleep(900);
    t.ok(back.tour&&!back.tour.players[gone].out&&back.log.some(m=>m.t==='state'),'reconnect in time returns to the match');
    back.w.terminate();await sleep(1200);
    t.ok(c[0].tour.players[gone].out,'after the grace time the player is out');
    t.ok(c[0].tour.matches.filter(m=>m.p.includes(gone+1)).every(m=>m.done&&m.winner!==gone+1),'and loses all matches');
    const other=[1,2].find(i=>i!==gone);c[other].send({t:'tour',a:'leave'});await sleep(300);
    t.ok(c[0].tour.over,'forfeit by leaving ends the tournament');
    t.eq(c[0].tour.table[0].id,1,'the remaining player wins');
    for(const x of c)x.w.terminate();
  }finally{proc.kill();}
}
(async()=>{try{await unit();await server();}catch(e){t.ok(false,e.stack);}t.done();})();
