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
 gyro:false,sound:true,shadows:!IS_TOUCH,rain:false,cycle:true,minimap:true,effects:true,motion:true,grade:'neon',
 money:500,hp:100,arm:60,wanted:0,wantedTimer:0,time:1110,mode:'foot',cam:0,mission:null};
const WORLD=520, BLOCK=64, ROAD=18;
let scene,camera,renderer,sun,hemi,moonLight,skyMat,rainPts,clock;
let buildings=[],colliders=[],traffic=[],peds=[],pickups=[],police=[],props=[];
let player,playerCar,headlight,beacon;
let fxGroup,detailGroup,cloudGroup,ferrisWheel,ferrisCabins=[],fountainPts,statueRing,sunSprite,moonSprite,dustPts,sparkPts;
let neonMats=[],glowMats=[],clouds=[],sparkVel=null,sparkLife=null,dayFactor=.5,puddleMat=null,waterMats=[];
let envTex=null,envMats=[],blobTex=null,glassTex=null,barkTex=null,leafTex=null,speedFxK=0,camShake=0;
let charState=null,streamer=null,enterAnim=null;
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

function canvasTex(c,rep){const t=new THREE.CanvasTexture(c);
 if(THREE.sRGBEncoding!==undefined)t.encoding=THREE.sRGBEncoding;
 t.anisotropy=8;if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);}return t;}
function noiseOn(x,w,h,n,alpha,light){for(let i=0;i<n;i++){
 x.fillStyle=light&&Math.random()<.5?`rgba(255,255,255,${Math.random()*alpha})`:`rgba(0,0,0,${Math.random()*alpha})`;
 x.fillRect(rand(0,w),rand(0,h),rand(1,3),rand(1,3));}}
/* Fake environment reflections: procedural neon-city cubemap (no external assets).
   Gives car paint / glass / chrome / wet surfaces something believable to reflect. */
function makeEnvTexture(){
 if(envTex)return envTex;
 const faces=[];
 for(let f=0;f<6;f++){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,128);
  if(f===2){g.addColorStop(0,'#bfe3ff');g.addColorStop(1,'#eaf6ff');}       // up: sky
  else if(f===3){g.addColorStop(0,'#1a1d26');g.addColorStop(1,'#05060a');} // down: asphalt
  else{g.addColorStop(0,'#7fb2e8');g.addColorStop(.48,'#ffd9a0');
       g.addColorStop(.62,'#3a3f5c');g.addColorStop(1,'#14161f');}          // sides: skyline
  x.fillStyle=g;x.fillRect(0,0,128,128);
  if(f<2||f>3){ // building silhouettes + lit windows + neon streaks
   for(let b=0;b<9;b++){const bw=rand(10,24),bx=b*15+rand(-3,3),bh=rand(34,72);
    x.fillStyle='rgba(18,22,38,.92)';x.fillRect(bx,128-bh,bw,bh);
    for(let wy=128-bh+5;wy<122;wy+=7)for(let wx=bx+3;wx<bx+bw-3;wx+=6)
      if(Math.random()<.55){x.fillStyle=pick(['#ffd98a','#aee9ff','#ffb3d9','#ffffff']);
        x.globalAlpha=rand(.5,1);x.fillRect(wx,wy,3,4);x.globalAlpha=1;}}
   for(let n=0;n<5;n++){x.fillStyle=pick(['#ff2e88','#00e5ff','#ffb300','#7c4dff']);
     x.globalAlpha=.85;x.fillRect(rand(0,120),rand(58,104),rand(8,26),3);x.globalAlpha=1;}
   const sg=x.createRadialGradient(96,34,2,96,34,42); // sun blob
   sg.addColorStop(0,'rgba(255,246,214,1)');sg.addColorStop(1,'rgba(255,246,214,0)');
   x.fillStyle=sg;x.fillRect(40,0,88,80);}
  faces.push(c);}
 envTex=new THREE.CubeTexture(faces);envTex.needsUpdate=true;
 if(THREE.sRGBEncoding!==undefined)envTex.encoding=THREE.sRGBEncoding;
 return envTex;
}
function applyEnvMap(root){
 const env=makeEnvTexture();
 root.traverse(o=>{if(!o.material)return;
  (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
   if(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial){
     m.envMap=env;
     m.envMapIntensity=m.metalness>.55?1.25:(m.metalness>.2?.65:.32);
     if(!envMats.includes(m))envMats.push(m);}});});
}
function blobShadowTex(){if(blobTex)return blobTex;
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
 const g=x.createRadialGradient(64,64,6,64,64,62);
 g.addColorStop(0,'rgba(0,0,0,.62)');g.addColorStop(.65,'rgba(0,0,0,.34)');g.addColorStop(1,'rgba(0,0,0,0)');
 x.fillStyle=g;x.fillRect(0,0,128,128);blobTex=new THREE.CanvasTexture(c);return blobTex;}
function addBlob(parent,w,d,y,opacity){
 const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),
  new THREE.MeshBasicMaterial({map:blobShadowTex(),transparent:true,opacity:opacity===undefined?.8:opacity,depthWrite:false}));
 m.rotation.x=-Math.PI/2;m.position.y=y===undefined?.035:y;m.renderOrder=1;parent.add(m);return m;}
function glassTexture(){if(glassTex)return glassTex;
 const c=document.createElement('canvas');c.width=256;c.height=128;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,256,128);
 g.addColorStop(0,'#9fd4ff');g.addColorStop(.35,'#16324f');g.addColorStop(.62,'#0a1626');g.addColorStop(1,'#3d6f9e');
 x.fillStyle=g;x.fillRect(0,0,256,128);
 x.globalAlpha=.5;x.fillStyle='#ffffff';
 [[-30,54],[58,26],[150,70]].forEach(q=>{x.beginPath();x.moveTo(q[0],128);x.lineTo(q[0]+q[1],128);
   x.lineTo(q[0]+q[1]+74,0);x.lineTo(q[0]+74,0);x.fill();}); // sky reflection streaks
 x.globalAlpha=.16;x.fillStyle='#ff9ecf';x.fillRect(0,96,256,10);
 x.fillStyle='#00e5ff';x.fillRect(0,112,256,7);x.globalAlpha=1;
 glassTex=canvasTex(c);return glassTex;}
function barkTexture(){if(barkTex)return barkTex;
 const c=document.createElement('canvas');c.width=64;c.height=128;const x=c.getContext('2d');
 x.fillStyle='#4c3520';x.fillRect(0,0,64,128);
 for(let i=0;i<46;i++){x.strokeStyle=`rgba(${randi(18,52)},${randi(12,36)},10,${rand(.4,.9)})`;
  x.lineWidth=rand(1,3.4);x.beginPath();let px=rand(0,64);x.moveTo(px,0);
  for(let y=0;y<=128;y+=16){px+=rand(-4,4);x.lineTo(px,y);}x.stroke();}
 noiseOn(x,64,128,260,.16,true);barkTex=canvasTex(c,2);return barkTex;}
function leafTexture(){if(leafTex)return leafTex;
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
 x.fillStyle='#1d6b3a';x.fillRect(0,0,128,128);
 for(let i=0;i<850;i++){x.save();x.translate(rand(0,128),rand(0,128));x.rotate(rand(0,6.3));
  x.fillStyle=pick(['#2e9e57','#177245','#3d9970','#66bb6a','#14532d']);
  x.globalAlpha=rand(.55,1);x.beginPath();x.ellipse(0,0,rand(3,7),rand(1.4,2.6),0,0,7);x.fill();x.restore();}
 x.globalAlpha=1;leafTex=canvasTex(c,2);return leafTex;}

