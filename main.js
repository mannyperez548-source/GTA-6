import * as THREE from 'three';

const C = 90, ROAD = 16, LOAD = 4;
const scene = new THREE.Scene();
const sky = new THREE.Color(0x9ec9f0);
scene.background = sky;
scene.fog = new THREE.Fog(sky, 120, C * (LOAD + 0.5));
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 700);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
scene.add(new THREE.HemisphereLight(0xffffff, 0x556655, 1.0));
const sun = new THREE.DirectionalLight(0xfff2d6, 1.6);
sun.position.set(80, 150, 40); scene.add(sun);

// ---------- helpers ----------
function rnd(a, b, i) {
  const s = Math.sin(a * 127.1 + b * 311.7 + i * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function windowTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = Math.random() < 0.3 ? '#ffe9a0' : '#27394d';
    g.fillRect(x * 16 + 3, y * 16 + 4, 10, 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}
const wallMats = ['#8a8f98', '#a39382', '#6f7b8a', '#9c6f62', '#7d8f7a', '#b0b4bb']
  .map(c => new THREE.MeshLambertMaterial({ map: windowTexture(c) }));
const roofMat = new THREE.MeshLambertMaterial({ color: 0x444a50 });
const roadMat = new THREE.MeshLambertMaterial({ color: 0x2b2d31 });
const walkMat = new THREE.MeshLambertMaterial({ color: 0x9a9a96 });
const parkMat = new THREE.MeshLambertMaterial({ color: 0x4f8a3c });
const lineMat = new THREE.MeshBasicMaterial({ color: 0xe8d36a });
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5b3a21 });
const leafMat = new THREE.MeshLambertMaterial({ color: 0x2f6e2c });
const planeG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const trunkG = new THREE.CylinderGeometry(0.3, 0.4, 3);
const leafG = new THREE.SphereGeometry(2, 8, 6);
const wheelG = new THREE.CylinderGeometry(0.45, 0.45, 0.4, 12).rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
const glassMat = new THREE.MeshLambertMaterial({ color: 0x1b2a3a });

function slab(mat, w, d, x, y, z) {
  const m = new THREE.Mesh(planeG, mat); m.scale.set(w, 1, d); m.position.set(x, y, z); return m;
}
function building(w, h, d, x, z, matIdx) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / 6, uv.getY(i) * dims[f][1] / 6);
  }
  const m = new THREE.Mesh(g, [wallMats[matIdx], wallMats[matIdx], roofMat, roofMat, wallMats[matIdx], wallMats[matIdx]]);
  m.position.set(x, h / 2, z);
  return m;
}
function makeCar(color) {
  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 4.2), new THREE.MeshLambertMaterial({ color }));
  body.position.y = 0.75; car.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 2.1), glassMat);
  cab.position.set(0, 1.45, -0.2); car.add(cab);
  for (const [x, z] of [[-1, 1.4], [1, 1.4], [-1, -1.4], [1, -1.4]]) {
    const w = new THREE.Mesh(wheelG, wheelMat); w.position.set(x, 0.45, z); car.add(w);
  }
  return car;
}
const CAR_COLORS = [0xc0392b, 0x2980b9, 0xf1c40f, 0x27ae60, 0xecf0f1, 0x8e44ad, 0x222222, 0xe67e22];
function newCar(x, z, heading, color) {
  const o = { mesh: makeCar(color), x, z, heading, speed: 0, r: 2.2 };
  o.mesh.position.set(x, 0, z); o.mesh.rotation.y = heading;
  scene.add(o.mesh);
  return o;
}

