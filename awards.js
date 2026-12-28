// Titles for voters. Each title goes to one player, each player gets at most one.
const crypto=require('crypto');
const MIN=3; // rounds a player must vote in
const T=[
 ['lone','🐺','Lone Wolf',p=>`Voted against the crowd ${p}% of the time`],
 ['hive','🐝','Hive Mind',p=>`Voted with the majority ${p}% of the time`],
 ['mate','💞','Streamer’s Soulmate',p=>`Matched the streamer’s guess ${p}% of the time`],
 ['fast','⚡','Speedrunner',p=>`Used only ${100-p}% of the voting time on average`],
 ['slow','🤔','The Overthinker',p=>`Waited through ${p}% of the voting time on average`],
 ['boss','👹','Contrarian Final Boss',p=>`Was the only voter for their pick ${p}% of the time`]];
module.exports=(players,hist)=>{
  const list=[];
  for(const [token,{name}] of players){
    let n=0,c=0,lone=0,hive=0,mate=0,solo=0,time=0;
    for(const h of hist){
      const v=h.votes.find(x=>x.t===token);if(!v)continue;
      n++;time+=v.at;if(v.v===h.guess)mate++;
      if(h.votes.length<2)continue; // a single voter says nothing about the crowd
      c++;if(h.winners.includes(v.v))hive++;else lone++;
      if(h.counts[v.v]===1&&h.votes.length>2)solo++;
    }
    if(n<MIN)continue;
    const r=x=>c>=MIN?x/c:0;
    list.push({name,lone:r(lone),hive:r(hive),mate:mate/n,fast:1-time/n,slow:time/n,boss:solo>1?r(solo):0});
  }
  const info={};
  for(const [k] of T){
    const a=list.map(p=>p[k]),mean=a.reduce((x,y)=>x+y,0)/(a.length||1);
    info[k]={mean,sd:Math.sqrt(a.reduce((x,y)=>x+(y-mean)**2,0)/(a.length||1))||1,rare:1-a.filter(x=>x>0).length/(a.length||1)};
  }
  const out=[],titles=new Set(T),free=new Set(list);
  while(titles.size&&free.size){
    let best=[],top=-Infinity;
    for(const t of titles){
      const k=t[0],max=Math.max(...[...free].map(p=>p[k]));
      if(!(max>0)){titles.delete(t);continue;}
      for(const p of free){
        if(p[k]!==max)continue;
        const s=(max-info[k].mean)/info[k].sd+info[k].rare;
        if(s>top+1e-9){top=s;best=[[t,p]];}else if(s>top-1e-9)best.push([t,p]);
      }
    }
    if(!best.length)break;
    const [t,p]=best[crypto.randomInt(best.length)]; // exact tie: chance decides
    titles.delete(t);free.delete(p);
    const k=t[0],pct=Math.round((k==='fast'?p.slow:p[k])*100);
    out.push({icon:t[1],title:t[2],name:p.name,text:t[3](k==='fast'?100-pct:pct)});
  }
  return out;
};
