# 由插圖升級版A（hort-monopoly-a/index.html）產生 3D 版的 index.html。
# 用法：python3 build.py <A版 index.html> <3D 版資料夾>
import sys, re, json, colorsys
src, out = sys.argv[1], sys.argv[2]
t = open(src, encoding='utf8').read()
# A 版招牌文字改成「農概大富翁」（2026-12-28），3D 版維持原名
t = t.replace('<span>農概大富翁</span>', '<span>園藝科大富翁</span>')
# A 版自己的班級連線（包在 A-CLS 記號裡）先拿掉，3D 版用自己的 class.js
t = re.sub(r'/\*A-CLS\*/\n.*?/\*/A-CLS\*/\n', '', t, flags=re.S)
t = re.sub(r'<!--A-CLS--><script>const STUDENT.*?<!--/A-CLS-->\n', '', t, flags=re.S)
t = re.sub(r'\n<!--A-CLS--><script src.*?<!--/A-CLS-->', '', t, flags=re.S)
t = re.sub(r'<!--A-CLS-->.*?<!--/A-CLS-->', '', t, flags=re.S)
t = re.sub(r'/\*A-CLS\*/.*?/\*/A-CLS\*/', '', t, flags=re.S)

def R(a, b, n=1):
    global t
    assert t.count(a) == n, (t.count(a), a[:80])
    t = t.replace(a, b)

def cut(a, b, new, keep_b=True):
    """把 a（含）到 b（不含）之間換成 new"""
    global t
    i = t.index(a); j = t.index(b, i)
    t = t[:i] + new + t[j:]

# ---------- 題庫：去掉重複題 ----------
i = t.index('const BANK=') + 11; j = t.index('\n', i)
bank = json.loads(t[i:j].rstrip(';'))
seen = set(); nb = []
for q in bank:
    k = (q['q'], tuple(q['o']))
    if k in seen: continue
    seen.add(k); nb.append(q)
print('題庫', len(bank), '→', len(nb))
BANK_LINE = json.dumps(nb, ensure_ascii=False, separators=(',', ':')) + ';'
t = t[:i] + '@@BANK@@' + t[j:]

# ---------- 取出要保留的原函式 ----------
def grab(start, end):
    a = t.index(start); b = t.index(end, a); return t[a:b]
keep_setDie = grab('function setDie(', 'function fit(){')
keep_drawTeams = grab('function drawTeams(){', 'function tokEl(k){')
keep_shade = grab('function shade(hex,f){', '// 依底部中心放一張圖')
keep_consts = grab('const LANDS=', 'function avatar(')
keep_avatar = grab('function avatar(', '\n', ) + '\n'

GLUE = keep_shade + keep_consts + keep_avatar + r'''
/* ---------- 3D 棋盤（lib/board3d.js）接到遊戲規則 ---------- */
let B3=null;
const tileEl=i=>({animate:kf=>{ if(B3) B3.pulse(i,/translateY/.test(JSON.stringify(kf))?'jump':'pop'); return {}; },classList:{add:()=>{ if(B3) B3.hl(i); },remove(){}}});
function buildBoard(){ B3.reset(); setDie(1); $('#bRoll').onclick=roll; }
function paintTiles(){ if(!B3||!G) return; B3.paint({owner:G.owner,level:G.level,colors:G.teams.map(t=>t.color),crown:TILES.map((d,i)=>d.t==='land'&&G.owner[i]!=null&&groupOwner(d.g)===G.owner[i]),market:G.market?{i:G.market.i,e:G.market.e}:null}); }
''' + keep_setDie + 'function fit(){ fitFx(); }\n' + keep_drawTeams + r'''function tokEl(k){ return {k}; }
function tilePos(i,k){ return i; }
function setTok(){}
function hop(e,a,b,lift,dur,spin){ if(B3) B3.hop(e.k,a,b,lift,dur,spin); }
function placeTokens(){ if(!G||!B3) return; B3.setPawns(G.teams.map(t=>({color:t.color,role:t.role,pos:t.pos,out:t.out})),G.over?-1:G.turn); }
function refresh(){ paintTiles(); drawTeams(); placeTokens(); drawLog(); syncMods(); }
function introAnim(){ B3.intro(); G.teams.forEach((t,k)=>setTimeout(()=>sfx('land'),1900+k*200)); }

'''
cut('const SZ=', '/* ---------- 對話框 ---------- */', GLUE)
R('/* ---------- A 版場景（Q 版插圖素材） ---------- */', '/* ---------- 圖片（降彩度、加紙張質感的插圖） ---------- */')

