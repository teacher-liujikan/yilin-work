// 園藝科大富翁 3D 棋盤（three.js）。對外只提供 window.B3，遊戲規則在 index.html。
import * as THREE from 'three';
import { OrbitControls } from './OrbitControls.js';

const GRPC=['#c98a5e','#c9b06a','#8aa878','#c592a0'];
const SPC={go:'#a85f4c',chance:'#d8b56a',fate:'#9a8fb5',item:'#c58f8f',tax:'#9aa3a8',rest:'#b8b09a',market:'#c7a17a',typhoon:'#8fa7b5',temple:'#b5705a'};
const CROPK=['tomato','cabbage','strawberry','rice','tea','sugarcane','peanut','banana','pineapple','mango','citrus','orchid','rose','mum','poinsettia'];
const LVN=['農地','網室','溫室','觀光農場'];
const U=2.2, TOP=.3;
let TILES=[], NT=0;
function rc(i){ if(i<=7) return [6,7-i]; if(i<=13) return [6-(i-7),0]; if(i<=20) return [0,i-13]; return [i-20,7]; }
const tpos=i=>{ const [r,c]=rc(i); return new THREE.Vector3((c-3.5)*U,0,(r-3)*U); };

let renderer, scene, cam, ctl, hemi, sun, sea, sea0, host, canvas, onTile=()=>{};
const world=new THREE.Group();
function setup(){
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false;
  scene=new THREE.Scene(); scene.fog=new THREE.Fog('#dde1d4',42,95); scene.add(world);
  cam=new THREE.PerspectiveCamera(35,1,.5,200);
  ctl=new OrbitControls(cam,canvas); ctl.target.set(0,0,1); ctl.enableDamping=true; ctl.maxPolarAngle=1.3; ctl.minDistance=8; ctl.maxDistance=70; ctl.enablePan=false;
  hemi=new THREE.HemisphereLight('#fff7ea','#b9b59c',1.25); scene.add(hemi);
  sun=new THREE.DirectionalLight('#fff0d8',1.7); sun.position.set(-9,16,9); sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048); Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:50}); sun.shadow.bias=-.0008; sun.shadow.radius=4; scene.add(sun);
}
/* ===== 小工具：材質與幾何 ===== */
const mats={};
const M=(c,o)=>{ const k=c+(o||''); return mats[k]||(mats[k]=new THREE.MeshLambertMaterial({color:c,flatShading:true,transparent:!!o,opacity:o||1,depthWrite:!o})); };
function mesh(g,c,o){ const m=new THREE.Mesh(g,M(c,o)); m.castShadow=!o; m.receiveShadow=true; return m; }
function put(m,x=0,y=0,z=0,p){ m.position.set(x,y,z); if(p) p.add(m); return m; }
const box=(w,h,d,c,o)=>mesh(new THREE.BoxGeometry(w,h,d),c,o);
const cyl=(rt,rb,h,c,s=8)=>mesh(new THREE.CylinderGeometry(rt,rb,h,s),c);
const cone=(r,h,c,s=6)=>mesh(new THREE.ConeGeometry(r,h,s),c);
const sph=(r,c,d=1)=>mesh(new THREE.IcosahedronGeometry(r,d),c);
function prism(w,h,d,c,o){ const s=new THREE.Shape(); s.moveTo(-d/2,0); s.lineTo(d/2,0); s.lineTo(0,h); s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:w,bevelEnabled:false}); g.translate(0,0,-w/2); g.rotateY(Math.PI/2); return mesh(g,c,o); }
function slab(w,d,r,h,c){ const s=new THREE.Shape(), x=-w/2, y=-d/2;
  s.moveTo(x+r,y); s.lineTo(x+w-r,y); s.quadraticCurveTo(x+w,y,x+w,y+r); s.lineTo(x+w,y+d-r); s.quadraticCurveTo(x+w,y+d,x+w-r,y+d);
  s.lineTo(x+r,y+d); s.quadraticCurveTo(x,y+d,x,y+d-r); s.lineTo(x,y+r); s.quadraticCurveTo(x,y,x+r,y);
  const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:6}); g.rotateX(-Math.PI/2); return mesh(g,c); }
const G=()=>new THREE.Group();
const rnd=(a,b)=>a+Math.random()*(b-a);
const GREEN='#7d9c6c', GREEN2='#93ae7c', DARKG='#6c8a63', SOIL='#a08466', WOOD='#b08a62', BAMBOO='#c8b98a', CREAM='#f3ecd9';

/* ===== 作物模型 ===== */
const bed=(g,c=SOIL)=>put(box(1.6,.08,.95,c),0,.04,0,g);
function dots(g,n,cols,r,fn){ for(let i=0;i<n;i++){ const [x,y,z]=fn(i); put(sph(r,cols[i%cols.length],0),x,y,z,g); } }
function tree(g,x,z,fruit,s=1){ put(cyl(.07*s,.1*s,.5*s,'#9a7d62',6),x,.25*s,z,g); const f=put(sph(.42*s,GREEN),x,.78*s,z,g); f.scale.y=.85;
  put(sph(.26*s,GREEN2),x+.25*s,.95*s,z+.1*s,g);
  if(fruit) for(let i=0;i<7;i++){ const a=i*.9, e=.3+(i%3)*.35; put(sph(.07*s,fruit[i%fruit.length],0),x+Math.cos(a)*Math.cos(e)*.42*s,.78*s+Math.sin(e)*.3*s-.1,z+Math.sin(a)*Math.cos(e)*.42*s,g); } }
