// Balance changes: healing, damage reduction, Final Curse, Tactical Retreat and Guts.
// (Durations of Sky Current and the Domains are covered in test-moves.js.)
const {E,mk,duel,useOnce,withRandomAsync,runner}=require('./testkit');
const t=runner('Balance test');
const BIG=[300,100,100,100,100,100],HUGE=[100,999,100,999,100,100];

{const c=mk({ability:'Hollow Rebirth',stats:BIG});c.hp=100;E.endTurn(c,()=>{});t.eq(c.hp-100,Math.floor(c.max/20),'Hollow Rebirth heals 1/20 max HP');}

{const hit=ability=>{const a=mk(),d=mk({ability,stats:BIG});useOnce(a,d);return d.max-d.hp;};
  const r=hit('Iron Body')/hit('None');t.ok(Math.abs(r-0.85)<0.03,`Iron Body takes 15% less (${r.toFixed(3)})`);}

{const a=mk({stats:HUGE}),d=mk({ability:'Final Curse'});useOnce(a,d);t.eq(d.hp,0,'Final Curse owner is KOed');t.eq(a.max-a.hp,Math.floor(a.max/5),'Final Curse takes 1/5 of the attacker max HP');}

// Guts
{const a=mk({stats:HUGE}),d=mk({ability:'Guts'});useOnce(a,d);t.eq(d.hp,1,'Guts survives with 1 HP');t.eq(d.mod,{stat:'spe',stage:3},'Guts raises SPE to the maximum');}
{const a=mk({stats:HUGE}),d=mk({ability:'Guts'});d.mod={stat:'atk',stage:2};useOnce(a,d);t.eq(d.mod,{stat:'spe',stage:3},'Guts SPE boost replaces another stage');}
{const a=mk(),d=mk({ability:'Guts',stats:BIG});useOnce(a,d);t.eq(d.mod,null,'Guts gives nothing on a non-lethal hit');}
{const a=mk({stats:HUGE}),d=mk({ability:'Guts'});d.hp--;useOnce(a,d);t.eq(d.hp,0,'Guts needs full HP');t.eq(d.mod,null,'no boost after fainting');}

// Tactical Retreat: both sides use a harmless turn, then the retreat is checked
(async()=>{
  const retreats=async frac=>{
    const c=mk({name:'R',ability:'Tactical Retreat',stats:BIG}),m=mk({name:'M'}),f=mk({name:'F'});
    const b=duel(c,f);b.p[0].team.push(m);Object.defineProperty(m,'team',{value:b.p[0].team});
    c.hp=Math.floor(c.max*frac);f.status='slp';f.sleep=3;
    b.choice=[{kind:'move',i:0},{kind:'move',i:0}];await withRandomAsync(0.9999,()=>E.step(b));
    return b.p[0].active===1;
  };
  t.eq(await retreats(0.30),true,'Tactical Retreat triggers at 30% HP');
  t.eq(await retreats(0.36),false,'Tactical Retreat does not trigger at 36% HP');
  t.done();
})();