# ---------- 手機相容層：把 SVG 縮放平移換成 3D 鏡頭 ----------
cut(' // 縮放按鈕', '})();\n\nconst ov=', r''' // 鏡頭按鈕
 const zm=document.createElement('div'); zm.className='zm'; zm.innerHTML='<button data-z="in" title="放大">＋</button><button data-z="out" title="縮小">－</button><button data-z="fit" title="看全圖">⤢</button><button data-z="top" title="俯視">▦</button><button data-z="sky" title="白天／黃昏">🌇</button>'; document.body.appendChild(zm);
 zm.onclick=e=>{ const b=e.target.closest('button'); if(!b||!B3) return; const z=b.dataset.z; if(z==='top') B3.top(); else if(z==='sky') b.textContent=B3.dusk()?'🌤':'🌇'; else B3.zoom(z); };
''')
R("function tilePt(i){ return rect(tileEl(i).querySelector('.top')); }", "function tilePt(i){ return B3.screen(i); }")
R("function clearHL(){ document.querySelectorAll('.hl').forEach(e=>e.classList.remove('hl')); }", "function clearHL(){ if(B3) B3.clearHL(); }")
a = t.index('function markMarket(){'); b = t.index('\n', a); t = t[:a] + 'function markMarket(){}' + t[b:]
R("tk=document.getElementById('tok'+k); if(!tk||!G.teams[k]) return; const r=tk.getBoundingClientRect(); if(!r.width) return;", "ps=B3&&B3.pawnScreen(k); if(!ps||!G.teams[k]) return;")
R("b.style.left=(r.left+r.width/2)+'px'; b.style.top=(r.top-4)+'px';", "b.style.left=ps.x+'px'; b.style.top=ps.y+'px';")

# ---------- 出題：跨場記住出過的題，某難度用完先借其他難度 ----------
a = t.index('function drawQ(lv){'); b = t.index('function ask(purpose', a)
t = t[:a] + r'''function drawQ(lv){
 // 不分難度：從選定章節隨機出題；出過的題目記在這台裝置，全部出完才重新開始，而且不會馬上重複最近出過的題
 const UK='mono3d-used'; let used; try{ used=new Set(JSON.parse(localStorage.getItem(UK)||'[]')); }catch(e){ used=new Set(); }
 G.recent=G.recent||[]; const keep=Math.min(20,Math.floor(G.pool.length/3));
 let a=G.pool.filter(x=>!used.has(x));
 if(!a.length){ G.pool.forEach(x=>used.delete(x)); a=G.pool.filter(x=>!G.recent.includes(x)); if(!a.length) a=G.pool.slice(); }
 const pick=a[Math.floor(Math.random()*a.length)];
 used.add(pick); G.recent.push(pick); while(G.recent.length>keep) G.recent.shift();
 try{ localStorage.setItem(UK,JSON.stringify([...used])); }catch(e){}
 return BANK[pick]; }
''' + t[b:]

# ---------- 啟動：等 3D 棋盤載入 ----------
R("syncAudioBtns(); fitFx(); drawSetup();\ntry{ const s=JSON.parse(localStorage.getItem(KEY)||'null'); if(s&&s.teams){ G=s; $('#setup').style.display='none'; start(false); } }catch(e){}",
r'''syncAudioBtns(); fitFx(); drawSetup();
if(!STUDENT){ const bs=$('#bStart'); bs.disabled=true; bs.textContent='3D 地圖載入中…';
 import('./lib/board3d.js').then(()=>B3ready).then(async b=>{ await b.init({tiles:TILES,canvas:$('#cv3d'),host:$('#scene'),onTile:i=>tileInfo(i)}); B3=b; bs.disabled=false; bs.textContent='開始遊戲';
  try{ const s=JSON.parse(localStorage.getItem(KEY)||'null'); if(s&&s.teams){ G=s; $('#setup').style.display='none'; start(false); } }catch(e){} })
 .catch(e=>{ console.error(e); bs.textContent='這個裝置無法顯示 3D 地圖'; }); }''')
R("document.addEventListener('pointerdown',()=>{ if(G&&!G.over) bgmStart(); },{once:true});", "document.addEventListener('pointerdown',()=>{ if(G&&!G.over&&!STUDENT) bgmStart(); },{once:true});")

