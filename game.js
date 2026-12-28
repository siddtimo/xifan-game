'use strict';
/* XIFAN — original open-world browser game. No GTA assets/code. */
if(typeof THREE==='undefined'){
 document.addEventListener('DOMContentLoaded',()=>{
  const d=document.querySelector('.desc');
  if(d)d.innerHTML='⚠️ Could not load the 3D engine. Check your connection and reload the page.';
  const b=document.getElementById('playBtn');if(b){b.textContent='↻ Reload';b.onclick=()=>location.reload();}
 });
 throw new Error('Three.js failed to load');
}
const IS_TOUCH=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||navigator.maxTouchPoints>0||'ontouchstart' in window;
const IS_SMALL=Math.min(innerWidth,innerHeight)<820;
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rand=(a,b)=>a+Math.random()*(b-a);
const randi=(a,b)=>Math.floor(rand(a,b+1));
const pick=a=>a[Math.floor(Math.random()*a.length)];
const dist2=(a,b)=>{const dx=a.x-b.x,dz=a.z-b.z;return dx*dx+dz*dz;};

const S={playing:false,paused:false,quality:IS_TOUCH?'low':'medium',fov:68,sens:1,traffic:IS_TOUCH?.35:.6,peds:IS_TOUCH?.35:.6,
 gyro:false,sound:true,shadows:!IS_TOUCH,rain:false,cycle:true,minimap:true,
 money:500,hp:100,arm:60,wanted:0,wantedTimer:0,time:1110,mode:'foot',cam:0,mission:null};
const WORLD=520, BLOCK=64, ROAD=18;
let scene,camera,renderer,sun,hemi,moonLight,skyMat,rainPts,clock;
let buildings=[],colliders=[],traffic=[],peds=[],pickups=[],police=[],props=[];
let player,playerCar,headlight,beacon;
const keys={};let gyroSteer=0,gyroNeutral=null,lookYaw=0,lookPitch=0,dragging=false,lastPX=0,lastPY=0;
let joyX=0,joyY=0;const viewW=()=>Math.round((window.visualViewport&&visualViewport.width)||innerWidth);
const viewH=()=>Math.round((window.visualViewport&&visualViewport.height)||innerHeight);
let audioCtx=null,engineOsc=null,engineGain=null;

/* ---------- audio (synth) ---------- */
function initAudio(){ if(audioCtx||!S.sound)return;
 try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  engineOsc=audioCtx.createOscillator();engineOsc.type='sawtooth';engineOsc.frequency.value=55;
  const f=audioCtx.createBiquadFilter();f.type='lowpass';f.frequency.value=420;
  engineGain=audioCtx.createGain();engineGain.gain.value=0;
  engineOsc.connect(f);f.connect(engineGain);engineGain.connect(audioCtx.destination);engineOsc.start();
 }catch(e){}
}
function beep(freq,dur,type,vol){ if(!audioCtx||!S.sound)return;
 const o=audioCtx.createOscillator(),g=audioCtx.createGain();
 o.type=type||'sine';o.frequency.value=freq;g.gain.setValueAtTime(vol||.12,audioCtx.currentTime);
 g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);
 o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);
}
const sndCash=()=>{beep(880,.12,'sine',.14);setTimeout(()=>beep(1320,.18,'sine',.14),90);};
const sndHorn=()=>{beep(370,.35,'square',.08);beep(466,.35,'square',.08);};
const sndCrash=()=>beep(70,.3,'sawtooth',.22);
const sndMission=()=>{[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.22,'triangle',.15),i*110));};
const sndSiren=()=>{beep(720,.18,'triangle',.05);setTimeout(()=>beep(960,.18,'triangle',.05),180);};

/* ---------- textures ---------- */
function buildingTexture(base,lit){
 const c=document.createElement('canvas');c.width=128;c.height=256;const x=c.getContext('2d');
 x.fillStyle=base;x.fillRect(0,0,128,256);
 for(let r=0;r<16;r++)for(let col=0;col<6;col++){
   const on=Math.random()<lit;
   x.fillStyle=on?pick(['#ffd98a','#fff3c4','#aee9ff','#ffb3d9']):'rgba(10,16,34,.92)';
   x.fillRect(8+col*20,10+r*15,13,9);
 }
 const t=new THREE.CanvasTexture(c);return t;
}
function roadTexture(){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
 x.fillStyle='#23262e';x.fillRect(0,0,256,256);
 for(let i=0;i<2600;i++){x.fillStyle=`rgba(255,255,255,${Math.random()*.06})`;x.fillRect(rand(0,256),rand(0,256),2,2);}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(60,60);return t;
}

