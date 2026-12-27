// Bosses: non-enumerable in chars, so no roster, search or bot team can ever pick them.
const {chars,moves,INFO}=require('./data');
INFO['Law of Equivalent Exchange']='Stat drops from the foe raise the stat instead. Takes 15% less damage from attacks';
INFO['Absolute Erasure']='Attacks ignore raised defenses';
const M=(name,type,cat,pp,fx)=>moves[name]={name,type,cat,power:0,acc:0,pp,fx};
M('Gate of Truth','Reality','X',8,'gate');M('All is One, One is All','Reality','P',6,'half');
M('Toll of Arrogance','Divine','X',4,'pr-2');M('Clap of Creation','Divine','S',6,'half');
M('Erase from Existence','Cosmic','S',10,'half');M('Universal Erasure','Reality','S',1,'erase');
M('Childish Curiosity','Reality','X',5,'curious');M('King of All','Cosmic','X',5,'king');
const B=(id,name,types,ability,stats,list,hpMul,desc)=>({id,name,types,ability,abilities:[ability],stats,moves:list,crit:4,critx:1.5,boss:true,hpMul,desc});
const BOSSES={
 boss_truth:B('boss_truth','Truth',['Reality','Divine'],'Law of Equivalent Exchange',[150,150,150,150,150,150],['Gate of Truth','All is One, One is All','Toll of Arrogance','Clap of Creation'],1.9,'Lowered stats raise them instead. Takes 15% less damage. Immune to status.'),
 boss_zeno:B('boss_zeno','Zeno',['Cosmic','Reality'],'Absolute Erasure',[150,100,150,120,120,110],['Erase from Existence','Universal Erasure','Childish Curiosity','King of All'],2.0,'Attacks ignore defense boosts. Immune to status.')};
for(const[id,c]of Object.entries(BOSSES))Object.defineProperty(chars,id,{value:c});
// Boss AI: mostly smart, sometimes unpredictable.
function choose(b){
  const a=b.p[1].team[0],d=b.p[0].team[b.p[0].active],has=n=>{const i=a.moves.indexOf(n);return i>=0&&a.pp[i]>0?i:-1;};
  const go=n=>({kind:'move',i:has(n)}),ok=(n,p=100)=>has(n)>=0&&Math.random()*100<p,low=a.hp<a.max*0.6;
  if(ok('Universal Erasure')&&d.hp>d.max*0.6&&a.hp>a.max*0.8)return go('Universal Erasure');
  if(ok('King of All',d.mod&&d.mod.stage>0?85:low?35:0))return go('King of All');
  if(ok('Toll of Arrogance',low?35:0))return go('Toll of Arrogance');
  if(ok('Gate of Truth',a.mod?0:20))return go('Gate of Truth');
  if(ok('Childish Curiosity',a.mod?0:10))return go('Childish Curiosity');
  // Universal Erasure costs the boss half its HP: it is never picked at random, only by the rule above (or when nothing else is left)
  const pick=f=>a.moves.map((n,i)=>i).filter(i=>a.pp[i]>0&&f(moves[a.moves[i]]));
  let l=pick(m=>m.cat!=='X'&&m.fx!=='erase');if(!l.length)l=pick(m=>m.fx!=='erase');if(!l.length)l=pick(()=>true);
  return {kind:'move',i:l.length?l[Math.floor(Math.random()*l.length)]:-1};
}
module.exports={BOSSES,choose};
