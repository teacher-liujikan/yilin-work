/* 園藝科大富翁（插圖升級版A）｜班級連線（由 3D 版 class.js 複製，只改存檔代號）
   老師的畫面是主機，所有規則都在老師端跑；學生平板只是遙控器。
   伺服器（Cloudflare Workers：yizi-room）只負責轉送，不存姓名，房間 6 小時後自動清除。
   老師端 → 學生：目前狀態（各組金錢、輪到誰、畫面上的對話框）
   學生 → 老師端：擲骰子、選角色、按對話框裡的第幾個按鈕 */
(function(){
const qs=new URLSearchParams(location.search);
const LOCAL=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const WSBASE=(LOCAL&&qs.get('ws'))||'wss://yizi-room.tina12345920.workers.dev';
const PAGE=location.origin+location.pathname.replace(/index\.html$/,'');
const TEACHER_ONLY=new Set(['aDone','aCancel','sGo','sNo','tOk','tNo']);
const btnsOf=root=>[...root.querySelectorAll('button')];
// 哪一組可以按這個按鈕：拍賣出價看按鈕是哪一組的；老師專用的按鈕學生不能按；其餘由「這個對話框屬於哪一組」決定
// 學生平板可以按的按鈕（這一組自己要做的決定）：
//   輪到的那一組：擲骰子（另外的鈕）、答題選項、刪去卡、購買／升級（和同一個視窗的「先不要」）、
//                 抽卡視窗的按鈕（「好！」「答題領取道具 →」）、答對後的「領取獎勵 🎁」「收下道具 🎁」、土地公廟「🙏 擲筊」、遙控骰子選點數
//   每一組：拍賣時自己那一列的出價鈕；土地挑戰對決時，挑戰方和地主各自那一列的 A B C D
//   最後一名挑戰：輪到的那一組按「發起挑戰」、選地、確認付押金
// 其他（知道了、繼續、領取結果、事件說明、落槌成交、強制拍賣選地…）都由老師在黑板上按，控制全班節奏
const BUY_RE=/^(💰 購買|🔨 升級為)/;
function isBuy(b){ const tx=b.textContent.trim(); if(BUY_RE.test(tx)) return true;
 if(tx==='先不要'){ const p=b.parentElement; return !!p&&[...p.querySelectorAll('button')].some(x=>BUY_RE.test(x.textContent.trim())); } return false; }
function stuBtn(b){ if(b.classList.contains('opt')||b.id==='h50'||isBuy(b)) return true;
 const box=b.closest('.md')||b.closest('#md')||document;
 if(box.querySelector('.card3d')) return true;                 // 機會／命運／道具卡
 if(box.querySelector('.chal-pick')) return true;              // 最後一名挑戰：選地、確認付押金
 const tt=b.textContent.trim(); if(tt.startsWith('領取獎勵')||tt.startsWith('收下道具')) return true; // 答對後領取獎勵／道具
 if(b.textContent.trim()==='🙏 擲筊') return true;            // 土地公廟
 const h=box.querySelector('h2'); if(h&&h.textContent.includes('遙控骰子')) return true; // 遙控骰子選點數
 return false; }
function allowed(b,tk,own,over,lock){ if(lock||over||b.disabled) return false;
 if(b.closest('.bd')) return +b.dataset.k===tk;                // 拍賣：只能按自己那一組的出價
 if(!stuBtn(b)) return false; return tk===own; }

/* ================= 老師端 ================= */
if(!STUDENT){
 const RK='monoA-room';
 const N={on:false,ws:null,open:false,room:null,key:null,teams:[],pid:0,sig:'',own:0,lock:false,last:'',lastSave:0,timer:0,retry:0,fails:0};
 const rand=(n,abc)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>abc[x%abc.length]).join('');
 const inGame=()=>!!G&&$('#setup').style.display==='none';
 function saved(){ try{ const s=JSON.parse(localStorage.getItem(RK)||'null'); if(s&&Date.now()-s.ts<5.5*3600e3) return s; }catch(e){} return null; }
 function openClass(fresh){ let s=fresh?null:saved();
  if(!s){ s={room:rand(5,'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'),key:rand(20,'abcdefghijklmnopqrstuvwxyz0123456789'),ts:Date.now()}; try{ localStorage.setItem(RK,JSON.stringify(s)); }catch(e){} }
  N.room=s.room; N.key=s.key; N.on=true; N.fails=0; connect(); drawCls(); }
 function closeClass(){ N.on=false; clearTimeout(N.retry); const w=N.ws; N.ws=null; N.open=false; try{ w&&w.close(); }catch(e){} try{ localStorage.removeItem(RK); }catch(e){} N.teams=[]; drawCls(); }
 function connect(){ if(!N.on) return; let ws; try{ ws=new WebSocket(`${WSBASE}/room/${N.room}?role=host&key=${N.key}`); }catch(e){ return again(); }
  N.ws=ws; let opened=false;
  ws.onopen=()=>{ opened=true; N.open=true; N.fails=0; N.last=''; drawCls(); push(true); };
  ws.onmessage=e=>{ let m; try{ m=JSON.parse(e.data); }catch(_){ return; }
   if(m.t==='teams'||m.t==='sync'){ N.teams=m.teams||[]; drawCls(); N.last=''; push(); } else if(m.t==='ans') onAns(m); };
  ws.onclose=()=>{ if(N.ws!==ws) return; N.open=false; drawCls();
   if(!opened&&++N.fails>=3&&!inGame()){ try{ localStorage.removeItem(RK); }catch(e){} openClass(true); return; } // 代碼連不上（可能被用過）就換一組
   again(); };
  ws.onerror=()=>{}; }
 function again(){ clearTimeout(N.retry); if(N.on) N.retry=setTimeout(connect,2500); }

 function state(){ const s={v:1,ph:inGame()?(G.over?'over':'play'):'lobby',lock:N.lock};
  if(s.ph==='lobby'){ s.n=cfg.count; s.tm=cfg.names.slice(0,cfg.count).map((n,k)=>({n:(n||'').trim()||`第${CN[k]}組`,c:TCOL[k],r:(cfg.roles||[])[k]||ROLES[k%6].id})); N.sig=''; return s; }
  s.tm=G.teams.map((t,k)=>({n:t.name,c:t.color,r:t.role,m:t.money,l:G.owner.filter(o=>o===k).length,a:t.out?0:assets(k),o:t.out?1:0,h:t.help,s:t.skip?1:0,i:[t.items.shield||0,t.items.fert||0,t.items.remote||0]}));
  s.turn=G.turn; s.round=G.round; s.max=G.maxRound; { const mc=$('#msg').cloneNode(true); mc.querySelectorAll('button').forEach(b=>b.remove()); s.msg=mc.innerHTML.slice(0,300); } s.ch=(typeof chalOK==='function'&&chalOK())?1:0; s.roll=!$('#bRoll').disabled&&!busy&&!G.over;
  if(ov.classList.contains('on')){ const sig=btnsOf(md).map(b=>b.textContent+'|'+b.className+'|'+b.disabled).join('~')+'#'+md.textContent.slice(0,40);
   if(sig!==N.sig){ N.sig=sig; N.pid++; } s.pid=N.pid; s.own=N.own; s.md=md.innerHTML.replace(/<div class="chint[^"]*"[^>]*>[\s\S]*?<\/div>/,''); }
  else N.sig='';
  return s; }
 function push(now){ if(!N.open) return; clearTimeout(N.timer); N.timer=setTimeout(()=>{ if(!N.open) return; let st=state(), j=JSON.stringify(st);
   if(j.length>15000){ st.md='<div class="big"><div class="e">📺</div><h2>請看老師的螢幕</h2></div>'; j=JSON.stringify(st); }
   if(j===N.last) return; N.last=j; const sv=Date.now()-N.lastSave>4000||st.ph!=='play'; if(sv) N.lastSave=Date.now();
   try{ N.ws.send(JSON.stringify({t:'state',state:st,save:sv})); }catch(e){} },now?0:160); }
 function onAns(m){ const tk=m.team-1, d=m.data||{}; if(!(tk>=0)) return;
  if(m.qid==='role'){ if(inGame()||tk>=cfg.count) return; cfg.roles=cfg.roles||ROLES.map(r=>r.id);
   if(ROLES.some(r=>r.id===d.r)) cfg.roles[tk]=d.r; if(typeof d.n==='string'&&d.n.trim()) cfg.names[tk]=d.n.trim().slice(0,10);
   saveCfg(); drawSetup(); return; }
  if(!inGame()||N.lock) return;
  if(m.qid==='chal'){ if(tk===G.turn&&typeof chalOK==='function'&&chalOK()) challenge(); return; }
  if(m.qid==='duel'){ if(typeof window.__duel==='function'&&ov.classList.contains('on')) window.__duel(tk,+d.o); return; }
  if(m.qid==='roll'){ if(tk===G.turn&&!busy&&!G.over&&!$('#bRoll').disabled&&!ov.classList.contains('on')) roll(); return; }
  if(m.qid==='c'+N.pid&&ov.classList.contains('on')){ const b=btnsOf(md)[d.i]; if(b&&allowed(b,tk,N.own,G.over,N.lock)) b.click(); } }

 // 對話框屬於哪一組：show() 帶的顏色就是那一組的顏色，沒帶就是目前輪到的組
 const _show=show; show=function(html,color){ const k=color&&G?G.teams.findIndex(t=>t.color===color):-1; N.own=k>=0?k:(G?G.turn:0); return _show.apply(this,arguments); };
 const _ds=drawSetup; drawSetup=function(){ _ds.apply(this,arguments); drawCls(); N.last=''; push(); };

 // 黑板上標示：哪些按鈕只能老師按（👩‍🏫）、哪些學生平板可以按（📱），視窗底部再寫現在在等誰
 const cst=document.createElement('style'); cst.textContent=`
#md .ab.cT,#md .ab.cS,#md .hb2.cS,#md .bd button.cS{position:relative}
#md .ab.cT::after,#md .ab.cS::after,#md .hb2.cS::after{position:absolute;top:-11px;left:-8px;font-size:12px;line-height:1;padding:3px 6px;border-radius:999px;font-weight:900;box-shadow:0 2px 0 #0002;pointer-events:none;white-space:nowrap}
#md .ab.cT::after{content:'👩‍🏫 老師';background:#fff3bf;color:#7a5200;border:2px solid #f0c040}
#md .ab.cS::after,#md .hb2.cS::after{content:'📱 平板';background:#e6fcf5;color:#0b7a55;border:2px solid #63d3a6}
#md .chint{margin:12px -4px -4px;padding:7px 12px;border-radius:12px;text-align:center;font-weight:900;font-size:clamp(14px,1.6vw,18px);background:#fff3bf;color:#7a5200;border:2px dashed #f0c040}
#md .chint.s{background:#e6fcf5;color:#0b5e43;border-color:var(--hc,#63d3a6)}
#md .chint b{color:var(--hc,#0b5e43)}
.smd .chint,.smd .ab.cT::after,.smd .ab.cS::after,.smd .hb2.cS::after,.smd .bd button.cS::after{display:none}`; document.head.appendChild(cst);
 function tagBtns(){ const live=N.on&&inGame()&&ov.classList.contains('on');
  let h=md.querySelector(':scope > .chint');
  if(!live){ if(h) h.remove(); md.querySelectorAll('.cT,.cS').forEach(b=>b.classList.remove('cT','cS')); return; }
  let stu=0, tea=0, bid=0;
  btnsOf(md).forEach(b=>{ const s=!N.lock&&(!!b.closest('.bd')||stuBtn(b)); const want=s?'cS':'cT', other=s?'cT':'cS';
   if(!b.classList.contains(want)) b.classList.add(want); if(b.classList.contains(other)) b.classList.remove(other);
   if(b.disabled) return; if(b.closest('.bd')) bid++; else if(s) stu++; else tea++; });
  const t=G.teams[N.own]||G.teams[G.turn]; let html='', cls='', col='';
  if(N.lock&&(stu+tea+bid)) html='👩‍🏫 學生平板目前只能看，由老師操作';
  else if(bid&&md.querySelector('.dl')){ html='📱 挑戰方和地主各自在平板上作答（老師也可以在黑板上代按）'; cls='s'; }
  else if(bid){ html='📱 各組在自己的平板上出價　｜　👩‍🏫 老師按「落槌成交」'; cls='s'; }
  else if(stu&&t){ html=`📱 請 <b>${esc(t.name)}</b> 在平板上操作`+(tea?'　｜　👩‍🏫 標「老師」的按鈕由老師按':''); cls='s'; col=t.color; }
  else if(tea) html='👩‍🏫 由老師按下一步';
  if(!html){ if(h) h.remove(); return; }
  if(!h){ h=document.createElement('div'); md.appendChild(h); } else if(md.lastElementChild!==h) md.appendChild(h);
  const c='chint'+(cls?' '+cls:''); if(h.className!==c) h.className=c;
  if(h.innerHTML!==html) h.innerHTML=html;
  if((h.style.getPropertyValue('--hc')||'')!==col) h.style.setProperty('--hc',col); }
 let tagging=false; const mo=new MutationObserver(()=>{ if(!tagging){ tagging=true; try{ tagBtns(); }catch(e){} tagging=false; } push(); });
 mo.observe(md,{childList:true,subtree:true,attributes:true,attributeFilter:['class','disabled'],characterData:true});
 mo.observe(ov,{attributes:true,attributeFilter:['class']});
 mo.observe($('#msg'),{childList:true,characterData:true,subtree:true});
 mo.observe($('#bRoll'),{attributes:true,attributeFilter:['disabled']});
 mo.observe($('#teams'),{childList:true});
 mo.observe($('#setup'),{attributes:true,attributeFilter:['style']});

 function qrSvg(url){ try{ const q=qrcode(0,'M'); q.addData(url); q.make(); return q.createSvgTag({cellSize:5,margin:2,scalable:true}); }catch(e){ return ''; } }
 function clsHtml(){
  if(!N.on) return `<button class="cbtn pri" data-c="open">📱 開班級：學生掃 QR code，用平板一起玩</button><span class="cst">不開班級也可以玩，全部在這個畫面上操作。</span>`;
  const url=`${PAGE}?room=${N.room}`, n=inGame()?G.teams.length:cfg.count;
  return `<div class="cqr">${qrSvg(url)}</div><div class="cinfo"><div class="cst">班級代碼</div><div class="ccode">${N.room}</div><div class="curl">${url}</div>
   <div class="cst">${N.open?'🟢 已連線':'🟠 連線中…（連不上時，遊戲還是可以在這個畫面上玩）'}</div><div class="cst">已加入的組：</div>
   <div class="cteams">${Array.from({length:n},(_,k)=>`<span style="--c:${TCOL[k]}" class="${N.teams.includes(k+1)?'on':''}">第${CN[k]}組</span>`).join('')}</div>
   <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button class="cbtn" data-c="lock">${N.lock?'🔒 學生平板：只能看（老師代點）':'🔓 學生平板：可以操作'}</button><button class="cbtn" data-c="close">結束班級</button></div></div>`; }
 const panel=document.createElement('div'); panel.id='clsPanel'; document.body.appendChild(panel);
 const chip=document.createElement('div'); chip.id='clsChip'; document.body.appendChild(chip);
 function drawCls(){ try{ tagBtns(); }catch(e){} const h=clsHtml(); const box=$('#clsBox'); if(box) box.innerHTML=h;
  panel.innerHTML=`<div class="cp"><h2>📱 班級連線</h2><div id="clsBox2" style="display:flex;flex-wrap:wrap;align-items:center;gap:12px">${h}</div><div style="text-align:right;margin-top:12px"><button class="cbtn pri" data-c="hide">關閉</button></div></div>`;
  chip.classList.toggle('on',N.on&&inGame()); chip.innerHTML=N.on?`📱 ${N.room}${N.teams.map(n=>`<i style="background:${TCOL[n-1]||'#888'}">${n}</i>`).join('')}${N.open?'':' 🟠'}`:''; }
 document.addEventListener('click',e=>{ const b=e.target.closest('[data-c]'); if(!b) return; const c=b.dataset.c;
  if(c==='open') openClass(); else if(c==='close') closeClass(); else if(c==='lock'){ N.lock=!N.lock; drawCls(); N.last=''; push(); } else if(c==='hide') panel.classList.remove('on'); });
 panel.addEventListener('click',e=>{ if(e.target===panel) panel.classList.remove('on'); });
 chip.onclick=()=>panel.classList.add('on');
 $('#bCls').onclick=()=>{ drawCls(); panel.classList.add('on'); };
 drawCls(); if(saved()) openClass();
 window.__cls=N;
 return;
}

/* ================= 學生平板 ================= */
document.body.classList.add('stu'); document.title='園藝科大富翁｜平板';
const root=document.createElement('div'); root.id='stu'; document.body.appendChild(root);
const conn=document.createElement('div'); conn.className='sconn'; conn.textContent='連線中斷，重新連線中…'; document.body.appendChild(conn);
const room=String(STUDENT).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);
const SK='monoA-team-'+room;
const S={team:0,ws:null,st:null,open:false,ever:false,tries:0,sent:null,view:'',retry:0};
try{ S.team=+(sessionStorage.getItem(SK)||0); }catch(e){}
const roleBy=id=>ROLES.find(r=>r.id===id)||ROLES[0];
function send(qid,data){ try{ S.ws.send(JSON.stringify({t:'ans',qid,data})); }catch(e){} }
function connect(){ clearTimeout(S.retry); if(!S.team) return; let ws; try{ ws=new WebSocket(`${WSBASE}/room/${room}?role=team&team=${S.team}`); }catch(e){ return; }
 S.ws=ws;
 ws.onopen=()=>{ S.open=true; S.ever=true; S.tries=0; conn.classList.remove('on'); draw(); };
 ws.onmessage=e=>{ let m; try{ m=JSON.parse(e.data); }catch(_){ return; } if(m.t==='state'){ const old=S.st; S.st=m.state; if(!old||!m.state||old.pid!==m.state.pid) S.sent=null; draw(); } };
 ws.onclose=()=>{ if(S.ws!==ws) return; S.open=false; S.tries++; if(S.ever) conn.classList.add('on'); draw(); S.retry=setTimeout(connect,2500); };
 ws.onerror=()=>{}; }
function leave(){ clearTimeout(S.retry); const w=S.ws; S.ws=null; try{ w&&w.close(); }catch(e){} S.team=0; S.st=null; S.open=false; S.ever=false; S.tries=0; S.view=''; conn.classList.remove('on'); try{ sessionStorage.removeItem(SK); }catch(e){} draw(); }
const head=sub=>`<h1>園藝科大富翁</h1><div class="sub">班級 ${esc(room)}${sub?'｜'+sub:''}</div>`;
const foot=`<div class="sfoot">園藝與休閒學程　蔡易霖</div>`;
function draw(){ const tk=S.team-1, st=S.st, y=scrollY;
 if(!S.team){ S.view='pick'; const n=6;
  root.innerHTML=head('請選你們這一組')+`<div class="pick">${Array.from({length:n},(_,k)=>`<button data-t="${k+1}" style="--c:${TCOL[k]}">第${CN[k]}組</button>`).join('')}</div>`+foot;
  root.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{ S.team=+b.dataset.t; try{ sessionStorage.setItem(SK,S.team); }catch(e){} draw(); connect(); }); return; }
 const back=`<div style="text-align:center;margin-top:14px"><button class="cbtn" id="sBack">↩ 重新選組</button></div>`;
 const bindBack=()=>{ const b=document.getElementById('sBack'); if(b) b.onclick=leave; };
 if(!st){ S.view='wait';
  root.innerHTML=head(`第${CN[tk]}組`)+`<div class="sturn">${!S.ever&&S.tries>=2?'找不到這個班級，請確認老師已經按「開班級」，再重新掃一次 QR code。':'連線中…'}</div>`+back+foot; bindBack(); return; }
 if(tk>=st.tm.length){ S.view='over';
  root.innerHTML=head(`第${CN[tk]}組`)+`<div class="sturn">這一場只有 ${st.tm.length} 組，請重新選組。</div>`+back+foot; bindBack(); return; }
 const me=st.tm[tk];
 if(st.ph==='lobby'){
  if(S.view==='lobby'&&root.querySelector('.rolegrid')){ root.querySelectorAll('.rolegrid button').forEach(b=>b.classList.toggle('on',b.dataset.r===me.r)); const nm=document.getElementById('sNm'); if(nm&&document.activeElement!==nm) nm.value=me.n; return; }
  S.view='lobby';
  root.innerHTML=head(`第${CN[tk]}組`)+`<div class="sturn" style="--c:${me.c}">選一個角色技能，等老師按「開始遊戲」</div>
   <div class="rolegrid" style="--c:${me.c}">${ROLES.map(r=>`<button data-r="${r.id}" class="${r.id===me.r?'on':''}"><img src="img/avatar_${r.id}.webp" alt=""><span><b>${r.n}</b><small>${r.d}</small></span></button>`).join('')}</div>
   <div class="sname"><span>組名</span><input id="sNm" maxlength="10" value="${esc(me.n)}"><button class="cbtn" id="sNmOk">更新組名</button></div>`+back+foot;
  root.querySelectorAll('.rolegrid button').forEach(b=>b.onclick=()=>{ root.querySelectorAll('.rolegrid button').forEach(x=>x.classList.toggle('on',x===b)); send('role',{r:b.dataset.r}); });
  document.getElementById('sNmOk').onclick=()=>{ const v=document.getElementById('sNm').value.trim(); if(v) send('role',{n:v}); document.getElementById('sNm').blur(); };
  bindBack(); return; }
 S.view='play';
 const cur=st.tm[st.turn]||me, mine=st.turn===tk, over=st.ph==='over', r=roleBy(me.r), IT=['防颱網','有機肥','遙控骰子'];
 const items=me.i.map((n,j)=>n?`${IT[j]}×${n}`:'').filter(Boolean).join('、');
 const rank=st.tm.map((t,k)=>({t,k})).sort((a,b)=>(b.t.o?-1:b.t.a)-(a.t.o?-1:a.t.a));
 let note='';
 if(st.md){ note=st.lock?'老師目前設定由老師代為操作，請看題目一起想。':(st.own===tk&&!over?'':`${over?'':`這是 ${esc((st.tm[st.own]||cur).n)} 的畫面，`}可以一起看、一起想。`); }
 root.innerHTML=`<div class="scard" style="--c:${me.c}"><img class="av" src="img/avatar_${me.r}.webp" alt=""><div><div class="nm">${esc(me.n)}${me.o?'（破產）':''}${me.s?' 🛌':''}</div><div class="st">${r.n}｜土地 ${me.l} 塊｜刪去卡 ${me.h} 張${items?'｜'+items:''}</div></div><div class="mo">$${me.m}</div></div>
  <div class="sturn${mine&&!over?' me':''}" style="--c:${me.c}">${over?'比賽結束':mine?'輪到你們了！':`輪到 <b style="color:${cur.c}">${esc(cur.n)}</b>`}<span style="font-size:.6em;opacity:.85;display:block">${st.max?`第 ${Math.min(st.round,st.max)} / ${st.max} 回合`:`第 ${st.round} 回合`}</span></div>
  <div class="smsg">${st.md?'':st.msg||''}</div>
  ${mine&&st.roll&&!st.md&&!st.lock&&!over?`<button class="sroll" id="sRoll">🎲 擲骰子</button>`:''}
  ${mine&&st.ch&&st.roll&&!st.md&&!st.lock&&!over?`<button id="sChal" style="display:block;width:100%;margin-top:12px;padding:14px 10px;font-size:clamp(20px,4.6vw,30px);font-weight:900;border-radius:20px;border:4px solid #fffaf0;background:#b5564a;color:#fff;box-shadow:0 6px 0 #7a4031">⚔️ 發起挑戰<span style="display:block;font-size:.55em;font-weight:700;opacity:.95">你們是最後一名，擲骰子前可以挑戰別組的地</span></button>`:''}
  ${st.md?`<div class="md smd" id="sMd" style="--c:${(st.tm[st.own]||me).c}">${st.md}</div>${note?`<div class="snote">${note}</div>`:''}`:''}
  <div class="srank">${rank.map((x,j)=>`<div class="${x.k===tk?'me':''}" style="--c:${x.t.c}"><span>${j+1}. ${esc(x.t.n)}</span><span>${x.t.o?'破產':'總資產 $'+x.t.a}</span></div>`).join('')}</div>`+foot;
 const rb=document.getElementById('sRoll'); if(rb) rb.onclick=()=>{ rb.disabled=true; rb.textContent='擲骰子中…'; send('roll',{}); };
 const cb=document.getElementById('sChal'); if(cb) cb.onclick=()=>{ cb.disabled=true; if(rb) rb.disabled=true; send('chal',{}); };
 const box=document.getElementById('sMd');
 if(box){ box.querySelectorAll('.bar').forEach(b=>{ if(b.dataset.h) b.style.height=b.dataset.h+'px'; });
  const tb=box.querySelector('.tbar'); if(tb) tb.outerHTML='<div class="snote" style="margin:4px 0">⏱ 這一題有限時，倒數請看老師的螢幕</div>';
  let nOk=0; btnsOf(box).forEach((b,i)=>{ const ok=allowed(b,tk,st.own,over,st.lock)&&S.sent!==st.pid; if(!ok){ b.disabled=true; return; } nOk++;
   b.onclick=()=>{ S.sent=st.pid; if(b.closest('.dl')&&b.dataset.o!=null) send('duel',{o:+b.dataset.o}); else send('c'+st.pid,{i}); btnsOf(box).forEach(x=>x.disabled=true); b.classList.add('on'); setTimeout(()=>{ if(S.sent===st.pid&&S.st&&S.st.pid===st.pid){ S.sent=null; draw(); } },2500); }; });
  if(!nOk&&mine&&!over&&!st.lock) box.insertAdjacentHTML('afterend','<div class="snote">👩‍🏫 這一步請看黑板，由老師操作</div>'); }
 scrollTo(0,y);
}
draw(); if(S.team) connect();
window.__stu=S;
})();