// ---------- streaming world ----------
const chunks = new Map();
const droppedCars = [];
function buildChunk(cx, cz) {
  const g = new THREE.Group();
  const boxes = [], cars = [];
  const x0 = cx * C, z0 = cz * C;
  g.add(slab(roadMat, C, C, x0 + C / 2, 0, z0 + C / 2));
  const inner = C - ROAD;
  const park = rnd(cx, cz, 1) < 0.15 && !(cx === 0 && cz === 0);
  g.add(slab(park ? parkMat : walkMat, inner, inner, x0 + C / 2, 0.05, z0 + C / 2));
  g.add(slab(lineMat, 0.4, C, x0, 0.04, z0 + C / 2));
  g.add(slab(lineMat, C, 0.4, x0 + C / 2, 0.04, z0));
  const s = inner / 2, pad = 3;
  if (park) {
    for (let i = 0; i < 14; i++) {
      const t = new THREE.Group();
      const tr = new THREE.Mesh(trunkG, trunkMat); tr.position.y = 1.5;
      const lf = new THREE.Mesh(leafG, leafMat); lf.position.y = 4;
      t.add(tr, lf);
      t.position.set(x0 + ROAD / 2 + rnd(cx, cz, 10 + i) * inner, 0, z0 + ROAD / 2 + rnd(cx, cz, 30 + i) * inner);
      g.add(t);
    }
  } else {
    for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 2; iz++) {
      const n = ix * 2 + iz;
      const w = s - pad * 2 - rnd(cx, cz, 50 + n) * 8, d = s - pad * 2 - rnd(cx, cz, 60 + n) * 8;
      const dist = Math.hypot(cx + 0.5, cz + 0.5);
      const h = 12 + rnd(cx, cz, 70 + n) * (30 + Math.max(0, 14 - dist) * 12);
      const bx = x0 + ROAD / 2 + ix * s + s / 2, bz = z0 + ROAD / 2 + iz * s + s / 2;
      g.add(building(w, h, d, bx, bz, Math.floor(rnd(cx, cz, 80 + n) * wallMats.length)));
      boxes.push({ minx: bx - w / 2, maxx: bx + w / 2, minz: bz - d / 2, maxz: bz + d / 2 });
    }
  }
  const nCars = (cx === 0 && cz === 0) ? 1 : Math.floor(rnd(cx, cz, 90) * 3);
  for (let i = 0; i < nCars; i++) {
    const col = CAR_COLORS[Math.floor(rnd(cx, cz, 100 + i) * CAR_COLORS.length)];
    const car = (cx === 0 && cz === 0)
      ? newCar(x0 + 4, z0 + 12, 0, 0xc0392b)
      : (rnd(cx, cz, 110 + i) < 0.5
        ? newCar(x0 + 4, z0 + rnd(cx, cz, 120 + i) * C, 0, col)
        : newCar(x0 + rnd(cx, cz, 130 + i) * C, z0 + 4, Math.PI / 2, col));
    cars.push(car);
  }
  scene.add(g);
  return { g, boxes, cars };
}
function updateChunks(px, pz, budget) {
  const pcx = Math.floor(px / C), pcz = Math.floor(pz / C);
  let made = 0;
  for (let r = 0; r <= LOAD && made < budget; r++)
    for (let dx = -r; dx <= r && made < budget; dx++) for (let dz = -r; dz <= r && made < budget; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const k = (pcx + dx) + ',' + (pcz + dz);
      if (!chunks.has(k)) { chunks.set(k, buildChunk(pcx + dx, pcz + dz)); made++; }
    }
  for (const [k, ch] of chunks) {
    const [a, b] = k.split(',').map(Number);
    if (Math.max(Math.abs(a - pcx), Math.abs(b - pcz)) > LOAD + 1) {
      scene.remove(ch.g);
      ch.cars.forEach(c => scene.remove(c.mesh));
      chunks.delete(k);
    }
  }
}
function nearbyBoxes(x, z) {
  const out = [], cx = Math.floor(x / C), cz = Math.floor(z / C);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const ch = chunks.get((cx + a) + ',' + (cz + b)); if (ch) out.push(...ch.boxes);
  }
  return out;
}
function allCars() {
  const out = [...droppedCars];
  for (const ch of chunks.values()) out.push(...ch.cars);
  return out;
}
function collide(o, r) {
  let hit = false;
  for (const b of nearbyBoxes(o.x, o.z)) {
    const cx = Math.max(b.minx, Math.min(o.x, b.maxx)), cz = Math.max(b.minz, Math.min(o.z, b.maxz));
    let dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz);
    if (d < r) {
      hit = true;
      if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
      o.x += dx / d * (r - d); o.z += dz / d * (r - d);
    }
  }
  return hit;
}

