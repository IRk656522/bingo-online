/* 共用：開房間、QR Code、連線同步、結果特效
   遊戲物件 G：{ id, title, icon, rule, minPlayers, maxPlayers, settingsHtml?, readSettings?(),
               init(players, settings) -> 欄位, action(state, pid, a), render(ctx) -> 狀態文字, tag?(state, player), endNote?(state) }
   state 中以 _ 開頭的欄位只留在房主端（例如終極密碼的答案）。 */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function startApp(G){
  const PREFIX = 'minigame-tw-' + G.id + '-';
  document.title = G.title;
  const FOLDER = location.pathname.split('/').filter(Boolean).slice(-1)[0] || G.id;
  const fav=document.createElement('link'); fav.rel='icon'; fav.href='../img/icons/'+FOLDER+'.webp'; document.head.appendChild(fav);
  document.body.innerHTML = `
  <div class="wrap">
    <div class="topnav"><a href="../">← 遊戲選單</a></div>
    <h1 class="gh"><img src="../img/icons/${FOLDER}.webp" alt="" onerror="this.replaceWith('${G.icon}')"> ${G.title}</h1>
    <div id="home" class="card">
      <label class="muted">你的暱稱</label>
      <input id="nameInput" maxlength="10" placeholder="輸入暱稱">
      <button id="createBtn">開房間</button>
      <div style="height:12px"></div>
      <label class="muted">或輸入房間代碼加入</label>
      <input id="codeInput" maxlength="6" placeholder="例如 AB12CD" style="text-transform:uppercase">
      <button id="joinBtn" class="secondary">加入房間</button>
      <div style="height:12px"></div>
      <button id="soloBtn" class="secondary">🤖 單人遊玩（跟電腦玩）</button>
      ${G.noLocal?'':'<button id="localBtn" class="secondary">📱 同一支手機多人玩</button>'}
      <p id="homeMsg" class="muted center"></p>
      <div class="muted rule">📖 ${G.rule}</div>
    </div>
    <div id="lobby" class="card hidden">
      <div id="inviteBox">
      <div class="center muted">房間代碼</div>
      <div class="code" id="roomCode"></div>
      <div id="qr"></div>
      <div class="center muted">用手機相機掃描 QR Code 加入</div>
      <button id="copyBtn" class="secondary">複製邀請連結</button>
      </div>
      <div id="soloBox" class="hidden center"><div style="font-size:22px;font-weight:800">🤖 單人遊玩</div></div>
      <div id="localBox" class="hidden"><div class="center" style="font-size:22px;font-weight:800">📱 同一支手機多人玩</div>
        <div class="muted center" style="margin:6px 0">輸入每位玩家的名字，輪到誰就把手機交給誰</div>
        <div style="display:flex;gap:8px"><input id="lpName" maxlength="10" placeholder="玩家名字" style="margin:0"><button id="lpAdd" style="width:90px;margin:0">＋ 加入</button></div></div>
      <div id="hostSettings" class="hidden" style="margin-top:14px">
        <div id="diffBox" class="hidden"><label class="muted">電腦難度</label>
          <select id="diffSel"><option value="0">😊 簡單</option><option value="1" selected>😐 普通</option><option value="2">😈 困難</option></select>
          <div id="lbotWrap" class="hidden"><label class="muted">再加幾位電腦</label><select id="lbotSel">${Array.from({length:Math.min(G.maxBots||1,G.maxPlayers-1)+1},(_,i)=>`<option value="${i}">${i?i+' 位電腦':'不要電腦'}</option>`).join('')}</select></div>
          ${(G.maxBots||1)>1||G.minBots===0?`<label class="muted">電腦人數</label><select id="botSel">${Array.from({length:(G.maxBots||1)-(G.minBots??1)+1},(_,k)=>{ const i=k+(G.minBots??1); return `<option value="${i}" ${i===(G.defBots??1)?'selected':''}>${i?i+' 位電腦':'不要電腦'}</option>`; }).join('')}</select>`:''}</div>
        ${G.settingsHtml||''}
        <button id="startBtn">開始遊戲</button>
      </div>
      <p id="waitMsg" class="center muted hidden">等待房主開始遊戲…</p>
      <div class="muted center" style="margin-top:8px">${G.minPlayers===G.maxPlayers? G.maxPlayers+' 人遊戲' : G.minPlayers+'～'+G.maxPlayers+' 人'}</div>
      <ul class="players" id="lobbyPlayers"></ul>
    </div>
    <div id="game" class="hidden">
      <div class="card">
        <div class="status" id="status"></div>
        <div id="area"></div>
        <div id="resultBox" class="hidden">
          <div class="result" id="resultText"></div>
          <button id="againBtn" class="hidden">再玩一局</button>
        </div>
      </div>
      <div class="card"><div class="muted">玩家</div><ul class="players" id="gamePlayers"></ul></div>
    </div>
  </div>
  <div id="fx" class="hidden"></div>`;

  let solo=false, local=false, level=1, botTimer=null, handTo=null, lastViewer=null; const reactT={};
  let peer, isHost=false, myId, roomCode, hostConn, state=null, view=null, fxShownFor=null;
  const conns = {};
  $('nameInput').value = localStorage.getItem('bingoName') || '';

  const show = id => ['home','lobby','game'].forEach(s=>$(s).classList.toggle('hidden', s!==id));
  const genCode = () => { const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({length:6},()=>c[Math.floor(Math.random()*c.length)]).join(''); };
  const getName = () => { const n=$('nameInput').value.trim(); if(!n){ $('homeMsg').textContent='請先輸入暱稱'; return null; } localStorage.setItem('bingoName',n); return n; };
  const nameOf = id => (view.players.find(p=>p.id===id)||{}).name || '?';
  const inviteUrl = () => location.origin + location.pathname + '?room=' + roomCode;
  const pub = s => JSON.parse(JSON.stringify(s, (k,v)=> k.startsWith('_') ? undefined : v));

  /* 房主 */
  function createRoom(){
    const name=getName(); if(!name) return;
    roomCode=genCode(); isHost=true; $('homeMsg').textContent='建立中…';
    peer = new Peer(PREFIX+roomCode);
    peer.on('open', id => { myId=id; state={ phase:'lobby', players:[{id,name}], winners:[], draw:false, turn:0 }; broadcast(); });
    peer.on('error', e => { if(e.type==='unavailable-id'){ peer.destroy(); createRoom(); } else $('homeMsg').textContent='連線錯誤：'+e.type; });
    peer.on('connection', conn => {
      conn.on('data', msg => hostHandle(conn.peer, msg, conn));
      conn.on('close', () => leave(conn.peer));
    });
  }
  const LV=['簡單','普通','困難'];
  function startSolo(){
    const name=getName(); if(!name) return;
    solo=true; isHost=true; myId='me';
    state={ phase:'lobby', players:[{id:'me',name},...Array.from({length:Math.max(1,G.defBots??1)},(_,i)=>({id:'bot'+(i||''),name:'電腦🤖',bot:true}))], winners:[], draw:false, turn:0 };
    broadcast();
  }
  function startLocal(){
    const name=$('nameInput').value.trim()||'玩家1'; localStorage.setItem('bingoName',name);
    solo=true; local=true; isHost=true; myId='h0';
    state={ phase:'lobby', players:[{id:'h0',name},{id:'h1',name:'玩家2'}], winners:[], draw:false, turn:0 };
    broadcast();
  }
  // 本機多人：輪到哪位真人，畫面就切成他的視角
  const humans = () => state.players.filter(p=>!p.bot);
  function viewerOf(s){ const id = G.localTurn ? G.localTurn(s) : s.players[s.turn]?.id; const p=s.players.find(x=>x.id===id); return p && !p.bot ? id : null; }
  function botMove(){
    botTimer=null;
    if(state.phase!=='playing') return;
    const cur=state.players[state.turn]; if(!cur?.bot) return;
    const a = G.ai ? G.ai(state, cur.id, level) : null; if(a) doAction(cur.id, a);
  }
  function hostHandle(pid, msg, conn){
    if(msg.type==='join'){
      if(state.phase!=='lobby'){ conn.send({type:'reject', reason:'遊戲已開始，請等下一局'}); return; }
      if(state.players.length>=G.maxPlayers && !state.players.find(p=>p.id===pid)){ conn.send({type:'reject', reason:'房間已滿'}); return; }
      conns[pid]=conn;
      if(!state.players.find(p=>p.id===pid)) state.players.push({id:pid, name:msg.name});
      broadcast();
    } else if(msg.type==='act') doAction(pid, msg.a);
  }
  // ctx.later(ms, fn)：稍後在房主端改狀態（例如翻牌延遲蓋回）
  const ctx = { later:(ms, fn)=>setTimeout(()=>{ if(state.phase==='playing'){ fn(state); broadcast(); } }, ms) };
  function doAction(pid, a){ if(state.phase==='playing'){ G.action(state, pid, a, ctx); broadcast(); } }
  function leave(pid){
    delete conns[pid];
    const idx = state.players.findIndex(p=>p.id===pid); if(idx<0) return;
    state.players.splice(idx,1);
    if(state.phase==='playing'){
      if(idx<state.turn) state.turn--;
      if(state.players.length) state.turn %= state.players.length;
      if(state.players.length < G.minPlayers){ state.phase='ended'; state.winners=state.players.map(p=>p.id); state.note='對手離開了'; }
    }
    broadcast();
  }
  function startGame(){
    const settings = G.readSettings ? G.readSettings() : {};
    if(solo){ level=+$('diffSel').value; const nb = local ? +$('lbotSel').value : ($('botSel')?+$('botSel').value:1);
      const hs = local ? humans() : [state.players[0]];
      if(hs.length+nb>G.maxPlayers){ alert(`這個遊戲最多 ${G.maxPlayers} 人`); return; }
      state.players=[...hs, ...Array.from({length:nb},(_,i)=>({id:'bot'+(i||''), name:`電腦${nb>1?'ABCDEFG'[i]:''}🤖（${LV[level]}）`, bot:true}))]; }
    if(state.players.length < G.minPlayers){ alert(`至少要 ${G.minPlayers} 人才能開始`); return; }
    for(const k of Object.keys(state)) if(!['players'].includes(k)) delete state[k];
    Object.assign(state, { phase:'playing', winners:[], draw:false, note:'', turn:Math.floor(Math.random()*state.players.length) });
    Object.assign(state, G.init(state.players, settings, state));
    if(G.start) G.start(state, ctx);   // 有計時的遊戲在這裡開始計時
    broadcast();
  }
  function broadcast(){
    // _priv[pid] 只送給本人（手牌、骰子、船的位置）
    if(local && state.phase==='playing'){ const v=viewerOf(state); if(v && v!==myId){ myId=v; if(humans().length>1 && (state._priv||G.privacy)) handTo=v; } }
    const p = pub(state), priv = state._priv || {};
    for(const [pid,c] of Object.entries(conns)) if(c.open) c.send({type:'state', state:{...p, mine:priv[pid]}});
    view = {...p, mine:priv[myId]}; render();
    if(solo && state.phase==='playing' && state.players[state.turn]?.bot && !botTimer && G.ai) botTimer=setTimeout(botMove, G.botDelay ? G.botDelay(state) : 600+Math.random()*700);
    // 非輪流的即時動作（搶答、拍牌、同時出拳）：G.react 回傳 {a, delay}
    if(solo && state.phase==='playing' && G.react) for(const p of state.players) if(p.bot && !reactT[p.id]){
      const r = G.react(state, p.id, level); if(r) reactT[p.id]=setTimeout(()=>{ reactT[p.id]=null; doAction(p.id, r.a); }, r.delay); }
  }

  /* 玩家 */
  function joinRoom(code){
    const name=getName(); if(!name) return;
    code=(code||'').trim().toUpperCase();
    if(code.length!==6){ $('homeMsg').textContent='請輸入 6 碼房間代碼'; return; }
    roomCode=code; isHost=false; $('homeMsg').textContent='連線中…';
    peer = new Peer();
    peer.on('open', id => {
      myId=id;
      hostConn = peer.connect(PREFIX+code, {reliable:true});
      const timer = setTimeout(()=>{ $('homeMsg').textContent='找不到房間，請確認代碼'; }, 8000);
      hostConn.on('open', () => { clearTimeout(timer); hostConn.send({type:'join', name}); });
      hostConn.on('data', msg => {
        if(msg.type==='state'){ view=msg.state; render(); }
        else if(msg.type==='reject'){ $('homeMsg').textContent=msg.reason; show('home'); }
      });
      hostConn.on('close', () => { alert('與房主的連線中斷了'); location.href=location.pathname; });
    });
    peer.on('error', e => { $('homeMsg').textContent = e.type==='peer-unavailable' ? '找不到房間，請確認代碼' : '連線錯誤：'+e.type; });
  }
  function send(a){ if(isHost) doAction(myId, a); else hostConn.send({type:'act', a}); }

  /* 畫面 */
  function render(){
    if(!view) return;
    if(view.phase==='lobby'){
      fxStop?.();
      if($('lobby').classList.contains('hidden')){
        show('lobby');
        $('inviteBox').classList.toggle('hidden', solo); $('soloBox').classList.toggle('hidden', !solo||local); $('localBox').classList.toggle('hidden', !local); $('diffBox').classList.toggle('hidden', !solo);
        if($('botSel')) $('botSel').classList.toggle('hidden', local); $('lbotWrap').classList.toggle('hidden', !local);
        if(!solo){ $('roomCode').textContent=roomCode; const qr=qrcode(0,'M'); qr.addData(inviteUrl()); qr.make(); $('qr').innerHTML=qr.createImgTag(6,0); }
        $('hostSettings').classList.toggle('hidden', !isHost); $('waitMsg').classList.toggle('hidden', isHost);
      }
      if(local){ $('lobbyPlayers').innerHTML = view.players.filter(p=>!p.bot).map(p=>`<li>📱 ${esc(p.name)}<button class="secondary" data-rm="${p.id}" style="width:auto;margin:0;padding:4px 10px;font-size:13px">移除</button></li>`).join('');
        $('lobbyPlayers').querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{ if(humans().length<=1) return; state.players=state.players.filter(p=>p.id!==b.dataset.rm); broadcast(); }); return; }
      $('lobbyPlayers').innerHTML = view.players.map((p,i)=>`<li>${esc(p.name)}${p.id===myId?'（你）':''}<span class="badge">${p.bot?'電腦':i===0?'房主':'玩家'}</span></li>`).join('');
      return;
    }
    show('game');
    if(local && handTo && view.phase==='playing'){ const nm=nameOf(handTo);
      $('area').innerHTML=`<div class="center" style="padding:40px 10px"><div style="font-size:60px">📱</div><div style="font-size:22px;font-weight:800;margin:10px 0">請把手機交給<br><span style="color:#facc15;font-size:30px">${esc(nm)}</span></div><div class="muted">其他人先不要看喔！</div><button id="handOk" style="margin-top:18px">我是 ${esc(nm)}，開始</button></div>`;
      $('status').textContent='換人囉'; $('resultBox').classList.add('hidden');
      $('handOk').onclick=()=>{ handTo=null; $('area').innerHTML=''; render(); }; return; }
    const myTurn = view.phase==='playing' && (G.localTurn&&local ? viewerOf(state)===myId : view.players[view.turn]?.id===myId);
    const st = G.render({ state:view, mine:view.mine, myId, myTurn, send, area:$('area'), nameOf, locals: local?humans().map(p=>p.id):null, sendAs:(pid,a)=> local ? doAction(pid,a) : send(a) });
    $('gamePlayers').innerHTML = view.players.map((p,i)=>`<li class="${view.phase==='playing'&&i===view.turn?'turn':''}">${esc(p.name)}${p.id===myId?'（你）':''}${view.winners.includes(p.id)?' 🏆':''}<span class="badge">${G.tag?G.tag(view,p):''}</span></li>`).join('');
    if(view.phase==='playing'){
      fxShownFor=null; $('resultBox').classList.add('hidden');
      $('status').textContent = (local&&humans().length>1 ? `📱 ${nameOf(myId)}：` : '') + (st || (myTurn ? '👉 輪到你了！' : `等待 ${nameOf(view.players[view.turn]?.id)}…`));
      return;
    }
    $('status').textContent='遊戲結束';
    $('resultBox').classList.remove('hidden'); $('againBtn').classList.toggle('hidden', !isHost);
    const iWin = local&&humans().length>1 ? view.winners.some(w=>!state.players.find(p=>p.id===w)?.bot) : view.winners.includes(myId);
    const note = (G.endNote ? G.endNote(view, nameOf) : '') + (view.note ? `<div class="muted">${esc(view.note)}</div>` : '');
    $('resultText').innerHTML = view.draw ? `🤝 平手！${note}`
      : local&&humans().length>1 ? `<span class="${iWin?'win':'lose'}">🏆 ${esc(view.winners.map(nameOf).join('、'))} 獲勝！</span>${note}`
      : iWin ? `<span class="win">🏆 你贏了！</span>${note}`
      : `<span class="lose">😢 你輸了</span>${view.winners.length?`<div class="muted" style="font-size:16px;margin-top:6px">贏家：${esc(view.winners.map(nameOf).join('、'))}</div>`:''}${note}`;
    const key = JSON.stringify([view.winners, view.draw, view.moves]);
    if(fxShownFor!==key){ fxShownFor=key; view.draw ? drawFx() : iWin ? celebrate() : explode(); }
  }

  addEventListener('resize', () => view && view.phase!=='lobby' && render());
  $('createBtn').onclick = createRoom;
  $('soloBtn').onclick = startSolo;
  if($('localBtn')) $('localBtn').onclick = startLocal;
  const addLocal=()=>{ const n=$('lpName').value.trim(); if(!n) return; if(humans().length>=G.maxPlayers) return alert(`最多 ${G.maxPlayers} 人`); state.players.push({id:'h'+Date.now().toString(36), name:n}); $('lpName').value=''; broadcast(); };
  $('lpAdd').onclick=addLocal; $('lpName').onkeydown=e=>{ if(e.key==='Enter') addLocal(); };
  $('joinBtn').onclick = () => joinRoom($('codeInput').value);
  $('startBtn').onclick = startGame;
  $('againBtn').onclick = () => { fxStop?.(); Object.keys(reactT).forEach(k=>{ clearTimeout(reactT[k]); reactT[k]=null; }); clearTimeout(botTimer); botTimer=null; for(const k of Object.keys(state)) if(k!=='players') delete state[k]; if(local) state.players=humans(); handTo=null; Object.assign(state,{phase:'lobby',winners:[],draw:false,turn:0}); broadcast(); };
  $('copyBtn').onclick = async () => { try { await navigator.clipboard.writeText(inviteUrl()); $('copyBtn').textContent='已複製！'; } catch { prompt('複製這個連結', inviteUrl()); } };
  const qRoom = new URLSearchParams(location.search).get('room');
  if(qRoom){ $('codeInput').value=qRoom.toUpperCase(); $('createBtn').classList.add('hidden'); $('soloBtn').classList.add('hidden'); $('localBtn')?.classList.add('hidden'); $('homeMsg').textContent='輸入暱稱後按「加入房間」'; if($('nameInput').value) joinRoom(qRoom); }
}