function house(g,glass,inside){ // 溫室／網室外殼
  put(box(1.5,.08,.9,'#cfc6b0'),0,.04,0,g);
  if(inside) inside(g);
  const col=glass?'#dcebea':'#f4f1e8', op=glass?.38:.55;
  put(box(1.4,.5,.8,col,op),0,.33,0,g); put(prism(1.4,.28,.8,col,op),0,.58,0,g);
  const fc=glass?'#8f9a98':'#c9c4b6';
  for(const x of [-.7,0,.7]) for(const z of [-.4,.4]) put(box(.04,.5,.04,fc),x,.33,z,g);
  put(box(1.44,.04,.04,fc),0,.86,0,g); put(box(1.44,.04,.04,fc),0,.58,.4,g); put(box(1.44,.04,.04,fc),0,.58,-.4,g);
}
const CROP={
 tomato(g){ bed(g); for(const x of [-.5,0,.5]){ put(cyl(.015,.015,.7,BAMBOO,5),x,.4,0,g); put(cone(.22,.5,GREEN),x,.33,0,g);
   dots(g,3,['#c96f5a','#d99a5b'],.07,i=>[x+Math.cos(i*2.1)*.15,.22+i*.1,Math.sin(i*2.1)*.15]); } },
 cabbage(g){ bed(g); for(const x of [-.5,0,.5]) for(const z of [-.22,.22]){ const o=put(sph(.2,'#8aa873'),x,.12,z,g); o.scale.y=.4; const s=put(sph(.15,'#b3c796'),x,.19,z,g); s.scale.y=.8; } },
 strawberry(g){ bed(g); for(const z of [-.24,.24]){ put(box(1.5,.14,.3,'#5f5b54'),0,.12,z,g);
   for(let i=0;i<5;i++){ const x=-.6+i*.3; const t=put(sph(.11,GREEN),x,.22,z,g); t.scale.y=.6; put(sph(.045,'#c4605a',0),x+.08,.2,z+.13,g); } } },
 rice(g){ bed(g,'#8f7a62'); put(box(1.5,.03,.85,'#a9c3c2'),0,.09,0,g);
   for(let i=0;i<8;i++) for(let j=0;j<4;j++) put(cone(.05,.3,(i+j)%3?'#c9b860':'#b9b56a',4),-.63+i*.18,.24,-.3+j*.2,g); put(scare(.6),.6,0,.3,g); },
 tea(g){ bed(g); for(const z of [-.24,.24]){ const h=put(cyl(.2,.2,1.5,DARKG,7),0,.18,z,g); h.rotation.z=Math.PI/2; h.scale.set(1,1,.9);
   for(let i=0;i<6;i++) put(sph(.05,'#a9c58a',0),-.62+i*.25,.38,z,g); } },
 sugarcane(g){ bed(g); for(let i=0;i<9;i++){ const x=-.55+(i%5)*.27+(i>4?.13:0), z=i>4?.2:-.15; const c=put(cyl(.035,.04,.95,i%2?'#8a6f86':'#9a7f8f',5),x,.52,z,g); c.rotation.z=(i%3-1)*.06; put(cone(.12,.35,GREEN2,5),x,1.1,z,g); } },
 peanut(g){ bed(g); for(let i=0;i<8;i++){ const x=-.6+(i%4)*.4, z=i>3?.22:-.22; const m=put(sph(.16,'#8fae78'),x,.12,z,g); m.scale.y=.6; put(sph(.03,'#e0c866',0),x+.05,.22,z+.04,g); }
   for(let i=0;i<3;i++) put(sph(.05,'#c9b08a',0),.55+i*.07,.1,.4,g).scale.set(1.5,1,1); },
 banana(g){ bed(g); for(const x of [-.4,.45]){ put(cyl(.07,.1,.75,'#a7b07c',6),x,.42,0,g);
   for(let i=0;i<6;i++){ const l=box(.16,.02,.62,i%2?GREEN:GREEN2); const p=G(); l.position.z=.3; p.add(l); p.position.set(x,.8,0); p.rotation.y=i*1.05; p.rotation.x=.45; g.add(p); }
   const b=put(cyl(.09,.06,.22,'#d9c870',6),x+.12,.55,.1,g); b.rotation.z=.3; } },
 pineapple(g){ bed(g,'#b0785e'); for(const x of [-.5,0,.5]) for(const z of [-.2,.22]){ const p=G(); p.position.set(x,.08,z);
   for(let i=0;i<6;i++){ const l=cone(.04,.3,'#7f9a78',4); l.position.set(Math.cos(i)*.1,.1,Math.sin(i)*.1); l.rotation.z=-Math.cos(i)*.9; l.rotation.x=Math.sin(i)*.9; p.add(l); }
   const f=put(sph(.09,'#d2b060'),0,.2,0,p); f.scale.y=1.3; put(cone(.05,.12,GREEN,5),0,.36,0,p); g.add(p); } },
 mango(g){ bed(g); tree(g,-.35,0,['#d99a5b','#c96f5a']); tree(g,.45,.05,['#d99a5b','#c96f5a'],.85); },
 citrus(g){ bed(g); tree(g,-.35,0,['#e0a050']); tree(g,.45,.05,['#e0a050'],.85); const b=put(cyl(.13,.1,.14,BAMBOO,7),0,.14,.35,g); dots(g,3,['#e0a050'],.05,i=>[-.05+i*.05,.24,.35]); },
 orchid(g){ house(g,true,g=>{ for(let i=0;i<5;i++){ const x=-.5+i*.25; put(cyl(.06,.05,.1,'#b08a62',6),x,.13,0,g); put(sph(.07,i%2?'#f1e6ee':'#b995b8',0),x,.36,0,g); put(sph(.05,i%2?'#b995b8':'#f1e6ee',0),x+.05,.28,.05,g); } }); },
 rose(g){ bed(g); for(let i=0;i<4;i++){ const x=-.55+i*.37, z=i%2?.15:-.15; put(sph(.2,DARKG),x,.24,z,g); dots(g,4,['#c97b84','#e0a7ab','#b5606c'],.05,k=>[x+Math.cos(k*1.6)*.15,.32+(k%2)*.1,z+Math.sin(k*1.6)*.15]); } },
 mum(g){ bed(g); for(let i=0;i<7;i++) for(let j=0;j<3;j++){ const x=-.6+i*.2, z=-.25+j*.25; put(cyl(.015,.015,.22,GREEN,4),x,.19,z,g); put(sph(.055,(i+j)%2?'#e0c866':'#f3efe0',0),x,.32,z,g); }
   put(cyl(.015,.015,.7,'#8f8a80',4),.72,.4,-.4,g); const b=put(sph(.06,'#fff3c4',0),.72,.76,-.4,g); b.material=new THREE.MeshBasicMaterial({color:'#fff3c4'}); },
 poinsettia(g){ house(g,true,g=>{ for(let i=0;i<5;i++){ const x=-.5+i*.25; put(cyl(.06,.05,.1,'#b08a62',6),x,.13,0,g); put(sph(.09,DARKG,0),x,.26,0,g); const r=put(cone(.11,.08,'#b85c55',6),x,.38,0,g); } }); },
};
function scare(s=1){ const g=G(); put(cyl(.02,.02,.7,WOOD,5),0,.35,0,g); const a=put(cyl(.02,.02,.5,WOOD,5),0,.5,0,g); a.rotation.z=Math.PI/2;
  put(box(.26,.22,.08,'#c9a48a'),0,.45,0,g); put(sph(.09,'#f0d9c0'),0,.72,0,g); put(cone(.18,.1,'#d9c48c',8),0,.83,0,g); g.scale.setScalar(s); return g; }
