const test=require('node:test');
const assert=require('node:assert/strict');
const {GAMES,isNewBest}=require('../game-result.js');
test('timed games need both score and accuracy, so tapping everything cannot earn three stars',()=>{
  for(const game of ['mole','fish']){
    assert.equal(GAMES[game].stars(20,0),3);
    assert.equal(GAMES[game].stars(20,6),2);
    assert.equal(GAMES[game].stars(20,60),1);
    assert.equal(GAMES[game].stars(0,0),1);
  }
});
test('match, memory, balloon and race stars follow the fewest-mistakes rule',()=>{
  assert.deepEqual([0,2,3].map(m=>GAMES.match.stars(30,m)),[3,2,1]);
  assert.deepEqual([10,15,16].map(v=>GAMES.memory.stars(v,0)),[3,2,1]);
  assert.deepEqual([8,4,3].map(v=>GAMES.balloon.stars(v,0)),[3,2,1]);
  assert.equal(GAMES.race.stars(7,1,true),3);
  assert.equal(GAMES.race.stars(6,3,true),2);
  assert.equal(GAMES.race.stars(5,4,false),1);
});
test('best records respect direction, ties, empty records and games without records',()=>{
  assert.equal(isNewBest('fish',5,0),true);
  assert.equal(isNewBest('fish',5,5),false);
  assert.equal(isNewBest('fish',0,0),false);
  assert.equal(isNewBest('match',20,0),true);
  assert.equal(isNewBest('match',20,25),true);
  assert.equal(isNewBest('match',30,25),false);
  assert.equal(isNewBest('race',9,0),false);
});