/* 在格子上畫連線直線：wrap 需 class="lineWrap"，cells 為格子元素陣列，lines 為 [起點索引, 終點索引] 陣列 */
function drawLines(wrap, cells, lines){
  let svg = wrap.querySelector('.lineSvg');
  if(!svg){ wrap.insertAdjacentHTML('beforeend','<svg class="lineSvg"></svg>'); svg = wrap.querySelector('.lineSvg'); }
  const paint = () => {
    svg.innerHTML = lines.map(([i,j])=>{
      const a=cells[i], b=cells[j];
      const x1=a.offsetLeft+a.offsetWidth/2, y1=a.offsetTop+a.offsetHeight/2, x2=b.offsetLeft+b.offsetWidth/2, y2=b.offsetTop+b.offsetHeight/2;
      const dx=(x2-x1)*.08, dy=(y2-y1)*.08;
      return `<line x1="${x1-dx}" y1="${y1-dy}" x2="${x2+dx}" y2="${y2+dy}"/>`;
    }).join('');
  };
  // 等版面穩定後再畫，尺寸改變（捲軸出現、轉向）時自動重畫
  requestAnimationFrame(paint);
  if(!wrap._ro){ wrap._ro = new ResizeObserver(()=>requestAnimationFrame(()=>wrap._paint?.())); wrap._ro.observe(wrap); }
  wrap._paint = paint;
}

