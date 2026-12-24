// 用金幣收集的東西：注音貼紙簿、長頸鹿的裝扮、首頁伙伴。
// 都存在既有的練習紀錄表，用不同 key 區分，不需要新的資料表：
//   __sticker_ㄅ__   best_reward=1 代表已收集
//   __wear_crown__   best_reward=1 代表已買；perfect_count=1 代表正穿在身上
//   __stat_mascot__  best_reward=伙伴編號+1；0 或沒有代表還沒選過(自動用最新解鎖的)
const STICKER_PRICE = 4;
// 例詞直接用 zhuyinData 的 example，這裡只負責配圖。
const STICKER_EMOJI = {
  'ㄅ':'👨','ㄆ':'⚽','ㄇ':'👩','ㄈ':'✈️','ㄉ':'👦','ㄊ':'☀️','ㄋ':'🥛','ㄌ':'🐯','ㄍ':'🧑','ㄎ':'🥤','ㄏ':'🦛',
  'ㄐ':'🥚','ㄑ':'🚗','ㄒ':'🍉','ㄓ':'🕷️','ㄔ':'🚌','ㄕ':'🦁','ㄖ':'🌭','ㄗ':'🚶','ㄘ':'🍓','ㄙ':'🔺',
  'ㄧ':'👕','ㄨ':'🐢','ㄩ':'☂️','ㄚ':'👩‍🦰','ㄛ':'🌊','ㄜ':'🦢','ㄝ':'🌙','ㄞ':'❤️','ㄟ':'👧','ㄠ':'🐱',
  'ㄡ':'🐵','ㄢ':'👀','ㄣ':'🚪','ㄤ':'🍬','ㄥ':'🍎','ㄦ':'👂'
};
// art 的座標跟 assets/giraffe-guide.svg 相同(160x180)，直接疊在長頸鹿上；view 是商品小圖的取景範圍。
const WARDROBE = [
  {id:'bow', slot:'head', name:'蝴蝶結', price:6, view:'76 6 52 44', art:'<path d="M101 28L82 15q-4 13 0 27zM103 28l19-14q5 13 1 27z" fill="#F29BB5"/><circle cx="102" cy="28" r="6" fill="#E0708F"/>'},
  {id:'party', slot:'head', name:'生日帽', price:8, view:'48 -28 62 64', art:'<path d="M58 32L78-12l21 42q-20-9-41 2z" fill="#6FB7D6"/><path d="M69 8l19 0M63 21q15-6 30-1" stroke="#FFF4CB" stroke-width="5"/><circle cx="78" cy="-14" r="7" fill="#F8D66D"/>'},
  {id:'straw', slot:'head', name:'草帽', price:10, view:'28 -10 100 54', art:'<path d="M53 30q-1-35 25-35t26 34z" fill="#F2D58A"/><path d="M53 22q25-9 50-1l1 9q-26-8-51 1z" fill="#E97D5F"/><path d="M34 31q43-17 88-2 2 9-8 9-36-12-72 2-10 0-8-9z" fill="#F2D58A"/>'},
  {id:'crown', slot:'head', name:'皇冠', price:20, view:'46 -12 66 50', art:'<path d="M55 33L51 3l15 12L78-4l12 18 15-12-4 30q-23-8-46 1z" fill="#F8D66D"/><circle cx="78" cy="19" r="4" fill="#E0708F"/><circle cx="64" cy="22" r="3" fill="#6FB7D6"/><circle cx="92" cy="21" r="3" fill="#6FB7D6"/>'},
  {id:'glasses', slot:'eyes', name:'圓眼鏡', price:6, view:'48 34 66 44', art:'<circle cx="68" cy="58" r="12" fill="#FFFFFF" fill-opacity=".35"/><circle cx="95" cy="55" r="12" fill="#FFFFFF" fill-opacity=".35"/><path d="M80 56q2-3 4 0"/>'},
  {id:'shades', slot:'eyes', name:'太陽眼鏡', price:10, view:'48 34 66 44', art:'<path d="M54 51l27-3q3 21-12 22T54 51zM83 48l26-3q3 20-11 22T83 48z" fill="#3B4A63"/><path d="M59 55l6-1M88 52l6-1" stroke="#FFFFFF"/>'},
  {id:'bowtie', slot:'neck', name:'領結', price:6, view:'56 82 56 44', art:'<path d="M82 104L64 94q-4 10 0 21zM86 104l18-11q4 10 1 21z" fill="#6FB7D6"/><circle cx="84" cy="104" r="5" fill="#3F87A8"/>'},
  {id:'scarf', slot:'neck', name:'圍巾', price:8, view:'50 86 64 58', art:'<path d="M88 106l12-3 4 30-13 3z" fill="#E97D5F"/><path d="M60 95q23 10 45-3l3 12q-25 14-49 4z" fill="#E97D5F"/><path d="M94 125l11-2" stroke="#FFF4CB"/>'},
  {id:'medal', slot:'neck', name:'金牌', price:12, view:'52 86 62 58', art:'<path d="M62 95l21 25 22-28" stroke="#4C86E8" stroke-width="5"/><circle cx="83" cy="125" r="11" fill="#F8D66D"/><path d="M83 119l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="#FFF4CB" stroke-width="1.5"/>'}
];
const MASCOT_KEY = '__stat_mascot__';
const stickerKey = symbol=>`__sticker_${symbol}__`;
const wearKey = id=>`__wear_${id}__`;
const isPurchaseKey = key=>/^__(sticker|wear)_/.test(key);
const ownsSticker = symbol=> progressMap[stickerKey(symbol)]?.best_reward === 1;
const ownsWear = id=> progressMap[wearKey(id)]?.best_reward === 1;
const isWearing = id=> ownsWear(id) && progressMap[wearKey(id)].perfect_count === 1;
function stickerCount(){ return zhuyinData.filter(z=>ownsSticker(z.symbol)).length; }

