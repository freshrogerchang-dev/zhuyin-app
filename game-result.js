// 遊戲共用：計時器管理、錯題收集、最高紀錄與結算畫面。
// GameScore 是純計算(可用 Node 測試)；其餘函式會用到 app.js 的全域變數。
const GameScore = (function(){
  // stars() 收到這一場的 value(分數/次數/秒數)與 misses(答錯次數)。
  // 限時搶分的遊戲要同時看答對率，亂點一通拿不到三顆星。
  const accuracy = (value, misses)=> value + misses ? value / (value + misses) : 0;
  const timed = (three, two)=> (value, misses)=>
    value >= three && accuracy(value, misses) >= 0.8 ? 3 : value >= two && accuracy(value, misses) >= 0.5 ? 2 : 1;
  const GAMES = {
    mole:    {title:'注音打地鼠', cost:5, unit:'隻', lowerWins:false, stars:timed(12, 6)},
    fish:    {title:'比賽釣魚',   cost:5, unit:'隻', lowerWins:false, stars:timed(8, 4)},
    balloon: {title:'打氣球',     cost:5, unit:'個', lowerWins:false, stars:value=> value >= 7 ? 3 : value >= 4 ? 2 : 1},
    memory:  {title:'翻牌配對',   cost:5, unit:'次', lowerWins:true,  stars:value=> value <= 10 ? 3 : value <= 15 ? 2 : 1},
    match:   {title:'字音配對',   cost:4, unit:'秒', lowerWins:true,  stars:(value, misses)=> misses === 0 ? 3 : misses <= 2 ? 2 : 1},
    race:    {title:'注音賽車',   cost:5, unit:'題', noBest:true,     stars:(value, misses, won)=> !won ? 1 : misses <= 1 ? 3 : 2}
  };
  function isNewBest(game, value, previous){
    if(GAMES[game].noBest || !(value > 0)) return false;
    if(!(previous > 0)) return true;
    return GAMES[game].lowerWins ? value < previous : value > previous;
  }
  return {GAMES, isNewBest};
})();
if(typeof module !== 'undefined' && module.exports) module.exports = GameScore;

// ---- 遊戲計時器 ----
// 遊戲裡的延遲動作一律用 gameLater()，不要直接 setTimeout。showScreen() 換頁時會
// 呼叫 stopActiveGames() 全部取消，離開遊戲後才不會又被舊計時器拉回遊戲大廳。
const gameTimeouts = new Set();
function gameLater(fn, ms){
  const id = setTimeout(()=>{ gameTimeouts.delete(id); fn(); }, ms);
  gameTimeouts.add(id);
  return id;
}
function cancelGameLater(id){
  clearTimeout(id);
  gameTimeouts.delete(id);
}
function stopActiveGames(){
  gameTimeouts.forEach(clearTimeout);
  gameTimeouts.clear();
  clearInterval(moleTimer);
  clearInterval(fishTimer);
  moleActive = false;
  fishActive = false;
  raceActive = false;
  document.removeEventListener('keydown', handleRaceKeydown);
  saveGameAnswers();
}

// ---- 這一場答錯的字 ----
const MISS_SHOW_MAX = 6; // 結算只列前幾個，一次太多孩子會看不下去
let gameMissKeys = [];
let gameMissCount = 0;
// 答對、答錯都先記在 gameAnswers，離開遊戲畫面時由 stopActiveGames() 一次存起來。
const gameAnswers = new Map();
function noteGameAnswer(key, correct){
  const answer = gameAnswers.get(key) || {right:0, wrong:0};
  answer[correct ? 'right' : 'wrong']++;
  gameAnswers.set(key, answer);
}
function noteGameHit(key){ noteGameAnswer(key, true); }
function saveGameAnswers(){
  const answers = [...gameAnswers];
  gameAnswers.clear();
  if(!answers.length || accountLocked || progressLoading || progressLoadFailed) return;
  const now = new Date().toISOString();
  const rows = answers.map(([rawKey, {right, wrong}])=>{
    const key = PracticePlan.gameKey(rawKey);
    const old = progressMap[key] || {};
    // 之後答對不會清掉「答錯過」(二選一很容易猜中)，要回去練習才算補起來。
    const missedBefore = old.last_reward === 1;
    const row = {
      character:key, best_reward:0,
      perfect_count:(old.perfect_count || 0) + right,
      attempt_count:(old.attempt_count || 0) + right + wrong,
      last_reward: wrong || missedBefore ? 1 : 3,
      updated_at: !wrong && missedBefore ? old.updated_at : now
    };
    progressMap[key] = row;
    return {...row, character:profileKey(key)};
  });
  accountFrom('zhuyin_app_char_progress').upsert(rows)
    .then(({error})=>{ if(error) console.warn('遊戲成績儲存失敗', error); });
}
function resetGameMisses(){ gameMissKeys = []; gameMissCount = 0; }
function noteGameMiss(key){
  noteGameAnswer(key, false);
  gameMissCount++;
  if(!gameMissKeys.includes(key)) gameMissKeys.push(key);
}

