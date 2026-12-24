// Mini-game behaviour in a real browser with fake data. Uses a fake clock, so games finish instantly.
// Scenarios are independent and run in parallel contexts, four at a time.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {server} = require('./browser-fixture.cjs');
const output = fs.mkdtempSync(path.join(os.tmpdir(),'zhuyin-games-'));
const active = page=>page.evaluate(()=>document.querySelector('.screen.active').id);
const text = (page,id)=>page.locator('#'+id).innerText();
const play = (page,game)=>page.evaluate(game=>{coins=100;playGame(game,5);},game);
async function shots(page,name){
  for(const [width,height] of [[320,568],[820,1180]]){
    await page.setViewportSize({width,height});
    await page.screenshot({path:path.join(output,`${name}-${width}.png`),fullPage:true,animations:'disabled'});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${name} overflow at ${width}`);
  }
}
// Real async work (fetch + audio decode) is not driven by the fake clock.
const settle = (page,fn)=>page.waitForFunction(fn,null,{polling:50});

const scenarios = {
  async 'leaving any game never pulls the child back'(page){
    for(const game of ['mole','fish','memory','match','race','balloon']){
      await play(page,game);
      await page.clock.runFor(5000);
      if(game==='race') await page.evaluate(()=>{for(raceQuestionIndex=9;!raceLocked;)pickRaceAnswer('left');});
      await page.evaluate(()=>{leaveDuelMatch();beginCharacterFlow('大');});
      await page.clock.runFor(60000);
      assert.equal(await active(page),'screen-intro',game);
      assert.equal(await page.evaluate(()=>gameTimeouts.size),0,game);
    }
    // Leaving after "time is up" but before the result appears.
    await play(page,'fish'); await page.clock.runFor(30500);
    await page.evaluate(()=>{leaveDuelMatch();showScreen('screen-home');});
    await page.clock.runFor(10000);
    assert.equal(await active(page),'screen-home');
    // Backing out of an online countdown.
    for(const start of ['duel','race']){
      await page.evaluate(start=>{
        if(start==='duel'){duelPendingGame='mole';duelPendingCost=5;openDuelLobby();startDuelCountdown(Date.now()+3000);leaveDuelLobby();}
        else{openMultiRaceLobby();startMultiCountdown(Date.now()+3000);leaveMultiRaceLobby();}
        showScreen('screen-home');
      },start);
      await page.clock.runFor(10000);
      assert.equal(await active(page),'screen-home',start);
    }
  },
  async 'match never deals homophones and can always be finished'(page){
    const bad = await page.evaluate(()=>{
      showScreen('screen-match'); let bad=0;
      for(let i=0;i<3000;i++){startMatch();if(new Set(matchZhuyinOrder).size!==5||matchPairs.length!==5)bad++;}
      return bad;
    });
    assert.equal(bad,0);
    await play(page,'match');
    await page.evaluate(()=>{const [a,b]=matchPairs;selectMatchChar(a.char);selectMatchZhuyin(b.zhuyin);selectMatchChar(b.char);});
    assert.equal(await page.evaluate(()=>gameMissCount),1,'taps during the mistake pause are ignored');
    await page.clock.runFor(700);
    await page.evaluate(()=>matchPairs.forEach(p=>{selectMatchChar(p.char);selectMatchZhuyin(p.zhuyin);}));
    await page.clock.runFor(1300);
    assert.equal(await active(page),'screen-game-result');
    assert.equal(await page.locator('.miss-tile').count(),1);
    assert.equal(await page.locator('#game-result-stars .earned').count(),2);
  },
  async 'race can be won and lost'(page){
    for(const right of [0,5,6,9]){
      await play(page,'race');
      const wins = await page.evaluate(()=>raceWinCount);
      for(let i=0;await page.evaluate(()=>raceActive);i++){
        await page.evaluate(ok=>pickRaceAnswer(ok?raceCorrectSide:raceCorrectSide==='left'?'right':'left'),i<right);
        await page.clock.runFor(650);
      }
      await page.clock.runFor(1300);
      assert.equal(await active(page),'screen-game-result');
      const won = right>=6;
      assert.equal(await text(page,'game-result-title'),won?'你贏了！':'差一點點，再挑戰一次！',`${right} right`);
      assert.equal(await page.evaluate(()=>raceWinCount)-wins,won?1:0);
    }
  },
  async 'fish: tapping everything does not pay'(page){
    await play(page,'fish');
    await page.evaluate(()=>{const label=[...document.querySelectorAll('.fish-label')].find(l=>l.dataset.zhuyin!==fishCorrectAnswer);label.parentElement.click();});
    assert.equal(await page.locator('.fish-label.correct').count(),1,'shows the right answer');
    for(let i=0;i<300;i++){
      await page.evaluate(()=>document.querySelectorAll('.fish-item').forEach(f=>f.click()));
      await page.clock.runFor(100);
    }
    const {score,misses}=await page.evaluate(()=>({score:fishScore,misses:gameMissCount}));
    assert.ok(score<misses,`score ${score}, misses ${misses}`);
    await page.clock.runFor(2000);
    assert.equal(await active(page),'screen-game-result');
    assert.ok(await page.locator('#game-result-stars .earned').count()<3);
    assert.equal(await page.locator('.miss-tile').count(),6,'review list stays short');
    await shots(page,'result-misses');
  },
  async 'mole: listen, hint, hit, miss, result, record, replay'(page){
    await play(page,'mole');
    assert.equal(await text(page,'mole-target'),'👂');
    await page.clock.runFor(2900);
    await settle(page,()=>learningSource);
    assert.equal(await page.locator('#mole-grid .hole.up').count(),3);
    assert.equal(await page.locator('#mole-grid .hole.up').evaluateAll(h=>new Set(h.map(x=>x.dataset.symbol)).size),3);
    assert.equal(await text(page,'mole-target'),'👂','sound first, no symbol');
    await shots(page,'mole');
    await page.clock.runFor(3600);
    assert.equal(await text(page,'mole-target'),await page.evaluate(()=>moleTarget),'hint after a while');
    const first = await page.evaluate(()=>moleTarget);
    await page.evaluate(()=>[...document.querySelectorAll('.hole.up')].find(h=>h.dataset.symbol!==moleTarget).click());
    assert.equal(await page.locator('.hole.answer').getAttribute('data-symbol'),first);
    await page.evaluate(()=>document.querySelector('.hole.answer').click());
    assert.equal(await page.evaluate(()=>moleScore),0,'locked while showing the answer');
    await page.clock.runFor(1900);
    assert.equal(await page.evaluate(()=>moleTarget),first,'same question comes back');
    for(let i=0;i<14;i++){
      const target = await page.evaluate(()=>{const t=moleTarget;document.querySelector(`.hole[data-symbol="${moleTarget}"]`).click();return t;});
      await page.clock.runFor(650);
      assert.notEqual(await page.evaluate(()=>moleTarget),target);
    }
    // End exactly while a next wave is pending: nothing may pop up afterwards.
    await page.evaluate(()=>{document.querySelector(`.hole[data-symbol="${moleTarget}"]`).click();finishMole();});
    await page.clock.runFor(1000);
    assert.equal(await page.locator('.hole.up').count(),0);
    await page.clock.runFor(300);
    assert.equal(await active(page),'screen-game-result');
    assert.equal(await text(page,'game-result-detail'),'打中 15 隻注音地鼠');
    assert.equal(await page.locator('#game-result-stars .earned').count(),3);
    assert.match(await text(page,'game-result-best'),/新紀錄/);
    const writes = ()=>page.evaluate(()=>fixtureWrites.map(w=>w.payload).filter(p=>p.character==='__stat_best_mole__'));
    assert.deepEqual((await writes()).map(p=>p.best_reward),[15]);
    await page.evaluate(()=>{gameMissKeys=['ㄅ'];renderGameMisses();document.querySelector('.miss-tile').click();});
    await settle(page,()=>learningSource);
    // Replay costs coins; a worse score keeps the record.
    const before = await page.evaluate(()=>coins);
    await page.locator('#game-result-replay').click();
    assert.equal(await active(page),'screen-mole');
    assert.equal(await page.evaluate(()=>coins),before-5);
    await page.clock.runFor(2800+45000+1500);
    assert.equal(await active(page),'screen-game-result');
    assert.match(await text(page,'game-result-best'),/最高紀錄：15 隻/);
    assert.equal((await writes()).length,1);
    // Not enough coins: offer practice instead of a dead button.
    await page.evaluate(()=>{coins=2;finishSoloGame('mole',3,'x');});
    assert.match(await text(page,'game-result-replay'),/去練習賺金幣/);
    await page.locator('#game-result-replay').click();
    assert.equal(await active(page),'screen-daily');
    // Never overwrite a cloud record that failed to load.
    await page.evaluate(()=>{progressLoadFailed=true;finishSoloGame('mole',99,'x');});
    assert.equal((await writes()).length,1);
  },
  async 'mole: a recording that cannot play shows the symbol'(page){
    await page.route('**/*.WAV',route=>route.abort());
    await play(page,'mole');
    await page.clock.runFor(2900);
    await settle(page,()=>document.getElementById('mole-target').textContent===moleTarget);
  },
  async 'balloon and memory reach the result screen'(page){
    await play(page,'balloon');
    for(let i=0;i<8;i++){
      await page.evaluate(first=>{const right=charData[balloonCurrentChar].zhuyin;const all=[...document.querySelectorAll('.balloon')];
        const is=b=>b.querySelector('.zhuyin-stack').getAttribute('aria-label')===right;
        if(first)all.find(b=>!is(b)).click();all.find(is).click();},i===0);
      await page.clock.runFor(750);
    }
    await page.clock.runFor(1300);
    assert.equal(await text(page,'game-result-detail'),'一次就戳對 7 / 8 個');
    assert.equal(await page.locator('.miss-tile').count(),1);
    await play(page,'memory');
    await page.evaluate(()=>memoryEmojiSet.forEach(s=>memoryCards.filter(c=>c.symbol===s).forEach(c=>flipMemoryCard(c.id))));
    await page.clock.runFor(1300);
    assert.equal(await text(page,'game-result-detail'),'翻了 6 次，全部配對成功');
    assert.equal(await page.locator('#game-result-misses').isVisible(),false);
    await shots(page,'result-perfect');
  },
  async 'friend games end on the result screen'(page){
    const duel = ()=>page.evaluate(()=>{coins=100;duelGameKey='fish';duelPendingGame='fish';duelCost=duelPendingCost=5;beginDuelPlay();});
    await duel();
    await page.evaluate(()=>{reportDuelFinish(5);});
    assert.match(await text(page,'fish-msg'),/等朋友/);
    await page.evaluate(()=>receiveDuelOpponentFinish({metric:3}));
    await page.clock.runFor(1300);
    assert.equal(await text(page,'game-result-title'),'你贏了！');
    assert.equal(await text(page,'game-result-detail'),'你 5 隻，朋友 3 隻'.replaceAll('隻','分'));
    assert.equal(await page.locator('#game-result-stars').isVisible(),false);
    await page.locator('#game-result-replay').click();
    assert.equal(await active(page),'screen-duel-lobby');
    // Friend quits while I wait: do not wait forever.
    await duel();
    await page.evaluate(()=>{reportDuelFinish(5);handleDuelOpponentLeave();});
    await page.clock.runFor(2100);
    assert.equal(await active(page),'screen-arcade');
    await page.evaluate(()=>{showScreen('screen-race-multi');startMultiRaceMatch();receiveMpOpponentFinish({pct:90});});
    await page.clock.runFor(1300);
    assert.match(await text(page,'game-result-title'),/朋友這次比較快/);
  },
  async 'game answers are saved apart from writing progress and return tomorrow'(page){
    const rows = ()=>page.evaluate(()=>fixtureWrites.flatMap(w=>w.payload).filter(p=>/^(p2_)?__game_/.test(p.character||'')));
    await play(page,'race');
    const [wrong,right] = await page.evaluate(()=>{
      const answer=(char,ok)=>{raceCurrentChar=char;raceLocked=false;pickRaceAnswer(ok?raceCorrectSide:raceCorrectSide==='left'?'right':'left');};
      answer('火',false); answer('山',true); return ['火','山'];
    });
    assert.equal((await rows()).length,0,'saved in one batch');
    await page.evaluate(()=>showScreen('screen-home'));
    assert.deepEqual((await rows()).map(r=>[r.character,r.attempt_count,r.perfect_count,r.last_reward]),[['__game_火__',1,0,1],['__game_山__',1,1,3]]);
    assert.equal(await page.evaluate(k=>progressMap[k],wrong),undefined,'writing record untouched');
    const missedAt = (await rows())[0].updated_at;
    // A later lucky guess keeps the reminder and its date.
    await page.clock.runFor(1000);
    await play(page,'race');
    await page.evaluate(()=>{raceCurrentChar='火';pickRaceAnswer(raceCorrectSide);showScreen('screen-home');});
    const again = (await rows()).at(-1);
    assert.deepEqual([again.attempt_count,again.perfect_count,again.last_reward,again.updated_at],[2,1,1,missedAt]);
    // Next day it leads the daily list; practising it clears it.
    await page.clock.setSystemTime(Date.now()+86400000);
    await page.evaluate(()=>openDailyPractice());
    assert.match(await page.locator('#daily-suggestions button').first().innerText(),/火[\s\S]*再練一次/);
    await shots(page,'daily-game');
    await page.evaluate(()=>{showScreen('screen-parent');renderParentView();});
    assert.match(await text(page,'parent-progress'),/答對 2 \/ 3 題/);
    await page.evaluate(()=>recordProgress('火',3));
    assert.equal(await page.evaluate(()=>todayPracticePlan().due.some(i=>i.key==='火')),false);
    // Hinted mole hits are shape matching, not listening.
    await play(page,'mole'); await page.clock.runFor(2900+3600);
    const mole = await page.evaluate(()=>{document.querySelector(`.hole[data-symbol="${moleTarget}"]`).click();return gameAnswers.size;});
    assert.equal(mole,0);
    // Another child's games do not mix, and an unread record is never overwritten.
    await page.evaluate(()=>switchProfile(2));
    const count = (await rows()).length;
    await page.evaluate(()=>{noteGameMiss('火');showScreen('screen-home');});
    assert.equal((await rows()).at(-1).character,'p2___game_火__');
    await page.evaluate(()=>{progressLoadFailed=true;noteGameMiss('火');showScreen('screen-home');});
    assert.equal((await rows()).length,count+1);
  },
  async 'stickers: listen, buy once, no charge when offline'(page){
    await page.evaluate(()=>{coins=9;syncCoinDisplay();});
    await page.getByRole('button',{name:/注音貼紙簿/}).click();
    assert.equal(await page.locator('.sticker-tile').count(),37);
    assert.equal(await page.evaluate(()=>zhuyinData.every(z=>STICKER_EMOJI[z.symbol])),true);
    await page.locator('.sticker-tile').nth(1).click();
    await settle(page,()=>learningSource);
    assert.equal(await text(page,'sticker-word'),'皮球');
    await page.evaluate(()=>{fixtureFailed=true;});
    await page.locator('#sticker-buy').click();
    await settle(page,()=>/連不上/.test(document.getElementById('sticker-msg').textContent));
    assert.deepEqual(await page.evaluate(()=>[coins,stickerCount()]),[9,0]);
    await page.evaluate(()=>{fixtureFailed=false;});
    await page.evaluate(()=>{const b=document.getElementById('sticker-buy');buySticker();buySticker();});
    await settle(page,()=>stickerCount()===1);
    assert.equal(await page.evaluate(()=>coins),5,'double tap charges once');
    assert.equal(await page.locator('#sticker-buy').isVisible(),false);
    await page.locator('.sticker-tile').nth(3).click();
    await page.locator('#sticker-buy').click();
    await settle(page,()=>stickerCount()===2);
    await shots(page,'stickers');
    await page.setViewportSize({width:320,height:568});
    await page.locator('.sticker-tile').last().click();
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    const box = await page.locator('#sticker-detail').boundingBox();
    assert.ok(box.y>=0 && box.y+box.height<=568,'the chosen sticker stays visible while scrolling');
    await page.locator('.sticker-tile').nth(4).click();
    assert.match(await text(page,'sticker-buy'),/還差 3/);
    await page.locator('#sticker-buy').click();
    assert.equal(await active(page),'screen-daily');
    // Owned things survive a reload and a progress reset, and stay with one child.
    await page.evaluate(()=>initFromSupabase());
    assert.equal(await page.evaluate(()=>stickerCount()),2);
    await page.evaluate(async()=>{window.confirm=()=>true;resetProgress();await new Promise(r=>queueMicrotask(()=>queueMicrotask(r)));await initFromSupabase();});
    assert.deepEqual(await page.evaluate(()=>[stickerCount(),masteredCount(['大']),todayPracticePlan().due.length]),[2,0,0]);
    await page.evaluate(()=>switchProfile(2));
    assert.equal(await page.evaluate(()=>stickerCount()),0);
  },
  async 'wardrobe: try on, buy, swap, take off, choose a companion'(page){
    await page.evaluate(()=>{coins=60;syncCoinDisplay();});
    await page.locator('#home-mascot').click();
    assert.equal(await active(page),'screen-wardrobe');
    const tile = name=>page.locator('.wear-tile',{hasText:name});
    await tile('皇冠').click();
    assert.match(await page.locator('#wardrobe-preview svg').getAttribute('aria-label'),/皇冠/);
    assert.deepEqual(await page.evaluate(()=>[coins,wornIds()]),[60,[]],'trying on is free');
    await page.locator('#wardrobe-buy').click();
    await settle(page,()=>isWearing('crown'));
    assert.equal(await page.evaluate(()=>coins),40);
    for(const [name,id] of [['圓眼鏡','glasses'],['圍巾','scarf'],['生日帽','party']]){
      await tile(name).click(); await page.locator('#wardrobe-buy').click();
      await page.waitForFunction(id=>isWearing(id),id,{polling:50});
    }
    assert.deepEqual(await page.evaluate(()=>wornIds()),['party','glasses','scarf'],'one hat at a time');
    await tile('圓眼鏡').click();
    assert.deepEqual(await page.evaluate(()=>wornIds()),['party','scarf']);
    await tile('皇冠').click();
    assert.deepEqual(await page.evaluate(()=>[coins,wornIds()]),[18,['crown','scarf']],'owned items are free to wear');
    await shots(page,'wardrobe');
    assert.equal(await page.locator('.mascot-tile:not([disabled])').count(),1);
    // Unlocking the lion shows it automatically; the child can switch back.
    await page.evaluate(()=>{Object.keys(charData).slice(0,5).forEach(k=>progressMap[k]={attempt_count:1,best_reward:3,perfect_count:1});openWardrobe();});
    await page.locator('.mascot-tile').nth(1).click();
    await page.evaluate(()=>showScreen('screen-home'));
    assert.equal(await text(page,'home-mascot'),'🦁');
    await page.evaluate(()=>openWardrobe());
    await tile('圓眼鏡').click();
    await page.evaluate(()=>showScreen('screen-home'));
    assert.match(await page.locator('#home-mascot svg').getAttribute('aria-label'),/圓眼鏡/,'dressing up brings the giraffe back');
    await shots(page,'home-dressed');
    // Contact sheet: every item drawn on the giraffe, for visual review.
    await page.evaluate(()=>{document.body.innerHTML='<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:#fff">'+WARDROBE.map(i=>giraffeSvg([i.id])).join('')+'</div>';});
    await page.setViewportSize({width:820,height:1080});
    await page.screenshot({path:path.join(output,'outfits.png')});
  }
};
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless:true,channel:'msedge',args:['--autoplay-policy=no-user-gesture-required']});
  try{
    const runOne = async([name,run])=>{
      const context = await browser.newContext({viewport:{width:820,height:1180}});
      const errors=[];
      try{
        await context.route('**/*',route=>{
          const url=route.request().url();
          if(url.startsWith(base) || url.startsWith('https://cdn.jsdelivr.net/npm/hanzi-writer') || /^https:\/\/fonts\.(googleapis|gstatic)\.com/.test(url)) return route.continue();
          if(/supabase-js/.test(url)) return route.fulfill({contentType:'application/javascript',body:''});
          errors.push('blocked '+url); return route.abort();
        });
        const page = await context.newPage();
        page.on('pageerror',error=>errors.push(error.message));
        await page.clock.install();
        await page.goto(base);
        await settle(page,()=>!progressLoading);
        // Freeze time: otherwise the fake clock still follows real time and slow machines miss short states.
        await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
        await run(page);
        assert.deepEqual(errors,[]);
        return {name,ok:true};
      }catch(error){ return {name,ok:false,error}; }
      finally{ await context.close(); }
    };
    // Four at a time keeps the computer responsive.
    const queue = Object.entries(scenarios), results = [];
    await Promise.all(Array.from({length:4},async()=>{ while(queue.length) results.push(await runOne(queue.shift())); }));
    for(const r of results) console.log(r.ok?'PASS':'FAIL',r.name,r.ok?'':r.error.stack);
    console.log('screenshots',output);
    if(results.some(r=>!r.ok)) process.exitCode=1;
  } finally { await browser.close(); server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