function collectionRow(key, bestReward, perfectCount){
  return {character:key, best_reward:bestReward, perfect_count:perfectCount, attempt_count:0, updated_at:new Date().toISOString()};
}
function saveCollectionRows(rows){
  rows.forEach(row=>{ progressMap[row.character] = row; });
  accountFrom('zhuyin_app_char_progress').upsert(rows.map(row=>({...row, character:profileKey(row.character)})))
    .then(({error})=>{ if(error) console.warn('裝扮儲存失敗', error); });
}
// 先確定東西存進雲端才真的扣金幣，網路斷線時孩子不會花了錢卻沒拿到。
let purchaseBusy = false;
async function purchase(row, price){
  if(purchaseBusy || progressLoading || progressLoadFailed || coins < price) return false;
  purchaseBusy = true;
  const profile = activeProfileId;
  let saved = false;
  try{
    const {error} = await accountFrom('zhuyin_app_char_progress').upsert({...row, character:profileKey(row.character)});
    saved = !error;
  }catch(e){ console.warn('購買失敗', e); }
  purchaseBusy = false;
  if(!saved || profile !== activeProfileId) return false;
  progressMap[row.character] = row;
  coins -= price;
  syncCoinDisplay();
  saveCoins();
  return true;
}
// 購買按鈕：錢夠就買，不夠就帶去練習賺金幣。
function setBuyButton(button, label, price, buy){
  const enough = coins >= price;
  button.textContent = enough ? `${label}（${price} 🪙）` : `還差 ${price - coins} 🪙，去練習賺金幣`;
  button.onclick = enough ? buy : openDailyPractice;
}

