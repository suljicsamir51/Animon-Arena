const express=require('express'),http=require('http'),path=require('path'),crypto=require('crypto');
const app=express(),srv=http.createServer(app),io=require('socket.io')(srv,{maxHttpBufferSize:1e4});
const QR=require('qrcode');app.set('trust proxy',1);
app.get('/qr/:code',async(req,res)=>{const c=String(req.params.code);if(!/^[0-9A-F]{6}$/.test(c))return res.sendStatus(400);
  res.type('svg').send(await QR.toString(`${req.protocol}://${req.get('host')}/?room=${c}`,{type:'svg',margin:2}));});
app.use(express.static(path.join(__dirname,'public')));
const Q=require('./questions.json').map((q,id)=>({id,q:q.question,category:q.category||'',options:q.options.map(o=>({name:o.text,image:o.imageUrl}))}));
app.get('/categories',(_,res)=>res.json([...new Set(Q.map(q=>q.category).filter(Boolean))]));
const rooms=new Map(),token=()=>crypto.randomBytes(16).toString('hex');
const int=(v,a,b,d)=>Number.isFinite(+v)?Math.min(b,Math.max(a,Math.round(+v))):d;
const txt=v=>String(v??'').trim().slice(0,24);
function settings(s={},old){
  const d=old||{name:'Anime night',max:50,rounds:10,time:30,points:1,late:true,list:true,auto:false,count:true,reconnect:true,categories:[]};
  const b=k=>typeof s[k]==='boolean'?s[k]:d[k];
  return {name:txt(s.name)||d.name,max:int(s.max,1,100,d.max),rounds:int(s.rounds,1,50,d.rounds),time:int(s.time,5,180,d.time),points:int(s.points,1,100,d.points),
    late:b('late'),list:b('list'),auto:b('auto'),count:b('count'),reconnect:b('reconnect'),
    categories:Array.isArray(s.categories)?s.categories.filter(c=>Q.some(q=>q.category===c)):d.categories};
}
const awards=require('./awards');
const stats=()=>({score:0,correct:0,wrong:0});
function view(r,p){
  const admin=!p,show=r.phase==='results';
  return {admin,code:r.code,host:r.host,phase:r.phase,paused:r.paused,adminOnline:!!r.adminSid,s:r.s,round:r.round,q:r.phase==='lobby'||r.phase==='finished'?null:r.q,
    left:r.paused?r.left:Math.max(0,r.ends-Date.now()),stats:r.stats,note:r.note,
    total:r.players.size,online:[...r.players.values()].filter(x=>x.sid).length,
    voted:admin?r.votes.size:undefined,myVote:p?r.votes.get(p.token):undefined,
    awards:r.phase==='finished'?r.awards:null,
    result:show?{...r.result,votes:r.s.count?r.votes.size:null}:null,
    players:admin||r.s.list?[...r.players.values()].map(x=>({id:x.id,name:x.name,on:!!x.sid})):null,
    blocked:admin?[...r.blocked].map(([id,v])=>({id,...v})):undefined};
}
const sendAdmin=r=>r.adminSid&&io.to(r.adminSid).emit('state',view(r));
const sendP=(r,p)=>p.sid&&io.to(p.sid).emit('state',view(r,p));
function sync(r){sendAdmin(r);r.players.forEach(p=>sendP(r,p));}
function timer(r,ms,fn){clearTimeout(r.timer);r.left=ms;r.ends=Date.now()+ms;r.fn=fn;r.timer=setTimeout(fn,ms);}
function stop(r){clearTimeout(r.timer);r.fn=null;r.ends=0;r.left=0;}
function pick(r){
  const all=Q.filter(q=>!r.s.categories.length||r.s.categories.includes(q.category));
  let pool=all.filter(q=>!r.used.has(q.id));
  if(!pool.length){all.forEach(q=>r.used.delete(q.id));pool=all.filter(q=>!r.q||q.id!==r.q.id);if(!pool.length)pool=all;r.note='All questions in these categories have been played, so they are starting over.';}
  const q=pool[crypto.randomInt(pool.length)];r.used.add(q.id);return q;
}
function vote(r){r.votes.clear();r.times=new Map();r.result=null;r.phase='voting';r.paused=false;timer(r,r.s.time*1000,()=>close(r));}
function next(r){
  if(r.round>=r.s.rounds){finish(r);return sync(r);}
  r.note='';r.q=pick(r);r.round++;vote(r);sync(r);
}
function close(r){stop(r);r.phase='guessing';sync(r);}
function reveal(r,g){
  const counts=[0,0,0];r.votes.forEach(v=>counts[v]++);
  const top=Math.max(...counts),winners=top?[0,1,2].filter(i=>counts[i]===top):[];
  const ok=winners.includes(g);
  if(winners.length){r.stats[ok?'correct':'wrong']++;if(ok)r.stats.score+=r.s.points;}
  r.hist.push({counts,winners,guess:g,votes:[...r.votes].map(([t,v])=>({t,v,at:r.times.get(t)}))});
  r.result={counts,winners,guess:g,ok};r.phase='results';
  if(r.s.auto)timer(r,12000,()=>next(r));
  sync(r);
}
function finish(r){stop(r);r.paused=false;r.phase='finished';r.awards=awards(r.players,r.hist);}
function reset(r){r.hist=[];stop(r);r.phase='lobby';r.paused=false;r.round=0;r.stats=stats();r.votes.clear();r.result=null;r.note='';}
function destroy(r){stop(r);rooms.delete(r.code);io.to(r.code).emit('gone','The room was closed.');io.in(r.code).socketsLeave(r.code);}