function buildingTexture(base,lit){
 const c=document.createElement('canvas');c.width=256;c.height=512;const x=c.getContext('2d');
 const bc=document.createElement('canvas');bc.width=256;bc.height=512;const bx=bc.getContext('2d');
 bx.fillStyle='#808080';bx.fillRect(0,0,256,512);
 const g=x.createLinearGradient(0,0,0,512);g.addColorStop(0,base);g.addColorStop(.75,base);g.addColorStop(1,'#0d1220');
 x.fillStyle=g;x.fillRect(0,0,256,512);
 noiseOn(x,256,512,2600,.09,true); // concrete grain
 for(let i=0;i<34;i++){ // rain grime streaks
   const gx=rand(0,256);const gg=x.createLinearGradient(0,0,0,512);
   gg.addColorStop(0,'rgba(0,0,0,0)');gg.addColorStop(1,`rgba(0,0,0,${rand(.1,.3)})`);
   x.fillStyle=gg;x.fillRect(gx,rand(0,180),rand(2,7),512);}
 x.strokeStyle='rgba(255,255,255,.08)';x.lineWidth=1;
 for(let i=0;i<=6;i++){x.beginPath();x.moveTo(i*42.6,0);x.lineTo(i*42.6,512);x.stroke();}
 for(let r=0;r<20;r++){
   x.fillStyle='rgba(0,0,0,.32)';x.fillRect(0,18+r*22,256,2);       // floor slab shadow
   x.fillStyle='rgba(255,255,255,.10)';x.fillRect(0,20+r*22,256,1); // slab highlight
   bx.fillStyle='#5a5a5a';bx.fillRect(0,18+r*22,256,2);
   for(let col=0;col<6;col++){
     const on=Math.random()<lit,wx=9+col*42,wy=6+r*22;
     x.fillStyle='rgba(0,0,0,.62)';x.fillRect(wx-2,wy-2,30,17);      // recessed frame
     bx.fillStyle='#3d3d3d';bx.fillRect(wx-2,wy-2,30,17);
     if(on){const wg=x.createLinearGradient(wx,wy,wx,wy+13);
       wg.addColorStop(0,pick(['#fff3c4','#ffe9b0','#d8f4ff']));
       wg.addColorStop(1,pick(['#ffb45e','#ffd98a','#8fd8ff','#ffb3d9']));
       x.fillStyle=wg;}
     else{const wg=x.createLinearGradient(wx,wy,wx+26,wy+13);
       wg.addColorStop(0,'#35506e');wg.addColorStop(.45,'#0d1a2e');wg.addColorStop(1,'#27455f');
       x.fillStyle=wg;}                                              // sky-reflecting glass
     x.fillRect(wx,wy,26,13);
     x.fillStyle='rgba(255,255,255,.38)';                              // diagonal sheen
     x.beginPath();x.moveTo(wx,wy+13);x.lineTo(wx+9,wy+13);x.lineTo(wx+19,wy);x.lineTo(wx+13,wy);x.fill();
     x.fillStyle='rgba(0,0,0,.55)';x.fillRect(wx+12,wy,2,13);          // mullion
     if(Math.random()<.3){x.fillStyle=on?'rgba(120,70,30,.35)':'rgba(200,215,235,.28)';
       x.fillRect(wx,wy,rand(6,13),13);}                               // curtain / blind
     if(Math.random()<.16){x.fillStyle='rgba(205,215,228,.92)';x.fillRect(wx+5,wy+14,16,5);
       x.fillStyle='rgba(0,0,0,.35)';for(let s=0;s<3;s++)x.fillRect(wx+6,wy+15+s*1.6,14,1);} // AC unit
     if(Math.random()<.12){x.strokeStyle='rgba(235,240,250,.42)';x.lineWidth=1.4;
       x.strokeRect(wx-3,wy+9,32,9);
       for(let s=0;s<5;s++){x.beginPath();x.moveTo(wx-1+s*7,wy+9);x.lineTo(wx-1+s*7,wy+18);x.stroke();}}
   }
 }
 // glowing shopfront at base: glass, mullions, interior silhouettes
 const sg=x.createLinearGradient(0,448,0,512);sg.addColorStop(0,'rgba(255,205,110,.98)');sg.addColorStop(1,'rgba(255,90,140,.9)');
 x.fillStyle=sg;x.fillRect(8,458,240,46);
 for(let i=0;i<6;i++){const px=16+i*40;
   x.fillStyle='rgba(16,18,36,.88)';x.fillRect(px,464,30,40);
   const pg=x.createLinearGradient(px,464,px+30,504);
   pg.addColorStop(0,'rgba(170,225,255,.75)');pg.addColorStop(.5,'rgba(30,45,75,.25)');pg.addColorStop(1,'rgba(255,180,110,.55)');
   x.fillStyle=pg;x.fillRect(px,464,30,40);
   x.fillStyle='rgba(8,10,22,.8)';x.fillRect(px+6,486,7,18);x.fillRect(px+18,492,9,12);} // interior shapes
 x.fillStyle='rgba(255,255,255,.94)';x.font='bold 14px Arial';
 x.fillText(pick(['XIFAN MART','NEON CAFE','NOODLE BAR','ARCADE','HOTEL X','24H STORE']),14,452);
 const t=canvasTex(c);const bump=new THREE.CanvasTexture(bc);
 return{map:t,bump};
}
function roadTexture(){
 const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 const bc=document.createElement('canvas');bc.width=bc.height=512;const bx=bc.getContext('2d');
 bx.fillStyle='#7a7a7a';bx.fillRect(0,0,512,512);
 x.fillStyle='#24272f';x.fillRect(0,0,512,512);
 for(let i=0;i<15000;i++){ // asphalt aggregate
   const v=randi(24,96);x.fillStyle=`rgba(${v},${v+3},${v+10},${rand(.25,.8)})`;
   x.fillRect(rand(0,512),rand(0,512),rand(1,2.6),rand(1,2.6));
   if(i%3===0){const bv=randi(70,185);bx.fillStyle=`rgb(${bv},${bv},${bv})`;
     bx.fillRect(rand(0,512),rand(0,512),2,2);}}
 for(let i=0;i<42;i++){x.fillStyle=`rgba(0,0,0,${rand(.07,.24)})`;x.beginPath();
   x.ellipse(rand(0,512),rand(0,512),rand(24,105),rand(14,52),rand(0,3),0,7);x.fill();} // patches / damp
 for(let i=0;i<16;i++){x.fillStyle=`rgba(255,255,255,${rand(.02,.06)})`;x.beginPath();
   x.ellipse(rand(0,512),rand(0,512),rand(30,90),rand(10,30),rand(0,3),0,7);x.fill();} // worn sheen
 x.strokeStyle='rgba(0,0,0,.55)';x.lineWidth=2;
 for(let i=0;i<15;i++){x.beginPath();let px=rand(0,512),py=rand(0,512);x.moveTo(px,py);
   for(let k=0;k<6;k++){px+=rand(-62,62);py+=rand(-62,62);x.lineTo(px,py);}x.stroke();
   bx.strokeStyle='rgba(40,40,40,.8)';bx.stroke();} // cracks (colour + bump)
 x.fillStyle='rgba(10,10,14,.85)';x.fillRect(0,254,512,5);x.fillRect(254,0,5,512); // tar seams
 const t=canvasTex(c,60);const bump=new THREE.CanvasTexture(bc);
 bump.wrapS=bump.wrapT=THREE.RepeatWrapping;bump.repeat.set(60,60);
 return{map:t,bump};
}
function tileTexture(base,line,rep){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
 const bc=document.createElement('canvas');bc.width=bc.height=256;const bx=bc.getContext('2d');
 bx.fillStyle='#8a8a8a';bx.fillRect(0,0,256,256);
 x.fillStyle=base;x.fillRect(0,0,256,256);
 noiseOn(x,256,256,4200,.1,true); // concrete / ground grain
 for(let i=0;i<20;i++){x.fillStyle=`rgba(0,0,0,${rand(.05,.16)})`;x.beginPath();
   x.ellipse(rand(0,256),rand(0,256),rand(14,58),rand(8,30),rand(0,3),0,7);x.fill();} // stains
 x.strokeStyle='rgba(0,0,0,.4)';x.lineWidth=1.2;
 for(let i=0;i<7;i++){x.beginPath();let px=rand(0,256),py=rand(0,256);x.moveTo(px,py);
   for(let k=0;k<4;k++){px+=rand(-42,42);py+=rand(-42,42);x.lineTo(px,py);}x.stroke();} // hairline cracks
 x.strokeStyle=line;x.lineWidth=5;
 bx.strokeStyle='#2e2e2e';bx.lineWidth=5;
 for(let i=0;i<=4;i++){x.beginPath();x.moveTo(i*64,0);x.lineTo(i*64,256);x.stroke();
   x.beginPath();x.moveTo(0,i*64);x.lineTo(256,i*64);x.stroke();
   bx.beginPath();bx.moveTo(i*64,0);bx.lineTo(i*64,256);bx.stroke();
   bx.beginPath();bx.moveTo(0,i*64);bx.lineTo(256,i*64);bx.stroke();}
 x.strokeStyle='rgba(255,255,255,.13)';x.lineWidth=1.6; // slab edge highlight
 for(let i=0;i<=4;i++){x.beginPath();x.moveTo(i*64+3,0);x.lineTo(i*64+3,256);x.stroke();
   x.beginPath();x.moveTo(0,i*64+3);x.lineTo(256,i*64+3);x.stroke();}
 const t=canvasTex(c,rep);const bump=new THREE.CanvasTexture(bc);
 bump.wrapS=bump.wrapT=THREE.RepeatWrapping;bump.repeat.set(rep,rep);
 return{map:t,bump};
}
function grassTexture(){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
 x.fillStyle='#1c5633';x.fillRect(0,0,256,256);
 for(let i=0;i<7000;i++){const px=rand(0,256),py=rand(0,256);
   x.strokeStyle=pick(['#2e9e57','#177245','#3d9970','#14532d','#66bb6a']);
   x.globalAlpha=rand(.4,1);x.lineWidth=1.2;x.beginPath();x.moveTo(px,py);
   x.lineTo(px+rand(-2.4,2.4),py-rand(3,8));x.stroke();}
 x.globalAlpha=1;
 for(let i=0;i<14;i++){x.fillStyle=`rgba(90,70,40,${rand(.08,.2)})`;x.beginPath();
   x.ellipse(rand(0,256),rand(0,256),rand(10,36),rand(6,18),rand(0,3),0,7);x.fill();} // worn earth
 return canvasTex(c,7);
}
function posterTexture(title,sub,c1,c2){
 const c=document.createElement('canvas');c.width=320;c.height=200;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,320,200);g.addColorStop(0,c1);g.addColorStop(1,c2);
 x.fillStyle=g;x.fillRect(0,0,320,200);
 x.globalAlpha=.28;x.fillStyle='#fff';
 for(let i=0;i<7;i++){x.beginPath();x.arc(rand(0,320),rand(0,200),rand(18,64),0,7);x.fill();}
 x.globalAlpha=.9;x.fillStyle='#0b0e22';
 x.beginPath();x.moveTo(0,200);x.lineTo(110,92);x.lineTo(190,160);x.lineTo(260,78);x.lineTo(320,140);x.lineTo(320,200);x.fill(); // skyline
 x.fillStyle='#ffd54f';for(let i=0;i<42;i++)x.fillRect(rand(8,312),rand(118,192),4,5);
 x.globalAlpha=1;x.fillStyle='#fff';x.font='900 44px Arial';x.fillText(title,16,58);
 x.font='bold 19px Arial';x.fillStyle='#ffe082';x.fillText(sub,18,86);
 x.strokeStyle='rgba(255,255,255,.75)';x.lineWidth=5;x.strokeRect(4,4,312,192);
 return new THREE.CanvasTexture(c);
}
function awningTexture(col){
 const c=document.createElement('canvas');c.width=128;c.height=32;const x=c.getContext('2d');
 for(let i=0;i<8;i++){x.fillStyle=i%2?col:'#f5f0e6';x.fillRect(i*16,0,16,32);}
 return new THREE.CanvasTexture(c);
}
let _glowTex=null,_cloudTex=null;
function glowTexture(){
 if(_glowTex)return _glowTex;
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
 const g=x.createRadialGradient(64,64,2,64,64,64);
 g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.32,'rgba(255,255,255,.45)');
 g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);
 _glowTex=new THREE.CanvasTexture(c);return _glowTex;
}
function makeGlow(color,scale,opacity){
 const m=new THREE.SpriteMaterial({map:glowTexture(),color,transparent:true,
   opacity:opacity===undefined?.55:opacity,blending:THREE.AdditiveBlending,depthWrite:false});
 const sp=new THREE.Sprite(m);sp.scale.set(scale,scale,1);
 glowMats.push({mat:m,base:m.opacity});return sp;
}
function cloudTexture(){
 if(_cloudTex)return _cloudTex;
 const c=document.createElement('canvas');c.width=256;c.height=128;const x=c.getContext('2d');
 for(let i=0;i<26;i++){const px=rand(38,218),py=rand(46,88),r=rand(20,48);
   const g=x.createRadialGradient(px,py,2,px,py,r);
   g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');
   x.fillStyle=g;x.beginPath();x.arc(px,py,r,0,7);x.fill();}
 _cloudTex=new THREE.CanvasTexture(c);return _cloudTex;
}
function crosswalkTexture(){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
 x.clearRect(0,0,256,256);x.fillStyle='rgba(245,245,240,.88)';
 for(let i=0;i<6;i++){x.fillRect(28+i*36,8,22,42);x.fillRect(28+i*36,206,22,42);
   x.fillRect(8,28+i*36,42,22);x.fillRect(206,28+i*36,42,22);}
 x.strokeStyle='rgba(255,255,255,.5)';x.lineWidth=4;x.strokeRect(58,58,140,140);
 const t=new THREE.CanvasTexture(c);return t;
}

