// Pure planning helpers. No network calls or storage writes; safe to test in isolation.
(function(root){
  'use strict';
  const DAILY_TARGET = 5;
  const GAME_MISS_PER_DAY = 3; // 每天最多排幾個遊戲答錯的項目，免得玩一場就被塞滿
  const GAME_MISS_DAYS = 14;
  function dateKey(value){
    const date = new Date(value);
    if(!Number.isFinite(date.getTime())) return null;
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  }
  function reviewInterval(row){
    // Use the latest result when available: a recent struggle needs earlier review.
    const reward = row.last_reward == null ? row.best_reward : row.last_reward;
    return reward < 3 ? 2 : (row.perfect_count >= 2 ? 14 : 7);
  }
  // 遊戲成績另存一筆，不混進寫字紀錄：猜對不等於會寫，也不能算今天練過。
  // attempt_count=答題數、perfect_count=答對數、last_reward=1 代表答錯過、updated_at=最近答錯的時間。
  function gameKey(key){ return `__game_${key}__`; }
  // 遊戲答錯後還沒回來練習的項目，從隔天起優先複習；練過一次就自動消失，14 天後不再提醒。
  function pendingGameMiss(key, progress, now){
    const game = progress[gameKey(key)];
    if(!game || game.last_reward !== 1) return null;
    const missed = new Date(game.updated_at);
    if(!game.updated_at || !Number.isFinite(missed.getTime())) return null;
    const practiced = progress[key]?.attempt_count > 0 ? new Date(progress[key].updated_at).getTime() : 0;
    if(practiced >= missed.getTime()) return null;
    const dueAt = new Date(missed);
    dueAt.setDate(dueAt.getDate() + 1);
    dueAt.setHours(0,0,0,0);
    return dueAt <= now && now - missed < GAME_MISS_DAYS * 86400000 ? dueAt.getTime() : null;
  }
  function build(catalog, progress, now = new Date()){
    const today = dateKey(now);
    const completed = [];
    const due = [];
    const misses = catalog.map(item=>({...item, dueAt:pendingGameMiss(item.key, progress, now), fromGame:true}))
      .filter(item=>item.dueAt !== null)
      .sort((a,b)=> a.dueAt - b.dueAt || a.key.localeCompare(b.key))
      .slice(0, GAME_MISS_PER_DAY);
    const missSet = new Set(misses.map(item=>item.key));
    for(const item of catalog){
      const row = progress[item.key];
      if(!row || !(row.attempt_count > 0)) continue;
      if(dateKey(row.updated_at) === today) completed.push(item.key);
      const last = new Date(row.updated_at);
      if(!row.updated_at || !Number.isFinite(last.getTime())) continue;
      const reviewDate = new Date(last);
      reviewDate.setDate(reviewDate.getDate() + reviewInterval(row));
      reviewDate.setHours(0,0,0,0);
      if(dateKey(last) !== today && reviewDate <= now && !missSet.has(item.key)){
        due.push({...item, dueAt:reviewDate.getTime()});
      }
    }
    due.sort((a,b)=> a.dueAt - b.dueAt || a.key.localeCompare(b.key));
    due.unshift(...misses);
    const completedSet = new Set(completed);
    const dueSet = new Set(due.map(item=>item.key));
    const remaining = Math.max(0, DAILY_TARGET - completed.length);
    const newItems = catalog.filter(item=> !completedSet.has(item.key) && !dueSet.has(item.key) && !(progress[item.key]?.attempt_count > 0));
    // Practised-but-not-due items are intentionally not scheduled early just to fill a quota.
    const suggestions = [...due, ...newItems].slice(0, remaining);
    return {target:DAILY_TARGET, completed, due, suggestions, remaining};
  }
  const api = {DAILY_TARGET, dateKey, gameKey, reviewInterval, build};
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PracticePlan = api;
})(globalThis);