/* 特效 */
let fxStop = null;
function openFx(html){
  const fx=$('fx'); fx.innerHTML='<canvas></canvas>'+html+'<div class="tapHint">點一下關閉</div>'; fx.classList.remove('hidden');
  const cv=fx.querySelector('canvas'); cv.width=innerWidth*devicePixelRatio; cv.height=innerHeight*devicePixelRatio;
  const ctx=cv.getContext('2d'); ctx.scale(devicePixelRatio,devicePixelRatio);
  const parts=[]; let run=true;
  (function loop(){
    if(!run) return;
    ctx.clearRect(0,0,innerWidth,innerHeight);
    for(let i=parts.length-1;i>=0;i--){ const p=parts[i];
      p.vy+=p.g; p.vx*=.985; p.vy*=.985; p.x+=p.vx; p.y+=p.vy; p.life--;
      if(p.life<=0){ parts.splice(i,1); continue; }
      ctx.globalAlpha=Math.min(1,p.life/30); ctx.fillStyle=p.c;
      if(p.t){ ctx.font=p.s+'px serif'; ctx.fillText(p.t,p.x,p.y); } else { ctx.beginPath(); ctx.arc(p.x,p.y,p.s,0,7); ctx.fill(); } }
    ctx.globalAlpha=1; requestAnimationFrame(loop);
  })();
  fxStop = () => { run=false; fx.classList.add('hidden'); fx.innerHTML=''; fxStop=null; };
  fx.onclick = () => fxStop?.();
  return parts;
}
function burst(parts,x,y,colors,n=70,speed=7,size=3){
  for(let i=0;i<n;i++){ const a=Math.random()*Math.PI*2, v=Math.random()*speed;
    parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:.08,life:60+Math.random()*50,s:size*(.5+Math.random()),c:colors[Math.floor(Math.random()*colors.length)]}); }
}
function celebrate(){
  const parts=openFx('<div class="bigText win">獲勝</div>');
  setTimeout(()=>$('fx').querySelector('.bigText')?.classList.add('show'),200);
  const W=innerWidth,H=innerHeight,cols=['#ef4444','#facc15','#f97316','#fde047','#fff','#22c55e','#60a5fa'];
  let t=0; const iv=setInterval(()=>{
    if($('fx').classList.contains('hidden')||t++>40){ clearInterval(iv); return; }
    burst(parts,W*(.1+Math.random()*.8),H*(.1+Math.random()*.45),cols,80,7,3);
    for(let k=0;k<2;k++){ const x=Math.random()*W;
      parts.push({x,y:H+20,vx:(Math.random()-.5)*4,vy:-(10+Math.random()*6),g:.25,life:90,s:34,t:'🧨',c:'#fff'});
      burst(parts,x,H-10,['#facc15','#fff','#ef4444'],25,5,2); }
  },250);
}
function explode(){
  const parts=openFx('<div class="bomb">💣</div><div class="bigText lose">失敗</div>');
  const W=innerWidth,H=innerHeight;
  setTimeout(()=>{
    const fx=$('fx'); if(fx.classList.contains('hidden')) return;
    fx.querySelector('.bomb')?.classList.add('boom'); fx.insertAdjacentHTML('beforeend','<div class="flash"></div>');
    document.body.classList.add('shakeScreen'); setTimeout(()=>document.body.classList.remove('shakeScreen'),600);
    burst(parts,W/2,H/2,['#f97316','#ef4444','#facc15','#fff','#57534e','#292524'],220,16,6);
    for(let i=0;i<14;i++){ const a=Math.random()*7; parts.push({x:W/2,y:H/2,vx:Math.cos(a)*9,vy:Math.sin(a)*9,g:.15,life:80,s:40,t:'💥',c:'#fff'}); }
    setTimeout(()=>fx.querySelector('.bigText')?.classList.add('show'),350);
  },1300);
}
function drawFx(){
  openFx('<div class="bigText draw">平手</div>');
  setTimeout(()=>$('fx').querySelector('.bigText')?.classList.add('show'),100);
}
