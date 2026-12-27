import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const canvas=document.querySelector('#world'), scene=new THREE.Scene();
scene.background=new THREE.Color(0x91a69f); scene.fog=new THREE.Fog(0x91a69f,18,85);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.05,300);camera.position.set(0,1.7,9);
scene.add(new THREE.HemisphereLight(0xdde9e4,0x657066,2));const sun=new THREE.DirectionalLight(0xfff1d2,2.4);sun.position.set(-15,25,10);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);scene.add(sun);

const keys={}, spawned=[], animated=[], props=[];let activeWeapon='pistol',ammo=30,reserve=90,health=100,grabbed=null,locked=false,mouseX=0,mouseY=0,yaw=0,pitch=0,currentMap='construct',spawnMenuTab='props',favorites=new Set();

const propDefs={
 crate:{name:'Wooden Crate',cat:'Construction',color:0xb98d5d,geo:[1,1,1]},barrel:{name:'Metal Barrel',cat:'Construction',color:0x6f8a82,geo:[.55,1,.55]},cone:{name:'Traffic Cone',cat:'Construction',color:0xd96d42,geo:[.5,.9,.5]},chair:{name:'Office Chair',cat:'Furniture',color:0x5e756f,geo:[.75,.9,.75]},table:{name:'Metal Table',cat:'Furniture',color:0x718079,geo:[1.4,.12,.8]},computer:{name:'Old Computer',cat:'Electronics',color:0xa2aaa4,geo:[.8,.65,.55]},tv:{name:'Old Television',cat:'Electronics',color:0x52635e,geo:[1,.75,.55]},ball:{name:'Beach Ball',cat:'Primitives',color:0xe1a64d,geo:[.65,.65,.65]},lamp:{name:'Desk Lamp',cat:'Lights',color:0xe6cf89,geo:[.35,.9,.35]},radio:{name:'Radio',cat:'Electronics',color:0x5b665f,geo:[.7,.45,.35]}
};
const toolDefs={physgun:{name:'Physics Gun',icon:'⌖',desc:'Grab and move props'},toolgun:{name:'Tool Gun',icon:'⌁',desc:'Freeze, weld or impulse props'},gravity:{name:'Gravity Gun',icon:'⌫',desc:'Pull props toward you'},remover:{name:'Remover',icon:'×',desc:'Remove the targeted prop'}};
const weapons={crowbar:{name:'Crowbar',icon:'⌐'},pistol:{name:'Pistol',icon:'▰'},smg:{name:'SMG',icon:'▥'},shotgun:{name:'Shotgun',icon:'═'}};

function mat(color,rough=.7,metal=.05){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal})}
function addBox(w,h,d,x,y,z,color,rough=.8){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color,rough));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;scene.add(m);return m}
function clearWorld(){[...spawned,...animated].forEach(o=>scene.remove(o));spawned.length=0;animated.length=0;props.splice(0,props.length)}
function buildMap(map){clearWorld();
 const ground=addBox(70,.2,70,0,-.12,0,map==='flat'?0x71836a:0x9b9d87,.95);ground.receiveShadow=true;
 if(map==='construct'){scene.background=new THREE.Color(0x91a69f);scene.fog=new THREE.Fog(0x91a69f,18,85);
  addBox(38,.7,1,0,.35,-18,0xaeb09c);addBox(38,.7,1,0,.35,18,0xaeb09c);addBox(1,.7,36,-19,.35,0,0xaeb09c);addBox(1,.7,36,19,.35,0,0xaeb09c);
  for(let x=-16;x<=16;x+=4)addBox(.035,.025,36,x,.005,0,0x6e7a70);
  for(let z=-16;z<=16;z+=4)addBox(38,.025,.035,0,.005,z,0x6e7a70);
  addBox(10,5,8,-12,2.5,-25,0x8f9b91);addBox(9,4,7,12,2,-24,0xa39d8a);addBox(8,7,5,0,3.5,-31,0x9a9a88);
  for(const [x,z] of [[-10,-8],[10,-8],[-10,8],[10,8]]){addBox(.18,3,.18,x,1.5,z,0x52615b);addBox(1.4,.18,.7,x,3.05,z,0x52615b)}
 }else{scene.background=new THREE.Color(0x91a49b);scene.fog=new THREE.Fog(0x91a49b,30,100);
  for(let i=-4;i<=4;i++){const h=2+(i*i%3);const tree=new THREE.Mesh(new THREE.CylinderGeometry(.12,h*.35,.12,7),mat(0x5c4d3b));tree.position.set(i*7,h/2,-12-(Math.abs(i)%2)*5);scene.add(tree)}
 }
 currentMap=map;document.querySelector('#mapLabel').textContent='gm_'+map;
 camera.position.set(0,1.7,map==='construct'?9:12);yaw=0;pitch=0;
}