# ---------- 名稱、存檔代號、網址 ----------
R("const TCOL=['#e03131','#1c7ed6','#f59f00','#2f9e44','#9c36b5','#0c8599'];", "const TCOL=@@TCOL@@;")
R("const GRP=[{n:'蔬菜區',c:'#f76707'},{n:'農藝區',c:'#b08900'},{n:'果樹區',c:'#2f9e44'},{n:'花卉區',c:'#d6336c'}];", "const GRP=@@GRP@@;")
R("const KEY='mono-hort-a1';", "const KEY='mono-hort-3d1';")
t = t.replace("'mono-cfg'", "'mono3d-cfg'").replace("'mono-sfx'", "'mono3d-sfx'").replace("'mono-bgm'", "'mono3d-bgm'")
R("hort-monopoly-a/", "hort-monopoly-3d/")
R('<title>園藝科大富翁（插圖升級版A）</title>', '<title>園藝科大富翁 3D</title>')
a = t.index('<meta name="claude:search"'); b = t.index('>', a) + 1
t = t[:a] + '<meta name="claude:search" content="園藝科大富翁 3D 是高職農業概論的分組複習遊戲。各組擲骰子繞一座低彩度的 3D 台灣農村小島，答統測歷屆試題才能買地、升級、打折過路費，還有機會命運卡、拍賣和土地公廟。老師可以開班級，學生掃 QR code 用平板擲骰子、選角色和作答。">' + t[b:]
R('<div id="scene"></div>', '<div id="scene"><canvas id="cv3d"></canvas></div>')
R('<div class="slogo"><img src="img/ui_logo.webp"><span>園藝科大富翁</span></div>', '<div class="slogo"><img src="img/ui_logo.webp"><span>園藝科大富翁</span></div>\n  <div class="row" id="clsRow"><label>班級連線</label><div id="clsBox" style="flex:1"></div></div>')
R('<button class="pb" id="bAuc">', '<button class="pb" id="bCls">📱 班級</button><button class="pb" id="bAuc">')

# ---------- 顏色：全部降彩度 ----------
def desat(m):
    h = m.group(1)
    if len(h) not in (3, 4, 6, 8): return m.group(0)
    full = ''.join(c * 2 for c in h) if len(h) in (3, 4) else h
    r, g, b = (int(full[k:k + 2], 16) / 255 for k in (0, 2, 4)); al = full[6:8]
    hh, l, s = colorsys.rgb_to_hls(r, g, b)
    if s < .08: return m.group(0)
    s *= .52; l = .5 + (l - .5) * .94
    if .09 < hh < .2: hh = .09 + (hh - .09) * .8   # 黃色往土黃靠
    r, g, b = colorsys.hls_to_rgb(hh, l, s)
    r = min(1, r * 1.01); b *= .95                # 稍微偏暖
    return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255)) + al
t = re.sub(r"(?<![\(\w&'\"])#([0-9a-fA-F]{3,8})\b(?![\w-])", desat, t)
t = re.sub(r"(?<=[:,\[ ]['\"])#([0-9a-fA-F]{3,8})\b(?=['\"])", desat, t)   # JS 字串裡的顏色

t = t.replace('@@TCOL@@', "['#b5564a','#4f7fa8','#c9983f','#5f9468','#8a6aa8','#4f9496']")
t = t.replace('@@GRP@@', "[{n:'蔬菜區',c:'#c98a5e'},{n:'農藝區',c:'#b39a4f'},{n:'果樹區',c:'#7f9d6c'},{n:'花卉區',c:'#c08a99'}]")
t = t.replace('@@BANK@@', BANK_LINE)

# ---------- 主題樣式、載入順序 ----------
THEME = open(sys.argv[0].replace('build.py', 'theme.css'), encoding='utf8').read()
R('</style>\n</head>', THEME + '''</style>
<link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Huninn&display=swap" rel="stylesheet">
<script type="importmap">{"imports":{"three":"./lib/three.module.min.js"}}</script>
<script>window.B3ready=new Promise(r=>window._b3r=r); const STUDENT=new URLSearchParams(location.search).get('room');</script>
</head>''')
R('</script>\n</body>', '</script>\n<script src="lib/qrcode.js"></script>\n<script src="class.js?v=20270101"></script>\n</body>')
open(out + '/index.html', 'w', encoding='utf8').write(t)
print('index.html', len(t))
