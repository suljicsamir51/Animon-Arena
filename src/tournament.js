// Round-robin tournament. The server is the only authority: this module never trusts anything but the player object (ws).
// io: send(ws,obj), play(wsA,wsB,tm) starts a battle, abort(ws) forfeits the running battle of ws, detach(ws) stops spectating.
const MIN=3,MAX=8,MAX_TURNS=100,MAX_TOURS=100,LOBBY_TTL=30*60000;
function schedule(ids){   // circle method: every pair exactly once; null = bye
  const a=[...ids];if(a.length%2)a.push(null);
  const rounds=[];
  for(let r=0;r<a.length-1;r++){
    const m=[];for(let i=0;i<a.length/2;i++){const x=a[i],y=a[a.length-1-i];if(x!==null&&y!==null)m.push([x,y]);}
    rounds.push(m);a.splice(1,0,a.pop());
  }
  return rounds;
}
function standings(players,matches){
  const rows=players.map(p=>{
    const r={id:p.id,wins:0,losses:0,draws:0,turns:0,hp:0};let real=0,n=0,ff=0;
    for(const m of matches){
      if(!m.done||m.void)continue;const i=m.p.indexOf(p.id);if(i<0)continue;
      r.hp+=m.hp[i];
      if(m.winner===null)r.draws++;
      else if(m.winner!==p.id)r.losses++;
      else{r.wins++;if(m.forfeit)ff++;else{real+=m.turns;n++;}}
    }
    r.turns=Math.round((real+ff*(n?real/n:MAX_TURNS))*10)/10;
    return r;
  });
  const key=r=>r.wins+'/'+r.turns;
  for(const r of rows){const tied=new Set(rows.filter(o=>key(o)===key(r)).map(o=>o.id));   // head to head among the tied players
    r.h2h=matches.filter(m=>m.done&&!m.void&&m.winner===r.id&&m.p.every(id=>tied.has(id))).length;}
  return rows.sort((a,b)=>b.wins-a.wins||a.turns-b.turns||b.h2h-a.h2h||b.hp-a.hp||a.id-b.id);
}
function create(io,{nextMs=5000,newCode}){
  const tours=new Map();
  const active=t=>t.players.filter(p=>!p.out);
  function view(t,ws){
    const me=t.players.find(p=>p.ws===ws);
    return {code:t.code,started:t.started,over:t.over,round:t.round,rounds:t.rounds,you:me.id,admin:t.admin,min:MIN,max:MAX,busy:!!ws.b,
      players:t.players.map(p=>({id:p.id,name:p.name,out:p.out,online:p.ws.readyState===1,team:t.over?p.team:undefined})),
      matches:t.matches.map(m=>({r:m.r,p:m.p,done:m.done,void:m.void,winner:m.winner,turns:m.turns,forfeit:m.forfeit,live:m.done?null:m.bid})),
      table:standings(t.players,t.matches)};
  }
  const sync=ws=>{const t=ws.tour;if(t)io.send(ws,{t:'tour',s:view(t,ws)});};
  const push=t=>{for(const p of t.players)if(p.ws.tour===t&&!p.out)sync(p.ws);};
  const record=(t,m,winner,turns,hp,forfeit)=>Object.assign(m,{done:true,winner,turns,hp,forfeit,bid:null});
  const walkover=(t,m)=>{   // a match that cannot be played any more
    const left=m.p.filter(id=>!t.players.find(p=>p.id===id).out);
    record(t,m,left.length===1?left[0]:null,0,[0,0],true);m.void=left.length!==1;
  };
  function advance(t){
    if(!t.started||t.over||t.starting)return;
    if(t.matches.every(m=>m.done)){t.over=true;clearTimeout(t.timer);return;}
    if(t.timer||t.matches.some(m=>m.r===t.round&&!m.done))return;
    t.timer=setTimeout(()=>{t.timer=null;startRound(t,t.round+1);},nextMs);
  }
  function startRound(t,r){
    if(t.over)return;
    t.round=r;t.starting=true;
    for(const m of t.matches.filter(m=>m.r===r&&!m.done)){
      const[a,b]=m.p.map(id=>t.players.find(p=>p.id===id));
      m.bid=io.play(a,b,{code:t.code,done:(winner,turns,hp,forfeit)=>{
        record(t,m,winner<0?null:m.p[winner],turns,hp,forfeit);advance(t);push(t);}});
    }
    t.starting=false;advance(t);push(t);
  }
  function add(t,ws,uid,name,team){
    let n=name,k=2;while(t.players.some(p=>p.name.toLowerCase()===n.toLowerCase()))n=name.slice(0,17)+' '+k++;
    t.players.push({id:t.nextId++,ws,uid,name:n,team:[...team],out:false});ws.tour=t;
  }
  // Removes a player for good: left, disconnected too long, or kicked. After the start all unplayed matches are lost.
  function drop(ws,notice){
    const t=ws.tour;if(!t)return;
    const p=t.players.find(x=>x.ws===ws);
    io.detach(ws);
    if(!t.over){
      if(!t.started)t.players.splice(t.players.indexOf(p),1);
      else{
        p.out=true;t.starting=true;
        io.abort(ws);   // records the running match through its done() hook
        for(const m of t.matches)if(!m.done&&m.p.includes(p.id))walkover(t,m);
        t.starting=false;
      }
    }
    ws.tour=null;
    if(t.admin===p.id){
      const rest=t.players.filter(x=>x!==p&&!x.out&&x.ws.tour===t);
      const next=rest.find(x=>x.ws.readyState===1)||rest[0];if(next)t.admin=next.id;
    }
    if(!t.players.some(x=>x.ws.tour===t)){clearTimeout(t.timer);t.over=true;tours.delete(t.code);}
    else{advance(t);push(t);}
    if(notice)io.send(ws,{t:'tour',s:null,msg:notice});
  }
  // msg.a: create | join | start | kick. Returns an error text or nothing. name/team are already validated by the server.
  function handle(ws,msg,name,team){
    const uid=String(msg.uid||'').slice(0,40);
    if(msg.a==='create'){
      if(tours.size>=MAX_TOURS)return 'Too many tournaments are running. Try again later.';
      let code;do code=newCode();while(tours.has(code));
      const t={code,players:[],matches:[],nextId:1,admin:1,started:false,over:false,round:0,rounds:0,banned:new Set(),at:Date.now()};
      tours.set(code,t);add(t,ws,uid,name,team);return push(t);
    }
    if(msg.a==='join'){
      const t=tours.get(String(msg.code||'').toUpperCase());
      if(!t)return 'Tournament not found. Check the code.';
      if([...t.banned].some(k=>k===ws.token||(uid&&k===uid)||k==='n:'+name.toLowerCase()))return 'You were removed from this tournament and cannot join it again.';
      if(t.started)return 'This tournament has already started.';
      if(t.players.length>=MAX)return `This tournament is full (${MAX}/${MAX}).`;
      add(t,ws,uid,name,team);return push(t);
    }
    const t=ws.tour;if(!t)return 'You are not in a tournament.';
    const me=t.players.find(p=>p.ws===ws);
    if(t.admin!==me.id)return 'Only the tournament admin can do that.';
    if(t.over)return 'The tournament is over.';
    if(msg.a==='start'){
      if(t.started)return 'The tournament has already started.';
      if(t.players.length<MIN)return `At least ${MIN} players are needed.`;
      const rounds=schedule(t.players.map(p=>p.id));
      t.started=true;t.rounds=rounds.length;
      rounds.forEach((r,i)=>r.forEach(p=>t.matches.push({r:i+1,p,done:false,bid:null})));
      return startRound(t,1);
    }
    if(msg.a==='kick'){
      const x=t.players.find(p=>p.id===msg.id&&!p.out);
      if(!x||x===me)return 'That player cannot be removed.';
      t.banned.add(x.ws.token).add('n:'+x.name.toLowerCase());if(x.uid)t.banned.add(x.uid);
      return drop(x.ws,'The admin removed you from the tournament.');
    }
  }
  setInterval(()=>{for(const t of[...tours.values()])if(!t.started&&Date.now()-t.at>LOBBY_TTL)for(const p of[...t.players])drop(p.ws,'The tournament lobby expired.');},60000).unref();
  return {handle,drop,sync,push,active,tours};
}
module.exports={create,schedule,standings,MIN,MAX,MAX_TURNS};