/* ---------- world building ---------- */
function makeCar(color,isPolice){
 const g=new THREE.Group();
 const bodyMat=new THREE.MeshStandardMaterial({color:isPolice?0xf2f2f2:color,metalness:.65,roughness:.32});
 const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.62,4.5),bodyMat);body.position.y=.62;body.castShadow=true;g.add(body);
 const nose=new THREE.Mesh(new THREE.BoxGeometry(1.95,.42,1.1),bodyMat);nose.position.set(0,.52,2.45);g.add(nose);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.8,.58,2.15),
   new THREE.MeshStandardMaterial({color:0x0d1626,metalness:.9,roughness:.12}));
 cabin.position.set(0,1.18,-.15);cabin.castShadow=true;g.add(cabin);
 if(isPolice){const stripe=new THREE.Mesh(new THREE.BoxGeometry(2.08,.3,4.52),
   new THREE.MeshStandardMaterial({color:0x123a9e}));stripe.position.y=.66;g.add(stripe);
  const bar=new THREE.Mesh(new THREE.BoxGeometry(1.3,.18,.4),
   new THREE.MeshBasicMaterial({color:0xff2244}));bar.position.set(0,1.58,-.15);bar.name='lightbar';g.add(bar);}
 const wheelG=new THREE.CylinderGeometry(.38,.38,.3,18);
 const wheelM=new THREE.MeshStandardMaterial({color:0x111111,roughness:.9});
 const hubM=new THREE.MeshStandardMaterial({color:0xcccccc,metalness:.9,roughness:.25});
 g.userData.wheels=[];
 [[-.95,1.55],[.95,1.55],[-.95,-1.55],[.95,-1.55]].forEach(p=>{
   const w=new THREE.Group();
   const tyre=new THREE.Mesh(wheelG,wheelM);tyre.rotation.z=Math.PI/2;w.add(tyre);
   const hub=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.32,12),hubM);hub.rotation.z=Math.PI/2;w.add(hub);
   w.position.set(p[0],.38,p[1]);g.add(w);g.userData.wheels.push(w);});
 const hl=new THREE.MeshBasicMaterial({color:0xfff6c9});
 [-.65,.65].forEach(x=>{const h=new THREE.Mesh(new THREE.BoxGeometry(.42,.16,.06),hl);h.position.set(x,.68,3.01);g.add(h);
   const t=new THREE.Mesh(new THREE.BoxGeometry(.42,.14,.06),new THREE.MeshBasicMaterial({color:0xff2233}));
   t.position.set(x,.72,-2.26);g.add(t);});
 const glow=new THREE.Mesh(new THREE.PlaneGeometry(2.6,5.2),
   new THREE.MeshBasicMaterial({color:isPolice?0x3355ff:color,transparent:true,opacity:.16,side:THREE.DoubleSide}));
 glow.rotation.x=-Math.PI/2;glow.position.y=.04;g.add(glow);
 return g;
}
function makePerson(shirt,pants){
 const g=new THREE.Group();
 const skin=new THREE.MeshStandardMaterial({color:pick([0xf1c27d,0xe0ac69,0x8d5524,0xffdbac])});
 const head=new THREE.Mesh(new THREE.SphereGeometry(.24,14,12),skin);head.position.y=1.62;head.castShadow=true;g.add(head);
 const hair=new THREE.Mesh(new THREE.SphereGeometry(.25,14,8,0,Math.PI*2,0,Math.PI/2.2),
   new THREE.MeshStandardMaterial({color:pick([0x181818,0x3b2314,0x6b4423,0x222244])}));hair.position.y=1.66;g.add(hair);
 const torso=new THREE.Mesh(new THREE.BoxGeometry(.56,.72,.32),
   new THREE.MeshStandardMaterial({color:shirt,roughness:.8}));torso.position.y=1.08;torso.castShadow=true;g.add(torso);
 g.userData.legs=[];g.userData.arms=[];
 [-.15,.15].forEach(x=>{const leg=new THREE.Mesh(new THREE.BoxGeometry(.2,.78,.24),
   new THREE.MeshStandardMaterial({color:pants}));leg.geometry.translate(0,-.39,0);
   leg.position.set(x,.74,0);g.add(leg);g.userData.legs.push(leg);});
 [-.38,.38].forEach(x=>{const arm=new THREE.Mesh(new THREE.BoxGeometry(.16,.66,.2),
   new THREE.MeshStandardMaterial({color:shirt}));arm.geometry.translate(0,-.3,0);
   arm.position.set(x,1.38,0);g.add(arm);g.userData.arms.push(arm);});
 return g;
}
function buildCity(){
 scene=new THREE.Scene();
 scene.fog=new THREE.Fog(0x1a2340,120,620);
 camera=new THREE.PerspectiveCamera(S.fov,viewW()/viewH(),.1,1600);
 renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:!IS_TOUCH,powerPreference:'high-performance'});
 renderer.setSize(viewW(),viewH());applyQuality();
 renderer.shadowMap.enabled=S.shadows;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 hemi=new THREE.HemisphereLight(0xbfd9ff,0x2a2135,.75);scene.add(hemi);
 sun=new THREE.DirectionalLight(0xffe3b3,1.15);sun.castShadow=true;
 sun.shadow.mapSize.set(IS_TOUCH?1024:2048,IS_TOUCH?1024:2048);
 sun.shadow.camera.left=-160;sun.shadow.camera.right=160;sun.shadow.camera.top=160;sun.shadow.camera.bottom=-160;
 sun.shadow.camera.far=700;scene.add(sun);scene.add(sun.target);
 moonLight=new THREE.DirectionalLight(0x8fb4ff,.0);scene.add(moonLight);
 // sky dome
 skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,
  uniforms:{top:{value:new THREE.Color(0x2a4d8f)},bot:{value:new THREE.Color(0xff9a5c)}},
  vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 top;uniform vec3 bot;varying vec3 vP;void main(){float h=clamp(normalize(vP).y*1.6+.25,0.,1.);gl_FragColor=vec4(mix(bot,top,h),1.);}'});
 scene.add(new THREE.Mesh(new THREE.SphereGeometry(1100,24,14),skyMat));
 // stars
 const starGeo=new THREE.BufferGeometry();const sp=[];
 for(let i=0;i<900;i++){const a=rand(0,Math.PI*2),e=rand(.08,1.4),r=1000;
   sp.push(Math.cos(a)*Math.cos(e)*r,Math.sin(e)*r,Math.sin(a)*Math.cos(e)*r);}
 starGeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
 window._stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xffffff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0}));
 scene.add(window._stars);
 // ground / roads
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(WORLD*2.4,WORLD*2.4),
   new THREE.MeshStandardMaterial({map:roadTexture(),roughness:.95}));
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
 const sidewalkMat=new THREE.MeshStandardMaterial({color:0x3d4356,roughness:.9});
 const lineMat=new THREE.MeshBasicMaterial({color:0xf7d154});
 const half=WORLD/2;
 for(let i=-4;i<=4;i++){
   const p=i*BLOCK;
   // centre dashes
   for(let d=-half;d<half;d+=8){
     const dash=new THREE.Mesh(new THREE.PlaneGeometry(.35,3.4),lineMat);
     dash.rotation.x=-Math.PI/2;dash.position.set(p,.02,d);scene.add(dash);
     const dash2=dash.clone();dash2.rotation.z=Math.PI/2;dash2.position.set(d,.02,p);scene.add(dash2);
   }
 }
 // blocks + buildings
 const palettes=['#2b3350','#3a2e4f','#243447','#40342a','#2e4038','#4a2c3a','#26324a'];
 const textures=palettes.map(c=>buildingTexture(c,.55));
 const roofMat=new THREE.MeshStandardMaterial({color:0x171c2b,roughness:1});
 for(let bx=-4;bx<4;bx++)for(let bz=-4;bz<4;bz++){
   const cx=bx*BLOCK+BLOCK/2,cz=bz*BLOCK+BLOCK/2;
   const pad=new THREE.Mesh(new THREE.BoxGeometry(BLOCK-ROAD,.24,BLOCK-ROAD),sidewalkMat);
   pad.position.set(cx,.12,cz);pad.receiveShadow=true;scene.add(pad);
   if(Math.random()<.12){ // park block
     for(let t=0;t<9;t++)addTree(cx+rand(-18,18),cz+rand(-18,18));
     const pond=new THREE.Mesh(new THREE.CircleGeometry(7,24),
       new THREE.MeshStandardMaterial({color:0x1b6f8f,metalness:.7,roughness:.15}));
     pond.rotation.x=-Math.PI/2;pond.position.set(cx,.27,cz);scene.add(pond);
     continue;
   }
   const n=randi(2,4);
   for(let k=0;k<n;k++){
     const w=rand(11,19),d=rand(11,19),h=rand(16,74)*(1-Math.max(Math.abs(bx),Math.abs(bz))*.1);
     const x=cx+rand(-13,13),z=cz+rand(-13,13);
     const tex=pick(textures);
     const side=new THREE.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:.34,roughness:.85});
     const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),[side,side,roofMat,roofMat,side,side]);
     b.position.set(x,h/2+.2,z);b.castShadow=true;b.receiveShadow=true;scene.add(b);
     buildings.push(b);colliders.push({x,z,hw:w/2,hd:d/2});
     if(Math.random()<.4){const sign=new THREE.Mesh(new THREE.BoxGeometry(rand(3,7),1.1,.25),
       new THREE.MeshBasicMaterial({color:pick([0xff2e88,0x00e5ff,0xffb300,0x7c4dff,0x00e676])}));
       sign.position.set(x,rand(4,9),z+d/2+.2);scene.add(sign);props.push(sign);}
   }
 }
 // street lights + trees along roads
 const poleMat=new THREE.MeshStandardMaterial({color:0x39415c,metalness:.7,roughness:.4});
 for(let i=-4;i<=4;i++)for(let d=-half+16;d<half;d+=32){
   [[i*BLOCK+ROAD/2+1,d],[d,i*BLOCK+ROAD/2+1]].forEach(p=>{
     const pole=new THREE.Mesh(new THREE.CylinderGeometry(.09,.12,6.4,8),poleMat);
     pole.position.set(p[0],3.2,p[1]);scene.add(pole);
     const bulb=new THREE.Mesh(new THREE.SphereGeometry(.3,10,8),
       new THREE.MeshBasicMaterial({color:0xffd98a}));bulb.position.set(p[0],6.5,p[1]);scene.add(bulb);props.push(bulb);
   });
   if(Math.random()<.6)addTree(i*BLOCK-ROAD/2-2.2,d+rand(-6,6));
 }
 // distant mountains + water edge
 for(let i=0;i<26;i++){const a=i/26*Math.PI*2;
   const m=new THREE.Mesh(new THREE.ConeGeometry(rand(90,170),rand(70,150),6),
     new THREE.MeshStandardMaterial({color:0x27324f,flatShading:true}));
   m.position.set(Math.cos(a)*780,30,Math.sin(a)*780);scene.add(m);}
 // rain
 const rainGeo=new THREE.BufferGeometry();const rp=[];
 for(let i=0;i<2600;i++)rp.push(rand(-90,90),rand(0,70),rand(-90,90));
 rainGeo.setAttribute('position',new THREE.Float32BufferAttribute(rp,3));
 rainPts=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xaed6ff,size:.32,transparent:true,opacity:.75}));
 rainPts.visible=false;scene.add(rainPts);
 // mission beacon
 beacon=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.2,60,20,1,true),
   new THREE.MeshBasicMaterial({color:0xffb300,transparent:true,opacity:.32,side:THREE.DoubleSide,depthWrite:false}));
 beacon.position.y=30;beacon.visible=false;scene.add(beacon);
 spawnActors();spawnPickups();
}
function addTree(x,z){
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.22,.32,2.6,8),
   new THREE.MeshStandardMaterial({color:0x5a3d22}));trunk.position.set(x,1.3,z);trunk.castShadow=true;scene.add(trunk);
 const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(rand(1.7,2.6),1),
   new THREE.MeshStandardMaterial({color:pick([0x1e7a46,0x2e9e57,0x177245]),flatShading:true}));
 leaf.position.set(x,4.1,z);leaf.castShadow=true;scene.add(leaf);
 colliders.push({x,z,hw:.5,hd:.5});
}
function roadCoord(){return randi(-4,4)*BLOCK;}
function spawnActors(){
 player=makePerson(0xff2e88,0x1a2340);player.position.set(4,0,10);scene.add(player);
 player.userData={heading:0,speed:0,walkPhase:0};
 playerCar=makeCar(0xffb300,false);playerCar.position.set(4.5,0,2);scene.add(playerCar);
 playerCar.userData={heading:0,speed:0,steer:0,parked:true};
 headlight=new THREE.SpotLight(0xfff2c0,0,90,.62,.45,1.2);
 scene.add(headlight);scene.add(headlight.target);
 const carColors=[0xe53935,0x1e88e5,0x43a047,0xfb8c00,0x8e24aa,0x00acc1,0xf5f5f5,0x263238,0xd81b60];
 for(let i=0;i<26;i++){
   const c=makeCar(pick(carColors),false);
   const vertical=Math.random()<.5,dir=Math.random()<.5?1:-1;
   const lane=roadCoord()+(vertical?dir*4.4:0);
   c.position.set(vertical?lane:rand(-240,240),0,vertical?rand(-240,240):roadCoord()-dir*4.4);
   c.userData={vertical,dir,speed:rand(9,17),heading:vertical?(dir>0?0:Math.PI):(dir>0?Math.PI/2:-Math.PI/2),lane};
   c.rotation.y=c.userData.heading;scene.add(c);traffic.push(c);
 }
 for(let i=0;i<34;i++){
   const p=makePerson(pick([0x42a5f5,0xef5350,0x66bb6a,0xffca28,0xab47bc,0x26c6da,0xff7043]),pick([0x263238,0x37474f,0x4e342e,0x1a237e]));
   p.position.set(roadCoord()+pick([-11,11]),0,rand(-240,240));
   p.userData={heading:pick([0,Math.PI]),speed:rand(1.1,2.1),phase:rand(0,6),vertical:true};
   scene.add(p);peds.push(p);
 }
 for(let i=0;i<4;i++){
   const c=makeCar(0xffffff,true);c.visible=false;scene.add(c);
   c.userData={heading:0,speed:0};police.push(c);
 }
 applyDensity();
}
function spawnPickups(){
 for(let i=0;i<26;i++){
   const g=new THREE.Group();
   const bill=new THREE.Mesh(new THREE.BoxGeometry(1.1,.55,.12),
     new THREE.MeshBasicMaterial({color:0x2ee66b}));g.add(bill);
   const ring=new THREE.Mesh(new THREE.TorusGeometry(.95,.07,8,24),
     new THREE.MeshBasicMaterial({color:0xffd54f}));ring.rotation.x=Math.PI/2;ring.position.y=-.55;g.add(ring);
   g.position.set(roadCoord()+rand(-5,5),1.1,rand(-240,240));
   g.userData={value:pick([50,50,100,150,250]),phase:rand(0,6)};
   scene.add(g);pickups.push(g);
 }
 // health + armour
 [['hp',0xff2e55],['arm',0x00b0ff]].forEach(([kind,col])=>{
   for(let i=0;i<4;i++){
     const m=new THREE.Mesh(new THREE.OctahedronGeometry(.8),new THREE.MeshBasicMaterial({color:col}));
     m.position.set(roadCoord()+rand(-6,6),1.2,rand(-230,230));
     m.userData={kind,phase:rand(0,6)};scene.add(m);pickups.push(m);
   }});
}
function applyDensity(){
 traffic.forEach((c,i)=>c.visible=i<Math.round(traffic.length*S.traffic));
 peds.forEach((p,i)=>p.visible=i<Math.round(peds.length*S.peds));
}
function applyQuality(){
 const dpr=devicePixelRatio||1;
 const pr={low:Math.min(dpr,1.25),medium:Math.min(dpr,1.5),high:Math.min(dpr,2),ultra:Math.min(dpr,2.5)}[S.quality];
 if(renderer)renderer.setPixelRatio(pr);
 if(sun)sun.castShadow=S.shadows&&S.quality!=='low';
 if(renderer)renderer.shadowMap.enabled=S.shadows&&S.quality!=='low';
}

