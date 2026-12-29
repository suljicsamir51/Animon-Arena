const assert=require('assert'),E=require('../src/engine'),{chars,moves}=require('../src/data');
const L=chars.leorio;assert(L.stats.reduce((a,b)=>a+b)<=580);
for(const mv of ['Remote Uppercut','Switchblade Feint','Nen Emergency Strike','Surgical Extraction']){
  const a=E.make('leorio:Warped Fist'),d=E.make('gojo:Infinity');a.hp=Math.floor(a.max/3);d.shield=true;
  a.moves=[mv];a.pp=[5];const before=d.hp,own=a.hp,log=[];
  E.attack(a,d,0,x=>log.push(x),{p:[{team:[a]},{team:[d]}],tailwind:[0,0]},0);
  if(moves[mv].cat==='X')assert(a.hp>own,'heals');else assert(d.hp<before||log.includes('Missed!'),mv+': '+log.join(' '));
}
console.log('Leorio OK: BST',L.stats.reduce((a,b)=>a+b));