// ---------- player ----------
const playerMesh = new THREE.Group();
const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.4), new THREE.MeshLambertMaterial({ color: 0x2255aa }));
pBody.position.y = 1.0;
const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf0c8a0 }));
pHead.position.y = 1.8;
const pLegs = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.35), new THREE.MeshLambertMaterial({ color: 0x222233 }));
pLegs.position.y = 0.25;
playerMesh.add(pBody, pHead, pLegs); scene.add(playerMesh);
const player = { x: 4, z: 4, y: 0, vy: 0, heading: 0 };
let currentCar = null;
let yaw = 0, pitch = 0.4;

// ---------- input ----------
const keys = {};
let started = false;
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys[e.code] = false);
let dragging = false;
renderer.domElement.addEventListener('pointerdown', () => dragging = true);
addEventListener('pointerup', () => dragging = false);
addEventListener('pointermove', e => {
  if (!dragging) return;
  yaw -= e.movementX * 0.005; pitch = Math.max(0.05, Math.min(1.3, pitch + e.movementY * 0.005));
});
const msg = document.getElementById('msg');
function start() { if (!started) { started = true; msg.style.display = 'none'; } }
msg.addEventListener('click', start);
addEventListener('gamepadconnected', () => start());
const dz = v => Math.abs(v) < 0.15 ? 0 : v;
const prev = { enter: false, jump: false };
function readInput() {
  const i = { mx: 0, my: 0, rx: 0, ry: 0, gas: 0, brake: 0, hand: false, sprint: false, enter: false, jump: false, pad: false };
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  const p = pads[0];
  if (p) {
    i.pad = true;
    if (!started && p.buttons.some(b => b.pressed)) start();
    i.mx = dz(p.axes[0]); i.my = dz(p.axes[1]); i.rx = dz(p.axes[2]); i.ry = dz(p.axes[3]);
    i.gas = p.buttons[7]?.value || 0; i.brake = p.buttons[6]?.value || 0;
    i.hand = !!p.buttons[1]?.pressed; i.sprint = !!p.buttons[5]?.pressed;
    i.enter = !!p.buttons[3]?.pressed; i.jump = !!p.buttons[0]?.pressed;
    i.rumble = p.vibrationActuator;
  }
  if (keys.KeyA || keys.ArrowLeft) i.mx -= 1;
  if (keys.KeyD || keys.ArrowRight) i.mx += 1;
  if (keys.KeyW || keys.ArrowUp) { i.my -= 1; i.gas = 1; }
  if (keys.KeyS || keys.ArrowDown) { i.my += 1; i.brake = 1; }
  if (keys.ShiftLeft) i.sprint = true;
  if (keys.Space) { i.hand = true; i.jump = true; }
  if (keys.KeyF) i.enter = true;
  i.mx = Math.max(-1, Math.min(1, i.mx)); i.my = Math.max(-1, Math.min(1, i.my));
  return i;
}

// ---------- game loop ----------
const hud = document.getElementById('hud'), speedEl = document.getElementById('speed');
const clock = new THREE.Clock();
function angLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }
let lastRumble = 0;