/* ---------- gameplay ---------- */
function toast(msg,color){const t=$('toast');t.textContent=msg;t.style.color=color||'#7CFC9A';
 t.style.opacity=1;clearTimeout(t._h);t._h=setTimeout(()=>t.style.opacity=0,2200);}
function prompt(msg){const p=$('prompt');p.textContent=msg||'';p.style.opacity=msg?1:0;}
function addMoney(n){S.money+=n;$('money').textContent='$'+S.money.toLocaleString();}
function addWanted(n){S.wanted=clamp(S.wanted+n,0,5);S.wantedTimer=0;renderStars();}
function renderStars(){$('stars').textContent='★'.repeat(S.wanted)+'☆'.repeat(5-S.wanted);}
function hurt(n){ if(S.arm>0){const a=Math.min(S.arm,n*.7);S.arm-=a;n-=a;} S.hp-=n;
 $('damage').style.opacity=.9;setTimeout(()=>$('damage').style.opacity=0,180);
 if(S.hp<=0)wasted('You got knocked out in Neon City.'); updateBars();}
function updateBars(){$('hpFill').style.width=clamp(S.hp,0,100)+'%';
 $('armFill').style.width=clamp(S.arm,0,100)+'%';}
function wasted(why){S.playing=false;$('wastedText').textContent=why+' Hospital bill: $200.';
 $('wasted').classList.remove('hidden');if(engineGain)engineGain.gain.value=0;}