/* ===== 升級建築 ===== */
function nethouse(g){ house(g,false,g=>{ for(let i=0;i<6;i++) put(sph(.09,GREEN2,0),-.5+i*.2,.16,(i%2?.15:-.15),g); }); }
function greenhouse(g){ house(g,true,g=>{ for(let i=0;i<6;i++) put(sph(.1,GREEN,0),-.5+i*.2,.17,(i%2?.15:-.15),g); }); put(box(.3,.4,.03,'#8f9a98'),0,.28,.41,g); }
function farm(g){ put(box(1.6,.06,.95,'#b9c49a'),0,.03,0,g); put(box(.8,.5,.6,CREAM),-.25,.31,-.05,g); put(prism(.9,.35,.7,'#d3a29a'),-.25,.56,-.05,g);
  put(box(.16,.26,.03,'#a9816a'),-.25,.19,.26,g); put(box(.14,.14,.03,'#bcd0d2'),-.5,.36,.26,g); put(box(.14,.14,.03,'#bcd0d2'),0,.36,.26,g);
  tree(g,.5,-.1,['#d99a5b'],.6); for(let i=0;i<7;i++) put(box(.03,.16,.03,'#e9e0c8'),-.75+i*.25,.14,.44,g); put(box(1.56,.03,.03,'#e9e0c8'),0,.18,.44,g);
  put(cyl(.012,.012,.55,'#8f8a80',4),.68,.8,-.05,g); put(box(.2,.12,.01,'#d3a29a'),.58,1.0,-.05,g); }
/* ===== 特殊格模型 ===== */
function txt(s,size,col,bg){ const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d'); x.fillStyle=bg; x.fillRect(0,0,128,128);
  x.fillStyle=col; x.font=`700 ${size}px ${FONT}`; x.textAlign='center'; x.textBaseline='middle'; x.fillText(s,64,70); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t; }
const spinners=[];
const SP={
 go(g){ for(const x of [-.6,.6]) put(cyl(.05,.05,1.2,BAMBOO,6),x,.6,0,g); put(cyl(.05,.05,1.4,BAMBOO,6),0,1.15,0,g).rotation.z=Math.PI/2;
   put(box(1.0,.3,.03,'#a85f4c'),0,.95,0,g); put(cyl(.012,.012,.5,'#8f8a80',4),.6,1.45,0,g); put(box(.22,.14,.01,'#d8b56a'),.72,1.6,0,g); },
 chance(g){ const m=new THREE.Mesh(new THREE.BoxGeometry(.55,.55,.55),new THREE.MeshLambertMaterial({map:txt('?',96,'#fff8e6','#d8b56a')})); m.castShadow=true; put(m,0,.6,0,g); spinners.push({o:m,bob:1}); },
 fate(g){ put(cyl(.26,.22,.55,'#a3573f',8),0,.28,0,g); put(cyl(.27,.27,.05,'#d8b56a',8),0,.45,0,g); for(let i=0;i<5;i++){ const s=put(box(.035,.5,.02,'#e6d7a8'),-.12+i*.06,.7,(i%2)*.06-.03,g); s.rotation.z=(i-2)*.12; } },
 item(g){ const p=G(); put(box(.55,.42,.55,'#c58f8f'),0,.21,0,p); put(box(.57,.43,.1,CREAM),0,.21,0,p); put(box(.1,.43,.57,CREAM),0,.21,0,p);
   put(sph(.09,CREAM,0),-.08,.47,0,p); put(sph(.09,CREAM,0),.08,.47,0,p); p.position.y=.12; g.add(p); spinners.push({o:p,bob:.5,slow:1}); },
 tax(g){ for(const [x,z,r] of [[-.3,0,0],[.02,.1,.3]]){ const s=put(sph(.26,'#c9b99a'),x,.2,z,g); s.scale.set(.8,.75,1.1); s.rotation.y=r; }
   put(cyl(.09,.09,.34,'#7f9aa3',7),.45,.17,-.1,g); put(cyl(.04,.04,.1,'#e9e0c8',6),.45,.39,-.1,g); },
 rest(g){ bed(g,'#9a7d62'); for(let i=0;i<5;i++) put(box(1.5,.06,.08,'#8a6f58'),0,.1,-.36+i*.18,g); put(scare(1),.45,.06,0,g); },
 market(g){ for(const x of [-.6,.6]) for(const z of [-.3,.3]) put(cyl(.025,.025,.8,WOOD,5),x,.4,z,g); put(box(1.25,.3,.5,WOOD),0,.15,0,g);
   for(let i=0;i<5;i++){ const a=put(box(.27,.03,.8,i%2?CREAM:'#c97b6a'),-.54+i*.27,.86,.02,g); a.rotation.x=.18; }
   dots(g,8,['#c96f5a','#e0a050','#8aa873','#d9c870'],.07,i=>[-.45+(i%4)*.3,.35,(i>3?.12:-.1)]); },
 typhoon(g){ const p=G(); for(let i=0;i<4;i++){ const t=mesh(new THREE.TorusGeometry(.5-i*.1,.07,5,14),i%2?'#a9bcc6':'#8fa7b5'); t.rotation.x=Math.PI/2; t.position.y=.2+i*.2; t.scale.z=.8; p.add(t); } g.add(p); spinners.push({o:p,fast:1}); },
 temple(g){ put(box(1.2,.1,.85,'#cfc8ba'),0,.05,0,g); put(box(.9,.5,.6,'#a85443'),0,.35,0,g); put(box(.28,.34,.03,'#4f4640'),0,.27,.3,g);
   const r=put(cone(.85,.35,'#6f6a64',4),0,.78,0,g); r.rotation.y=Math.PI/4; r.scale.z=.75; put(box(.7,.05,.05,'#d8b56a'),0,.97,0,g);
   put(cyl(.09,.07,.12,'#d8b56a',7),0,.16,.52,g); for(let i=0;i<3;i++) put(cyl(.008,.008,.18,'#b5705a',4),-.03+i*.03,.3,.52,g); },
};