function step(dt, inp) {
  yaw -= inp.rx * dt * 2.6;
  pitch = Math.max(0.05, Math.min(1.3, pitch + inp.ry * dt * 1.6));
  const enterPressed = inp.enter && !prev.enter; prev.enter = inp.enter;
  const jumpPressed = inp.jump && !prev.jump; prev.jump = inp.jump;

  if (enterPressed) {
    if (currentCar) {
      const c = currentCar;
      player.x = c.x - Math.cos(c.heading) * 2.8; player.z = c.z + Math.sin(c.heading) * 2.8;
      c.speed = 0; droppedCars.push(c); currentCar = null; playerMesh.visible = true;
    } else {
      let best = null, bd = 6;
      for (const c of allCars()) { const d = Math.hypot(c.x - player.x, c.z - player.z); if (d < bd) { bd = d; best = c; } }
      if (best) {
        for (const ch of chunks.values()) { const k = ch.cars.indexOf(best); if (k >= 0) ch.cars.splice(k, 1); }
        const k = droppedCars.indexOf(best); if (k >= 0) droppedCars.splice(k, 1);
        currentCar = best; playerMesh.visible = false;
      }
    }
  }

  if (currentCar) {
    const c = currentCar;
    const throttle = inp.gas - inp.brake * (c.speed > 0.5 ? 0 : 1);
    const braking = inp.brake > 0 && c.speed > 0.5;
    c.speed += (throttle * 28 - c.speed * 0.35) * dt;
    if (braking) c.speed -= Math.min(c.speed, inp.brake * 40 * dt);
    if (inp.hand) c.speed *= (1 - 1.8 * dt);
    c.speed = Math.max(-12, Math.min(48, c.speed));
    const grip = Math.min(1, Math.abs(c.speed) / 6) * Math.sign(c.speed);
    c.heading -= inp.mx * grip * dt * (inp.hand ? 2.6 : 1.7) / (1 + Math.abs(c.speed) / 40);
    c.x += Math.sin(c.heading) * c.speed * dt; c.z += Math.cos(c.heading) * c.speed * dt;
    if (collide(c, c.r)) {
      if (Math.abs(c.speed) > 8 && inp.rumble && performance.now() - lastRumble > 300) {
        lastRumble = performance.now();
        inp.rumble.playEffect?.('dual-rumble', { duration: 150, strongMagnitude: 1, weakMagnitude: 0.6 });
      }
      c.speed *= 0.4;
    }
    c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = c.heading;
    player.x = c.x; player.z = c.z;
    yaw = angLerp(yaw, c.heading, Math.abs(inp.rx) > 0 || dragging ? 0 : dt * 1.5);
    speedEl.textContent = Math.round(Math.abs(c.speed) * 3.6) + ' km/h';
  } else {
    const f = [Math.sin(yaw), Math.cos(yaw)], r = [-Math.cos(yaw), Math.sin(yaw)];
    let vx = f[0] * -inp.my + r[0] * inp.mx, vz = f[1] * -inp.my + r[1] * inp.mx;
    const len = Math.hypot(vx, vz);
    const sp = inp.sprint ? 9 : 5;
    if (len > 0.05) {
      const m = Math.min(1, len); vx = vx / len * m; vz = vz / len * m;
      player.x += vx * sp * dt; player.z += vz * sp * dt;
      player.heading = Math.atan2(vx, vz);
    }
    if (jumpPressed && player.y === 0) player.vy = 7;
    player.vy -= 20 * dt; player.y = Math.max(0, player.y + player.vy * dt);
    if (player.y === 0) player.vy = 0;
    collide(player, 0.6);
    playerMesh.position.set(player.x, player.y, player.z); playerMesh.rotation.y = player.heading;
    speedEl.textContent = '';
  }

  const dist = currentCar ? 11 : 6.5;
  const tx = player.x, ty = (currentCar ? 1.5 : 1.6) + player.y, tz = player.z;
  const want = new THREE.Vector3(
    tx - Math.sin(yaw) * Math.cos(pitch) * dist,
    ty + Math.sin(pitch) * dist,
    tz - Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.position.lerp(want, 1 - Math.pow(0.001, dt));
  camera.lookAt(tx, ty, tz);
  sun.position.set(tx + 80, 150, tz + 40); sun.target.position.set(tx, 0, tz); sun.target.updateMatrixWorld();

  let near = null, bd = 6;
  if (!currentCar) for (const c of allCars()) { const d = Math.hypot(c.x - player.x, c.z - player.z); if (d < bd) { bd = d; near = c; } }
  hud.innerHTML = `<b>${inp.pad ? 'Controller connected' : 'Keyboard + mouse'}</b><br>`
    + (currentCar ? 'Triangle / F: exit car · R2 gas · L2 brake · Circle handbrake'
      : near ? '<b>Triangle / F: enter car</b>' : 'Walk to a car and press Triangle / F')
    + `<br>Chunks loaded: ${chunks.size} · X ${Math.round(player.x)} Z ${Math.round(player.z)}`;
}

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const inp = readInput();
  updateChunks(player.x, player.z, started ? 2 : 12);
  if (started) step(dt, inp);
  renderer.render(scene, camera);
});