// ---- 注音貼紙簿 ----
let selectedSticker = null;
function openStickers(){
  selectedSticker = null;
  document.getElementById('sticker-msg').textContent = '';
  renderStickers();
  showScreen('screen-stickers');
}
function playStickerSound(){
  const z = zhuyinData.find(item=>item.symbol === selectedSticker);
  if(z) playZhuyinClip(z.symbol, ()=> speak(z.example));
}
function selectSticker(symbol){
  selectedSticker = symbol;
  document.getElementById('sticker-msg').textContent = '';
  renderStickers();
  playStickerSound();
}
async function buySticker(){
  const symbol = selectedSticker;
  const button = document.getElementById('sticker-buy');
  button.disabled = true;
  const bought = await purchase(collectionRow(stickerKey(symbol), 1, 0), STICKER_PRICE);
  button.disabled = false;
  if(bought) playCoinSound();
  document.getElementById('sticker-msg').textContent = !bought ? '現在連不上網路，等一下再試試看。金幣沒有減少喔！'
    : stickerCount() === zhuyinData.length ? '全部收集完成，太厲害了！🎉' : '貼好了！';
  renderStickers();
}
function renderStickers(){
  document.getElementById('sticker-count').textContent = `已收集 ${stickerCount()} / ${zhuyinData.length} 張`;
  const z = zhuyinData.find(item=>item.symbol === selectedSticker);
  document.getElementById('sticker-empty').hidden = !!z;
  document.getElementById('sticker-detail').hidden = !z;
  if(z){
    const owned = ownsSticker(z.symbol);
    const emoji = document.getElementById('sticker-emoji');
    emoji.textContent = STICKER_EMOJI[z.symbol];
    emoji.className = 'sticker-big' + (owned ? ' owned' : '');
    document.getElementById('sticker-symbol').textContent = z.symbol;
    document.getElementById('sticker-word').textContent = z.example;
    const buy = document.getElementById('sticker-buy');
    buy.hidden = owned;
    setBuyButton(buy, '貼進貼紙簿', STICKER_PRICE, buySticker);
  }
  document.getElementById('sticker-grid').replaceChildren(...zhuyinData.map(item=>{
    const owned = ownsSticker(item.symbol);
    const tile = document.createElement('button');
    tile.className = 'sticker-tile' + (owned ? ' owned' : '');
    tile.setAttribute('aria-pressed', String(item.symbol === selectedSticker));
    tile.setAttribute('aria-label', `${item.symbol} ${item.example}，${owned ? '已收集' : '還沒收集'}`);
    const emoji = document.createElement('span');
    emoji.className = 'sticker-emoji';
    emoji.textContent = STICKER_EMOJI[item.symbol];
    const symbol = document.createElement('strong');
    symbol.textContent = item.symbol;
    tile.append(emoji, symbol);
    tile.onclick = ()=> selectSticker(item.symbol);
    return tile;
  }));
}