/* ---------- world building ---------- */
function makeCar(color,isPolice,detail){
 const g=new THREE.Group();
 const bodyMat=new THREE.MeshPhysicalMaterial({color:isPolice?0xf2f2f2:color,metalness:.25,roughness:.34,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.35});
 const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.62,4.5),bodyMat);body.position.y=.62;body.castShadow=true;g.add(body);
 const nose=new THREE.Mesh(new THREE.BoxGeometry(1.95,.42,1.1),bodyMat);nose.position.set(0,.52,2.45);g.add(nose);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.8,.58,2.15),
   new THREE.MeshPhysicalMaterial({map:glassTexture(),color:0xbfd9ee,metalness:.1,roughness:.06,clearcoat:1,envMapIntensity:1.6}));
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
   const sp1=new THREE.Mesh(new THREE.BoxGeometry(.34,.68,.1),hubM);w.add(sp1);
   const sp2=new THREE.Mesh(new THREE.BoxGeometry(.34,.1,.68),hubM);w.add(sp2);
   w.position.set(p[0],.38,p[1]);g.add(w);g.userData.wheels.push(w);});
 const hl=new THREE.MeshBasicMaterial({color:0xfff6c9});
 [-.65,.65].forEach(x=>{const h=new THREE.Mesh(new THREE.BoxGeometry(.42,.16,.06),hl);h.position.set(x,.68,3.01);g.add(h);
   const t=new THREE.Mesh(new THREE.BoxGeometry(.42,.14,.06),new THREE.MeshBasicMaterial({color:0xff2233}));
   t.position.set(x,.72,-2.26);g.add(t);});
 addBlob(g,3.1,6.1,.03,.85); // contact shadow (also carries Low quality, no shadow map)
 const glow=new THREE.Mesh(new THREE.PlaneGeometry(2.6,5.2),
   new THREE.MeshBasicMaterial({color:isPolice?0x3355ff:color,transparent:true,opacity:.16,side:THREE.DoubleSide}));
 glow.rotation.x=-Math.PI/2;glow.position.y=.04;g.add(glow);
 // headlight / taillight fake bloom
 [-.65,.65].forEach(x=>{const hg=makeGlow(0xffe9a8,1.7,.5);hg.position.set(x,.68,3.15);g.add(hg);
   const tg=makeGlow(0xff2244,1.25,.42);tg.position.set(x,.72,-2.4);g.add(tg);});
 if(detail||isPolice){
   const dark=new THREE.MeshStandardMaterial({color:0x14181f,metalness:.6,roughness:.4});
   const spoiler=new THREE.Mesh(new THREE.BoxGeometry(2.0,.09,.5),bodyMat);
   spoiler.position.set(0,1.28,-2.25);spoiler.rotation.x=.14;g.add(spoiler);
   [-.8,.8].forEach(x=>{const post=new THREE.Mesh(new THREE.BoxGeometry(.09,.42,.09),dark);
     post.position.set(x,1.05,-2.25);g.add(post);
     const mir=new THREE.Mesh(new THREE.BoxGeometry(.34,.18,.1),bodyMat);
     mir.position.set(x*1.32,1.22,.82);g.add(mir);});
   const grille=new THREE.Mesh(new THREE.BoxGeometry(1.25,.3,.07),dark);
   grille.position.set(0,.5,3.02);g.add(grille);
   const plate=new THREE.Mesh(new THREE.BoxGeometry(.72,.2,.04),
     new THREE.MeshBasicMaterial({color:0xf5f5f5}));plate.position.set(0,.48,-2.28);g.add(plate);
   const stripe2=new THREE.Mesh(new THREE.BoxGeometry(.5,.04,4.4),
     new THREE.MeshStandardMaterial({color:0xffffff,metalness:.4,roughness:.35}));
   stripe2.position.set(0,.96,.25);g.add(stripe2);
   [-.62,.62].forEach(x=>{const ex=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.24,10),
     new THREE.MeshStandardMaterial({color:0xb8c0cc,metalness:.95,roughness:.2}));
     ex.rotation.x=Math.PI/2;ex.position.set(x,.28,-2.34);g.add(ex);});
   [-1.04,1.04].forEach(x=>{ // door seams, handles, side skirts, window pillars
     [-.55,.85].forEach(z=>{const seam=new THREE.Mesh(new THREE.BoxGeometry(.03,.58,.035),dark);
       seam.position.set(x,.66,z);g.add(seam);});
     [.55,-.85].forEach(z=>{const hd=new THREE.Mesh(new THREE.BoxGeometry(.05,.06,.34),dark);
       hd.position.set(x,.86,z);g.add(hd);});
     const skirt=new THREE.Mesh(new THREE.BoxGeometry(.08,.2,3.4),dark);
     skirt.position.set(x,.3,0);g.add(skirt);
     const pillar=new THREE.Mesh(new THREE.BoxGeometry(.05,.56,.09),dark);
     pillar.position.set(x*.88,1.18,.28);g.add(pillar);});
   [[0,.34,3.0],[0,.36,-2.28]].forEach(q=>{const bump=new THREE.Mesh(new THREE.BoxGeometry(2.02,.3,.16),dark);
     bump.position.set(q[0],q[1],q[2]);g.add(bump);}); // bumpers
   const roofGlow=makeGlow(isPolice?0x4466ff:color,3.4,.28);roofGlow.position.y=1.7;g.add(roofGlow);
 }
 return g;
}
function makePerson(shirt,pants,detail){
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
 // shoes
 [-.15,.15].forEach(x=>{const shoe=new THREE.Mesh(new THREE.BoxGeometry(.22,.12,.36),
   new THREE.MeshStandardMaterial({color:0xf2f2f2}));shoe.position.set(x,.06,.05);g.add(shoe);});
 if(detail){ // hero look: cap, jacket stripe, backpack, shades
   const cap=new THREE.Mesh(new THREE.CylinderGeometry(.27,.28,.14,14),
     new THREE.MeshStandardMaterial({color:0xffb300}));cap.position.y=1.83;g.add(cap);
   const brim=new THREE.Mesh(new THREE.BoxGeometry(.4,.05,.3),
     new THREE.MeshStandardMaterial({color:0xffb300}));brim.position.set(0,1.78,.3);g.add(brim);
   const shades=new THREE.Mesh(new THREE.BoxGeometry(.4,.11,.05),
     new THREE.MeshBasicMaterial({color:0x0a0a12}));shades.position.set(0,1.66,.22);g.add(shades);
   const stripe=new THREE.Mesh(new THREE.BoxGeometry(.58,.14,.34),
     new THREE.MeshBasicMaterial({color:0x00e5ff}));stripe.position.y=1.24;g.add(stripe);
   const pack=new THREE.Mesh(new THREE.BoxGeometry(.44,.58,.22),
     new THREE.MeshStandardMaterial({color:0x263238,roughness:.7}));pack.position.set(0,1.1,-.28);g.add(pack);
   const packGlow=makeGlow(0xff2e88,1.15,.4);packGlow.position.set(0,1.25,-.45);g.add(packGlow);
 }
 [-.38,.38].forEach(x=>{const arm=new THREE.Mesh(new THREE.BoxGeometry(.16,.66,.2),
   new THREE.MeshStandardMaterial({color:shirt}));arm.geometry.translate(0,-.3,0);
   arm.position.set(x,1.38,0);g.add(arm);g.userData.arms.push(arm);});
 return g;
}
/* ---------- blended 3D art: props & landmarks ---------- */
const POSTERS=[
 ['XIFAN','NEON CITY NIGHTS','#ff2e88','#3a0ca3'],
 ['TURBO','STREET SPRINT GP','#ff7a00','#7b1e00'],
 ['RAMEN','OPEN ALL NIGHT','#00b4d8','#03045e'],
 ['SKYLINE','ROOFTOP PARTY','#7209b7','#10002b'],
 ['DALLI FM','98.5 NEON RADIO','#06d6a0','#073b4c']];