/* ===== 小島與棋盤 ===== */
const FONT='"Huninn","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
function rr(x,a,b,w,h,r){ x.beginPath(); x.moveTo(a+r,b); x.arcTo(a+w,b,a+w,b+h,r); x.arcTo(a+w,b+h,a,b+h,r); x.arcTo(a,b+h,a,b,r); x.arcTo(a,b,a+w,b,r); x.closePath(); }
function fit(x,s,size,maxw,wt){ do{ x.font=`${wt} ${size}px ${FONT}`; size-=2; }while(x.measureText(s).width>maxw&&size>16); }
function drawLabel(t,name,sub,col,subCol){ const c=t.cv, x=c.getContext('2d'); x.clearRect(0,0,368,144);
  x.fillStyle=col; x.globalAlpha=.42; rr(x,4,4,360,136,22); x.fill(); x.globalAlpha=1;
  x.fillStyle='#4a3f35'; x.textAlign='center'; x.textBaseline='middle'; fit(x,name,56,340,700); x.fillText(name,184,52);
  x.fillStyle=subCol||'#6a5d50'; fit(x,sub,38,330,700); x.fillText(sub,184,108); t.tex.needsUpdate=true; }
const tiles=[], hits=[];
function buildBoard(){
  sea=new THREE.Mesh(new THREE.PlaneGeometry(220,220,40,40),new THREE.MeshLambertMaterial({color:'#9fbfc1',flatShading:true})); sea.rotation.x=-Math.PI/2; sea.position.y=-.7; sea.receiveShadow=true; scene.add(sea);
  sea0=sea.geometry.attributes.position.array.slice();
  put(slab(23.6,21.2,3.4,.5,'#e3d6b5'),0,-.85,0,world); put(slab(22.2,19.8,2.8,.35,'#b9c49a'),0,-.35,0,world);
  let li=0;
  TILES.forEach((d,i)=>{ const g=G(), p=tpos(i); g.position.copy(p);
    const col=d.t==='land'?GRPC[d.g]:SPC[d.t];
    const rim=put(box(2.08,.2,2.08,col),0,.1,0,g);
    const top=new THREE.Mesh(new THREE.BoxGeometry(1.94,.12,1.94),new THREE.MeshLambertMaterial({color:CREAM,flatShading:true})); top.receiveShadow=true; put(top,0,.24,0,g);
    top.userData.i=i; rim.userData.i=i; hits.push(top,rim);
    const cv=document.createElement('canvas'); cv.width=368; cv.height=144; const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4;
    const lb=new THREE.Mesh(new THREE.PlaneGeometry(1.84,.72),new THREE.MeshBasicMaterial({map:tex,transparent:true})); lb.rotation.x=-Math.PI/2; put(lb,0,TOP+.012,.56,g);
    const slot=G(); slot.position.set(0,TOP,-.4); g.add(slot); const models=[];
    if(d.t==='land'){ const k=CROPK[li++]; [CROP[k],nethouse,greenhouse,farm].forEach((fn,n)=>{ const m=G(); fn(m); m.visible=n===0; slot.add(m); models.push(m); }); }
    else{ const m=G(); SP[d.t](m); slot.add(m); models.push(m); }
    // 旗子（有主人才顯示）
    const flag=G(); put(cyl(.018,.018,1.15,'#8f8a80',5),0,.58,0,flag);
    const cloth=new THREE.Mesh(new THREE.BoxGeometry(.42,.26,.02),new THREE.MeshLambertMaterial({color:'#fff'})); cloth.castShadow=true; put(cloth,.22,1.0,0,flag);
    const crown=put(sph(.1,'#e0c060',0),0,1.24,0,flag); flag.position.set(.82,TOP,-.8); flag.visible=false; g.add(flag);
    // 提示光圈
    const ring=new THREE.Mesh(new THREE.BoxGeometry(2.16,.06,2.16),new THREE.MeshBasicMaterial({color:'#f2d472',transparent:true,opacity:.0})); ring.position.y=.33; ring.visible=false; g.add(ring);
    world.add(g); tiles.push({g,slot,models,top,flag,cloth,crown,ring,d,col,cv,tex,key:''}); drawLabel(tiles[i],d.n,d.t==='land'?'$'+d.p:(d.d||''),col); });
}
/* ===== 島中央的農村風景 ===== */
function scenery(){ const s=G(); world.add(s);
  // 三合院與曬穀場
  const h=G(); h.position.set(-3.9,0,-3.3); s.add(h);
  put(box(3.4,.04,2.4,'#e5dcc3'),0,.02,.3,h); put(box(1.2,.03,.8,'#dcc67a'),.1,.05,.7,h);
  put(box(2.4,.7,.8,'#b06a55'),0,.35,-.6,h); put(prism(2.6,.4,1.0,'#6e6862'),0,.7,-.6,h);
  for(const x of [-1.25,1.25]){ put(box(.75,.6,1.5,'#b87560'),x,.3,.35,h); const r=put(prism(1.7,.34,.95,'#6e6862'),x,.6,.35,h); r.rotation.y=Math.PI/2; }
  put(box(.36,.44,.03,'#5a4a40'),0,.24,-.19,h); for(const x of [-.75,.75]) put(box(.26,.22,.03,'#e9e0c8'),x,.42,-.19,h);
  // 稻田
  const f=G(); f.position.set(3.7,0,-3.4); s.add(f);
  for(const [x,z] of [[-1.15,-.65],[1.15,-.65],[-1.15,.65],[1.15,.65]]){ put(box(2.2,.06,1.2,'#8f7a62'),x,.03,z,f); put(box(2.05,.02,1.05,'#a9c3c2'),x,.07,z,f); }
  const tg=new THREE.ConeGeometry(.05,.28,4), tm=M('#c2b662'), inst=new THREE.InstancedMesh(tg,tm,4*11*5); const mx=new THREE.Matrix4(); let n=0;
  for(const [x,z] of [[-1.15,-.65],[1.15,-.65],[-1.15,.65],[1.15,.65]]) for(let i=0;i<11;i++) for(let j=0;j<5;j++){ mx.setPosition(x-.9+i*.18,.2,z-.4+j*.2); inst.setMatrixAt(n++,mx); }
  inst.castShadow=true; f.add(inst); put(scare(1),0,.02,0,f);
  // 產業道路與鐵牛車
  put(box(12.6,.03,.75,'#d8c9a6'),0,.015,1.35,s);
  // 池塘、鴨子、白鷺鷥
  const pd=G(); pd.position.set(4.3,0,3.4); s.add(pd);
  const rim=put(cyl(1.55,1.6,.06,'#e3d6b5',14),0,.03,0,pd); rim.scale.z=.7; const w=put(cyl(1.35,1.35,.03,'#9dbcbf',14),0,.065,0,pd); w.scale.z=.68;
  for(const [x,z,r] of [[-.4,.1,.5],[.3,-.2,2.2]]){ const d=G(); put(sph(.11,'#f4f0e6'),0,.14,0,d).scale.set(1.3,.9,1); put(sph(.07,'#f4f0e6',0),.13,.24,0,d); put(cone(.03,.08,'#d99a5b',4),.22,.24,0,d).rotation.z=-Math.PI/2; d.position.set(x,0,z); d.rotation.y=r; pd.add(d); ducks.push(d); }
  const e=G(); put(cyl(.01,.01,.3,'#5a5148',4),0,.15,0,e); put(sph(.1,'#f7f4ec'),0,.36,0,e).scale.set(1.5,.9,.8); put(cyl(.02,.025,.22,'#f7f4ec',5),.13,.5,0,e); put(cone(.02,.12,'#d8b56a',4),.2,.6,0,e).rotation.z=-1.9; e.position.set(1.3,0,.85); e.rotation.y=2.4; pd.add(e);
  // 竹林、檳榔、香蕉、花圃、樹
  for(let i=0;i<9;i++){ const x=-5.4+rnd(-.7,.7), z=3.5+rnd(-.6,.6), hh=rnd(1.3,2); const b=put(cyl(.035,.045,hh,'#8fa878',5),x,hh/2,z,s); b.rotation.z=rnd(-.08,.08); put(cone(.22,.5,'#84a070',5),x,hh+.1,z,s); }
  for(const [x,z] of [[-6.1,-1.2],[-1.9,-4.5],[-5.9,-4.6],[6.2,-.6]]){ put(cyl(.05,.07,1.9,'#b3a48a',6),x,.95,z,s);
    for(let i=0;i<7;i++){ const l=box(.1,.02,.6,GREEN); const p=G(); l.position.z=.3; p.add(l); p.position.set(x,1.9,z); p.rotation.y=i*.9; p.rotation.x=.55; s.add(p); } }
  const bn=G(); CROP.banana(bn); bn.children[0].visible=false; bn.scale.setScalar(1.25); bn.position.set(-3.4,0,3.9); s.add(bn);
  for(const [x,z,k] of [[-1.4,3.9,1],[.9,4.2,.9],[2.2,2.6,.8],[6.1,1.9,1],[1.1,-4.6,.9],[-6.2,1.9,.9],[-1.2,2.5,.7]]) tree(s,x,z,null,k*1.25);
  const fl=G(); fl.position.set(-.3,0,3.2); s.add(fl); const fc=['#c97b84','#e0c866','#f3efe0','#b995b8'];
  for(let j=0;j<4;j++){ put(box(1.9,.06,.16,'#8f7a62'),0,.03,-.3+j*.2,fl); for(let i=0;i<10;i++) put(sph(.055,fc[j],0),-.85+i*.19,.12,-.3+j*.2,fl); }
  // 木頭招牌
  const sg=G(); sg.position.set(0,0,-.55); s.add(sg);
  for(const x of [-2.5,2.5]) put(cyl(.09,.11,1.9,'#9a7d62',6),x,.95,0,sg);
  put(box(5.6,1.35,.16,'#c9a57c'),0,1.45,0,sg); put(box(5.8,.12,.22,'#a9865f'),0,2.16,0,sg); put(box(5.8,.12,.22,'#a9865f'),0,.74,0,sg);
  const c=document.createElement('canvas'); c.width=1024; c.height=240; const x=c.getContext('2d'); x.fillStyle='#4a3a2c'; x.textAlign='center'; x.textBaseline='middle'; x.font=`700 150px ${FONT}`; x.fillText('園藝科大富翁',512,128);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8;
  put(new THREE.Mesh(new THREE.PlaneGeometry(5.3,1.24),new THREE.MeshBasicMaterial({map:t,transparent:true})),0,1.45,.09,sg);
  for(const [x,c2] of [[-2.2,'#c96f5a'],[-1.8,'#e0a050'],[1.9,'#c97b84'],[2.3,'#d9c870']]) put(sph(.13,c2),x,2.3,.02,sg); for(const x2 of [-2,2.1]) put(sph(.2,GREEN),x2,2.28,-.05,sg).scale.y=.6;
  sg.rotation.x=-.12;
}
const ducks=[];
function tractor(){ const g=G(); put(box(.5,.3,.42,'#7f95a3'),.35,.33,0,g); put(box(.25,.3,.36,'#8fa5b3'),.42,.6,0,g); put(box(.85,.08,.5,WOOD),-.3,.26,0,g);
  for(const z of [-.25,.25]){ put(box(.85,.2,.03,WOOD),-.3,.38,z,g); const w1=put(cyl(.16,.16,.08,'#4f4a46',10),.35,.16,z,g); w1.rotation.x=Math.PI/2; const w2=put(cyl(.13,.13,.08,'#4f4a46',10),-.45,.13,z,g); w2.rotation.x=Math.PI/2; }
  dots(g,6,['#8aa873','#c96f5a','#e0a050'],.1,i=>[-.55+(i%3)*.22,.4,(i>2?.1:-.1)]);
  put(sph(.09,'#f0d9c0'),.42,.86,0,g); put(cone(.17,.09,'#d9c48c',8),.42,.97,0,g); world.add(g); return g; }
