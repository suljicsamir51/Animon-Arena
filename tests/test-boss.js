// Boss fights: move data, special effects, AI, and many full battles against random teams.
const {chars,moves}=require('../src/data'),E=require('../src/engine'),Boss=require('../src/boss');
let n=0,bad=0;const ok=(c,m)=>{n++;if(!c){bad++;console.error('FAIL:',m);}};
const side=(ids,name)=>{const s={name,team:ids.map(E.make),active:0};s.team.forEach(c=>Object.defineProperty(c,'team',{value:s.team}));return s;};
const fight=(mine,boss)=>({p:[side(mine,'P'),side([boss],chars[boss].name)],turn:1,need:[true,true],choice:[null,null],forced:false,arena:null,trickRoom:0,tailwind:[0,0]});
const TEAM=['goku','naruto','luffy','zoro','saitama'];
for(const[id,c]of Object.entries(Boss.BOSSES)){
  ok(!Object.keys(chars).includes(id),id+' hidden from the roster');
  for(const m of c.moves)ok(moves[m]&&moves[m].name===m,m+' has a name');
}
{const b=fight(TEAM,'boss_truth'),t=b.p[1].team[0],logs=[];t.hp=100;
  E.attack(t,b.p[0].team[0],t.moves.indexOf('Toll of Arrogance'),m=>logs.push(m),b,1);
  ok(t.hp===100+Math.floor(t.max*0.25),'Toll heals 25%');}
{const b=fight(TEAM,'boss_truth'),t=b.p[1].team[0],p=b.p[0].team[0];t.hp=1;t.toll=true;const hp=p.hp;
  const r=Math.random;Math.random=()=>0.5;E.attack(p,t,0,()=>{},b,0);Math.random=r;
  ok(t.hp===0&&p.hp===hp,'a defeated boss does not strike back');}
{const b=fight(TEAM,'boss_zeno'),z=b.p[1].team[0];z.hp=Math.floor(z.max*0.3);
  for(let i=0;i<2000;i++)ok(z.moves[Boss.choose(b).i]!=='Universal Erasure','no random Universal Erasure at low HP');
  z.pp=[0,0,0,0];ok(Boss.choose(b).i===-1,'Last Stand without PP');}
(async()=>{
  const ids=Object.keys(chars),N=1500;
  for(const boss of Object.keys(Boss.BOSSES)){
    let won=0,done=0;
    for(let k=0;k<N;k++){
      const team=[...ids].sort(()=>Math.random()-0.5).slice(0,5),b=fight(team,boss);E.begin(b,()=>{});
      let r={},g=0;
      while(!r.winner&&g++<200){
        b.p.forEach((s,i)=>{const a=s.team[s.active];if(!b.need[i])return;
          if(a.hp<=0)b.choice[i]={kind:'switch',i:s.team.findIndex(c=>c.hp>0)};
          else if(i===1)b.choice[i]=Boss.choose(b);
          else{const u=E.usable(a);b.choice[i]={kind:'move',i:u.length?u[Math.floor(Math.random()*u.length)]:-1};}});
        r=await E.step(b);
        if(r.logs.some(l=>/undefined|NaN/.test(l))){ok(false,'bad log line: '+r.logs.find(l=>/undefined|NaN/.test(l))+' '+team);break;}
      }
      if(r.winner){done++;if(r.winner===b.p[0])won++;}
    }
    ok(done===N,boss+': every battle finishes');
    console.log(`${boss}: players with random moves win ${(100*won/N).toFixed(1)}%`);
  }
  console.log(`Boss test: ${n} checks, ${bad} failed.`);process.exit(bad?1:0);
})();