function makeProp(def,id=def.name){const g=new THREE.Group();const [w,h,d]=def.geo;
 let mesh;
 if(def===propDefs.ball){mesh=new THREE.Mesh(new THREE.SphereGeometry(w/2,20,14),mat(def.color))}
 else if(def===propDefs.barrel){mesh=new THREE.Mesh(new THREE.CylinderGeometry(w,h,16),mat(def.color,.55,.25))}
 else if(def===propDefs.cone){mesh=new THREE.Mesh(new THREE.ConeGeometry(w,h,16),mat(def.color));mesh.position.y=h/2}
 else{mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(def.color,.75,.08))}
 if(mesh)g.add(mesh);g.position.set(0, h/2, -5);g.userData={def,id,velocity:new THREE.Vector3(),w,h,d,free:false};g.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.userData.owner=g}});props.push(g);spawned.push(g);scene.add(g);return g}
function spawnProp(key){const g=makeProp(propDefs[key]);const forward=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));g.position.copy(camera.position).add(forward.multiplyScalar(4));g.position.y=propDefs[key].geo[1]/2+.2;showPickup(propDefs[key].name+' spawned')}

function raycastProps(){const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,0),camera);const hits=ray.intersectObjects(props,true);if(!hits.length)return null;let o=hits[0].object;while(o&&o.userData.owner)o=o.userData.owner;return o&&o.userData.def?o:null}
function showPickup(text){const el=document.querySelector('#pickup');el.textContent=text;clearTimeout(showPickup.t);showPickup.t=setTimeout(()=>el.textContent='',1500)}

function updateWeaponUI(){document.querySelector('#weaponName').textContent=(weapons[activeWeapon]?.name||toolDefs[activeWeapon]?.name||'');document.querySelector('#ammoCount').textContent=ammo;document.querySelector('.weapon-hud small').textContent='/ '+reserve;document.querySelectorAll('.hotbar button').forEach(b=>b.classList.toggle('active',b.dataset.tool===activeWeapon));document.querySelector('.weapon-hud').style.display=['physgun','toolgun','crowbar'].includes(activeWeapon)?'none':'block';document.querySelector('#ammoIcon').style.display=['physgun','toolgun','crowbar'].includes(activeWeapon)?'none':'block'}
function selectWeapon(tool){activeWeapon=tool;updateWeaponUI();showPickup((weapons[tool]?.name||toolDefs[tool]?.name||tool)+' equipped')}

function shoot(){if(!['pistol','smg','shotgun'].includes(activeWeapon)||ammo<=0)return;ammo--;updateWeaponUI();
 const target=raycastProps();if(target){target.userData.velocity.add(new THREE.Vector3(Math.sin(yaw)*.08,-.01,-Math.cos(yaw)*.08))}
 const flash=new THREE.PointLight(0xffe7a2,2,5);flash.position.copy(camera.position);scene.add(flash);setTimeout(()=>scene.remove(flash),40)
}

function buildSpawnMenu(){const cats={props:['Construction','Furniture','Electronics','Primitives','Lights'],entities:['Fun','Items','Lights'],tools:Object.keys(toolDefs).map(k=>toolDefs[k].name),weapons:Object.values(weapons).map(w=>w.name),favorites:['Favorites']};const list=cats[spawnMenuTab]||[];const side=document.querySelector('#categories');side.innerHTML=list.map((c,i)=>`<button class="category ${i===0?'active':''}" data-cat="${c}">${c}</button>`).join('');const grid=document.querySelector('#itemGrid');grid.innerHTML='';
 let items=[];if(spawnMenuTab==='props')items=Object.entries(propDefs).map(([k,d])=>({key:k,...d,icon:'▧'}));if(spawnMenuTab==='entities')items=[{name:'Explosive Barrel',icon:'●',key:'barrel'},{name:'Bouncy Ball',icon:'●',key:'ball'},{name:'Supply Crate',icon:'▦',key:'crate'}];if(spawnMenuTab==='tools')items=Object.entries(toolDefs).map(([key,d])=>({key,...d,icon:d.icon}));if(spawnMenuTab==='weapons')items=Object.entries(weapons).map(([key,d])=>({key,...d}));if(spawnMenuTab==='favorites')items=[];
 const cat=side.querySelector('.active')?.dataset.cat;const q=document.querySelector('#search').value.toLowerCase();if(spawnMenuTab==='props')items=items.filter(i=>i.cat===cat&&i.name.toLowerCase().includes(q));if(spawnMenuTab==='tools')items=items.filter(i=>i.name.toLowerCase().includes(q));if(spawnMenuTab==='weapons')items=items.filter(i=>i.name.toLowerCase().includes(q));
 items.forEach(item=>{const b=document.createElement('button');b.className='item-card';b.innerHTML=`<div class="thumb">${item.icon||item.icon==='0'?'':item.icon||'▧'}</div><small>${item.name}</small>`;b.onclick=()=>{if(spawnMenuTab==='props')spawnProp(item.key);if(spawnMenuTab==='weapons')selectWeapon(item.key);if(spawnMenuTab==='tools')selectWeapon(item.key)};grid.append(b)});
 side.querySelectorAll('.category').forEach(b=>b.onclick=()=>{side.querySelectorAll('.category').forEach(x=>x.classList.remove('active'));b.classList.add('active');buildSpawnMenu()});
 document.querySelector('#sectionTitle').textContent=spawnMenuTab==='tools'?'Tool Gun Utilities':spawnMenuTab[0].toUpperCase()+spawnMenuTab.slice(1);
}