function respawn(){S.hp=100;S.arm=60;S.wanted=0;renderStars();addMoney(-Math.min(200,S.money));
 player.position.set(4,0,10);playerCar.position.set(4.5,0,2);playerCar.userData.speed=0;
 S.mode='foot';player.visible=true;$('wasted').classList.add('hidden');$('pause').classList.add('hidden');
 S.paused=false;S.playing=true;updateBars();toast('Back on the streets');}

const MISSIONS=[
 {t:'🚕 Taxi Run',d:'Pick up the passenger at the marker, then drop them off fast.'},
 {t:'📦 Hot Package',d:'Grab the package and deliver it across Neon City.'},
 {t:'🏁 Street Sprint',d:'Hit the checkpoint before time runs out. Boost with Shift!'},
 {t:'💸 Cash Drop',d:'Reach the drop point and collect the payout.'}];
function newMission(){
 const m=pick(MISSIONS);
 S.mission={...m,stage:0,x:roadCoord()+rand(-4,4),z:rand(-230,230),
   reward:randi(3,9)*100,time:150};
 beacon.position.set(S.mission.x,30,S.mission.z);beacon.visible=true;
 $('missionTitle').textContent=m.t;$('missionText').textContent=m.d;
 toast('New job: '+m.t,'#ffb300');beep(660,.15,'triangle',.12);
}
function missionStep(dt){
 if(!S.mission)return;
 const m=S.mission;m.time-=dt;
 const pos=S.mode==='car'?playerCar.position:player.position;
 const d=Math.hypot(pos.x-m.x,pos.z-m.z);
 $('missionDist').textContent=`📍 ${Math.round(d)}m · ⏱ ${Math.max(0,Math.ceil(m.time))}s · 💰 $${m.reward}`;
 beacon.rotation.y+=dt*1.5;
 if(m.time<=0){toast('Job failed — too slow','#ff5252');S.mission=null;beacon.visible=false;
   $('missionTitle').textContent='Free Roam';$('missionText').textContent=IS_TOUCH?'Tap 🎯 JOB for a new job.':'Press M for a new job.';$('missionDist').textContent='';return;}
 if(d<6){
   if(m.stage===0&&(m.t.includes('Taxi')||m.t.includes('Package'))){
     m.stage=1;m.x=roadCoord()+rand(-4,4);m.z=rand(-230,230);m.time+=90;
     beacon.position.set(m.x,30,m.z);
     $('missionText').textContent='Got it! Now deliver to the new marker.';
     toast('Picked up! Deliver it','#00e5ff');sndCash();
   }else{
     addMoney(m.reward);toast(`Job done! +$${m.reward}`);sndMission();
     S.mission=null;beacon.visible=false;
     $('missionTitle').textContent='Free Roam';$('missionText').textContent=IS_TOUCH?'Tap 🎯 JOB for another job.':'Press M for another job.';$('missionDist').textContent='';
   }
 }
}
function collide(pos,radius){
 for(const c of colliders){
   const dx=pos.x-c.x,dz=pos.z-c.z;
   if(Math.abs(dx)<c.hw+radius&&Math.abs(dz)<c.hd+radius){
     const px=c.hw+radius-Math.abs(dx),pz=c.hd+radius-Math.abs(dz);
     if(px<pz)pos.x=c.x+Math.sign(dx||1)*(c.hw+radius);
     else pos.z=c.z+Math.sign(dz||1)*(c.hd+radius);
     return true;
   }
 }
 pos.x=clamp(pos.x,-WORLD/2-30,WORLD/2+30);pos.z=clamp(pos.z,-WORLD/2-30,WORLD/2+30);
 return false;
}
function inputVec(){
 let x=joyX,y=joyY;
 if(keys.KeyW||keys.ArrowUp)y+=1; if(keys.KeyS||keys.ArrowDown)y-=1;
 if(keys.KeyA||keys.ArrowLeft)x-=1; if(keys.KeyD||keys.ArrowRight)x+=1;
 const m=Math.hypot(x,y);if(m>1){x/=m;y/=m;}
 if(Math.abs(x)<.12)x=0;if(Math.abs(y)<.12)y=0;
 return{x,y};
}
let crashCooldown=0;
function updatePlayer(dt){
 const inp=inputVec();
 if(S.mode==='foot'){
   const sprint=keys.ShiftLeft||keys.ShiftRight;
   const speed=(sprint?9.5:5.2)*clamp(Math.hypot(inp.x,inp.y),.35,1);
   if(inp.x||inp.y){
     const camYaw=Math.atan2(camera.position.x-player.position.x,camera.position.z-player.position.z);
     const target=camYaw+Math.atan2(inp.x,inp.y)+Math.PI;
     let diff=((target-player.userData.heading+Math.PI*3)%(Math.PI*2))-Math.PI;
     player.userData.heading+=diff*Math.min(1,dt*12);
     player.position.x+=Math.sin(player.userData.heading)*speed*dt;
     player.position.z+=Math.cos(player.userData.heading)*speed*dt;
     player.userData.walkPhase+=dt*(sprint?13:9);
   }
   const ph=player.userData.walkPhase,moving=(inp.x||inp.y)?1:0;
   player.userData.legs[0].rotation.x=Math.sin(ph)*.75*moving;
   player.userData.legs[1].rotation.x=-Math.sin(ph)*.75*moving;
   player.userData.arms[0].rotation.x=-Math.sin(ph)*.6*moving;
   player.userData.arms[1].rotation.x=Math.sin(ph)*.6*moving;
   player.rotation.y=player.userData.heading;
   collide(player.position,.55);
   const nearCar=dist2(player.position,playerCar.position)<16;
   prompt(nearCar?(IS_TOUCH?'Tap 🚗 CAR to drive':'Press F to drive'):'');
   $('speed').innerHTML='0 <small>km/h</small>';$('modeLabel').textContent='ON FOOT';
   if(engineGain)engineGain.gain.value*=0.9;
 }else{
   const u=playerCar.userData;
   const boost=(keys.ShiftLeft||keys.ShiftRight)&&inp.y>0;
   const maxF=boost?52:38,maxR=-13;
   if(inp.y>0)u.speed+= (boost?26:17)*dt;
   else if(inp.y<0)u.speed-= (u.speed>1?34:13)*dt;
   else u.speed-=u.speed*dt*.55;
   if(keys.Space)u.speed-=u.speed*dt*3.2;
   u.speed=clamp(u.speed,maxR,maxF);
   let steer=inp.x*S.sens;
   if(S.gyro)steer+=gyroSteer*S.sens;
   steer=clamp(steer,-1.4,1.4);
   u.steer+=(steer-u.steer)*Math.min(1,dt*9);
   if(Math.abs(u.speed)>.4){
     u.heading-=u.steer*dt*clamp(Math.abs(u.speed)/14,.25,1.15)*Math.sign(u.speed)*1.55;
   }
   const oldX=playerCar.position.x,oldZ=playerCar.position.z;
   playerCar.position.x+=Math.sin(u.heading)*u.speed*dt;
   playerCar.position.z+=Math.cos(u.heading)*u.speed*dt;
   playerCar.rotation.y=u.heading;
   playerCar.rotation.z=-u.steer*clamp(Math.abs(u.speed)/60,0,.5)*.35;
   playerCar.rotation.x=clamp((inp.y>0?-.02:inp.y<0?.025:0),-.03,.03);
   u.wheels.forEach((w,i)=>{w.rotation.x+=u.speed*dt/.38;if(i<2)w.rotation.y=-u.steer*.45;});
   if(collide(playerCar.position,1.7)){
     if(Math.abs(u.speed)>11&&crashCooldown<=0){hurt(Math.abs(u.speed)*.35);sndCrash();
       toast('💥 Crash!','#ff5252');crashCooldown=1.2;}
     u.speed*=-.28;
   }
   player.position.copy(playerCar.position);
   prompt(IS_TOUCH?'🚗 exit · 🎥 camera · 🎯 job':'F = exit car · C = camera · H = horn');
   $('speed').innerHTML=Math.round(Math.abs(u.speed)*3.6)+' <small>km/h</small>';
   $('modeLabel').textContent=boost?'🚀 BOOST':'DRIVING';
   if(engineOsc&&S.sound){engineOsc.frequency.value=52+Math.abs(u.speed)*3.4+(boost?26:0);
     engineGain.gain.value=.028+Math.abs(u.speed)*.0011;}
 }
 crashCooldown-=dt;
}
function toggleCar(){
 if(S.mode==='foot'){
   if(dist2(player.position,playerCar.position)<25){
     S.mode='car';player.visible=false;prompt('');beep(440,.12,'triangle',.12);
     toast('🚗 Let\'s ride','#00e5ff');
   }
 }else{
   S.mode='foot';player.visible=true;
   player.position.set(playerCar.position.x+Math.cos(playerCar.userData.heading)*2.4,0,
     playerCar.position.z-Math.sin(playerCar.userData.heading)*2.4);
   playerCar.userData.speed*=.4;
 }
}
function updateTraffic(dt){
 const pos=S.mode==='car'?playerCar.position:player.position;
 for(const c of traffic){ if(!c.visible)continue;const u=c.userData;
   // brake if player ahead
   const ahead=dist2(c.position,pos)<110;
   const target=ahead?2:u.speed;
   u.cur=(u.cur===undefined?u.speed:u.cur)+clamp(target-(u.cur||u.speed),-dt*14,dt*6);
   if(u.vertical)c.position.z+=u.dir*u.cur*dt;else c.position.x+=u.dir*u.cur*dt;
   if(Math.abs(c.position.x)>WORLD/2+40)c.position.x*=-.96;
   if(Math.abs(c.position.z)>WORLD/2+40)c.position.z*=-.96;
   u.wheels.forEach(w=>w.rotation.x+=u.cur*dt/.38);
   if(S.mode==='car'&&crashCooldown<=0&&dist2(c.position,playerCar.position)<13){
     const sp=Math.abs(playerCar.userData.speed);
     if(sp>4){addWanted(1);hurt(sp*.25);sndCrash();toast('🚨 Hit & run! Wanted +1','#ffd54f');
       playerCar.userData.speed*=.35;crashCooldown=1.4;
       c.position.x+=rand(-3,3);c.position.z+=rand(-3,3);}
   }
   if(S.mode==='foot'&&dist2(c.position,player.position)<4.5&&u.cur>6){
     hurt(22);sndCrash();toast('🚑 You got hit!','#ff5252');
     player.position.x+=rand(-4,4);crashCooldown=1.5;
   }
 }
}
function updatePeds(dt){
 for(const p of peds){ if(!p.visible)continue;const u=p.userData;
   p.position.z+=Math.cos(u.heading)*u.speed*dt;
   if(Math.abs(p.position.z)>WORLD/2){u.heading+=Math.PI;}
   p.rotation.y=u.heading;u.phase+=dt*8;
   p.userData.legs[0].rotation.x=Math.sin(u.phase)*.6;
   p.userData.legs[1].rotation.x=-Math.sin(u.phase)*.6;
   p.userData.arms[0].rotation.x=-Math.sin(u.phase)*.45;
   p.userData.arms[1].rotation.x=Math.sin(u.phase)*.45;
   const pos=S.mode==='car'?playerCar.position:player.position;
   if(dist2(p.position,pos)<30){ // flee
     const a=Math.atan2(p.position.x-pos.x,p.position.z-pos.z);
     p.position.x+=Math.sin(a)*dt*4.5;p.position.z+=Math.cos(a)*dt*4.5;
   }
   if(S.mode==='car'&&crashCooldown<=0&&dist2(p.position,playerCar.position)<5&&Math.abs(playerCar.userData.speed)>5){
     addWanted(2);hurt(4);sndCrash();toast('🚨🚨 Pedestrian hit! Wanted +2','#ffd54f');
     p.position.x+=rand(-8,8);p.position.z+=rand(-8,8);crashCooldown=1.6;
   }
 }
}
let sirenTimer=0;
function updatePolice(dt){
 const active=S.wanted>0?Math.min(police.length,S.wanted+1):0;
 const pos=S.mode==='car'?playerCar.position:player.position;
 police.forEach((c,i)=>{
   c.visible=i<active;if(!c.visible)return;const u=c.userData;
   if(dist2(c.position,pos)>260*260){ // respawn near
     const a=rand(0,Math.PI*2);c.position.set(pos.x+Math.cos(a)*95,0,pos.z+Math.sin(a)*95);
   }
   const target=Math.atan2(pos.x-c.position.x,pos.z-c.position.z);
   let diff=((target-u.heading+Math.PI*3)%(Math.PI*2))-Math.PI;
   u.heading+=clamp(diff,-dt*1.9,dt*1.9);
   const maxSp=30+S.wanted*3.4;
   u.speed=clamp(u.speed+dt*16,0,maxSp);
   c.position.x+=Math.sin(u.heading)*u.speed*dt;
   c.position.z+=Math.cos(u.heading)*u.speed*dt;
   c.rotation.y=u.heading;
   collide(c.position,1.6);
   u.wheels.forEach(w=>w.rotation.x+=u.speed*dt/.38);
   const bar=c.getObjectByName('lightbar');
   if(bar)bar.material.color.setHex(Math.floor(performance.now()/180)%2?0xff2244:0x2244ff);
   if(dist2(c.position,pos)<15){
     if(S.mode==='car'&&Math.abs(playerCar.userData.speed)<3){
       S.wanted=0;renderStars();addMoney(-Math.min(300,S.money));
       wasted('Busted by Neon City PD.');
     }else if(crashCooldown<=0){hurt(6);sndCrash();playerCar.userData.speed*=.55;crashCooldown=1;}
   }
 });
 if(active>0){sirenTimer-=dt;if(sirenTimer<=0){sndSiren();sirenTimer=.85;}}
 // wanted decay when far from police
 if(S.wanted>0){S.wantedTimer+=dt;
   const near=police.some(c=>c.visible&&dist2(c.position,pos)<70*70);
   if(!near&&S.wantedTimer>16){addWanted(-1);S.wantedTimer=0;toast('Heat cooling down…','#aee9ff');}
 }
}
function updatePickups(dt,t){
 const pos=S.mode==='car'?playerCar.position:player.position;
 for(const p of pickups){ if(!p.visible)continue;
   p.rotation.y+=dt*2.4;p.position.y=1.1+Math.sin(t*2.6+p.userData.phase)*.28;
   if(dist2(p.position,pos)<9){
     p.visible=false;setTimeout(()=>p.visible=true,45000);
     if(p.userData.kind==='hp'){S.hp=clamp(S.hp+45,0,100);toast('❤️ +45 Health','#ff8a9a');}
     else if(p.userData.kind==='arm'){S.arm=clamp(S.arm+50,0,100);toast('🛡️ +50 Armour','#69f0ae');}
     else{addMoney(p.userData.value);toast('💵 +$'+p.userData.value);}
     sndCash();updateBars();
   }
 }
}
function updateSky(dt){
 if(S.cycle)S.time=(S.time+dt*2.2)%1440; // full day ~11 min
 const h=S.time/60;
 const sunA=((h-6)/12)*Math.PI; // sunrise 6, sunset 18
 const elev=Math.sin(sunA);
 const day=clamp(elev*1.6+.25,0,1);
 const dusk=clamp(1-Math.abs(elev)*2.4,0,1);
 const pos=S.mode==='car'?playerCar.position:player.position;
 sun.position.set(pos.x+Math.cos(sunA)*320,Math.max(18,elev*340),pos.z+140);
 sun.target.position.copy(pos);
 sun.intensity=clamp(elev,0,1)*1.25;
 sun.color.setHSL(.09,.75,.62+dusk*.1);
 moonLight.position.set(pos.x-180,260,pos.z-120);moonLight.intensity=(1-day)*.4;
 hemi.intensity=.22+day*.6;
 skyMat.uniforms.top.value.setRGB(.05+day*.13,.08+day*.24,.22+day*.38);
 skyMat.uniforms.bot.value.setRGB(.08+dusk*.92,.07+dusk*.42,.16+day*.3);
 scene.fog.color.copy(skyMat.uniforms.bot.value).lerp(new THREE.Color(0x0a1024),1-day*.55);
 scene.fog.far=S.rain?300:620;
 window._stars.material.opacity=(1-day)*.95;
 headlight.intensity=(day<.45&&S.mode==='car')?1.6:0;
 if(S.mode==='car'){const u=playerCar.userData;
   headlight.position.set(playerCar.position.x,1.1,playerCar.position.z);
   headlight.target.position.set(playerCar.position.x+Math.sin(u.heading)*46,0,
     playerCar.position.z+Math.cos(u.heading)*46);}
 const hh=Math.floor(h),mm=Math.floor(S.time%60);
 $('clock').textContent=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
 if(document.activeElement!==$('sTime')){$('sTime').value=S.time;$('timeVal').textContent=$('clock').textContent;}
 // rain follows player
 rainPts.visible=S.rain;
 if(S.rain){rainPts.position.set(pos.x,0,pos.z);
   const arr=rainPts.geometry.attributes.position.array;
   for(let i=1;i<arr.length;i+=3){arr[i]-=dt*46;if(arr[i]<0)arr[i]=70;}
   rainPts.geometry.attributes.position.needsUpdate=true;}
}
function updateCamera(dt){
 const target=S.mode==='car'?playerCar.position:player.position;
 const heading=S.mode==='car'?playerCar.userData.heading:player.userData.heading;
 if(S.cam===2){ // hood / first person
   const u=playerCar.userData;
   camera.position.set(target.x+Math.sin(heading+lookYaw)*.4,1.45,target.z+Math.cos(heading+lookYaw)*.4);
   camera.lookAt(target.x+Math.sin(heading+lookYaw)*30,1.25+lookPitch*8,target.z+Math.cos(heading+lookYaw)*30);
   return;
 }
 const dist=S.cam===1?26:(S.mode==='car'?13.5:8.5);
 const height=S.cam===1?13:(S.mode==='car'?5.2:3.6);
 const yaw=heading+Math.PI+lookYaw;
 const desired=new THREE.Vector3(target.x+Math.sin(yaw)*dist,height+lookPitch*7,target.z+Math.cos(yaw)*dist);
 camera.position.lerp(desired,Math.min(1,dt*(S.mode==='car'?4.2:6)));
 camera.lookAt(target.x,1.7,target.z);
 if(!dragging)lookYaw*=Math.pow(.12,dt); // ease back
}
function drawMinimap(){
 if(!S.minimap){$('minimap').style.display='none';return;}
 $('minimap').style.display='block';
 const c=$('minimap'),x=c.getContext('2d'),W=c.width,C=W/2,scale=W/340;
 const pos=S.mode==='car'?playerCar.position:player.position;
 const heading=S.mode==='car'?playerCar.userData.heading:player.userData.heading;
 x.clearRect(0,0,W,W);
 x.save();x.beginPath();x.arc(C,C,C-2,0,Math.PI*2);x.clip();
 x.fillStyle='#0d1526';x.fillRect(0,0,W,W);
 x.translate(C,C);x.rotate(heading-Math.PI); // heading-up
 const toMap=(wx,wz)=>[(wx-pos.x)*scale,(wz-pos.z)*scale];
 x.strokeStyle='#2c3a5c';x.lineWidth=ROAD*scale;
 for(let i=-4;i<=4;i++){const p=i*BLOCK;
   let a=toMap(p,-WORLD/2),b=toMap(p,WORLD/2);
   x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.stroke();
   a=toMap(-WORLD/2,p);b=toMap(WORLD/2,p);
   x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.stroke();}
 const dot=(wx,wz,col,r)=>{const m=toMap(wx,wz);
   if(Math.hypot(m[0],m[1])>C-6)return;
   x.fillStyle=col;x.beginPath();x.arc(m[0],m[1],r,0,Math.PI*2);x.fill();};
 pickups.forEach(p=>{if(p.visible)dot(p.position.x,p.position.z,p.userData.kind?'#ff8a9a':'#2ee66b',2.6);});
 traffic.forEach(t=>{if(t.visible)dot(t.position.x,t.position.z,'#9db4d8',2.4);});
 police.forEach(p=>{if(p.visible)dot(p.position.x,p.position.z,Math.floor(performance.now()/250)%2?'#ff2244':'#4488ff',4);});
 if(S.mission){const m=toMap(S.mission.x,S.mission.z);
   const cl=Math.hypot(m[0],m[1]),max=C-12;
   const mx=cl>max?m[0]/cl*max:m[0],my=cl>max?m[1]/cl*max:m[1];
   x.fillStyle='#ffb300';x.beginPath();x.arc(mx,my,6,0,Math.PI*2);x.fill();
   x.strokeStyle='#fff';x.lineWidth=2;x.stroke();}
 x.restore();
 // player arrow
 x.save();x.translate(C,C);x.fillStyle='#fff';
 x.beginPath();x.moveTo(0,-9);x.lineTo(6,7);x.lineTo(0,3);x.lineTo(-6,7);x.closePath();x.fill();
 x.strokeStyle='#ff2e88';x.lineWidth=2;x.stroke();x.restore();
 x.fillStyle='#fff';x.font='bold 13px Arial';x.fillText('N',C-4,16);
}
let last=performance.now(),mapTimer=0;
function loop(now){
 requestAnimationFrame(loop);
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(S.playing&&!S.paused){
   updatePlayer(dt);updateTraffic(dt);updatePeds(dt);updatePolice(dt);
   updatePickups(dt,now/1000);missionStep(dt);
 }
 updateSky(S.playing&&!S.paused?dt:0);
 updateCamera(dt);
 mapTimer-=dt;if(mapTimer<=0){drawMinimap();mapTimer=.08;}
 renderer.render(scene,camera);
}

