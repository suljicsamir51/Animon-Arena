// `npm run test:bot`: the computer opponent (src/bot.js).
const {spawn}=require('child_process'),path=require('path'),net=require('net'),WebSocket=require('ws');
const {E,chars,moves,mk,duel,runner,withRandomAsync,weakTypeFor}=require('./testkit');
const Bot=require('../src/bot');
const t=runner('Bot test');
const side=(name,team)=>{const s={name,team,active:0};team.forEach(c=>Object.defineProperty(c,'team',{value:team,configurable:true}));return s;};
const game=(mine,theirs)=>{const b=duel(mk(),mk());b.p=[side('Bot',mine),side('You',theirs)];return b;};
const pick=async(b,level='hard',mem=Bot.newMemory())=>{const c=await Bot.choose(b,0,level,mem);return c.kind==='move'?b.p[0].team[b.p[0].active].moves[c.i]:'switch '+b.p[0].team[c.i].name;};
const foe=(o={})=>mk({name:'Foe',moveNames:['Ki Punch'],...o});

(async()=>{
  for(const level of['normal','hard']){
    // knock-out
    let d=foe({stats:[100,100,100,100,100,150]});d.hp=8;
    let a=mk({moveNames:['Final Flash','Instant Transmission Blow','Perfect Barrier'],stats:[100,100,100,100,100,50]});a.hp=15;
    t.eq(await pick(game([a],[d]),level),'Instant Transmission Blow',level+': slower and nearly down: knocks out with priority');
    d=foe();d.hp=10;a=mk({moveNames:['Hollow Purple','Ki Punch'],stats:[100,100,100,100,100,150]});
    t.eq(await pick(game([a],[d]),level),'Ki Punch',level+': takes the most accurate knock-out');
    // immunity
    a=mk({moveNames:['Final Flash','Bored Jab']});
    t.eq(await pick(game([a],[foe({ability:'Anti-Magic'})]),level),'Bored Jab',level+': no special attack into Anti-Magic');
  }
  // moves that would do nothing
  const use=(move,fn=()=>{})=>{const a=mk({moveNames:[move,'Ki Punch']}),d=foe(),b=game([a],[d]),v=Bot.view(b,0,Bot.newMemory());fn(v.p[0].team[0],v.p[1].team[0],v);return Bot.useless(v,0);};
  t.ok(!use('Wisteria Toxin'),'status on a healthy foe is fine');
  t.ok(use('Wisteria Toxin',(a,d)=>d.status='brn'),'no second status');
  t.ok(use('Wisteria Toxin',(a,d)=>d.ability='Holy Vessel'),'no status on an immune foe');
  t.ok(use('Wisteria Toxin',(a,d)=>d.ability='Mirror Counter'),'no status into Mirror Counter');
  t.ok(use('Senjutsu Recovery'),'no heal at full HP');
  t.ok(!use('Senjutsu Recovery',a=>a.hp=40),'heal at low HP');
  t.ok(use('Armament Stance',a=>a.mod={stat:'def',stage:2}),'no boost that is already high');
  t.ok(use('Perfect Barrier',a=>a.prot=true),'no shield twice in a row');
  t.ok(use('Sandstorm of Grain',(a,d,v)=>v.p[1].sand=5),'sand not repeated');
  t.ok(use('Sacred Light Domain',(a,d,v)=>v.arena={kind:'Light',turns:3}),'field not repeated');
  t.ok(use('Sky Current',(a,d,v)=>v.tailwind=[3,0]),'tailwind not repeated');
  t.ok(use('Shadow Exchange',(a,d)=>d.trap=3),'trap not repeated');
  t.ok(use('Death Clock Decree',(a,d)=>d.perish=2),'Death Mark not repeated');
  t.ok(use('Sleeping Swordplay'),'sleep move only while asleep');
  // every move effect of the game is known to the bot (a new effect must be reviewed here and in bot.js)
  const KNOWN=/^$|^(coffin|burial|sand|wall|serious|bored|heal|void|talk|snore|shield|trap|smoke|sacbld|sacko|pr1ward|hicrit|emergency|exhaust|mana|snap|zero|heal25|flinch30|rampage|devour|lightfield|darkfield|trickroom|tailwind|perish|sale|monster|fakeout|fear|cnf|par|psn|slp|bln|drain\d*|hit\d-\d|pr-?\d|fix\d+|first\d+|recoil\d+|byhp\d+|(atk|def|spa|spd|spe)-\d(:\d+)?|accu-\d|eva\+1|\+(atk|def|spa|spd|spe)\d|(chl|brn|par|frz|psn|bld|seal|cnf|slp|fear|bln)\d*)$/;
  t.eq(Object.values(moves).filter(m=>!KNOWN.test(m.fx.split(' ')[0])).map(m=>m.name),[],'all move effects covered');
  // switching
  const psy=weakTypeFor('Martial');
  const bad=mk({name:'Weak',types:[psy],moveNames:['Bored Jab'],stats:[80,60,60,60,60,40]});
  const good=mk({name:'Wall',types:['Spirit'],moveNames:['Haki Slam'],stats:[120,120,120,140,120,90]});
  let b=game([bad,good],[foe({types:['Martial'],stats:[120,140,100,100,100,120]})]);
  t.eq(await pick(b),'switch Wall','leaves a lost matchup for the best one');
  // no endless swapping between two equal characters
  const twins=[mk({name:'One'}),mk({name:'Two'})],mem=Bot.newMemory();b=game(twins,[foe()]);let n=0;
  for(let k=0;k<10;k++){const c=await Bot.choose(b,0,'hard',mem);if(c.kind==='switch'){n++;b.p[0].active=c.i;}}
  t.ok(n<=1,'no switch loop ('+n+' switches in 10 turns)');
  // fair play: hidden things never change the decision
  const run=async hidden=>{
    const mine=[mk({moveNames:['Ki Punch','Final Flash','Wisteria Toxin','Armament Stance']}),mk({name:'B2'})];
    const active=foe({moveNames:['Ki Punch','Hollow Purple']}),bench=mk({name:'Secret',moveNames:[hidden?'Fuga':'Ki Punch']});bench.id='vegeta';
    if(hidden){active.moves=['Ki Punch','Final Flash'];active.pp=[moves['Ki Punch'].pp,moves['Final Flash'].pp];}
    const g=game(mine,[active,bench]);g.choice=[null,hidden?{kind:'switch',i:1}:null];
    const v=Bot.view(g,0,Bot.newMemory());
    return {move:await withRandomAsync(0.5,()=>pick(g)),names:v.p[1].team.map(c=>c.id),known:v.p[1].team[0].moves};
  };
  const x=await run(false),y=await run(true);
  t.eq(x,y,'unrevealed moves, characters and the current choice do not influence the bot');
  t.eq(x.names,['goku'],'only the character that was sent out is visible');
  // teams
  for(let k=0;k<50;k++){const team=Bot.team('hard');t.ok(team.length===5&&new Set(team.map(id=>chars[id].name)).size===5,'hard team is valid');}
  // full battles: every choice must be legal
  let illegal=0;
  for(let g=0;g<6;g++){
    const bb=duel(mk(),mk()),m=[Bot.newMemory(),Bot.newMemory()];bb.p=[0,1].map(i=>side('P'+i,Bot.team(i?'normal':'hard').map(x=>E.make(x))));
    E.begin(bb,()=>{});
    for(let k=0;k<200;k++){
      const ch=[null,null];
      for(let i=0;i<2;i++){if(!bb.need[i])continue;const c=ch[i]=await Bot.choose(bb,i,i?'normal':'hard',m[i]),s=bb.p[i],a=s.team[s.active];
        const ok=c.kind==='switch'?c.i!==s.active&&s.team[c.i]?.hp>0&&!(a.hp>0&&a.trap>0):!bb.forced&&(E.usable(a).length?E.usable(a).includes(c.i):c.i===-1);
        if(!ok)illegal++;}
      bb.choice=ch;if((await E.step(bb)).winner)break;
    }
  }
  t.eq(illegal,0,'all choices legal');
  // real server: every level starts a match and the bot answers
  const port=await new Promise(r=>{const s=net.createServer().listen(0,()=>{const p=s.address().port;s.close(()=>r(p));});});
  const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:port,IMAGE_LOOKUP:'off',RATE_LIMIT:'off'},stdio:'ignore'});
  await new Promise(r=>setTimeout(r,800));
  for(const level of['easy','normal','hard']){
    const turn=await new Promise(res=>{const w=new WebSocket('ws://127.0.0.1:'+port),to=setTimeout(()=>res(0),8000);
      w.on('message',raw=>{const m=JSON.parse(raw);
        if(m.t==='hello')w.send(JSON.stringify({t:'bot',level,name:'x',team:Object.keys(chars).slice(0,5)}));
        if(m.t==='state'&&m.need){if(m.turn>1){clearTimeout(to);w.close();res(m.turn);}else w.send(JSON.stringify({t:'choice',kind:'move',i:0}));}});});
    t.ok(turn>1,level+' bot plays on the server');
  }
  proc.kill();t.done();
})();