// ---- 最高紀錄 ----
// 沿用練習紀錄表，用 __stat_best_遊戲__ 當 key，best_reward 存紀錄值(0 代表還沒有)。
function bestStatKey(game){ return `__stat_best_${game}__`; }
function gameBest(game){ return progressMap[bestStatKey(game)]?.best_reward || 0; }
function saveGameBest(game, value){
  // 紀錄沒讀到時不能存，否則會用這一場蓋掉雲端上更好的成績。
  if(progressLoading || progressLoadFailed) return;
  const key = bestStatKey(game);
  const logical = {character:key, best_reward:value, perfect_count:0, attempt_count:0, updated_at:new Date().toISOString()};
  progressMap[key] = logical;
  accountFrom('zhuyin_app_char_progress').upsert({...logical, character: profileKey(key)})
    .then(({error})=>{ if(error) console.warn('最高紀錄儲存失敗', error); });
}

// ---- 結算畫面 ----
let gameResultReplay = null;
// 單人：finishSoloGame('fish', 分數, '釣到 5 隻正確的魚')
function finishSoloGame(game, value, detail, won){
  const info = GameScore.GAMES[game];
  const stars = info.stars(value, gameMissCount, won);
  const previous = gameBest(game);
  const newBest = GameScore.isNewBest(game, value, previous);
  if(newBest) saveGameBest(game, value);
  const best = newBest ? value : previous;
  showGameResult({
    mascot: won === false ? '💪' : rewardMeta(stars).mascot,
    title: won === true ? '你贏了！' : won === false ? '差一點點，再挑戰一次！' : stars === 3 ? '太棒了！' : stars === 2 ? '很厲害喔！' : '玩完了！再挑戰一次吧',
    stars,
    detail,
    best: info.noBest ? '' : newBest ? '🎉 新紀錄！' : best ? `最高紀錄：${best} ${info.unit}` : '',
    cost: info.cost,
    replayLabel: '再玩一次',
    replay: ()=> playGame(game, info.cost, 'game-result-msg')
  });
}
// 跟朋友比賽：重玩要重新開房間，所以帶回大廳而不是直接開始。
function finishFriendGame(outcome, detail, cost, openLobby){
  showGameResult({
    mascot: {win:'🏆', tie:'🤝', lose:'💪'}[outcome],
    title: {win:'你贏了！', tie:'平手，都很厲害！', lose:'朋友這次比較快！'}[outcome],
    stars: 0, detail, best: '', cost,
    replayLabel: '再比一次',
    replay: openLobby
  });
}
function showGameResult(result){
  const set = (id, text)=>{ document.getElementById(id).textContent = text; };
  set('game-result-mascot', result.mascot);
  set('game-result-title', result.title);
  set('game-result-detail', result.detail);
  set('game-result-best', result.best);
  set('game-result-msg', '');
  const stars = document.getElementById('game-result-stars');
  stars.hidden = !result.stars;
  stars.setAttribute('aria-label', `${result.stars} 顆星`);
  stars.replaceChildren(...[1,2,3].map(n=>{
    const star = document.createElement('span');
    star.textContent = '⭐';
    star.className = n <= result.stars ? 'earned' : 'empty';
    return star;
  }));
  renderGameMisses();
  const canReplay = coins >= result.cost;
  gameResultReplay = canReplay ? result.replay : openDailyPractice;
  set('game-result-replay', canReplay ? `🔁 ${result.replayLabel}（${result.cost} 🪙）` : '🪙 金幣不夠了，去練習賺金幣');
  showScreen('screen-game-result');
  if(result.stars === 3 || result.mascot === '🏆') playRaceWinSound(); else playDingDongSound();
}
function renderGameMisses(){
  const list = document.getElementById('game-result-miss-list');
  document.getElementById('game-result-misses').hidden = !gameMissKeys.length;
  list.replaceChildren(...gameMissKeys.slice(0, MISS_SHOW_MAX).map(key=>{
    const tile = document.createElement('button');
    tile.className = 'miss-tile';
    const label = document.createElement('strong');
    label.textContent = key;
    tile.appendChild(label);
    const data = charData[key];
    if(data){
      const zhuyin = document.createElement('span');
      renderVerticalZhuyin(zhuyin, data.zhuyin);
      tile.appendChild(zhuyin);
    }
    tile.setAttribute('aria-label', `聽 ${key} 的發音`);
    tile.onclick = ()=> data ? speak(key) : playZhuyinClip(key);
    return tile;
  }));
}
function replayFromGameResult(){ if(gameResultReplay) gameResultReplay(); }