/* ---------- input / UI ---------- */
addEventListener('keydown',e=>{
 keys[e.code]=true;
 if(['ArrowUp','ArrowDown','Space'].includes(e.code))e.preventDefault();
 if(!S.playing)return;
 if(e.code==='KeyF')toggleCar();
 if(e.code==='KeyC'){S.cam=(S.cam+1)%3;toast(['🎥 Chase cam','🎥 Far cam','🎥 Hood cam'][S.cam],'#aee9ff');}
 if(e.code==='KeyH')sndHorn();
 if(e.code==='KeyM'&&!S.mission)newMission();
 if(e.code==='KeyN'){S.time=S.time>720?600:1250;toast(S.time>720?'🌙 Night':'☀️ Day','#aee9ff');}
 if(e.code==='KeyR'){S.rain=!S.rain;$('sRain').checked=S.rain;toast(S.rain?'🌧️ Rain on':'☀️ Rain off','#aee9ff');}
 if(e.code==='KeyP'||e.code==='Escape')togglePause();
});
addEventListener('keyup',e=>keys[e.code]=false);
function onResize(){
 const w=viewW(),h=viewH();if(!w||!h)return;
 camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);
 const hint=$('rotateHint');
 if(hint&&IS_TOUCH&&S.playing&&h>w){hint.classList.remove('hidden');
   clearTimeout(hint._h);hint._h=setTimeout(()=>hint.classList.add('hidden'),3500);}
 else if(hint)hint.classList.add('hidden');
}
addEventListener('resize',onResize);
addEventListener('orientationchange',()=>setTimeout(onResize,60));
if(window.visualViewport)visualViewport.addEventListener('resize',onResize);
const cvs=$('game');
let lookPointer=null;
cvs.addEventListener('pointerdown',e=>{dragging=true;lookPointer=e.pointerId;lastPX=e.clientX;lastPY=e.clientY;
 try{cvs.setPointerCapture(e.pointerId);}catch(_){}});
