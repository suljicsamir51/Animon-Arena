const E=require('../src/engine'),D=require('../src/data'),assert=require('assert');
assert.deepStrictEqual(D.chars.luffy.abilities,['Rubber Body','Battle Spirit','Twisted Fate']);
assert.deepStrictEqual(D.chars.luffy.types,['Martial','Spirit']);
const c={ability:'Battle Spirit',mod:null};E.setStage(c,'spe',2,()=>{});c.gear=true;E.setStage(c,'atk',1,()=>{});assert.strictEqual(c.gear,false);
console.log('Luffy OK');
