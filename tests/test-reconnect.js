// `npm run test:reconnect`: session take-over, resume and tournament-leave behaviour against the real server.
const {spawn}=require('child_process'),net=require('net'),WebSocket=require('ws'),path=require('path');
const {runner}=require('./testkit'),{chars}=require('../src/data');
const t=runner('Reconnect test'),team=Object.keys(chars).slice(0,5);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const freePort=()=>new Promise(r=>{const s=net.createServer().listen(0,()=>{const p=s.address().port;s.close(()=>r(p));});});
(async()=>{
  const port=await freePort();
  const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:port,IMAGE_LOOKUP:'off',RATE_LIMIT:'off',TOUR_NEXT_MS:'200'},stdio:'ignore'});
  const all=[];
  const cli=()=>new Promise((res,rej)=>{const w=new WebSocket('ws://127.0.0.1:'+port),c={w,in:[],code:null,send:o=>w.send(JSON.stringify(o)),last:x=>[...c.in].reverse().find(m=>m.t===x)};
    all.push(w);w.on('message',d=>{const m=JSON.parse(d);c.in.push(m);if(m.t==='hello'){c.token=m.token;res(c);}});w.on('close',code=>c.code=code);w.on('error',rej);});
  try{
    for(let i=0;i<60;i++){try{if((await fetch(`http://127.0.0.1:${port}/health`)).ok)break;}catch{}await wait(100);}
    // a second connection takes over a live session
    const a=await cli(),b=await cli();b.send({t:'resume',token:a.token});await wait(300);
    t.eq(a.code,4001,'the replaced connection is closed with code 4001');
    // a connection that opened a room and then resumes leaves no ownerless room behind
    const old=await cli();old.w.close();await wait(100);
    const d=await cli();d.send({t:'create',team,name:'Ghost',pub:true});await wait(100);d.send({t:'resume',token:old.token});await wait(100);
    const e=await cli();await wait(400);
    t.eq(e.last('lobby').rooms.filter(r=>r.name==='Ghost').length,0,'no orphan room after resume');
    // the watched match ends while the spectator is away: told once, then forgotten
    const p1=await cli(),p2=await cli(),s=await cli();
    p1.send({t:'search',team,name:'P1',spec:true});await wait(100);p2.send({t:'search',team,name:'P2',spec:true});await wait(600);
    s.send({t:'watch',id:s.last('lobby').matches[0].id});await wait(200);s.w.terminate();await wait(100);p1.send({t:'leave'});await wait(100);
    const s2=await cli();s2.send({t:'resume',token:s.token});await wait(200);t.ok(!!s2.last('specEnd'),'returning spectator learns the match ended');
    s2.w.terminate();await wait(100);const s3=await cli();s3.send({t:'resume',token:s.token});await wait(200);t.ok(!s3.last('specEnd'),'no repeated message on the next reconnect');
    // leaving a running tournament: nothing but the "you are out" message
    const T=[await cli(),await cli(),await cli()];T[0].send({t:'tour',a:'create',team,name:'T0',uid:'u0'});await wait(200);const code=T[0].last('tour').s.code;
    T[1].send({t:'tour',a:'join',code,team,name:'T1',uid:'u1'});T[2].send({t:'tour',a:'join',code,team,name:'T2',uid:'u2'});await wait(200);T[0].send({t:'tour',a:'start'});await wait(400);
    const q=T.find(c=>c.last('state'));q.in.length=0;q.send({t:'tour',a:'leave'});await wait(300);
    t.eq(q.in.filter(m=>m.t==='tour'||m.t==='state').map(m=>m.t+':'+(m.s?'full':'null')),['tour:null'],'leaver gets only the empty tournament state');
  }finally{all.forEach(w=>w.terminate());proc.kill();}
  t.done();
})().catch(e=>{console.error(e);process.exit(1);});