addEventListener('pointermove',e=>{if(!dragging||e.pointerId!==lookPointer)return;
 lookYaw-=(e.clientX-lastPX)*.005*S.sens;
 lookPitch=clamp(lookPitch-(e.clientY-lastPY)*.003,-.5,.7);
 lastPX=e.clientX;lastPY=e.clientY;});
const endLook=e=>{if(e.pointerId===lookPointer){dragging=false;lookPointer=null;}};
addEventListener('pointerup',endLook);addEventListener('pointercancel',endLook);
// stop page scroll / pinch-zoom / double-tap zoom while playing (panels may scroll)
document.addEventListener('touchmove',e=>{
 if(e.target.closest&&e.target.closest('.panel'))return;
 if(S.playing)e.preventDefault();
},{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault());
document.addEventListener('dblclick',e=>e.preventDefault());
document.addEventListener('contextmenu',e=>{if(S.playing)e.preventDefault();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&S.playing&&!S.paused)togglePause();
 Object.keys(keys).forEach(k=>keys[k]=false);joyX=joyY=0;resetJoyKnob();
});
function bindHold(el,code){
 const on=e=>{e.preventDefault();e.stopPropagation();keys[code]=true;el.classList.add('active');
   try{el.setPointerCapture(e.pointerId);}catch(_){}};
 const off=e=>{e.preventDefault();keys[code]=false;el.classList.remove('active');};
 el.addEventListener('pointerdown',on);
 el.addEventListener('pointerup',off);el.addEventListener('pointercancel',off);
 el.addEventListener('lostpointercapture',off);
 el.addEventListener('contextmenu',e=>e.preventDefault());
}
const KEYMAP={up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD'};
document.querySelectorAll('#touch button[data-k]').forEach(b=>bindHold(b,KEYMAP[b.dataset.k]));
document.querySelectorAll('#touch button[data-hold]').forEach(b=>bindHold(b,b.dataset.hold));
function bindTap(id,fn){const el=$(id);if(!el)return;
 el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();el.classList.add('active');fn();});
 ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>
   el.addEventListener(ev,()=>el.classList.remove('active')));
}
bindTap('tEnter',()=>toggleCar());
bindTap('tHorn',()=>sndHorn());
bindTap('tCam',()=>{S.cam=(S.cam+1)%3;toast(['🎥 Chase cam','🎥 Far cam','🎥 Hood cam'][S.cam],'#aee9ff');});
bindTap('tMission',()=>{if(!S.mission)newMission();else toast('Finish the current job first','#ffb300');});
bindTap('tPause',()=>togglePause());
/* virtual joystick: walk on foot, steer + throttle in car */
const joyEl=$('joy'),joyKnob=$('joyKnob');let joyPointer=null;
function resetJoyKnob(){if(joyKnob)joyKnob.style.transform='translate(-50%,-50%)';}
function joyMove(e){
 const r=joyEl.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 let dx=(e.clientX-cx)/(r.width/2),dy=(e.clientY-cy)/(r.height/2);
 const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}
 joyX=dx;joyY=-dy;
 joyKnob.style.transform=`translate(calc(-50% + ${dx*36}px),calc(-50% + ${dy*36}px))`;
}
if(joyEl){
 joyEl.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
   joyPointer=e.pointerId;try{joyEl.setPointerCapture(e.pointerId);}catch(_){}joyMove(e);});
 joyEl.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer){e.preventDefault();joyMove(e);}});
 const joyEnd=e=>{if(e.pointerId===joyPointer){joyPointer=null;joyX=joyY=0;resetJoyKnob();}};
 joyEl.addEventListener('pointerup',joyEnd);joyEl.addEventListener('pointercancel',joyEnd);
}
function togglePause(){ if(!S.playing)return;S.paused=!S.paused;
 $('pause').classList.toggle('hidden',!S.paused);
 if(engineGain&&S.paused)engineGain.gain.value=0;}