const clouds=[];
function sky(){ for(let i=0;i<5;i++){ const c=G(); for(let k=0;k<3;k++){ const m=put(sph(rnd(.55,.85),'#fbf8f0'),k*.75-.75,rnd(-.1,.15),rnd(-.2,.2),c); m.scale.y=.55; m.castShadow=false; m.receiveShadow=false; }
    c.position.set(rnd(-22,22),rnd(4.5,6),i%2?rnd(-17,-13.5):rnd(13,15)); c.userData.v=rnd(.15,.35); scene.add(c); clouds.push(c); }
  for(const [x,z] of [[-15,6],[14.5,-9]]){ const b=G(); put(box(1.3,.25,.5,'#c9a57c'),0,0,0,b); put(box(.5,.3,.36,CREAM),-.1,.27,0,b); put(cyl(.015,.015,.8,'#8f8a80',4),.3,.5,0,b); b.position.set(x,-.55,z); b.rotation.y=rnd(0,3); scene.add(b); boats.push(b); } }
const boats=[];

/* ===== 棋子 ===== */
const ROLEFX={
 farmer(g){ put(cone(.26,.13,'#d9c48c',10),0,.75,0,g); },
 florist(g){ for(let i=0;i<6;i++) put(sph(.05,i%2?'#d98f9c':'#f1e6c8',0),Math.cos(i*1.05)*.12,.72,Math.sin(i*1.05)*.12,g); put(sph(.07,'#d98f9c',0),.2,.42,.12,g); put(sph(.06,'#e0c866',0),.26,.48,.06,g); },
 fruit(g){ put(cyl(.2,.2,.03,'#c9a96a',10),0,.72,0,g); put(cyl(.13,.13,.08,'#c9a96a',10),0,.76,0,g); put(sph(.08,'#e0a050',0),.2,.4,.12,g); },
 doctor(g){ put(cyl(.13,.13,.07,'#f4f1e8',10),0,.74,0,g); put(box(.1,.03,.03,'#6f9a77'),0,.75,.13,g); put(box(.03,.1,.03,'#6f9a77'),0,.75,.13,g); },
 agent(g){ put(cyl(.135,.135,.06,'#6f9a77',10),0,.73,0,g); put(box(.14,.02,.12,'#6f9a77'),0,.71,.14,g); const m=put(cone(.09,.18,'#d98f5a',8),.22,.45,.1,g); m.rotation.z=1.2; },
 breeder(g){ put(box(.2,.05,.04,'#7f95a3'),0,.66,.11,g); put(cyl(.035,.035,.2,'#dcebea',6),.22,.42,.1,g); put(sph(.04,'#8fae78',0),.22,.53,.1,g); },
};
const OFF=[[-.55,0],[0,0],[.55,0],[-.3,.38],[.3,.38],[-.78,.38]];
const pawns=[]; let turn=-1;
const ppos=(i,k)=>tpos(i).add(new THREE.Vector3(OFF[k%6][0],TOP,OFF[k%6][1]+.05));
function makePawn(k,t){ const g=G(); put(cyl(.15,.22,.1,'#8f7a62',10),0,.05,0,g); put(cone(.2,.5,t.color,10),0,.33,0,g); put(sph(.13,'#f0d9c0'),0,.62,0,g);
  (ROLEFX[t.role]||ROLEFX.farmer)(g);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.3,.035,6,20),new THREE.MeshBasicMaterial({color:t.color})); halo.rotation.x=Math.PI/2; halo.position.y=.03; halo.visible=false; g.add(halo);
  g.userData={k,halo,key:t.color+t.role,at:t.pos}; g.scale.setScalar(1.15); world.add(g); return g; }