io.on('connection',sock=>{
  let hits=0,since=Date.now(),me=null;
  sock.use((_,n)=>{if(Date.now()-since>1000){since=Date.now();hits=0;}if(++hits<=15)n();});
  const on=(e,f)=>sock.on(e,(d,cb)=>{const reply=typeof cb==='function'?cb:()=>{};try{f(d||{},reply);}catch(x){console.error(x);reply({error:'Server error'});}});
  const attach=(r,p,cb)=>{
    const sid=p?p.sid:r.adminSid;
    if(sid&&sid!==sock.id){io.to(sid).emit('gone','Opened in another tab.');io.sockets.sockets.get(sid)?.leave(r.code);}
    if(p)p.sid=sock.id;else r.adminSid=sock.id;
    me={r,p};sock.join(r.code);r.seen=Date.now();
    cb({ok:true,code:r.code,token:p?p.token:r.token,admin:!p});sync(r);
  };
  on('create',(d,cb)=>{
    if(rooms.size>=200)return cb({error:'Server is full.'});
    let code;do code=crypto.randomBytes(3).toString('hex').toUpperCase();while(rooms.has(code));
    const r={code,token:token(),host:txt(d.host)||'Streamer',s:settings(d.settings),players:new Map(),blocked:new Map(),used:new Set(),votes:new Map(),phase:'lobby',round:0,stats:stats(),hist:[],times:new Map(),q:null,ends:0,left:0};
    rooms.set(code,r);attach(r,null,cb);
  });
  on('join',(d,cb)=>{
    const r=rooms.get(txt(d.code).toUpperCase());
    if(!r)return cb({error:'No room with that code.'});
    if(d.token===r.token)return attach(r,null,cb);
    const cid=txt(d.cid),name=txt(d.name);
    let p=r.players.get(d.token);
    if(r.blocked.has(cid)||[...r.blocked.values()].some(b=>b.name.toLowerCase()===(p?p.name:name).toLowerCase()))return cb({error:'You are blocked from this room.'});
    if(p){if(!r.s.reconnect&&!p.sid)return cb({error:'Reconnecting is turned off.'});return attach(r,p,cb);}
    if(!cid||!name)return cb({error:'Enter a username.'});
    if([r.host,...[...r.players.values()].map(x=>x.name)].some(n=>n.toLowerCase()===name.toLowerCase()))return cb({error:'That username is taken.'});
    if(r.players.size>=r.s.max)return cb({error:'The room is full.'});
    if(!r.s.late&&r.phase!=='lobby')return cb({error:'The game has already started.'});
    p={token:token(),id:token().slice(0,8),cid,name,sid:null};r.players.set(p.token,p);attach(r,p,cb);
  });
  on('vote',(d,cb)=>{
    if(!me?.p)return;const{r,p}=me;
    if(p.sid!==sock.id||!r.players.has(p.token)||r.phase!=='voting'||r.paused||Date.now()>r.ends||r.votes.has(p.token)||![0,1,2].includes(d.i))return cb({error:'Vote not accepted.'});
    r.votes.set(p.token,d.i);r.times.set(p.token,Math.min(1,Math.max(0,1-(r.ends-Date.now())/(r.s.time*1000))));sendP(r,p);sendAdmin(r);
  });
  on('admin',(d,cb)=>{
    if(!me||me.p||me.r.adminSid!==sock.id||!rooms.has(me.r.code))return cb({error:'Not allowed.'});
    const r=me.r,a=d.a,active=['voting','guessing'].includes(r.phase);
    if(a==='start'&&r.phase==='lobby'&&!r.paused)return next(r);
    if(a==='next'&&r.phase==='results'&&!r.paused)return next(r);
    if(a==='closeVoting'&&r.phase==='voting'&&!r.paused)return close(r);
    if(a==='guess'&&r.phase==='guessing'&&!r.paused&&[0,1,2].includes(d.i))return reveal(r,d.i);
    if(a==='skip'&&active){stop(r);r.round--;return next(r);}
    if(a==='restart'&&active){vote(r);return sync(r);}
    if(a==='pause'&&!r.paused&&!['lobby','finished'].includes(r.phase)){r.left=r.fn?Math.max(0,r.ends-Date.now()):0;clearTimeout(r.timer);r.paused=true;}
    else if(a==='resume'&&r.paused){r.paused=false;if(r.fn)timer(r,r.left,r.fn);}
    else if(a==='end'&&r.phase!=='lobby')finish(r);
    else if(a==='new'||a==='reset'){if(a==='new')reset(r);else{r.stats=stats();r.hist=[];}}
    else if(a==='settings'){r.s=settings(d.settings,r.s);}
    else if(['remove','kick','ban'].includes(a)){
      const p=[...r.players.values()].find(x=>x.id===d.id);if(!p)return;
      r.players.delete(p.token);r.votes.delete(p.token);
      if(a!=='remove')r.blocked.set(p.cid,{name:p.name,type:a});
      if(p.sid){io.to(p.sid).emit('gone',a==='ban'?'You were banned.':'You were removed from the room.');io.sockets.sockets.get(p.sid)?.leave(r.code);}
    }
    else if(a==='unban')r.blocked.delete(d.id);
    else if(a==='destroy')return destroy(r);
    else return cb({error:'Not possible right now.'});
    sync(r);
  });
  sock.on('disconnect',()=>{
    if(!me||!rooms.has(me.r.code))return;const{r,p}=me;
    if(p){if(p.sid===sock.id)p.sid=null;sendAdmin(r);}
    else if(r.adminSid===sock.id){
      r.adminSid=null;
      if(!['lobby','finished'].includes(r.phase)&&!r.paused){r.left=r.fn?Math.max(0,r.ends-Date.now()):0;clearTimeout(r.timer);r.paused=true;}
      sync(r);
    }
  });
});
// rooms without an admin are removed after 30 minutes
setInterval(()=>rooms.forEach(r=>{if(r.adminSid)r.seen=Date.now();else if(Date.now()-r.seen>18e5)destroy(r);}),60000);
srv.listen(process.env.PORT||3000,()=>console.log('Running'));