$('resumeBtn').onclick=togglePause;
$('respawnBtn').onclick=respawn;
$('wastedBtn').onclick=respawn;
$('howBtn').onclick=()=>$('how').classList.toggle('hidden');
function openSettings(){$('settings').classList.remove('hidden');}
$('settingsBtn').onclick=openSettings;
$('pauseSettings').onclick=()=>{$('pause').classList.add('hidden');openSettings();};
$('settingsClose').onclick=()=>{$('settings').classList.add('hidden');
 if(S.playing&&S.paused)$('pause').classList.remove('hidden');};
$('sQuality').onchange=e=>{S.quality=e.target.value;applyQuality();};
$('sFov').oninput=e=>{S.fov=+e.target.value;camera.fov=S.fov;camera.updateProjectionMatrix();$('fovVal').textContent=S.fov;};
$('sSens').oninput=e=>{S.sens=e.target.value/100;$('sensVal').textContent=S.sens.toFixed(1);};
$('sTraffic').oninput=e=>{S.traffic=e.target.value/100;$('trafVal').textContent=e.target.value+'%';applyDensity();};
$('sPeds').oninput=e=>{S.peds=e.target.value/100;$('pedVal').textContent=e.target.value+'%';applyDensity();};
$('sTime').oninput=e=>{S.time=+e.target.value;};
$('sSound').onchange=e=>{S.sound=e.target.checked;if(!S.sound&&engineGain)engineGain.gain.value=0;if(S.sound)initAudio();};
$('sShadows').onchange=e=>{S.shadows=e.target.checked;applyQuality();};
$('sRain').onchange=e=>S.rain=e.target.checked;
$('sCycle').onchange=e=>S.cycle=e.target.checked;
$('sMinimap').onchange=e=>S.minimap=e.target.checked;
$('sGyro').onchange=e=>{if(e.target.checked)enableGyro();else S.gyro=false;};