function openMenu(){unlockMouse();document.querySelector('#spawnMenu').classList.add('active');buildSpawnMenu()}
function closeMenu(){document.querySelector('#spawnMenu').classList.remove('active');locked=false}
function openPause(){document.querySelector('#pauseMenu').classList.add('active');unlockMouse()}
function closePause(){document.querySelector('#pauseMenu').classList.remove('active');canvas.requestPointerLock?.()}
function unlockMouse(){if(document.pointerLockElement)document.exitPointerLock()}

function openPanel(type){const panel=document.querySelector('#panel'),content=document.querySelector('#panelContent');panel.classList.add('active');unlockMouse();document.querySelector('#panelTitle').textContent=type==='map'?'Select Map':type==='skin'?'Player Model':'Multiplayer';
 if(type==='map'){content.innerHTML=`<div class="map-grid"><button class="choice-card" data-map="construct"><div class="preview"></div><span>GM_CONSTRUCT</span><small>Large concrete sandbox</small></button><button class="choice-card" data-map="flat"><div class="preview flat"></div><span>GM_FLATGRASS</span><small>Open green plains</small></button></div>`;content.querySelectorAll('[data-map]').forEach(b=>b.onclick=()=>{buildMap(b.dataset.map);panel.classList.remove('active');document.querySelector('#mainMenu').classList.remove('active');document.querySelector('#pauseMenu').classList.remove('active');canvas.requestPointerLock?.()})}
 if(type==='skin'){const skins=[['Male 07','♂',0x4a6d7d],['G-Man','◆',0x303c44],['Barney','★',0xb38a55],['Combine','⬟',0x70818a],['Scientist','✚',0xe1c39b],['Zombie','☠',0x72806a]];content.innerHTML=`<div class="skin-grid">${skins.map(s=>`<button class="skin-card choice-card"><div class="preview" style="color:#${s[2].toString(16).padStart(6,'0')}">${s[1]}</div><span>${s[0]}</span></button>`).join('')}</div>`;content.querySelectorAll('.skin-card').forEach((b,i)=>b.onclick=()=>{panel.classList.remove('active');showPickup(skins[i][0]+' player model selected')})}
 if(type==='mp'){content.innerHTML=`<div class="map-grid"><button class="choice-card" id="hostServer"><div class="preview"></div><span>HOST LOCAL SERVER</span><small>LAN-ready lobby · Share the page address</small></button><button class="choice-card" id="joinServer"><div class="preview flat"></div><span>JOIN SERVER</span><small>Enter an IP or server code</small></button></div><input id="serverAddress" placeholder="Server address or IP" style="width:100%;height:42px;margin-top:10px;background:#18201e;color:white;border:1px solid #53625e;padding:10px"><div id="serverStatus" style="margin-top:12px;color:#aebdb7;font-size:12px"></div>`;content.querySelector('#hostServer').onclick=()=>content.querySelector('#serverStatus').textContent='Host lobby ready. In a real LAN, open this address on another device.';content.querySelector('#joinServer').onclick=()=>{const v=content.querySelector('#serverAddress').value.trim();content.querySelector('#serverStatus').textContent=v?'Connecting to '+v+'… Server networking requires a relay or a configured LAN host.':'Enter a server address first.'}}
}