/* ===== 動畫 ===== */
const tweens=[]; let dirty=true, hlOn=[], mkt=null, goalPos=null, lastUser=0, quality=1, slow=0;
function tween(dur,fn,delay=0){ return new Promise(res=>tweens.push({t0:performance.now()+delay,dur,fn,res})); }
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
function fitDist(top){ const a=cam.aspect, hf=Math.tan(cam.fov*Math.PI/360); return top?Math.max(10.8/hf,11.4/(hf*a)):Math.max(25,13.2/(hf*a)); }
function resize(){ const w=host.clientWidth||innerWidth, h=host.clientHeight||innerHeight; if(!w||!h) return; renderer.setSize(w,h,false); cam.aspect=w/h; cam.updateProjectionMatrix(); dirty=true; }
function homeView(){ const d=fitDist(); ctl.target.set(0,0,1); cam.position.set(0,d*.72,1+d*.7); ctl.update(); }
function proj(v){ const p=v.clone().project(cam), r=canvas.getBoundingClientRect(); return {x:r.left+(p.x+1)/2*r.width,y:r.top+(1-p.y)/2*r.height}; }
let truck;
function loop(now){ const t=now/1000;
  const dt=Math.min(.05,(now-(loop.last||now))/1000); loop.last=now;
  if(document.hidden) return;
  const p=sea.geometry.attributes.position.array; for(let i=2;i<p.length;i+=3) p[i]=Math.sin(sea0[i-2]*.35+t*.8)*.12+Math.cos(sea0[i-1]*.3+t*.6)*.1; sea.geometry.attributes.position.needsUpdate=true; sea.geometry.computeVertexNormals();
  for(const s of spinners){ s.o.rotation.y+=dt*(s.fast?3:s.slow?.5:1); if(s.bob) s.o.position.y=(s.bob===1?.6:.12)+Math.sin(t*2)*.06; }
  const tx=Math.sin(t*.22)*5.3; truck.position.set(tx,.03+Math.abs(Math.sin(t*9))*.012,1.35); truck.rotation.y=Math.cos(t*.22)>=0?0:Math.PI;
  ducks.forEach((d,i)=>{ d.position.x=Math.sin(t*.3+i*2)*.6; d.position.z=Math.cos(t*.3+i*2)*.35; d.rotation.y=-(t*.3+i*2); });
  for(const c of clouds){ c.position.x+=c.userData.v*dt; if(c.position.x>22) c.position.x=-22; }
  boats.forEach((b,i)=>{ b.position.y=-.55+Math.sin(t*1.2+i)*.05; b.rotation.z=Math.sin(t+i)*.04; });
  for(let i=tweens.length-1;i>=0;i--){ const w=tweens[i]; if(now<w.t0) continue; const k=Math.min(1,(now-w.t0)/w.dur); w.fn(k); dirty=true; if(k>=1){ tweens.splice(i,1); w.res(); } }
  for(const i of hlOn){ const r=tiles[i].ring; r.material.opacity=.22+.18*Math.sin(t*7); }
  if(mkt){ mkt.position.y=1.9+Math.sin(t*2.4)*.1; }
  pawns.forEach((g,k)=>{ if(!g) return; const act=k===turn; g.userData.halo.visible=act; if(act) g.userData.halo.scale.setScalar(1+.15*Math.sin(t*5)); });
  // 放大時鏡頭跟著目前的棋子
  if(goalPos){ cam.position.lerp(goalPos,.09); if(cam.position.distanceTo(goalPos)<.05) goalPos=null; }
  const zoomed=cam.position.distanceTo(ctl.target)<fitDist()*.8, pw=pawns[turn];
  const want=zoomed&&pw&&now-lastUser>1200?new THREE.Vector3(pw.position.x,0,pw.position.z):(zoomed?null:new THREE.Vector3(0,0,1));
  if(want&&ctl.target.distanceTo(want)>.02){ const d=want.clone().sub(ctl.target).multiplyScalar(.06); ctl.target.add(d); cam.position.add(d); }
  ctl.update();
  if(quality){ renderer.shadowMap.needsUpdate=dirty||(loop.n=(loop.n||0)+1)%20===0; } dirty=false;
  renderer.render(scene,cam);
  // 太慢就自動降低畫質
  if(quality&&dt>.045){ if(++slow>90){ quality=0; renderer.shadowMap.enabled=false; sun.castShadow=false; renderer.setPixelRatio(1); resize(); scene.traverse(o=>{ if(o.material) o.material.needsUpdate=true; }); } } else if(slow>0) slow--;
}