async function enableGyro(){
 try{
   if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission){
     const r=await DeviceOrientationEvent.requestPermission();
     if(r!=='granted'){toast('Gyro permission denied','#ff5252');return false;}
   }
   S.gyro=true;gyroNeutral=null;$('sGyro').checked=true;
   toast('🧭 Gyro ON — hold steady to calibrate, then tilt','#00e5ff');
   return true;
 }catch(e){toast('Gyro not available on this device','#ff5252');return false;}
}
$('gyroBtn').onclick=enableGyro;
addEventListener('deviceorientation',e=>{
 if(!S.gyro||e.gamma===null)return;
 const angle=(screen.orientation&&screen.orientation.angle)||window.orientation||0;
 let tilt;
 if(angle===90)tilt=-(e.beta||0);
 else if(angle===-90||angle===270)tilt=(e.beta||0);
 else if(Math.abs(innerWidth)>Math.abs(innerHeight))tilt=-(e.beta||0);
 else tilt=e.gamma||0;
 if(gyroNeutral===null){gyroNeutral=tilt;return;} // calibrate to how you hold it
 const rel=tilt-gyroNeutral;
 gyroSteer=Math.abs(rel)<2.5?0:clamp(rel/26,-1,1); // deadzone
});
function syncSettingsUI(){
 $('sQuality').value=S.quality;$('sShadows').checked=S.shadows;
 $('sTraffic').value=Math.round(S.traffic*100);$('trafVal').textContent=Math.round(S.traffic*100)+'%';
 $('sPeds').value=Math.round(S.peds*100);$('pedVal').textContent=Math.round(S.peds*100)+'%';
}
$('playBtn').addEventListener('click',()=>{
 initAudio();if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume();
 $('menu').classList.add('hidden');$('hud').classList.remove('hidden');
 if(IS_TOUCH)$('touch').classList.remove('hidden');
 S.playing=true;S.paused=false;updateBars();renderStars();onResize();
 toast('Welcome to Neon City, XIFAN 🌆','#ffb300');
 setTimeout(()=>{if(!S.mission&&S.playing)
   toast(IS_TOUCH?'Joystick to move · 🚗 car · 🎯 job':'Press M for a job · F to drive','#aee9ff');},2600);
});
buildCity();updateBars();renderStars();syncSettingsUI();onResize();
camera.position.set(16,9,26);camera.lookAt(0,2,0);
requestAnimationFrame(loop);