buildMap('construct');updateWeaponUI();buildSpawnMenu();
for(const [k,v] of [['ArrowLeft','a'],['ArrowRight','d'],['ArrowUp','w'],['ArrowDown','s']]){} 
window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys[k]=true;if(k==='q'){document.querySelector('#spawnMenu').classList.contains('active')?closeMenu():openMenu()}if(k==='escape'){if(document.querySelector('#spawnMenu').classList.contains('active'))closeMenu();else openPause()}if(['1','2','3','4','5','6'].includes(k))selectWeapon(document.querySelector(`.hotbar [data-slot="${k}"]`)?.dataset.tool||activeWeapon);if(k==='r'&&['pistol','smg','shotgun'].includes(activeWeapon)){ammo=Math.min(reserve,activeWeapon==='shotgun'?6:30);reserve-=30<reserve?30:0;updateWeaponUI()}});
window.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
canvas.addEventListener('mousedown',e=>{if(e.button===0){if(document.pointerLockElement!==canvas)canvas.requestPointerLock?.();else{const hit=raycastProps();if(activeWeapon==='physgun'&&hit)grabbed=hit;else if(activeWeapon==='toolgun'&&hit){hit.userData.velocity.y=2.5;showPickup('Impulse applied')}else if(activeWeapon==='crowbar'&&hit){hit.userData.velocity.add(new THREE.Vector3(Math.sin(yaw)*2,1,-Math.cos(yaw)*2)}else shoot()}}});
canvas.addEventListener('mouseup',()=>grabbed=null);canvas.addEventListener('contextmenu',e=>e.prevent;document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas){yaw-=e.movementX*.0022;pitch-=e.movementY*.0022;pitch=Math.max(-1.45,Math.min(1.45,pitch))}});

window.addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()});
canvas.requestPointerLock?.=canvas.requestPointerLock;

for(const b of document.querySelectorAll('.hotbar button'))b.onclick=()=>selectWeapon(b.dataset.tool);
document.querySelector('#spawnButton').onclick=openMenu;document.querySelector('#closeSpawn').onclick=closeMenu;document.querySelector('#resumeGame').onclick=closePause;document.querySelector('#pauseSpawn').onclick=()=>{document.querySelector('#pauseMenu').classList.remove('active');openMenu()};document.querySelector('#changeMap').onclick=()=>openPanel('map');document.querySelector('#changeSkin').onclick=()=>openPanel('skin');document.querySelector('#mainMenuBtn').onclick=()=>{document.querySelector('#pauseMenu').classList.remove('active');document.querySelector('#mainMenu').classList.add('active')};document.querySelector('#pauseQuit').onclick=()=>location.reload();
document.querySelector('#newGame').onclick=()=>{document.querySelector('#mainMenu').classList.remove('active');canvas.requestPointerLock?.()};document.querySelector('#multiplayer').onclick=()=>openPanel('mp');document.querySelector('#options').onclick=()=>openPanel('skin');document.querySelector('#quit').onclick=()=>location.reload();document.querySelector('.main-menu .resume').onclick=()=>{document.querySelector('#mainMenu').classList.remove('active');canvas.requestPointerLock?.()};document.querySelector('#panel .panel-close').onclick=()=>document.querySelector('#panel').classList.remove('active');
document.querySelectorAll('.spawn-tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.spawn-tabs button').forEach(x=>x.classList.remove('active'));b.classList.add('active');spawnMenuTab=b.dataset.tab;document.querySelector('#search').value='';buildSpawnMenu()});document.querySelector('#search').oninput=buildSpawnMenu;

let last=performance.now();function animate(now){requestAnimationFrame(animate);const dt=Math.min(.05,(now-last)/1000);last=now;
 const forward=(keys.w?1:0)-(keys.s?1:0),side=(keys.d?1:0)-(keys.a?1:0);const speed=(keys.shift?8:5)*dt;camera.position.x+= (Math.cos(yaw)*side+Math.sin(yaw)*forward)*speed;camera.position.z+= (-Math.sin(yaw)*side-Math.cos(yaw)*forward)*speed;camera.position.x=Math.max(-28,Math.min(28,camera.position.x));camera.position.z=Math.max(-28,Math.min(28,camera.position.z));
 camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=pitch;
 if(grabbed){const dir=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);grabbed.position.copy(camera.position).add(dir.multiplyScalar(3));grabbed.position.y=Math.max(grabbed.userData.h/2,.8)}
 for(const g of spawned){if(g===grabbed)continue;const v=g.userData.velocity;if(!v)return;if(g.position.y>g.userData.h/2+.02){v.y-=9.8*dt;g.position.addScaledVector(v,dt)}else{g.position.y=g.userData.h/2+.02;v.y=0;v.x*=.94;v.z*=.94} }
 renderer.render(scene,camera)}requestAnimationFrame(animate);