/* ===== 對外介面 ===== */
let built=false, dusk=false;
const B3={
  async init(o){ if(built) return; built=true; TILES=o.tiles; NT=TILES.length; canvas=o.canvas; host=o.host||canvas.parentElement; onTile=o.onTile||onTile;
    setup();
    try{ await Promise.race([document.fonts.load('700 40px Huninn','園藝科大富翁'),new Promise(r=>setTimeout(r,2000))]); }catch(e){}
    buildBoard(); scenery(); truck=tractor(); truck.traverse(o=>o.castShadow=false); sky(); resize(); homeView();
    new ResizeObserver(()=>{ resize(); }).observe(host);
    let down=null; const ray=new THREE.Raycaster(), ptr=new THREE.Vector2();
    canvas.addEventListener('pointerdown',e=>{ down=[e.clientX,e.clientY]; lastUser=performance.now(); goalPos=null; });
    canvas.addEventListener('wheel',()=>{ lastUser=performance.now(); goalPos=null; },{passive:true});
    canvas.addEventListener('pointerup',e=>{ if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>8){ down=null; return; } down=null;
      const r=canvas.getBoundingClientRect(); ptr.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1); ray.setFromCamera(ptr,cam);
      const h=ray.intersectObjects(hits,false)[0]; if(h) onTile(h.object.userData.i); });
    renderer.setAnimationLoop(loop); },
  reset(){ pawns.forEach(g=>g&&world.remove(g)); pawns.length=0; turn=-1; B3.clearHL(); tiles.forEach(t=>{ t.key=''; }); dirty=true; },
  // st：{owner[],level[],colors[],crown[],market:{i,e},lvn?}
  paint(st){ tiles.forEach((t,i)=>{ const d=t.d; if(d.t!=='land') return; const o=st.owner[i], lv=o==null?0:st.level[i], key=[o,lv,st.crown[i]?1:0,o==null?'':st.colors[o]].join();
      if(key===t.key) return; t.key=key;
      t.models.forEach((m,n)=>m.visible=n===lv);
      t.flag.visible=o!=null; t.crown.visible=!!st.crown[i];
      if(o!=null){ t.cloth.material.color.set(st.colors[o]); t.top.material.color.set(new THREE.Color(CREAM).lerp(new THREE.Color(st.colors[o]),.45)); drawLabel(t,d.n,`第${'一二三四五六'[o]}組・${LVN[lv]}`,st.colors[o],'#4a3f35'); }
      else{ t.top.material.color.set(CREAM); drawLabel(t,d.n,'$'+d.p,t.col,'#a8503f'); } });
    if(mkt){ scene.remove(mkt); mkt=null; }
    if(st.market){ const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d'); x.fillStyle='#fffaf0'; x.beginPath(); x.arc(64,64,58,0,7); x.fill(); x.lineWidth=8; x.strokeStyle='#c9764a'; x.stroke(); x.font='72px sans-serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(st.market.e,64,70);
      const tx=new THREE.CanvasTexture(c); tx.colorSpace=THREE.SRGBColorSpace; mkt=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,depthTest:false})); mkt.scale.setScalar(.95); const p=tpos(st.market.i); mkt.position.set(p.x+.6,1.9,p.z-.5); mkt.renderOrder=5; scene.add(mkt); }
    dirty=true; },
  // teams：[{color,role,pos,out}]
  setPawns(teams,tn){ turn=tn; teams.forEach((t,k)=>{ let g=pawns[k]; if(g&&g.userData.key!==t.color+t.role){ world.remove(g); g=null; }
      if(!g) g=pawns[k]=makePawn(k,t); g.visible=!t.out; if(!g.userData.busy) g.position.copy(ppos(t.pos,k)); g.userData.at=t.pos; });
    for(let k=teams.length;k<pawns.length;k++){ if(pawns[k]) world.remove(pawns[k]); } pawns.length=teams.length; dirty=true; },
  setTurn(tn){ turn=tn; },
  hop(k,from,to,lift,dur,spin){ const g=pawns[k]; if(!g) return Promise.resolve(); const a=ppos(from,k), b=ppos(to,k), h=lift>100?4:.75; g.userData.busy=true;
    return tween(dur,t=>{ const e=ease(t); g.position.lerpVectors(a,b,e); g.position.y+=Math.sin(t*Math.PI)*h; g.scale.setScalar(1.15*(spin?1+.6*Math.sin(t*Math.PI):1)); if(spin) g.rotation.y=t*Math.PI*4; if(t>=1){ g.userData.busy=false; g.rotation.y=0; } }); },
  screen(i){ const p=tpos(i); p.y=TOP+.3; return proj(p); },
  pawnScreen(k){ const g=pawns[k]; if(!g) return null; const p=g.position.clone(); p.y+=1.1; return proj(p); },
  pulse(i,kind){ const t=tiles[i]; if(!t) return; if(kind==='jump') tween(600,k=>{ t.g.position.y=Math.sin(k*Math.PI)*.6; }); else tween(450,k=>{ const s=1+.3*Math.sin(k*Math.PI); t.slot.scale.setScalar(s); }); },
  hl(i){ const t=tiles[i]; if(!t) return; t.ring.visible=true; if(!hlOn.includes(i)) hlOn.push(i); },
  clearHL(){ hlOn.forEach(i=>{ tiles[i].ring.visible=false; }); hlOn=[]; },
  intro(n){ tiles.forEach((t,i)=>{ t.g.position.y=-4; tween(520,k=>{ const e=1-Math.pow(1-k,3); t.g.position.y=-4+4*e+Math.sin(k*Math.PI)*.35; },i*45); });
    pawns.forEach((g,k)=>{ if(!g) return; const y0=g.position.y; g.position.y=y0+9; tween(700,t=>{ const e=1-Math.pow(1-t,3); g.position.y=y0+9*(1-e)+(t>.8?Math.sin((t-.8)*5*Math.PI)*.25:0); },1300+k*200); }); },
  zoom(z){ lastUser=0; const d=cam.position.clone().sub(ctl.target), len=d.length();
    if(z==='fit'){ const f=fitDist(); goalPos=new THREE.Vector3(0,f*.72,1+f*.7); ctl.target.set(0,0,1); return; }
    const nl=Math.max(ctl.minDistance,Math.min(ctl.maxDistance,len*(z==='in'?.72:1.39))); goalPos=ctl.target.clone().add(d.multiplyScalar(nl/len)); },
  top(){ const f=fitDist(true); ctl.target.set(0,0,1); goalPos=new THREE.Vector3(0,f,1+f*.03); },
  dusk(){ dusk=!dusk; sun.color.set(dusk?'#ffc79a':'#fff0d8'); sun.intensity=dusk?1.5:1.7; sun.position.set(dusk?-15:-9,dusk?8:16,dusk?5:9); hemi.color.set(dusk?'#f3d9c8':'#fff7ea'); hemi.groundColor.set(dusk?'#9a93a3':'#b9b59c'); hemi.intensity=dusk?1:1.25;
    scene.fog.color.set(dusk?'#d6c2b8':'#dde1d4'); sea.material.color.set(dusk?'#a9b3bd':'#9fbfc1'); dirty=true; return dusk; },
  resize,
};
window.B3=B3; window._b3r&&window._b3r(B3);