let posterMats=null,awningMats=null;
function artMats(){
 if(posterMats)return;
 posterMats=POSTERS.map(q=>new THREE.MeshBasicMaterial({map:posterTexture(q[0],q[1],q[2],q[3])}));
 awningMats=['#ff2e88','#00b4d8','#ffb300','#06d6a0','#7209b7'].map(c=>
   new THREE.MeshStandardMaterial({map:awningTexture(c),roughness:.8}));
}
function addBench(x,z,ry){
 const g=new THREE.Group();
 const wood=new THREE.MeshStandardMaterial({color:0x8a5a33,roughness:.85});
 const iron=new THREE.MeshStandardMaterial({color:0x2b3245,metalness:.7,roughness:.4});
 for(let i=0;i<3;i++){const slat=new THREE.Mesh(new THREE.BoxGeometry(2.2,.07,.16),wood);
   slat.position.set(0,.48,-.22+i*.22);g.add(slat);
   const back=new THREE.Mesh(new THREE.BoxGeometry(2.2,.14,.06),wood);
   back.position.set(0,.72+i*.2,-.34);back.rotation.x=-.18;g.add(back);}
 [-.95,.95].forEach(px=>{const leg=new THREE.Mesh(new THREE.BoxGeometry(.09,.48,.55),iron);
   leg.position.set(px,.24,0);g.add(leg);});
 g.position.set(x,.24,z);g.rotation.y=ry||0;detailGroup.add(g);
}
function addStreetProps(x,z){
 const r=Math.random();
 if(r<.34){ // planter with flowers
   const pot=new THREE.Mesh(new THREE.CylinderGeometry(.62,.48,.6,10),
     new THREE.MeshStandardMaterial({color:0x6d4c41,roughness:.9}));
   pot.position.set(x,.54,z);detailGroup.add(pot);
   const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(.62,1),
     new THREE.MeshStandardMaterial({color:0x1e7a46,flatShading:true}));
   bush.position.set(x,1.15,z);detailGroup.add(bush);
   for(let i=0;i<7;i++){const f=new THREE.Mesh(new THREE.SphereGeometry(.09,6,5),
     new THREE.MeshBasicMaterial({color:pick([0xff2e88,0xffb300,0xff5252,0xea80fc])}));
     f.position.set(x+rand(-.5,.5),rand(1.25,1.6),z+rand(-.5,.5));detailGroup.add(f);}
 }else if(r<.58){ // traffic cone
   const cone=new THREE.Mesh(new THREE.ConeGeometry(.3,.78,12),
     new THREE.MeshStandardMaterial({color:0xff6d00,roughness:.6}));
   cone.position.set(x,.39,z);detailGroup.add(cone);
   const band=new THREE.Mesh(new THREE.CylinderGeometry(.19,.23,.16,12),
     new THREE.MeshBasicMaterial({color:0xffffff}));band.position.set(x,.42,z);detailGroup.add(band);
 }else if(r<.8){ // bin
   const bin=new THREE.Mesh(new THREE.CylinderGeometry(.34,.3,.85,12),
     new THREE.MeshStandardMaterial({color:0x2e7d6b,metalness:.5,roughness:.5}));
   bin.position.set(x,.66,z);detailGroup.add(bin);
 }else{ // hydrant
   const hy=new THREE.Mesh(new THREE.CylinderGeometry(.2,.24,.62,10),
     new THREE.MeshStandardMaterial({color:0xd32f2f,roughness:.5}));
   hy.position.set(x,.55,z);detailGroup.add(hy);
   const top=new THREE.Mesh(new THREE.SphereGeometry(.2,10,8),
     new THREE.MeshStandardMaterial({color:0xffb300}));top.position.set(x,.92,z);detailGroup.add(top);
 }
}
function buildFerris(cx,cz){
 const g=new THREE.Group();g.position.set(cx,.24,cz);
 const steel=new THREE.MeshStandardMaterial({color:0xdfe6f2,metalness:.85,roughness:.3});
 const platform=new THREE.Mesh(new THREE.CylinderGeometry(15,16,.6,28),
   new THREE.MeshStandardMaterial({color:0x2a2f45,roughness:.8}));platform.position.y=.3;g.add(platform);
 [-1,1].forEach(s=>{const leg=new THREE.Mesh(new THREE.CylinderGeometry(.42,.55,24,10),steel);
   leg.position.set(s*6.5,11,0);leg.rotation.z=s*.3;g.add(leg);});
 ferrisWheel=new THREE.Group();ferrisWheel.position.y=19;g.add(ferrisWheel);
 const rim=new THREE.Mesh(new THREE.TorusGeometry(15,.34,10,56),
   new THREE.MeshBasicMaterial({color:0xff2e88}));ferrisWheel.add(rim);
 const rim2=new THREE.Mesh(new THREE.TorusGeometry(11.5,.18,8,44),
   new THREE.MeshBasicMaterial({color:0x00e5ff}));ferrisWheel.add(rim2);
 ferrisCabins=[];
 const cabCols=[0xffb300,0x00e5ff,0xff2e88,0x69f0ae,0xea80fc,0xff7043];
 for(let i=0;i<12;i++){const a=i/12*Math.PI*2;
   const spoke=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,15,6),steel);
   spoke.position.set(Math.cos(a)*7.5,Math.sin(a)*7.5,0);spoke.rotation.z=a+Math.PI/2;ferrisWheel.add(spoke);
   const cab=new THREE.Group();cab.position.set(Math.cos(a)*15,Math.sin(a)*15,0);
   const box=new THREE.Mesh(new THREE.BoxGeometry(2.5,2.3,2.3),
     new THREE.MeshStandardMaterial({color:cabCols[i%6],metalness:.3,roughness:.4,emissive:cabCols[i%6],emissiveIntensity:.22}));
   box.position.y=-1.7;cab.add(box);
   const roof=new THREE.Mesh(new THREE.ConeGeometry(1.9,.9,4),
     new THREE.MeshStandardMaterial({color:0xffffff,flatShading:true}));roof.position.y=-.15;roof.rotation.y=Math.PI/4;cab.add(roof);
   const gl=makeGlow(cabCols[i%6],4.6,.4);gl.position.y=-1.7;cab.add(gl);
   ferrisWheel.add(cab);ferrisCabins.push(cab);
   const bulb=new THREE.Mesh(new THREE.SphereGeometry(.26,8,6),
     new THREE.MeshBasicMaterial({color:0xfff59d}));
   bulb.position.set(Math.cos(a)*15,Math.sin(a)*15,.5);ferrisWheel.add(bulb);
 }
 const hub=new THREE.Mesh(new THREE.SphereGeometry(1.5,16,12),
   new THREE.MeshBasicMaterial({color:0xffd54f}));ferrisWheel.add(hub);
 const hubGlow=makeGlow(0xffb300,13,.5);ferrisWheel.add(hubGlow);
 const sign=new THREE.Mesh(new THREE.PlaneGeometry(13,8),posterMats[0]);
 sign.position.set(0,4.6,13.5);g.add(sign);
 scene.add(g);colliders.push({x:cx,z:cz,hw:8,hd:4});
}
function buildFountain(cx,cz){
 const g=new THREE.Group();g.position.set(cx,.24,cz);
 const stone=new THREE.MeshStandardMaterial({color:0x9aa7bd,roughness:.65,metalness:.15});
 const basin=new THREE.Mesh(new THREE.CylinderGeometry(9,9.8,1.5,28),stone);basin.position.y=.75;g.add(basin);
 const rim=new THREE.Mesh(new THREE.TorusGeometry(9,.42,10,36),stone);
 rim.rotation.x=Math.PI/2;rim.position.y=1.55;g.add(rim);
 const waterMat=new THREE.MeshStandardMaterial({color:0x1593c4,metalness:.75,roughness:.12,transparent:true,opacity:.92});
 waterMats.push(waterMat);
 const water=new THREE.Mesh(new THREE.CircleGeometry(8.6,28),waterMat);
 water.rotation.x=-Math.PI/2;water.position.y=1.42;g.add(water);
 const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.7,1.1,5.6,12),stone);pillar.position.y=3.6;g.add(pillar);
 const bowl=new THREE.Mesh(new THREE.CylinderGeometry(3.2,1.4,.8,20),stone);bowl.position.y=6.4;g.add(bowl);
 const orb=new THREE.Mesh(new THREE.SphereGeometry(.95,16,12),
   new THREE.MeshBasicMaterial({color:0x00e5ff}));orb.position.y=7.8;g.add(orb);
 const gl=makeGlow(0x00e5ff,11,.5);gl.position.y=7.8;g.add(gl);
 // animated jet particles
 const N=IS_TOUCH?260:520,pos=new Float32Array(N*3);
 for(let i=0;i<N;i++){pos[i*3]=cx;pos[i*3+1]=8;pos[i*3+2]=cz;}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 fountainPts=new THREE.Points(geo,new THREE.PointsMaterial({color:0xbdefff,size:.34,
   transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));
 fountainPts.userData={cx,cz,N,phase:new Float32Array(N).map(()=>Math.random())};
 scene.add(fountainPts);
 for(let i=0;i<6;i++){const a=i/6*Math.PI*2;addBench(cx+Math.cos(a)*13,cz+Math.sin(a)*13,-a+Math.PI/2);
   addTree(cx+Math.cos(a+.5)*16,cz+Math.sin(a+.5)*16);}
 scene.add(g);colliders.push({x:cx,z:cz,hw:9.5,hd:9.5});
}
function buildStatue(cx,cz){
 const g=new THREE.Group();g.position.set(cx,.24,cz);
 const stone=new THREE.MeshStandardMaterial({color:0x39415c,roughness:.6,metalness:.3});
 const base=new THREE.Mesh(new THREE.CylinderGeometry(7,8.4,2.2,8),stone);base.position.y=1.1;g.add(base);
 const plinth=new THREE.Mesh(new THREE.BoxGeometry(4.6,3.4,4.6),stone);plinth.position.y=3.9;g.add(plinth);
 const xMat=new THREE.MeshStandardMaterial({color:0xff2e88,metalness:.7,roughness:.22,emissive:0xff2e88,emissiveIntensity:.45});
 const xMat2=new THREE.MeshStandardMaterial({color:0x00e5ff,metalness:.7,roughness:.22,emissive:0x00e5ff,emissiveIntensity:.45});
 [-1,1].forEach((s,i)=>{const bar=new THREE.Mesh(new THREE.BoxGeometry(1.7,13,1.7),i?xMat2:xMat);
   bar.position.y=11.5;bar.rotation.z=s*.62;bar.castShadow=true;g.add(bar);});
 statueRing=new THREE.Mesh(new THREE.TorusGeometry(6.4,.3,10,44),
   new THREE.MeshBasicMaterial({color:0xffb300}));
 statueRing.position.y=11.5;statueRing.rotation.x=Math.PI/2.4;g.add(statueRing);
 const gl=makeGlow(0xff2e88,22,.42);gl.position.y=11.5;g.add(gl);
 const sign=new THREE.Mesh(new THREE.PlaneGeometry(11,6.8),posterMats[3]);
 sign.position.set(0,3.4,8.6);g.add(sign);
 for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
   const lamp=makeGlow(0xffd98a,4.5,.55);
   lamp.position.set(Math.cos(a)*11,2.6,Math.sin(a)*11);g.add(lamp);}
 scene.add(g);colliders.push({x:cx,z:cz,hw:7.5,hd:7.5});
}
function buildBridge(cx,cz){
 const g=new THREE.Group();g.position.set(cx,.24,cz);
 const waterMat=new THREE.MeshStandardMaterial({color:0x0e6e9e,metalness:.8,roughness:.1,transparent:true,opacity:.95});
 waterMats.push(waterMat);
 const pond=new THREE.Mesh(new THREE.CircleGeometry(17,30),waterMat);
 pond.rotation.x=-Math.PI/2;pond.scale.set(1.35,.85,1);pond.position.y=.18;g.add(pond);
 const deckMat=new THREE.MeshStandardMaterial({color:0xb03a2e,roughness:.6,metalness:.25});
 const railMat=new THREE.MeshStandardMaterial({color:0xf2e3c6,roughness:.5});
 for(let i=0;i<13;i++){const t=i/12,x=-17+t*34,y=1+Math.sin(t*Math.PI)*3.4;
   const seg=new THREE.Mesh(new THREE.BoxGeometry(3.1,.5,5.4),deckMat);
   seg.position.set(x,y,0);seg.rotation.z=Math.cos(t*Math.PI)*.34;g.add(seg);
   [-2.55,2.55].forEach(z=>{const post=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,1.5,6),railMat);
     post.position.set(x,y+.85,z);g.add(post);});
   if(i%3===0){const gl=makeGlow(0xffd98a,4.2,.55);gl.position.set(x,y+2.1,0);g.add(gl);
     const bulb=new THREE.Mesh(new THREE.SphereGeometry(.24,8,6),
       new THREE.MeshBasicMaterial({color:0xffe9a8}));bulb.position.set(x,y+2.1,0);g.add(bulb);}
 }
 for(let i=0;i<10;i++)addTree(cx+rand(-21,21),cz+pick([-1,1])*rand(13,20));
 scene.add(g);colliders.push({x:cx,z:cz,hw:18,hd:5});
}
function spawnParticles(){
 // ambient dust / fireflies drifting around the player
 const N=IS_TOUCH?160:340,pos=new Float32Array(N*3);
 for(let i=0;i<N;i++){pos[i*3]=rand(-70,70);pos[i*3+1]=rand(.4,16);pos[i*3+2]=rand(-70,70);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 dustPts=new THREE.Points(geo,new THREE.PointsMaterial({color:0xffe6a8,size:.22,
   transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}));
 scene.add(dustPts);
 // crash sparks pool
 const M=260,spos=new Float32Array(M*3);
 for(let i=0;i<M;i++)spos[i*3+1]=-50;
 const sgeo=new THREE.BufferGeometry();sgeo.setAttribute('position',new THREE.BufferAttribute(spos,3));
 sparkPts=new THREE.Points(sgeo,new THREE.PointsMaterial({color:0xffc266,size:.3,
   transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
 sparkVel=new Float32Array(M*3);sparkLife=new Float32Array(M);
 sparkPts.userData={M,next:0};scene.add(sparkPts);
}
function spawnSparks(pos,n){
 if(!sparkPts||!S.effects)return;
 const arr=sparkPts.geometry.attributes.position.array,M=sparkPts.userData.M;
 for(let k=0;k<(n||26);k++){const i=sparkPts.userData.next;
   sparkPts.userData.next=(i+1)%M;
   arr[i*3]=pos.x+rand(-.6,.6);arr[i*3+1]=rand(.4,1.3);arr[i*3+2]=pos.z+rand(-.6,.6);
   sparkVel[i*3]=rand(-7,7);sparkVel[i*3+1]=rand(3,10);sparkVel[i*3+2]=rand(-7,7);
   sparkLife[i]=rand(.35,.85);}
 sparkPts.geometry.attributes.position.needsUpdate=true;
}
function updateArt(dt,t){
 if(ferrisWheel){ferrisWheel.rotation.z+=dt*.14;
   ferrisCabins.forEach(c=>c.rotation.z=-ferrisWheel.rotation.z);}
 if(statueRing){statueRing.rotation.z+=dt*.5;statueRing.rotation.x=Math.PI/2.4+Math.sin(t*.7)*.22;}
 clouds.forEach(c=>{c.position.x+=c.userData.speed*dt;
   if(c.position.x>980)c.position.x=-980;
   c.material.opacity=c.userData.base*(.35+dayFactor*.75);});
 if(fountainPts&&fxGroup.visible){
   const{ cx,cz,N,phase }=fountainPts.userData;
   const arr=fountainPts.geometry.attributes.position.array;
   for(let i=0;i<N;i++){const ph=(phase[i]+t*.42)%1,a=phase[i]*Math.PI*47;
     const r=ph*7.6;
     arr[i*3]=cx+Math.cos(a)*r;
     arr[i*3+1]=8.1+Math.sin(ph*Math.PI)*3.4-ph*6.4;
     arr[i*3+2]=cz+Math.sin(a)*r;}
   fountainPts.geometry.attributes.position.needsUpdate=true;
 }
 const pos=S.mode==='car'?playerCar.position:player.position;
 if(dustPts){dustPts.position.set(pos.x,0,pos.z);
   dustPts.rotation.y=t*.014;
   dustPts.material.opacity=.14+(1-dayFactor)*.55;}
 if(sparkPts){const arr=sparkPts.geometry.attributes.position.array;let any=false;
   for(let i=0;i<sparkLife.length;i++){if(sparkLife[i]<=0)continue;any=true;
     sparkLife[i]-=dt;
     sparkVel[i*3+1]-=22*dt;
     arr[i*3]+=sparkVel[i*3]*dt;arr[i*3+1]+=sparkVel[i*3+1]*dt;arr[i*3+2]+=sparkVel[i*3+2]*dt;
     if(arr[i*3+1]<.08){arr[i*3+1]=.08;sparkVel[i*3+1]*=-.45;}
     if(sparkLife[i]<=0)arr[i*3+1]=-50;}
   if(any)sparkPts.geometry.attributes.position.needsUpdate=true;}
 // neon signs breathe / flicker, brighter at night
 const neonBoost=.72+(1-dayFactor)*.75;
 neonMats.forEach((n,i)=>{const flick=(Math.sin(t*23+i*7.3)>.965)?.35:1;
   n.mat.color.copy(n.base).multiplyScalar(neonBoost*flick);});
 glowMats.forEach(g=>{g.mat.opacity=g.base*(.38+(1-dayFactor)*.85);});
 if(puddleMat)puddleMat.opacity=.1+(1-dayFactor)*.3+(S.rain?.28:0);
 waterMats.forEach((m,i)=>{if(m.emissive)m.emissive.setHex(0x0a3550);
   m.emissiveIntensity=.25+Math.sin(t*1.7+i)*.1+(1-dayFactor)*.3;});
}

function buildCity(){
 scene=new THREE.Scene();
 scene.fog=new THREE.Fog(0x1a2340,110,620);
 fxGroup=new THREE.Group();detailGroup=new THREE.Group();cloudGroup=new THREE.Group();
 scene.add(fxGroup);scene.add(detailGroup);scene.add(cloudGroup);
 artMats();
 camera=new THREE.PerspectiveCamera(S.fov,viewW()/viewH(),.1,1600);
 renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:!IS_TOUCH,powerPreference:'high-performance'});
 renderer.setSize(viewW(),viewH());
 renderer.toneMapping=THREE.ACESFilmicToneMapping; // filmic colour grade
 renderer.toneMappingExposure=1.08;
 if(THREE.sRGBEncoding!==undefined)renderer.outputEncoding=THREE.sRGBEncoding;
 applyQuality();
 renderer.shadowMap.enabled=S.shadows;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 hemi=new THREE.HemisphereLight(0xbfd9ff,0x2a2135,.75);scene.add(hemi);
 sun=new THREE.DirectionalLight(0xffe3b3,1.15);sun.castShadow=true;
 sun.shadow.mapSize.set(IS_TOUCH?1024:2048,IS_TOUCH?1024:2048);
 sun.shadow.camera.left=-160;sun.shadow.camera.right=160;sun.shadow.camera.top=160;sun.shadow.camera.bottom=-160;
 sun.shadow.camera.far=700;sun.shadow.bias=-0.0006;sun.shadow.normalBias=1.6;
 if('radius' in sun.shadow)sun.shadow.radius=3;
 scene.add(sun);scene.add(sun.target);
 moonLight=new THREE.DirectionalLight(0x8fb4ff,.0);scene.add(moonLight);
 // sky dome
 skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
  uniforms:{top:{value:new THREE.Color(0x2a4d8f)},bot:{value:new THREE.Color(0xff9a5c)},
    sunDir:{value:new THREE.Vector3(0,.4,.6)},sunCol:{value:new THREE.Color(0xffe0b0)}},
  vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 top;uniform vec3 bot;uniform vec3 sunDir;uniform vec3 sunCol;varying vec3 vP;
   void main(){vec3 d=normalize(vP);float h=clamp(d.y*1.55+.22,0.,1.);
   vec3 col=mix(bot,top,pow(h,1.3));
   float band=pow(1.-abs(d.y),6.);col+=bot*band*1.05;               // horizon haze / dusk band
   col+=vec3(.08,.05,.15)*pow(max(d.y,0.),3.);
   float sd=max(dot(d,normalize(sunDir)),0.);
   col+=sunCol*pow(sd,900.)*3.2;                                    // sun disc
   col+=sunCol*pow(sd,90.)*.85;                                     // inner halo
   col+=sunCol*pow(sd,7.)*.30;                                      // atmospheric scatter
   col=mix(col,bot*.92,pow(1.-max(d.y,0.),9.)*.55);                 // ground haze blend
   gl_FragColor=vec4(col,1.);}`});
 scene.add(new THREE.Mesh(new THREE.SphereGeometry(1100,24,14),skyMat));
 // stars
 const starGeo=new THREE.BufferGeometry();const sp=[];
 for(let i=0;i<900;i++){const a=rand(0,Math.PI*2),e=rand(.08,1.4),r=1000;
   sp.push(Math.cos(a)*Math.cos(e)*r,Math.sin(e)*r,Math.sin(a)*Math.cos(e)*r);}
 starGeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
 window._stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xffffff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0}));
 scene.add(window._stars);
 // drifting blended clouds
 const cloudN=IS_TOUCH?14:26;
 for(let i=0;i<cloudN;i++){
   const m=new THREE.SpriteMaterial({map:cloudTexture(),transparent:true,opacity:.4,depthWrite:false});
   const cl=new THREE.Sprite(m);
   cl.position.set(rand(-900,900),rand(190,340),rand(-900,900));
   const sc=rand(200,420);cl.scale.set(sc,sc*.42,1);
   cl.userData={speed:rand(1.2,3.4),base:rand(.3,.55)};
   cloudGroup.add(cl);clouds.push(cl);
 }
 sunSprite=makeGlow(0xffd27a,190,.85);scene.add(sunSprite);
 moonSprite=makeGlow(0xcfe2ff,95,.7);scene.add(moonSprite);
 // ground / roads
 const roadTex=roadTexture();
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(WORLD*2.4,WORLD*2.4),
   new THREE.MeshStandardMaterial({map:roadTex.map,bumpMap:roadTex.bump,bumpScale:.6,
     roughness:S.rain?.24:.42,metalness:.18,envMapIntensity:.9})); // wet-look asphalt, env sheen
 window._groundMat=ground.material;
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
 const swTex=tileTexture('#4a5268','rgba(0,0,0,.45)',7);
 const sidewalkMat=new THREE.MeshStandardMaterial({map:swTex.map,bumpMap:swTex.bump,bumpScale:.35,roughness:.88,metalness:.04});
 const grassMat=new THREE.MeshStandardMaterial({map:grassTexture(),roughness:1});
 const half=WORLD/2;
 { // centre dashes: one InstancedMesh (was ~1100 meshes)
   const dashGeo=new THREE.PlaneGeometry(.35,3.4);
   const dashMat=new THREE.MeshBasicMaterial({color:0xf7d154});
   const spots=[];
   for(let i=-4;i<=4;i++)for(let d=-half;d<half;d+=8){spots.push([i*BLOCK,d,0]);spots.push([d,i*BLOCK,Math.PI/2]);}
   const inst=new THREE.InstancedMesh(dashGeo,dashMat,spots.length);
   const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),one=new THREE.Vector3(1,1,1);
   spots.forEach((sp,i)=>{e.set(-Math.PI/2,0,sp[2]);q.setFromEuler(e);v.set(sp[0],.02,sp[1]);
     m4.compose(v,q,one);inst.setMatrixAt(i,m4);});
   scene.add(inst);
   // zebra crossings at every intersection, instanced
   const cw=new THREE.InstancedMesh(new THREE.PlaneGeometry(ROAD,ROAD),
     new THREE.MeshBasicMaterial({map:crosswalkTexture(),transparent:true,opacity:.9,depthWrite:false}),81);
   let ci=0;
   for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
     e.set(-Math.PI/2,0,0);q.setFromEuler(e);v.set(i*BLOCK,.025,j*BLOCK);
     m4.compose(v,q,one);cw.setMatrixAt(ci++,m4);}
   scene.add(cw);
   // wet puddles reflecting neon (fake reflection: tinted additive discs)
   puddleMat=new THREE.MeshBasicMaterial({transparent:true,opacity:.22,
     blending:THREE.AdditiveBlending,depthWrite:false});
   const pudN=IS_TOUCH?70:130;
   const pud=new THREE.InstancedMesh(new THREE.CircleGeometry(1,18),puddleMat,pudN);
   const pudCols=[0xff2e88,0x00e5ff,0xffb300,0x7c9eff,0x69f0ae];
   for(let i=0;i<pudN;i++){
     const vert=Math.random()<.5;
     const px=vert?roadCoord()+rand(-6,6):rand(-250,250);
     const pz=vert?rand(-250,250):roadCoord()+rand(-6,6);
     e.set(-Math.PI/2,0,rand(0,3));q.setFromEuler(e);v.set(px,.03,pz);
     m4.compose(v,q,new THREE.Vector3(rand(1.6,4.6),rand(1,2.6),1));
     pud.setMatrixAt(i,m4);pud.setColorAt(i,new THREE.Color(pick(pudCols)));}
   if(pud.instanceColor)pud.instanceColor.needsUpdate=true;
   fxGroup.add(pud);
   // edge lines + lane arrows + manholes (instanced, worn paint)
   const edgeSpots=[];
   for(let i=-4;i<=4;i++)for(const off of[-ROAD/2+.7,ROAD/2-.7])
     for(let d=-half;d<half;d+=16){edgeSpots.push([i*BLOCK+off,d,0]);edgeSpots.push([d,i*BLOCK+off,Math.PI/2]);}
   const edges=new THREE.InstancedMesh(new THREE.PlaneGeometry(.28,15.4),
     new THREE.MeshBasicMaterial({color:0xe8ecf2,transparent:true,opacity:.5,depthWrite:false}),edgeSpots.length);
   edgeSpots.forEach((sp,i)=>{e.set(-Math.PI/2,0,sp[2]);q.setFromEuler(e);v.set(sp[0],.022,sp[1]);
     m4.compose(v,q,one);edges.setMatrixAt(i,m4);});
   scene.add(edges);
   const arrowC=document.createElement('canvas');arrowC.width=64;arrowC.height=128;
   const ax=arrowC.getContext('2d');ax.fillStyle='rgba(245,248,252,.92)';
   ax.fillRect(26,44,12,78);ax.beginPath();ax.moveTo(6,48);ax.lineTo(32,4);ax.lineTo(58,48);ax.fill();
   noiseOn(ax,64,128,500,.5,false);
   const arrows=new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6,5.2),
     new THREE.MeshBasicMaterial({map:canvasTex(arrowC),transparent:true,opacity:.75,depthWrite:false}),81*2);
   let ai=0;
   for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
     e.set(-Math.PI/2,0,0);q.setFromEuler(e);v.set(i*BLOCK+4.4,.024,j*BLOCK-15);
     m4.compose(v,q,one);arrows.setMatrixAt(ai++,m4);
     e.set(-Math.PI/2,0,Math.PI/2);q.setFromEuler(e);v.set(i*BLOCK-15,.024,j*BLOCK-4.4);
     m4.compose(v,q,one);arrows.setMatrixAt(ai++,m4);}
   scene.add(arrows);
   const mhN=IS_TOUCH?60:110;
   const manholes=new THREE.InstancedMesh(new THREE.CircleGeometry(.62,16),
     new THREE.MeshStandardMaterial({color:0x2b2f38,metalness:.65,roughness:.55}),mhN);
   for(let i=0;i<mhN;i++){const vert=Math.random()<.5;
     e.set(-Math.PI/2,0,rand(0,3));q.setFromEuler(e);
     v.set(vert?roadCoord()+rand(-6,6):rand(-250,250),.028,vert?rand(-250,250):roadCoord()+rand(-6,6));
     m4.compose(v,q,one);manholes.setMatrixAt(i,m4);}
   detailGroup.add(manholes);
 }
 // blocks + buildings + landmark corners
 const palettes=['#2b3350','#3a2e4f','#243447','#40342a','#2e4038','#4a2c3a','#26324a','#33264a'];
 const textures=palettes.map(c=>buildingTexture(c,.55));
 const roofMat=new THREE.MeshStandardMaterial({color:0x171c2b,roughness:1});
 const LANDMARKS={'3,3':'ferris','-4,3':'fountain','3,-4':'statue','-4,-4':'bridge'};
 for(let bx=-4;bx<4;bx++)for(let bz=-4;bz<4;bz++){
   const cx=bx*BLOCK+BLOCK/2,cz=bz*BLOCK+BLOCK/2;
   const lm=LANDMARKS[bx+','+bz];
   const isPark=!!lm||Math.random()<.12;
   const pad=new THREE.Mesh(new THREE.BoxGeometry(BLOCK-ROAD,.24,BLOCK-ROAD),isPark?grassMat:sidewalkMat);
   pad.position.set(cx,.12,cz);pad.receiveShadow=true;scene.add(pad);
   if(lm==='ferris'){buildFerris(cx,cz);continue;}
   if(lm==='fountain'){buildFountain(cx,cz);continue;}
   if(lm==='statue'){buildStatue(cx,cz);continue;}
   if(lm==='bridge'){buildBridge(cx,cz);continue;}
   if(isPark){
     const pathMat=new THREE.MeshStandardMaterial({color:0xcbb98a,roughness:1});
     [[BLOCK-ROAD,4.5,0,0],[4.5,BLOCK-ROAD,0,0]].forEach(q=>{
       const path=new THREE.Mesh(new THREE.PlaneGeometry(q[0],q[1]),pathMat);
       path.rotation.x=-Math.PI/2;path.position.set(cx,.26,cz);detailGroup.add(path);});
     for(let t=0;t<9;t++)addTree(cx+rand(-19,19),cz+rand(-19,19));
     const pondMat=new THREE.MeshStandardMaterial({color:0x1b8fbf,metalness:.75,roughness:.12});
     waterMats.push(pondMat);
     const pond=new THREE.Mesh(new THREE.CircleGeometry(7,24),pondMat);
     pond.rotation.x=-Math.PI/2;pond.position.set(cx,.27,cz);scene.add(pond);
     const pondGlow=makeGlow(0x00b4d8,17,.3);pondGlow.position.set(cx,1.2,cz);fxGroup.add(pondGlow);
     for(let bch=0;bch<4;bch++){const a=bch/4*Math.PI*2;
       addBench(cx+Math.cos(a)*11,cz+Math.sin(a)*11,-a+Math.PI/2);}
     for(let f=0;f<22;f++){const fl=new THREE.Mesh(new THREE.SphereGeometry(.13,6,5),
       new THREE.MeshBasicMaterial({color:pick([0xff2e88,0xffb300,0xffffff,0xea80fc])}));
       fl.position.set(cx+rand(-20,20),.42,cz+rand(-20,20));detailGroup.add(fl);}
     continue;
   }
   const n=randi(2,4);
   for(let k=0;k<n;k++){
     const w=rand(11,19),d=rand(11,19),h=rand(16,74)*(1-Math.max(Math.abs(bx),Math.abs(bz))*.1);
     const x=cx+rand(-13,13),z=cz+rand(-13,13);
     const tex=pick(textures);
     const side=new THREE.MeshStandardMaterial({map:tex.map,bumpMap:tex.bump,bumpScale:.8,emissive:0xffffff,emissiveMap:tex.map,emissiveIntensity:.3,roughness:.68,metalness:.14,envMapIntensity:.55});
     const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),[side,side,roofMat,roofMat,side,side]);
     b.position.set(x,h/2+.2,z);b.castShadow=true;b.receiveShadow=true;scene.add(b);
     buildings.push(b);colliders.push({x,z,hw:w/2,hd:d/2});
     const parapet=new THREE.Mesh(new THREE.BoxGeometry(w+.7,.85,d+.7),
       new THREE.MeshStandardMaterial({color:0x232b42,roughness:.8}));
     parapet.position.set(x,h+.55,z);parapet.castShadow=true;detailGroup.add(parapet);
     const plinth=new THREE.Mesh(new THREE.BoxGeometry(w+.9,1.1,d+.9),
       new THREE.MeshStandardMaterial({color:0x2c3449,roughness:.9}));
     plinth.position.set(x,.55,z);plinth.receiveShadow=true;detailGroup.add(plinth);
     const doorGlass=new THREE.Mesh(new THREE.BoxGeometry(3.4,3.1,.18),
       new THREE.MeshPhysicalMaterial({map:glassTexture(),color:0xd6ecff,roughness:.08,metalness:.1,clearcoat:1,envMapIntensity:1.4}));
     doorGlass.position.set(x,1.75,z+d/2+.55);detailGroup.add(doorGlass);
     addBlob(detailGroup,w+3.4,d+3.4,.26,.5).position.set(x,.26,z); // base AO
     // rooftop detail: AC boxes, water tower, antenna with beacon
     if(Math.random()<.75){const unit=new THREE.Mesh(new THREE.BoxGeometry(rand(2,4),rand(1,1.8),rand(2,3.4)),
       new THREE.MeshStandardMaterial({color:0x4a5468,roughness:.8}));
       unit.position.set(x+rand(-w/4,w/4),h+.9,z+rand(-d/4,d/4));detailGroup.add(unit);}
     if(Math.random()<.3){const tower=new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.9,3.2,12),
       new THREE.MeshStandardMaterial({color:0x7a4a2b,roughness:.85}));
       tower.position.set(x,h+2.4,z);detailGroup.add(tower);
       const cone=new THREE.Mesh(new THREE.ConeGeometry(2.1,1.2,12),
       new THREE.MeshStandardMaterial({color:0x3a2a1a}));cone.position.set(x,h+4.6,z);detailGroup.add(cone);}
     if(Math.random()<.4){const ant=new THREE.Mesh(new THREE.CylinderGeometry(.06,.1,rand(5,9),6),
       new THREE.MeshStandardMaterial({color:0x222838}));
       ant.position.set(x+rand(-3,3),h+3.4,z+rand(-3,3));detailGroup.add(ant);
       const beaconDot=new THREE.Mesh(new THREE.SphereGeometry(.22,8,6),
         new THREE.MeshBasicMaterial({color:0xff2244}));
       beaconDot.position.copy(ant.position);beaconDot.position.y+=3.6;detailGroup.add(beaconDot);
       neonMats.push({mat:beaconDot.material,base:new THREE.Color(0xff2244)});}
     // shopfront awning + glow
     const awn=new THREE.Mesh(new THREE.BoxGeometry(w*.82,.16,2.6),pick(awningMats));
     awn.position.set(x,3.6,z+d/2+1.25);awn.rotation.x=.32;detailGroup.add(awn);
     const shopGlow=makeGlow(0xffc266,w*.95,.34);shopGlow.position.set(x,2.2,z+d/2+1.6);fxGroup.add(shopGlow);
     // neon sign (horizontal or vertical) with fake bloom
     if(Math.random()<.55){
       const col=pick([0xff2e88,0x00e5ff,0xffb300,0x7c4dff,0x00e676,0xff5252]);
       const vertical=Math.random()<.4;
       const sign=new THREE.Mesh(new THREE.BoxGeometry(vertical?.9:rand(3.5,7.5),vertical?rand(5,9):1.1,.25),
         new THREE.MeshBasicMaterial({color:col}));
       sign.position.set(x+rand(-w/4,w/4),vertical?rand(8,15):rand(4.6,8),z+d/2+.22);
       scene.add(sign);props.push(sign);
       neonMats.push({mat:sign.material,base:new THREE.Color(col)});
       const sg=makeGlow(col,vertical?8:10,.5);sg.position.copy(sign.position);sg.position.z+=.8;fxGroup.add(sg);
     }
     // original XIFAN billboard on taller blocks
     if(h>34&&Math.random()<.42){
       const bb=new THREE.Mesh(new THREE.PlaneGeometry(rand(10,14),rand(6,8.5)),pick(posterMats));
       bb.position.set(x,h*.72,z+d/2+.3);detailGroup.add(bb);
       const frame=new THREE.Mesh(new THREE.BoxGeometry(bb.geometry.parameters.width+.5,bb.geometry.parameters.height+.5,.18),
         new THREE.MeshStandardMaterial({color:0x1a2030,metalness:.6,roughness:.4}));
       frame.position.set(x,h*.72,z+d/2+.12);detailGroup.add(frame);
       const bg=makeGlow(0xffffff,13,.2);bg.position.set(x,h*.72,z+d/2+1.4);fxGroup.add(bg);
     }
   }
   // sidewalk props around the block
   for(let sp=0;sp<3;sp++)addStreetProps(cx+pick([-1,1])*(BLOCK/2-ROAD/2-1.6),cz+rand(-19,19));
 }
 // street lights (instanced) + trees + props along roads
 {
   const spots=[];
   for(let i=-4;i<=4;i++)for(let d=-half+16;d<half;d+=32){
     spots.push([i*BLOCK+ROAD/2+1,d]);spots.push([d,i*BLOCK+ROAD/2+1]);
     if(Math.random()<.6)addTree(i*BLOCK-ROAD/2-2.2,d+rand(-6,6));
     if(Math.random()<.3)addStreetProps(i*BLOCK-ROAD/2-1.4,d+rand(-8,8));
   }
   const m4=new THREE.Matrix4();
   const poles=new THREE.InstancedMesh(new THREE.CylinderGeometry(.09,.13,6.4,7),
     new THREE.MeshStandardMaterial({color:0x39415c,metalness:.7,roughness:.4}),spots.length);
   const bulbs=new THREE.InstancedMesh(new THREE.SphereGeometry(.3,9,7),
     new THREE.MeshBasicMaterial({color:0xffd98a}),spots.length);
   spots.forEach((sp,i)=>{
     m4.makeTranslation(sp[0],3.2,sp[1]);poles.setMatrixAt(i,m4);
     m4.makeTranslation(sp[0],6.5,sp[1]);bulbs.setMatrixAt(i,m4);
     if(i%2===0){const gl=makeGlow(0xffc266,5.2,.5);gl.position.set(sp[0],6.5,sp[1]);fxGroup.add(gl);}
   });
   scene.add(poles);scene.add(bulbs);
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
 spawnActors();spawnPickups();spawnParticles();
 applyEnvMap(scene); // PBR-ish reflections on paint/glass/chrome/water/buildings
}
function addTree(x,z){
 const kind=Math.random();
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.2,.34,kind<.3?4.4:2.6,8),
   new THREE.MeshStandardMaterial({map:barkTexture(),color:0x9a7a58,roughness:.95,bumpMap:barkTexture(),bumpScale:.5}));
 trunk.position.set(x,(kind<.3?4.4:2.6)/2,z);trunk.castShadow=true;scene.add(trunk);
 if(kind<.3){ // palm
   trunk.rotation.z=rand(-.09,.09);
   for(let i=0;i<7;i++){const a=i/7*Math.PI*2;
     const frond=new THREE.Mesh(new THREE.ConeGeometry(.5,3.6,5),
       new THREE.MeshStandardMaterial({color:0x1e9e57,flatShading:true}));
     frond.position.set(x+Math.cos(a)*1.5,5.1,z+Math.sin(a)*1.5);
     frond.rotation.set(Math.sin(a)*1.15,0,-Math.cos(a)*1.15);scene.add(frond);}
   const coco=new THREE.Mesh(new THREE.SphereGeometry(.34,8,6),
     new THREE.MeshStandardMaterial({color:0x6d4c41}));coco.position.set(x,4.55,z);scene.add(coco);
 }else if(kind<.55){ // pine
   [2.2,1.7,1.15].forEach((r,i)=>{
     const cone=new THREE.Mesh(new THREE.ConeGeometry(r,2.6,9),
       new THREE.MeshStandardMaterial({color:pick([0x14532d,0x166534,0x1b6b3a]),flatShading:true}));
     cone.position.set(x,3.1+i*1.5,z);cone.castShadow=true;scene.add(cone);});
 }else{ // round canopy, two-tone blobs
   const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(rand(1.7,2.6),1),
     new THREE.MeshStandardMaterial({map:leafTexture(),color:pick([0x9fd8ae,0xbfe8c8,0x8fd0a0]),roughness:.95,flatShading:true}));
   leaf.position.set(x,4.1,z);leaf.castShadow=true;scene.add(leaf);
   const leaf2=new THREE.Mesh(new THREE.IcosahedronGeometry(rand(.9,1.4),1),
     new THREE.MeshStandardMaterial({map:leafTexture(),color:pick([0xc8f0c8,0xffc4d6,0xffe0a8]),roughness:.95,flatShading:true}));
   leaf2.position.set(x+rand(-1.1,1.1),4.9,z+rand(-1.1,1.1));scene.add(leaf2);
   const leaf3=new THREE.Mesh(new THREE.IcosahedronGeometry(rand(.8,1.2),1),
     new THREE.MeshStandardMaterial({map:leafTexture(),color:0xa8dcb2,roughness:.95,flatShading:true}));
   leaf3.position.set(x+rand(-1.5,1.5),3.4,z+rand(-1.5,1.5));scene.add(leaf3);
   addBlob(scene,4.6,4.6,.28,.55).position.set(x,.28,z);
 }
 colliders.push({x,z,hw:.5,hd:.5});
}
function roadCoord(){return randi(-4,4)*BLOCK;}
function spawnActors(){
 player=makePerson(0xff2e88,0x1a2340,true);player.position.set(4,0,10);scene.add(player);
 player.userData={heading:0,speed:0,walkPhase:0};
 playerCar=makeCar(0xffb300,false,true);playerCar.position.set(4.5,0,2);scene.add(playerCar);
 playerCar.userData={heading:0,speed:0,steer:0,parked:true};
 { // animated driver door for enter/exit
   const door=new THREE.Group();door.position.set(-1.04,.78,.95);door.name='doorL';
   const panel=new THREE.Mesh(new THREE.BoxGeometry(.07,.66,1.5),
     new THREE.MeshPhysicalMaterial({color:0xffb300,metalness:.25,roughness:.34,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.35}));
   panel.position.z=-.75;door.add(panel);
   const win=new THREE.Mesh(new THREE.BoxGeometry(.06,.42,1.3),
     new THREE.MeshPhysicalMaterial({map:glassTexture(),color:0xbfd9ee,metalness:.1,roughness:.06,clearcoat:1,envMapIntensity:1.6}));
   win.position.set(0,.52,-.72);door.add(win);
   playerCar.add(door);
 }
 charState=XIFAN.Character.create();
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
const GRADES={
 neon:{exp:1.1,sat:1.28,con:1.1,bri:1.0,grain:.16,tint:[1,.96,1.06]},
 golden:{exp:1.16,sat:1.22,con:1.04,bri:1.03,grain:.1,tint:[1.1,.97,.82]},
 cine:{exp:.98,sat:.82,con:1.18,bri:.98,grain:.22,tint:[.94,1.02,1.08]},
 vivid:{exp:1.12,sat:1.5,con:1.12,bri:1.04,grain:.06,tint:[1.02,1.02,1.02]}};
function applyGrade(){
 const g=GRADES[S.grade]||GRADES.neon;
 document.body.dataset.grade=S.grade;
 const cvs=$('game');
 const low=S.quality==='low';
 cvs.style.filter=`saturate(${low?1+(g.sat-1)*.6:g.sat}) contrast(${g.con}) brightness(${g.bri})`;
 const grain=$('grain');
 if(grain)grain.style.opacity=(S.effects&&!low)?g.grain:0;
 if(renderer)renderer.toneMappingExposure=g.exp*(0.82+dayFactor*.32);
}
function applyQuality(){
 const dpr=devicePixelRatio||1;
 const pr={low:Math.min(dpr,1.25),medium:Math.min(dpr,1.6),high:Math.min(dpr,2),ultra:Math.min(dpr,2.5)}[S.quality];
 if(renderer){renderer.setPixelRatio(pr);
   const maxAniso=renderer.capabilities.getMaxAnisotropy?renderer.capabilities.getMaxAnisotropy():4;
   const aniso={low:2,medium:4,high:8,ultra:16}[S.quality];
   scene&&scene.traverse(o=>{if(o.material)(Array.isArray(o.material)?o.material:[o.material])
     .forEach(m=>{if(m.map){m.map.anisotropy=Math.min(aniso,maxAniso);m.map.needsUpdate=true;}});});}
 if(sun){sun.castShadow=S.shadows&&S.quality!=='low';
   const sm={low:1024,medium:IS_TOUCH?1024:2048,high:2048,ultra:4096}[S.quality];
   if(sun.shadow.mapSize.x!==sm){sun.shadow.mapSize.set(sm,sm);
     if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
   const ext={low:110,medium:150,high:180,ultra:220}[S.quality];
   sun.shadow.camera.left=-ext;sun.shadow.camera.right=ext;
   sun.shadow.camera.top=ext;sun.shadow.camera.bottom=-ext;
   sun.shadow.camera.updateProjectionMatrix();}
 if(renderer)renderer.shadowMap.enabled=S.shadows&&S.quality!=='low';
 const envK={low:.45,medium:.8,high:1.05,ultra:1.25}[S.quality];
 envMats.forEach(m=>{if(m.userData._envBase===undefined)m.userData._envBase=m.envMapIntensity;
   m.envMapIntensity=m.userData._envBase*envK;});
 const fx=S.effects&&S.quality!=='low';
 if(fxGroup)fxGroup.visible=fx;
 if(detailGroup)detailGroup.visible=S.quality!=='low';
 if(cloudGroup)cloudGroup.visible=S.quality!=='low';
 if(dustPts)dustPts.visible=fx;
 if(fountainPts)fountainPts.visible=fx;
 if(scene&&scene.fog)scene.fog.far=S.rain?300:{low:430,medium:620,high:820,ultra:980}[S.quality];
 applyGrade();
}

/* ---------- gameplay ---------- */
function toast(msg,color){const t=$('toast');t.textContent=msg;t.style.color=color||'#7CFC9A';
 t.style.opacity=1;clearTimeout(t._h);t._h=setTimeout(()=>t.style.opacity=0,2200);}
function prompt(msg){const p=$('prompt');p.textContent=msg||'';p.style.opacity=msg?1:0;}
function addMoney(n){S.money+=n;$('money').textContent='$'+S.money.toLocaleString();}
function addWanted(n){XIFAN.WantedSystem.add(S,n);renderStars();}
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
 S.mode='foot';enterAnim=null;player.visible=true;player.position.y=0;charState.y=0;charState.vy=0;charState.velX=charState.velZ=0;const _d=playerCar.getObjectByName('doorL');if(_d)_d.rotation.y=0;$('wasted').classList.add('hidden');$('pause').classList.add('hidden');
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
 if(Math.abs(x)<.07)x=0;if(Math.abs(y)<.07)y=0;
 return{x,y};
}
let crashCooldown=0;
function updatePlayer(dt){
 const inp=inputVec();
 if(S.mode==='enter'||S.mode==='exit'){
   // animated door enter/exit (0.45s): walk to door, door swings, settle in/out
   const a=enterAnim;a.t+=dt/.45;const k=Math.min(1,a.t);
   const ease=k*k*(3-2*k);
   player.position.x=a.fx+(a.tx-a.fx)*ease;
   player.position.z=a.fz+(a.tz-a.fz)*ease;
   player.position.y=Math.sin(k*Math.PI)*.12;
   player.rotation.y=a.heading;
   const door=playerCar.getObjectByName('doorL');
   if(door)door.rotation.y=-Math.sin(k*Math.PI)*.95;
   charState.walkPhase+=dt*10;
   player.userData.legs[0].rotation.x=Math.sin(charState.walkPhase)*.6;
   player.userData.legs[1].rotation.x=-Math.sin(charState.walkPhase)*.6;
   prompt(S.mode==='enter'?'🚗 Getting in…':'🚶 Getting out…');
   if(k>=1){
     if(door)door.rotation.y=0;
     player.position.y=0;enterAnim=null;
     if(S.mode==='enter'){S.mode='car';player.visible=false;toast('🚗 Let\'s ride','#00e5ff');}
     else{S.mode='foot';player.visible=true;}
     prompt('');
   }
 }else if(S.mode==='foot'){
   const sprint=keys.ShiftLeft||keys.ShiftRight;
   const camYaw=Math.atan2(camera.position.x-player.position.x,camera.position.z-player.position.z);
   XIFAN.Character.step(charState,{x:inp.x,y:inp.y,sprint,jump:!!keys.Space},camYaw,dt);
   player.position.x+=charState.velX*dt;
   player.position.z+=charState.velZ*dt;
   player.position.y=charState.y;
   player.userData.heading=charState.heading;
   const ph=charState.walkPhase,moving=charState.moving;
   player.userData.legs[0].rotation.x=Math.sin(ph)*.75*moving;
   player.userData.legs[1].rotation.x=-Math.sin(ph)*.75*moving;
   player.userData.arms[0].rotation.x=-Math.sin(ph)*.6*moving;
   player.userData.arms[1].rotation.x=Math.sin(ph)*.6*moving;
   player.rotation.y=charState.heading;
   collide(player.position,.55);
   const nearCar=dist2(player.position,playerCar.position)<16;
   prompt(nearCar?(IS_TOUCH?'Tap 🚗 CAR to drive':'Press F to drive'):'');
   $('speed').innerHTML='0 <small>km/h</small>';$('modeLabel').textContent=charState.grounded?'ON FOOT':'🕴 AIRBORNE';
   if(engineGain)engineGain.gain.value*=0.9;
 }else{
   const u=playerCar.userData;
   XIFAN.Vehicle.step(u,inp,dt,{boost:(keys.ShiftLeft||keys.ShiftRight),
     handbrake:!!keys.Space,sens:S.sens,gyroSteer:S.gyro?gyroSteer:0});
   const boost=u.boost;
   const oldX=playerCar.position.x,oldZ=playerCar.position.z;
   playerCar.position.x+=Math.sin(u.heading)*u.speed*dt;
   playerCar.position.z+=Math.cos(u.heading)*u.speed*dt;
   playerCar.rotation.y=u.heading;
   playerCar.rotation.z=-u.steer*clamp(Math.abs(u.speed)/60,0,.5)*.35;
   playerCar.rotation.x=clamp((inp.y>0?-.02:inp.y<0?.025:0),-.03,.03);
   u.wheels.forEach((w,i)=>{w.rotation.x+=u.speed*dt/.38;if(i<2)w.rotation.y=-u.steer*.45;});
   if(collide(playerCar.position,1.7)){
     if(Math.abs(u.speed)>11&&crashCooldown<=0){hurt(Math.abs(u.speed)*.35);sndCrash();
       toast('💥 Crash!','#ff5252');spawnSparks(playerCar.position,34);crashCooldown=1.2;camShake=1;}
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
 if(S.mode==='enter'||S.mode==='exit')return;
 const heading=playerCar.userData.heading;
 const door=XIFAN.Vehicle.doorPoint(playerCar.position,heading,-1);
 if(S.mode==='foot'){
   if(dist2(player.position,playerCar.position)<25){
     enterAnim={t:0,fx:player.position.x,fz:player.position.z,
       tx:door.x,tz:door.z,heading:Math.atan2(playerCar.position.x-door.x,playerCar.position.z-door.z)};
     S.mode='enter';player.visible=true;beep(440,.12,'triangle',.12);
   }
 }else if(S.mode==='car'){
   player.visible=true;
   player.position.set(playerCar.position.x,0,playerCar.position.z);
   enterAnim={t:0,fx:playerCar.position.x,fz:playerCar.position.z,
     tx:door.x,tz:door.z,heading:heading-Math.PI/2};
   charState.heading=enterAnim.heading;
   playerCar.userData.speed*=.4;
   S.mode='exit';
 }
}
function updateTraffic(dt){
 const pos=S.mode==='car'?playerCar.position:player.position;
 for(const c of traffic){ if(!c.visible)continue;const u=c.userData;
   // brake if player ahead
   XIFAN.TrafficAI.decide(c,pos,dt);
   if(u.vertical)c.position.z+=u.dir*u.cur*dt;else c.position.x+=u.dir*u.cur*dt;
   XIFAN.TrafficAI.wrap(c,WORLD/2);
   u.wheels.forEach(w=>w.rotation.x+=u.cur*dt/.38);
   if(S.mode==='car'&&crashCooldown<=0&&dist2(c.position,playerCar.position)<13){
     const sp=Math.abs(playerCar.userData.speed);
     if(sp>4){addWanted(1);hurt(sp*.25);sndCrash();toast('🚨 Hit & run! Wanted +1','#ffd54f');
       playerCar.userData.speed*=.35;spawnSparks(c.position,26);crashCooldown=1.4;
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
     p.position.x+=rand(-8,8);p.position.z+=rand(-8,8);spawnSparks(p.position,18);crashCooldown=1.6;
   }
 }
}
let sirenTimer=0;
function updatePolice(dt){
 const active=XIFAN.WantedSystem.policeCount(S,police.length);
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
 const nearPolice=police.some(c=>c.visible&&dist2(c.position,pos)<70*70);
 if(XIFAN.WantedSystem.step(S,nearPolice,dt)){renderStars();toast('Heat cooling down…','#aee9ff');}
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
 const day=clamp(elev*1.6+.25,0,1);dayFactor=day;
 const dusk=clamp(1-Math.abs(elev)*2.4,0,1);
 const pos=S.mode==='car'?playerCar.position:player.position;
 sun.position.set(pos.x+Math.cos(sunA)*320,Math.max(18,elev*340),pos.z+140);
 sun.target.position.copy(pos);
 sun.intensity=clamp(elev,0,1)*1.35;
 if(skyMat){skyMat.uniforms.sunDir.value.set(Math.cos(sunA),Math.max(elev,-.25),.42).normalize();
   skyMat.uniforms.sunCol.value.setRGB(1,.62+dusk*.1,.34+day*.42).multiplyScalar(.25+day*.95);}
 if(window._groundMat){window._groundMat.roughness=S.rain?.16:.42;
   window._groundMat.envMapIntensity=S.rain?1.5:.9;}
 clouds.forEach(cl=>{cl.material.color.setRGB(.55+day*.45,.5+day*.42,.62+day*.38)
   .lerp(new THREE.Color(1,.62,.45),dusk*.55);});
 sun.color.setHSL(.09,.75,.62+dusk*.1);
 moonLight.position.set(pos.x-180,260,pos.z-120);moonLight.intensity=(1-day)*.4;
 hemi.intensity=.22+day*.6;
 skyMat.uniforms.top.value.setRGB(.05+day*.13,.08+day*.24,.22+day*.38);
 skyMat.uniforms.bot.value.setRGB(.08+dusk*.92,.07+dusk*.42,.16+day*.3);
 scene.fog.color.copy(skyMat.uniforms.bot.value).lerp(new THREE.Color(0x0a1024),1-day*.55);
 scene.fog.far=S.rain?300:{low:430,medium:620,high:820,ultra:980}[S.quality];
 window._stars.material.opacity=(1-day)*.95;
 headlight.intensity=(day<.45&&S.mode==='car')?1.6:0;
 if(S.mode==='car'){const u=playerCar.userData;
   headlight.position.set(playerCar.position.x,1.1,playerCar.position.z);
   headlight.target.position.set(playerCar.position.x+Math.sin(u.heading)*46,0,
     playerCar.position.z+Math.cos(u.heading)*46);}
 // sun / moon discs + grade exposure/tint
 if(sunSprite){sunSprite.position.set(pos.x+Math.cos(sunA)*820,Math.max(-60,elev*620),pos.z+360);
   sunSprite.material.opacity=.9*clamp(elev+.25,0,1);}
 if(moonSprite){moonSprite.position.set(pos.x-Math.cos(sunA)*820,Math.max(-60,-elev*560+120),pos.z-360);
   moonSprite.material.opacity=.75*(1-day);}
 const gt=(GRADES[S.grade]||GRADES.neon);
 if(renderer)renderer.toneMappingExposure=gt.exp*(0.82+day*.32);
 hemi.color.setRGB(.75*gt.tint[0],.85*gt.tint[1],1*gt.tint[2]);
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
 // cinematic speed feel: FOV kick + streak overlay + shake (Settings: Motion effects)
 const spd=S.mode==='car'?Math.abs(playerCar.userData.speed):0;
 const boost=S.mode==='car'&&playerCar.userData.boost;
 const targetK=(S.motion&&S.effects&&S.quality!=='low')?clamp((spd-17)/34,0,1):0;
 speedFxK+=(targetK-speedFxK)*Math.min(1,dt*3.2);
 camShake=Math.max(0,camShake-dt*2.4);
 const wantFov=S.fov+(S.motion?speedFxK*13+(boost?4:0):0);
 if(Math.abs(camera.fov-wantFov)>.05){camera.fov+=(wantFov-camera.fov)*Math.min(1,dt*4);
   camera.updateProjectionMatrix();}
 const fxEl=$('speedFx');
 if(fxEl)fxEl.style.opacity=(speedFxK*.85).toFixed(3);
 const vig=$('vignette');
 if(vig)vig.style.opacity=(.82+speedFxK*.18).toFixed(3);
 const heading=S.mode==='car'?playerCar.userData.heading:charState.heading;
 if(S.cam===2&&S.mode==='car'){ // hood / first person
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
 if(camShake>0&&S.motion){const t=performance.now()/1000;
   camera.position.x+=Math.sin(t*61)*camShake*.22;
   camera.position.y+=Math.cos(t*53)*camShake*.16;}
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
 updateArt(S.paused?0:dt,now/1000);
 if(streamer)streamer.update(S.mode==='car'?playerCar.position:player.position,streamer.radiusFor(S.quality),dt);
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
cvs.addEventListener('pointerdown',e=>{if(lookPointer!==null)return;dragging=true;lookPointer=e.pointerId;lastPX=e.clientX;lastPY=e.clientY;});
cvs.addEventListener('touchstart',e=>{const t=e.changedTouches[0];if(!t||lookPointer!==null)return;dragging=true;lookPointer='t'+t.identifier;lastPX=t.clientX;lastPY=t.clientY;},{passive:true});
addEventListener('touchmove',e=>{if(!dragging)return;const t=[...e.changedTouches].find(x=>'t'+x.identifier===lookPointer);if(!t)return;lookYaw-=(t.clientX-lastPX)*.005*S.sens;lookPitch=clamp(lookPitch-(t.clientY-lastPY)*.003,-.5,.7);lastPX=t.clientX;lastPY=t.clientY;},{passive:true});
const endLookTouch=e=>{if([...e.changedTouches].some(x=>'t'+x.identifier===lookPointer)){dragging=false;lookPointer=null;}};
addEventListener('touchend',endLookTouch);addEventListener('touchcancel',endLookTouch);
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
 Object.keys(keys).forEach(k=>keys[k]=false);joyX=joyY=0;resetJoyKnob();document.querySelectorAll('#touch .active').forEach(el=>el.classList.remove('active'));
});
/* ---- Touch controls: pointer events + raw touch fallback (iOS Safari) ----
   Safari quirks handled: no setPointerCapture (can drop holds), touch-action:none
   in CSS (manipulation lets Safari steal the gesture -> pointercancel),
   pointer+touch+click dedupe so CAR/JOB never double-fire, multi-touch by id. */
let touchSeen=IS_TOUCH;
function showTouchControls(){
 touchSeen=true;document.body.classList.add('touch');
 if(S.playing){const t=$('touch');if(t)t.classList.remove('hidden');}
}
if(IS_TOUCH)document.body.classList.add('touch');
addEventListener('touchstart',()=>{if(!touchSeen||S.playing)showTouchControls();},{passive:true});
function evtPoint(e){
 if(e.changedTouches&&e.changedTouches[0])return e.changedTouches[0];
 if(e.touches&&e.touches[0])return e.touches[0];
 return e;
}
function evtId(e){
 const t=(e.changedTouches&&e.changedTouches[0])||(e.touches&&e.touches[0]);
 if(t)return 't'+t.identifier;
 return 'p'+(e.pointerId!==undefined?e.pointerId:'mouse');
}
function bindHold(el,code){
 const active=new Set();
 const on=e=>{
   const id=evtId(e);
   if(active.has(id))return;
   if(e.cancelable)e.preventDefault();
   e.stopPropagation();
   active.add(id);keys[code]=true;el.classList.add('active');
 };
 const off=e=>{
   const id=evtId(e);
   if(e.type==='blur'||e.type==='pointercancel'||e.type==='touchcancel')active.clear();
   else active.delete(id);
   if(active.size===0){keys[code]=false;el.classList.remove('active');}
 };
 el.addEventListener('pointerdown',on);
 el.addEventListener('touchstart',on,{passive:false});
 el.addEventListener('mousedown',on);
 ['pointerup','pointercancel','touchend','touchcancel','mouseup','mouseleave'].forEach(ev=>
   el.addEventListener(ev,off,{passive:false}));
 addEventListener('pointerup',off);addEventListener('pointercancel',off);
 addEventListener('touchend',off,{passive:true});addEventListener('touchcancel',off,{passive:true});
 addEventListener('blur',off);
 el.addEventListener('contextmenu',e=>e.preventDefault());
}
const KEYMAP={up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD'};
document.querySelectorAll('#touch button[data-k]').forEach(b=>bindHold(b,KEYMAP[b.dataset.k]));
document.querySelectorAll('#touch button[data-hold]').forEach(b=>bindHold(b,b.dataset.hold));
function bindTap(id,fn){const el=$(id);if(!el)return;
 let last=0;
 const fire=e=>{
   const now=Date.now();
   if(now-last<650)return; // pointerdown+touchstart+click = one tap
   last=now;
   if(e.cancelable)e.preventDefault();
   e.stopPropagation();
   el.classList.add('active');fn();
   setTimeout(()=>el.classList.remove('active'),180);
 };
 el.addEventListener('pointerdown',fire);
 el.addEventListener('touchstart',fire,{passive:false});
 el.addEventListener('click',fire);
 el.addEventListener('contextmenu',e=>e.preventDefault());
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
 const p=evtPoint(e);if(!p||p.clientX===undefined)return;
 const r=joyEl.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 let dx=(p.clientX-cx)/(r.width/2),dy=(p.clientY-cy)/(r.height/2);
 const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}
 joyX=dx;joyY=-dy;
 const travel=Math.max(30,r.width/2-24);
 joyKnob.style.transform=`translate(calc(-50% + ${dx*travel}px),calc(-50% + ${dy*travel}px))`;
}
if(joyEl){
 const joyStart=e=>{
   if(joyPointer!==null)return;
   if(e.cancelable)e.preventDefault();
   e.stopPropagation();
   joyPointer=evtId(e);joyEl.classList.add('active');joyMove(e);
 };
 const joyDrag=e=>{
   if(joyPointer===null||evtId(e)!==joyPointer)return;
   if(e.cancelable)e.preventDefault();
   joyMove(e);
 };
 const joyEnd=e=>{
   if(joyPointer===null)return;
   if(e.type!=='blur'&&evtId(e)!==joyPointer)return;
   joyPointer=null;joyX=joyY=0;resetJoyKnob();joyEl.classList.remove('active');
 };
 joyEl.addEventListener('pointerdown',joyStart);
 joyEl.addEventListener('touchstart',joyStart,{passive:false});
 joyEl.addEventListener('mousedown',joyStart);
 joyEl.addEventListener('pointermove',joyDrag);
 joyEl.addEventListener('touchmove',joyDrag,{passive:false});
 addEventListener('pointermove',joyDrag);
 addEventListener('touchmove',joyDrag,{passive:false});
 ['pointerup','pointercancel','touchend','touchcancel','mouseup'].forEach(ev=>{
   joyEl.addEventListener(ev,joyEnd,{passive:false});
   addEventListener(ev,joyEnd,{passive:true});
 });
 addEventListener('blur',joyEnd);
 joyEl.addEventListener('contextmenu',e=>e.preventDefault());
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
$('sFov').oninput=e=>{S.fov=+e.target.value;$('fovVal').textContent=S.fov;};
$('sSens').oninput=e=>{S.sens=e.target.value/100;$('sensVal').textContent=S.sens.toFixed(1);};
$('sTraffic').oninput=e=>{S.traffic=e.target.value/100;$('trafVal').textContent=e.target.value+'%';applyDensity();};
$('sPeds').oninput=e=>{S.peds=e.target.value/100;$('pedVal').textContent=e.target.value+'%';applyDensity();};
$('sTime').oninput=e=>{S.time=+e.target.value;};
$('sSound').onchange=e=>{S.sound=e.target.checked;if(!S.sound&&engineGain)engineGain.gain.value=0;if(S.sound)initAudio();};
$('sShadows').onchange=e=>{S.shadows=e.target.checked;applyQuality();};
$('sRain').onchange=e=>S.rain=e.target.checked;
$('sCycle').onchange=e=>S.cycle=e.target.checked;
$('sMinimap').onchange=e=>S.minimap=e.target.checked;
$('sEffects').onchange=e=>{S.effects=e.target.checked;applyQuality();};
$('sMotion').onchange=e=>{S.motion=e.target.checked;if(!S.motion){speedFxK=0;camShake=0;}};
$('sGrade').onchange=e=>{S.grade=e.target.value;applyGrade();toast('🎨 '+(e.target.selectedOptions[0].textContent),'#ffb3d9');};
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
 $('sQuality').value=S.quality;$('sShadows').checked=S.shadows;$('sEffects').checked=S.effects;$('sMotion').checked=S.motion;$('sGrade').value=S.grade;
 $('sTraffic').value=Math.round(S.traffic*100);$('trafVal').textContent=Math.round(S.traffic*100)+'%';
 $('sPeds').value=Math.round(S.peds*100);$('pedVal').textContent=Math.round(S.peds*100)+'%';
}
let gameStarted=false;
function startGame(e){
 if(gameStarted)return;gameStarted=true;
 if(e&&(e.type==='touchstart'||e.pointerType==='touch'||e.pointerType==='pen'))touchSeen=true;
 initAudio();if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume();
 $('menu').classList.add('hidden');$('hud').classList.remove('hidden');
 document.body.classList.add('playing');
 if(touchSeen||IS_TOUCH)showTouchControls();
 S.playing=true;S.paused=false;updateBars();renderStars();onResize();
 toast('Welcome to Neon City, XIFAN 🌆','#ffb300');
 setTimeout(()=>{if(!S.mission&&S.playing)
   toast(touchSeen?'Joystick to move · GAS pedal · 🚗 car':'Press M for a job · F to drive','#aee9ff');},2600);
}
['pointerup','touchend','click'].forEach(ev=>
 $('playBtn').addEventListener(ev,startGame,{passive:true}));
buildCity();streamer=new XIFAN.WorldStreaming(64);streamer.registerAll(buildings);updateBars();renderStars();syncSettingsUI();onResize();
camera.position.set(16,9,26);camera.lookAt(0,2,0);
requestAnimationFrame(loop);