// ---- 長頸鹿裝扮 ----
let tryOnId = null;
const artGroup = art=>`<g stroke="#64442E" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" fill="none">${art}</g>`;
function giraffeSvg(ids){
  const items = WARDROBE.filter(item=>ids.includes(item.id));
  const names = items.map(item=>item.name).join('、');
  return `<svg class="giraffe-dressed" viewBox="0 -24 160 204" role="img" aria-label="長頸鹿${names ? `，戴著${names}` : ''}">`
    + `<image href="assets/giraffe-guide.svg" width="160" height="180"/>${items.map(item=>artGroup(item.art)).join('')}</svg>`;
}
function wornIds(){ return WARDROBE.filter(item=>isWearing(item.id)).map(item=>item.id); }
// 試穿時，同一個部位先換成試穿的那一件。
function previewIds(){
  const trying = WARDROBE.find(item=>item.id === tryOnId);
  if(!trying) return wornIds();
  return WARDROBE.filter(item=>item.id === tryOnId || (isWearing(item.id) && item.slot !== trying.slot)).map(item=>item.id);
}
function openWardrobe(){
  tryOnId = null;
  document.getElementById('wardrobe-msg').textContent = '點一下可以試穿';
  renderWardrobe();
  showScreen('screen-wardrobe');
}
function wearRows(item, wear){
  const rows = [collectionRow(wearKey(item.id), 1, wear ? 1 : 0)];
  if(wear) WARDROBE.filter(other=>other.id !== item.id && other.slot === item.slot && isWearing(other.id))
    .forEach(other=>rows.push(collectionRow(wearKey(other.id), 1, 0)));
  return rows;
}
// 裝扮只畫在長頸鹿身上，所以穿上時順便把長頸鹿請回首頁。
function giraffeRows(){ return currentMascotIndex() === 0 ? [] : [collectionRow(MASCOT_KEY, 1, 0)]; }
function selectWear(item){
  const msg = document.getElementById('wardrobe-msg');
  if(purchaseBusy) return;
  if(ownsWear(item.id)){
    const wear = !isWearing(item.id);
    saveCollectionRows([...wearRows(item, wear), ...(wear ? giraffeRows() : [])]);
    tryOnId = null;
    msg.textContent = wear ? `穿上${item.name}了！` : `把${item.name}收起來了`;
    playFlipSound();
  } else {
    tryOnId = tryOnId === item.id ? null : item.id;
    msg.textContent = tryOnId ? `試穿${item.name}，好看嗎？` : '點一下可以試穿';
  }
  renderWardrobe();
}
async function buyWear(){
  const item = WARDROBE.find(entry=>entry.id === tryOnId);
  const button = document.getElementById('wardrobe-buy');
  button.disabled = true;
  const bought = await purchase(collectionRow(wearKey(item.id), 1, 0), item.price);
  button.disabled = false;
  if(bought){
    saveCollectionRows([...wearRows(item, true), ...giraffeRows()]);
    tryOnId = null;
    playCoinSound();
  }
  document.getElementById('wardrobe-msg').textContent = bought ? `${item.name}是你的了！` : '現在連不上網路，等一下再試試看。金幣沒有減少喔！';
  renderWardrobe();
}
function renderWardrobe(){
  document.getElementById('wardrobe-preview').innerHTML = giraffeSvg(previewIds());
  const trying = WARDROBE.find(item=>item.id === tryOnId);
  const buy = document.getElementById('wardrobe-buy');
  buy.hidden = !trying;
  if(trying) setBuyButton(buy, `買${trying.name}`, trying.price, buyWear);
  document.getElementById('wardrobe-grid').replaceChildren(...WARDROBE.map(item=>{
    const owned = ownsWear(item.id), wearing = isWearing(item.id);
    const tile = document.createElement('button');
    tile.className = 'wear-tile' + (owned ? ' owned' : '') + (wearing ? ' wearing' : '');
    tile.setAttribute('aria-pressed', String(wearing || item.id === tryOnId));
    tile.innerHTML = `<svg viewBox="${item.view}" aria-hidden="true">${artGroup(item.art)}</svg>`;
    const name = document.createElement('strong');
    name.textContent = item.name;
    const state = document.createElement('span');
    state.textContent = wearing ? '✓ 穿著' : owned ? '已擁有' : `${item.price} 🪙`;
    tile.append(name, state);
    tile.onclick = ()=> selectWear(item);
    return tile;
  }));
  document.getElementById('mascot-list').replaceChildren(...MASCOT_UNLOCKS.map((mascot, index)=>{
    const unlocked = isBadgeUnlocked(mascot.badgeId);
    const tile = document.createElement('button');
    tile.className = 'mascot-tile';
    tile.disabled = !unlocked;
    tile.setAttribute('aria-pressed', String(index === currentMascotIndex()));
    const face = document.createElement('span');
    face.className = 'mascot-face';
    face.textContent = mascot.emoji;
    const note = document.createElement('small');
    note.textContent = unlocked ? (index === currentMascotIndex() ? '在首頁' : '選我') : `🔒 ${BADGES.find(b=>b.id === mascot.badgeId).desc}`;
    tile.append(face, note);
    tile.onclick = ()=>{ saveCollectionRows([collectionRow(MASCOT_KEY, index + 1, 0)]); renderWardrobe(); };
    return tile;
  }));
}

// ---- 首頁伙伴 ----
function currentMascotIndex(){
  const chosen = (progressMap[MASCOT_KEY]?.best_reward || 0) - 1;
  if(MASCOT_UNLOCKS[chosen] && isBadgeUnlocked(MASCOT_UNLOCKS[chosen].badgeId)) return chosen;
  let latest = 0;
  MASCOT_UNLOCKS.forEach((mascot, index)=>{ if(isBadgeUnlocked(mascot.badgeId)) latest = index; });
  return latest;
}
function updateHomeMascot(){
  const el = document.getElementById('home-mascot');
  if(!el) return;
  const index = currentMascotIndex();
  if(index > 0) el.textContent = MASCOT_UNLOCKS[index].emoji;
  else el.innerHTML = giraffeSvg(wornIds());
}
