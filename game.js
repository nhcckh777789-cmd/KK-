import * as THREE from
"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

// FINAL 17: 一時停止中はレース時間を進めない
let paused = false, pausedAt = 0, pausedTotal = 0;
const gameNow = () => (paused ? pausedAt : performance.now()) - pausedTotal;
// ゲームタイトル（ブラウザのタブと走行画面）
document.title = "KKレーシング";
const hudTitle = document.querySelector("#hud h2");
if (hudTitle) hudTitle.textContent = "KKレーシング";

// 3D空間の作成
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);

// カメラの作成
const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

// 画面描画の設定
const renderer = new THREE.WebGLRenderer({
    antialias: true
});

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(
    window.innerWidth,
    window.innerHeight
);

document.body.appendChild(renderer.domElement);

// 照明
scene.add(new THREE.HemisphereLight(0xe3f3ff, 0x69754c, 2.1));

const light = new THREE.DirectionalLight(
    0xffffff, 3
);

light.position.set(10, 30, 10);
light.intensity = 2.2;
scene.add(light);

// 芝生
const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500),
    new THREE.MeshStandardMaterial({
        color: 0x55aa33
    })
);


ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// 第11段階：選択されたコースとカート
const courseOptions = [
    {name:'グリーンサーキット', points:[[45,18],[45,-25],[30,-49],[-5,-51],[-30,-35],[-18,-12],[-44,5],[-48,34],[-21,50],[15,46],[40,34]], grass:0x55aa33, road:0x45484e},
    {name:'サンセットオーバル', points:[[46,22],[46,-22],[32,-48],[0,-55],[-32,-48],[-46,-22],[-46,22],[-32,48],[0,55],[32,48]], grass:0xc4a35b, road:0x65544b},
    {name:'ブルーレイクGP', points:[[48,22],[48,-24],[25,-50],[-9,-48],[-30,-28],[-49,-20],[-53,10],[-38,40],[-5,50],[23,35],[42,39]], grass:0x68b5a0, road:0x404c63}
];
const driverOptions = [{name:'レッド',color:0xff2222},{name:'ブルー',color:0x2266ff},{name:'イエロー',color:0xffcc00},{name:'グリーン',color:0x22bb55}];
const query = new URLSearchParams(location.search);
const courseId = Math.max(0,Math.min(courseOptions.length-1,Number(query.get('course')) || 0)) | 0;
const driverId = Math.max(0,Math.min(3,Number(query.get('driver')) || 0)) | 0;
const difficulty = ['easy','normal','hard'].includes(query.get('difficulty')) ? query.get('difficulty') : 'normal';
const difficultyNames = {easy:'簡単',normal:'普通',hard:'難しい'};
const difficultyFactor = {easy:0.75,normal:1,hard:1.22}[difficulty];
let cameraMode = 0;
const course = courseOptions[courseId];
const playerPaint = driverOptions[driverId].color;
ground.material.color.setHex(course.grass);
const trackCurve = new THREE.CatmullRomCurve3(course.points.map(([x,z])=>new THREE.Vector3(x,0,z)),true,'centripetal');
trackCurve.arcLengthDivisions = 2400;
const trackLength = trackCurve.getLength();
const trackN = 480;
const trackWidth = 7.5;
function trackAt(distance, offset=0) {
    const u = ((distance % trackLength)+trackLength)%trackLength/trackLength;
    const p = trackCurve.getPointAt(u);
    const t = trackCurve.getTangentAt(u).normalize();
    p.x += -t.z * offset; p.z += t.x * offset;
    return {p,t};
}
const trackSamples = Array.from({length:trackN+1}, (_,i)=>trackAt(i*trackLength/trackN).p);
function nearestTrack(p) {
    let best=Infinity, result;
    for(let i=0;i<trackN;i++) {
        const a=trackSamples[i], b=trackSamples[i+1];
        const dx=b.x-a.x,dz=b.z-a.z;
        const f=THREE.MathUtils.clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz),0,1);
        const x=a.x+f*dx,z=a.z+f*dz;
        const d2=(p.x-x)**2+(p.z-z)**2;
        if(d2<best){best=d2;result={x,z,distance:Math.sqrt(d2),s:(i+f)*trackLength/trackN};}
    }
    return result;
}
function trackStrip(lo,hi,y,color) {
    const vertices=[],indices=[];
    for(let i=0;i<=trackN;i++) {
        for(const offset of [lo,hi]) {
            const {p}=trackAt(i*trackLength/trackN,offset);
            vertices.push(p.x,y,p.z);
        }
        if(i<trackN){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setIndex(indices);g.computeVertexNormals();
    scene.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,roughness:0.92})));
}
trackStrip(-trackWidth,trackWidth,0.025,course.road);
const startPose=trackAt(0);


// 車の作成
const car = new THREE.Group();

const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.6, 2.5),
    new THREE.MeshStandardMaterial({
        color: playerPaint
    })
);

body.position.y = 0.6;
car.add(body);

// 座席
const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.6, 0.8),
    new THREE.MeshStandardMaterial({
        color: 0x222222
    })
);

seat.position.set(0, 1, 0.3);
car.add(seat);

// タイヤ
for (const x of [-0.85, 0.85]) {
    for (const z of [-0.85, 0.85]) {
        const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.4, 0.4, 0.4, 24
            ),
            new THREE.MeshStandardMaterial({
                color: 0x111111
            })
        );

        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.4, z);
        car.add(wheel);
    }
}

car.position.copy(startPose.p);
scene.add(car);

// 木を配置
for (let i = 0; i < (course.theme ? 0 : 40); i++) {
    const a = i / 40 * Math.PI * 2;
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.4, 3),
        new THREE.MeshStandardMaterial({
            color: 0x85552c
        })
    );

    trunk.position.y = 1.5;
    tree.add(trunk);

    const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(2, 4, 8),
        new THREE.MeshStandardMaterial({
            color: 0x228833
        })
    );

    leaves.position.y = 4;
    tree.add(leaves);

    tree.position.set(
        Math.cos(a) * 83,
        0,
        Math.sin(a) * 83
    );

    scene.add(tree);
}

// キーボード操作
const keys = {};
const aliases={w:"ArrowUp",a:"ArrowLeft",s:"ArrowDown",d:"ArrowRight"};
let steerSmooth=0;
let autoAccel=false;
let playerSlowUntil=0;

window.addEventListener("keydown", event => {
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.key)) event.preventDefault();
    keys[aliases[event.key.toLowerCase()] || event.key] = true;
});

window.addEventListener("keyup", event => {
    keys[aliases[event.key.toLowerCase()] || event.key] = false;
});

window.addEventListener("blur", () => {
    for (const key in keys) keys[key] = false;
    autoAccel=false;
});

let speed = 0;
let angle = Math.atan2(-startPose.t.x, -startPose.t.z);

const clock = new THREE.Clock();

// ゲームの動作
function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    if (paused) return;
    if (!raceStarted || raceFinished) {
    speed = 0;

    camera.position.set(
        car.position.x + Math.sin(angle) * 7,
        4,
        car.position.z + Math.cos(angle) * 7
    );

    camera.lookAt(
        car.position.x, 1, car.position.z
    );

    renderer.render(scene, camera);
    return;
}

    if ((keys["ArrowUp"] || autoAccel) && !keys["ArrowDown"]) {
        speed += 18 * dt;
    }

    if (keys["ArrowDown"]) {
        speed -= 25 * dt;
    }

    speed = Math.max(-8, Math.min(turboTime > 0 ? 40 : 30, speed));

    const steerTarget = Number(!!keys["ArrowLeft"]) - Number(!!keys["ArrowRight"]);
    steerSmooth += (steerTarget-steerSmooth)*(1-Math.exp(-12*dt));
    const steeringRate = (1.55 - Math.min(Math.abs(speed),40)*0.018) * (speed<0?-1:1);
    if(Math.abs(speed)>0.1) angle += steerSmooth*steeringRate*dt;
    if(gameNow()<playerSlowUntil) speed=Math.min(speed,9);

    speed *= Math.pow(0.995, dt * 60);

    const distance = nearestTrack(car.position).distance;

    if (distance > trackWidth) {
        speed *= Math.pow(0.96, dt * 60);
    }

    car.rotation.y = angle;

    car.position.x -= Math.sin(angle) * speed * dt;
    car.position.z -= Math.cos(angle) * speed * dt;

    const view = [{back:7,height:4,look:0},{back:12,height:7,look:1},{back:0.35,height:2.45,look:15}][cameraMode];
    const desiredCamera = new THREE.Vector3(car.position.x + Math.sin(angle)*view.back, view.height, car.position.z + Math.cos(angle)*view.back);
    camera.position.lerp(desiredCamera, 1-Math.exp(-12*dt));
    camera.lookAt(car.position.x-Math.sin(angle)*view.look, cameraMode===2?1.6:1, car.position.z-Math.cos(angle)*view.look);
    const targetFov = turboTime > 0 ? 84 : 75;
    camera.fov += (targetFov-camera.fov)*(1-Math.exp(-5*dt));
    camera.updateProjectionMatrix();

    document.getElementById("speed")
        .textContent = Math.round(Math.abs(speed) * 3.6);

    renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
    camera.aspect =
        window.innerWidth / window.innerHeight;

    camera.updateProjectionMatrix();

    renderer.setSize(
        window.innerWidth,
        window.innerHeight
    );
});


document.querySelectorAll("#controls button")
    .forEach(button => {

    const key = button.dataset.key;

    button.addEventListener("pointerdown", event => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        keys[key] = true;
    });

    button.addEventListener("pointerup", () => {
        keys[key] = false;
    });

    button.addEventListener("pointercancel", () => {
        keys[key] = false;
    });

    button.addEventListener("lostpointercapture", () => {
        keys[key] = false;
    });

});
// 縁石・白線・ガードレールを新コースに沿って配置
for(const side of [-1,1]) {
    trackStrip(side*7.0-0.10,side*7.0+0.10,0.045,0xffffff);
    trackStrip(side*9-0.15,side*9+0.15,0.55,0xbbbbbb);
    const count=Math.ceil(trackLength/1.7);
    const geo=new THREE.BoxGeometry(0.65,0.12,trackLength/count+0.04);
    const mats=[0xf52c34,0xffffff].map(color=>new THREE.MeshStandardMaterial({color}));
    for(let i=0;i<count;i++) {
        const {p,t}=trackAt(i*trackLength/count,side*7.5);
        const curb=new THREE.Mesh(geo,mats[i%2]);
        curb.position.set(p.x,0.06,p.z);curb.rotation.y=Math.atan2(t.x,t.z);scene.add(curb);
    }
    const postGeo=new THREE.BoxGeometry(0.18,0.85,0.18);
    const postMat=new THREE.MeshStandardMaterial({color:0x777777});
    for(let d=0;d<trackLength;d+=4){
        const {p}=trackAt(d,side*9);const m=new THREE.Mesh(postGeo,postMat);
        m.position.set(p.x,0.42,p.z);scene.add(m);
    }
}
// スタートゲート（計測開始地点と一致）
const startGate=new THREE.Group();
startGate.position.copy(startPose.p);
startGate.rotation.y=Math.atan2(-startPose.t.x,-startPose.t.z);
scene.add(startGate);
const gateMaterial=new THREE.MeshStandardMaterial({color:0xeeeeee});
for(const x of [-8.2,8.2]){
    const pole=new THREE.Mesh(new THREE.BoxGeometry(0.6,6,0.6),gateMaterial);
    pole.position.set(x,3,0);startGate.add(pole);
}
const sign=document.createElement('canvas');sign.width=1024;sign.height=128;
const ctx=sign.getContext('2d');ctx.fillStyle='#2255cc';ctx.fillRect(0,0,1024,128);
ctx.fillStyle='white';ctx.font='bold 85px sans-serif';ctx.textAlign='center';ctx.fillText('KKレーシング',512,95);
const gate=new THREE.Mesh(new THREE.BoxGeometry(17,1.5,0.7),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sign)}));
gate.position.y=6;startGate.add(gate);
for(let x=0;x<14;x++)for(let z=0;z<2;z++){
    const tile=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:(x+z)%2?0x111111:0xffffff,side:THREE.DoubleSide}));
    tile.rotation.x=-Math.PI/2;tile.position.set(x-6.5,0.05,z-0.5);startGate.add(tile);
}


// CPUのライバル車
const rivals = [];

const rivalColors = driverOptions.filter((_,i)=>i!==driverId).map(d=>d.color);

for (let i = 0; i < 3; i++) {

    const rival = car.clone();

    rival.children[0].material =
        new THREE.MeshStandardMaterial({
            color: rivalColors[i]
        });

    scene.add(rival);

    rivals.push({
        mesh: rival,
        progress: i===1 ? -4 : 0,
        slowUntil: 0,
        boostUntil: 0, shieldUntil: 0, item: null, useAt: 0,
        lane: -4 + i * 4,
        speed: (17 + i * 2) * difficultyFactor
    });
}
// CPUの自動走行
const rivalClock = new THREE.Clock();

function updateRivals() {
    requestAnimationFrame(updateRivals);
    const dt=Math.min(rivalClock.getDelta(),0.05);
    if (paused) return;
    for(const rival of rivals){
        if(raceStarted && !raceFinished) rival.progress=Math.min(trackLength*3,rival.progress+rival.speed*(gameNow()<rival.slowUntil?0.3:gameNow()<rival.boostUntil?1.45:1)*dt);
        const {p,t}=trackAt(rival.progress,rival.lane);
        rival.mesh.position.copy(p);
        rival.mesh.rotation.y=Math.atan2(-t.x,-t.z);
    }
}

// レースの状態
let raceStarted = false;
let raceFinished = false;
let raceStartTime = 0;

let playerProgress = 0;
let previousDistance = 0;

let countdownNumber = 3;

const countdownElement =
    document.getElementById("countdown");



// カウントダウン
function startCountdown() {
    const started = gameNow();
    let last = -1;
    function countdownTick() {
        const elapsed = gameNow()-started;
        const n = Math.max(0,3-Math.floor(elapsed/1000));
        countdownElement.style.display='block';
        if(n!==last){countdownElement.textContent=n||'GO!';kartAudio.cue(n?'count':'go');last=n;}
        if(n===0 && !raceStarted){raceStarted=true;raceStartTime=gameNow();}
        if(elapsed<4000) requestAnimationFrame(countdownTick);
        else if(!raceFinished) countdownElement.style.display='none';
    }
    requestAnimationFrame(countdownTick);
}
// 順位と周回数の計算
function updateRace() {
    requestAnimationFrame(updateRace);

    if (paused || !raceStarted || raceFinished) return;

    const currentDistance=nearestTrack(car.position).s;
    let difference=currentDistance-previousDistance;
    if(difference>trackLength/2) difference-=trackLength;
    if(difference< -trackLength/2) difference+=trackLength;
    if(Math.abs(difference)<8) playerProgress+=difference;
    else playerProgress += 0;
    previousDistance=currentDistance;

    const lap = Math.max(
        1,
        Math.floor(playerProgress / trackLength) + 1
    );

    let rank = 1;

    for (const rival of rivals) {
        if (rival.progress >= trackLength*3 || rival.progress > playerProgress) {
            rank++;
        }
    }

    document.getElementById("rank").textContent =
        rank + "位";

    document.getElementById("lap").textContent =
        "LAP " + Math.min(lap, 3) + " / 3";

    updateTimer();

    if (playerProgress >= trackLength * 3) {
        finishRace(1 + rivals.filter(r => r.progress >= trackLength*3).length);
    }
}
// タイム計測
function updateTimer() {
    const elapsed = gameNow() - raceStartTime;

    const minutes = Math.floor(elapsed / 60000);
    const seconds = Math.floor(elapsed / 1000) % 60;
    const decimal = Math.floor(elapsed / 10) % 100;

    document.getElementById("timer").textContent =
        String(minutes).padStart(2, "0") + ":" +
        String(seconds).padStart(2, "0") + "." +
        String(decimal).padStart(2, "0");
}
// ゴール判定
function finishRace(rank) {
    kartAudio.cue("finish");
    raceFinished = true;
    speed = 0;
    document.getElementById("speed").textContent = "0";

    countdownElement.style.display = "block";
    countdownElement.style.fontSize = "60px";

    countdownElement.textContent =
        "FINISH! " + rank + "位";
    showRaceResults(rank);
}
// ミニマップ
const mapCanvas = document.getElementById("minimap");
const mapCtx = mapCanvas.getContext("2d");

function drawMinimap() {
    requestAnimationFrame(drawMinimap);

    mapCtx.clearRect(0, 0, 180, 180);

    mapCtx.beginPath();
    trackSamples.forEach((p,i)=>{const x=90+p.x*1.4,z=90+p.z*1.4; if(i===0)mapCtx.moveTo(x,z);else mapCtx.lineTo(x,z);});
    mapCtx.closePath();mapCtx.lineJoin='round';
    mapCtx.strokeStyle='#dddddd';mapCtx.lineWidth=23;mapCtx.stroke();
    mapCtx.strokeStyle='#555555';mapCtx.lineWidth=20;mapCtx.stroke();

    function drawDot(mesh, color) {
        mapCtx.beginPath();

        mapCtx.arc(
            90 + mesh.position.x * 1.4,
            90 + mesh.position.z * 1.4,
            5, 0, Math.PI * 2
        );

        mapCtx.fillStyle = color;
        mapCtx.fill();

        mapCtx.strokeStyle = "white";
        mapCtx.lineWidth = 1;
        mapCtx.stroke();
    }

    drawDot(car, "#"+playerPaint.toString(16).padStart(6,"0"));

    const mapColors = rivalColors.map(c=>"#"+c.toString(16).padStart(6,"0"));

    rivals.forEach((rival, i) => {
        drawDot(rival.mesh, mapColors[i]);
    });
}

// 車同士の衝突判定
let collisionReady=0;
function checkCollisions() {
    requestAnimationFrame(checkCollisions);

    if (paused || !raceStarted || raceFinished) return;

    for (const rival of rivals) {

        const distance = car.position.distanceTo(
            rival.mesh.position
        );

        if (distance < 2.5 && gameNow() >= shieldUntil && gameNow() >= collisionReady) {
            collisionReady=gameNow()+650;
            speed *= 0.65;
            kartAudio.hit();
        }
    }
}

// ガードレールの衝突判定
let boundaryReady=0;
function checkBoundary() {
    requestAnimationFrame(checkBoundary);

    if (paused || !raceStarted || raceFinished) return;

    const near=nearestTrack(car.position);
    if(near.distance>8.4){
        const ratio=8.4/near.distance;
        car.position.x=near.x+(car.position.x-near.x)*ratio;
        car.position.z=near.z+(car.position.z-near.z)*ratio;
        if(gameNow()>=boundaryReady){speed*=0.65;boundaryReady=gameNow()+450;kartAudio.hit();}
    }
}

// ドリフトの設定
let drifting = false;
let driftCharge = 0;
let turboTime = 0;

const driftButton =
    document.getElementById("drift-button");

driftButton.addEventListener("pointerdown", e => {
    e.preventDefault();
    driftButton.setPointerCapture(e.pointerId);
    drifting = true;
});

driftButton.addEventListener("pointerup", () => {
    drifting = false;
});

driftButton.addEventListener("pointercancel", () => {
    drifting = false;
});

driftButton.addEventListener("lostpointercapture", () => {
    drifting = false;
});

window.addEventListener("blur", () => {
    drifting = false;
});
window.addEventListener("keydown", e => {
    if (e.code === "Space") {
        e.preventDefault();
        drifting = true;
    }
});

window.addEventListener("keyup", e => {
    if (e.code === "Space") {
        drifting = false;
    }
});
// ドリフトの火花
const driftSparks = [];

for (let i = 0; i < 12; i++) {
    const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshBasicMaterial({
            color: 0x33bbff
        })
    );

    spark.visible = false;
    scene.add(spark);
    driftSparks.push(spark);
}
const driftClock = new THREE.Clock();

function updateDrift() {
    requestAnimationFrame(updateDrift);

    const dt = Math.min(driftClock.getDelta(), 0.05);
    if (paused) return;
    const active = raceStarted && !raceFinished;
    const isDrifting = active && drifting && speed > 1 && !keys["ArrowDown"];

    if (isDrifting) {
        if(gameNow()>=playerSlowUntil) speed = Math.max(speed, 6);
        driftCharge = Math.min(100, driftCharge + 45 * dt);

        angle += steerSmooth * 0.35 * dt;
    } else if (!drifting || !active) {
        if (active && driftCharge >= 50) {
            turboTime = 2;
            kartAudio.cue("turbo");
        }
        driftCharge = 0;
    }

    document.getElementById("drift-bar")
        .style.width = driftCharge + "%";

    if (turboTime > 0 && active) {
        turboTime -= dt;
        if(keys["ArrowDown"]) turboTime=0;
        else if(gameNow()>=playerSlowUntil) speed = Math.min(40, speed + 32 * dt);
        document.getElementById("turbo-message")
            .style.display = "block";
    } else {
        document.getElementById("turbo-message")
            .style.display = "none";
    }

    driftSparks.forEach(spark => {
        spark.visible = isDrifting;
        spark.position.set(
            car.position.x + Math.random() * 2 - 1,
            0.4,
            car.position.z + Math.random() * 2 - 1
        );
    });
}

// アイテムの設定
let currentItem = null;
let shieldUntil = 0;

const itemBoxes = [];

const itemTypes = [
    "🍄 キノコ",
    "🛡️ シールド",
    "🍌 バナナ",
    "🔴 ホーミング弾"
];
const itemTextureCanvas =
    document.createElement("canvas");

itemTextureCanvas.width = 128;
itemTextureCanvas.height = 128;

const itemCtx =
    itemTextureCanvas.getContext("2d");

itemCtx.fillStyle = "#6633dd";
itemCtx.fillRect(0, 0, 128, 128);

itemCtx.fillStyle = "white";
itemCtx.font = "bold 100px Arial";
itemCtx.textAlign = "center";
itemCtx.fillText("?", 64, 100);

const itemTexture =
    new THREE.CanvasTexture(itemTextureCanvas);
// コースに沿ったアイテム配置（3列×6地点）
for(let i=0;i<6;i++)for(const lane of [-4,0,4]){
    const box=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.8,1.8),new THREE.MeshBasicMaterial({map:itemTexture}));
    box.position.copy(trackAt(18+i*trackLength/6,lane).p);box.position.y=1.5;
    scene.add(box);itemBoxes.push(box);
}

// アイテム取得・使用（プレイヤーとCPU共通）
const randomItem = () => itemTypes[Math.floor(Math.random() * itemTypes.length)];
function updateItems() {
    requestAnimationFrame(updateItems);
    if (paused) return;
    const now = gameNow();
    for (const box of itemBoxes) {
        if (!box.visible && now >= box.userData.respawnAt) box.visible=true;
        box.rotation.y += 0.02;
        if (!raceStarted || raceFinished || !box.visible) continue;
        const near = mesh => Math.hypot(mesh.position.x-box.position.x, mesh.position.z-box.position.z);
        if (!currentItem && near(car) < 3.5) {
            currentItem = randomItem();
            kartAudio.cue("item");
            document.getElementById("item-display").textContent = currentItem;
        } else {
            const rival = rivals.find(r => !r.item && r.progress < trackLength*3 && near(r.mesh) < 2.0);
            if (!rival) continue;
            rival.item = randomItem();
            rival.useAt = now + 1200 + Math.random()*1800;
        }
        box.visible = false;
        box.userData.respawnAt=now+5000;
    }
    if (paused || !raceStarted || raceFinished) return;
    for (const rival of rivals) {
        if (!rival.item || now < rival.useAt || rival.progress >= trackLength*3) continue;
        if (rival.item === itemTypes[0]) rival.boostUntil = now + 3000;
        else if (rival.item === itemTypes[1]) rival.shieldUntil = now + 5000;
        else if (rival.item === itemTypes[2]) dropBanana(rival);
        else if (rival.item === itemTypes[3]) launchProjectile(rival);
        rival.item = null;
    }
}
function useItem() {
    if (paused || !currentItem || !raceStarted || raceFinished) return;
    kartAudio.cue("use");
    if (currentItem === itemTypes[0]) turboTime = 3;
    else if (currentItem === itemTypes[1]) shieldUntil = gameNow()+5000;
    else if (currentItem === itemTypes[2]) dropBanana();
    else if (currentItem === itemTypes[3]) launchProjectile();
    currentItem = null;
    document.getElementById("item-display").textContent = "アイテムなし";
}
document.getElementById("item-button").addEventListener("click", useItem);
window.addEventListener("keydown", e => {
    if (e.code === "KeyE" && !e.repeat) useItem();
});



// 車体と運転手のデザイン改良（4台共通）
function decorateKart(kart, paint) {
    const colored = new THREE.MeshStandardMaterial({color: paint, roughness: 0.45});
    const dark = new THREE.MeshStandardMaterial({color: 0x222832});
    const metal = new THREE.MeshStandardMaterial({color: 0xb9c5d1, metalness: 0.55, roughness: 0.35});
    const white = new THREE.MeshStandardMaterial({color: 0xffffff});
    function part(geometry, material, x, y, z) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        kart.add(mesh);
        return mesh;
    }
    // ノーズ、サイドポッド、前後バンパー
    part(new THREE.BoxGeometry(1.05, 0.35, 0.9), colored, 0, 0.55, -1.05);
    for (const x of [-0.74, 0.74]) {
        part(new THREE.BoxGeometry(0.36, 0.4, 1.05), colored, x, 0.5, 0);
    }
    for (const z of [-1.38, 1.38]) {
        part(new THREE.BoxGeometry(1.75, 0.2, 0.24), dark, 0, 0.4, z);
    }
    // ホイールの銀色の中心
    for (const x of [-1.07, 1.07]) {
        for (const z of [-0.85, 0.85]) {
            const hub = part(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 16), metal, x, 0.4, z);
            hub.rotation.z = Math.PI / 2;
        }
    }
    // エンジンとマフラー
    part(new THREE.BoxGeometry(0.65, 0.42, 0.5), metal, 0.35, 0.88, 0.93);
    for (let i = 0; i < 4; i++) {
        part(new THREE.BoxGeometry(0.72, 0.035, 0.54), dark, 0.35, 0.75 + i * 0.1, 0.93);
    }
    const exhaust = part(new THREE.CylinderGeometry(0.11, 0.11, 0.75, 16), metal, -0.55, 0.74, 1.06);
    exhaust.rotation.x = Math.PI / 2;
    const outlet = part(new THREE.CircleGeometry(0.08, 16), dark, -0.55, 0.74, 1.44);
    // 運転手の体、ヘルメット、バイザー
    part(new THREE.SphereGeometry(0.42, 16, 12), colored, 0, 1.17, 0.2).scale.set(0.9, 1.15, 0.8);
    part(new THREE.SphereGeometry(0.44, 24, 16), white, 0, 1.85, 0.13);
    part(new THREE.SphereGeometry(0.41, 20, 12), colored, 0, 1.91, 0.16).scale.set(0.98, 0.9, 0.98);
    part(new THREE.SphereGeometry(0.31, 20, 12), dark, 0, 1.82, -0.17).scale.set(1.05, 0.57, 0.4);
    // ハンドルと腕
    const steering = part(new THREE.TorusGeometry(0.28, 0.045, 8, 24), dark, 0, 1.18, -0.53);
    steering.rotation.x = -0.4;
    for (const side of [-1, 1]) {
        const shoulder = new THREE.Vector3(side * 0.28, 1.35, 0.12);
        const hand = new THREE.Vector3(side * 0.24, 1.2, -0.5);
        const delta = hand.clone().sub(shoulder);
        const arm = part(new THREE.CylinderGeometry(0.1, 0.13, delta.length(), 12), colored, 0, 0, 0);
        arm.position.copy(shoulder).add(hand).multiplyScalar(0.5);
        arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
        part(new THREE.SphereGeometry(0.12, 12, 8), white, hand.x, hand.y, hand.z);
    }
    // 地面に追従する簡易的な影
    const shadow = part(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false}), 0, 0.085, 0);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.1, 1.5, 1);
}
decorateKart(car, playerPaint);
rivals.forEach((rival, i) => decorateKart(rival.mesh, rivalColors[i]));

// 第9段階：サーキットの背景（走行処理とは独立）
function addCircuitScenery() {
    const mat = color => new THREE.MeshStandardMaterial({color});
    const concrete = mat(0xc4ced5), roof = mat(0x264a91);
    const poleMat = mat(0xe6e9ef), glass = mat(0x559cc4);
    const colors = [0xef4545, 0xffd34e, 0x36a5df, 0x35b86a];
    const paints = colors.map(mat);
    function mesh(geo, material, x, y, z, parent = scene) {
        const m = new THREE.Mesh(geo, material);
        m.position.set(x, y, z); parent.add(m); return m;
    }
    function block(w,h,d,material,x,y,z,parent) {
        return mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);
    }
    // 観客席：コースの外側、正面はコース中心を向く
    const headGeo = new THREE.SphereGeometry(0.23, 8, 6);
    const fanGeo = new THREE.BoxGeometry(0.42, 0.55, 0.35);
    const skin = mat(0xf1be92);
    for (const a of [-0.42, -2.1, 1.5]) {
        const stand = new THREE.Group();
        stand.position.set(Math.cos(a)*77,0,Math.sin(a)*77);
        stand.rotation.y = -a-Math.PI/2;
        scene.add(stand);
        for (let row=0;row<4;row++) {
            const z = -3 + row*1.5, h = 0.65+row*0.85;
            block(24,h,1.5,concrete,0,h/2,z,stand);
            block(23,0.16,0.55,paints[row],0,h+0.08,z,stand);
            for(let col=0;col<15;col++) {
                const x = -10.5+col*1.5;
                mesh(fanGeo,paints[(col+row)%4],x,h+0.42,z,stand);
                mesh(headGeo,skin,x,h+0.83,z,stand);
            }
        }
        for(const x of [-11.5,11.5]) block(0.35,6.5,0.35,poleMat,x,3.25,2.5,stand);
        block(25,0.4,8,roof,0,6.6,0,stand);
    }
    // カラフルな旗
    const flagGeo = new THREE.PlaneGeometry(2.5,1.4);
    const flagMats = colors.map(color=>new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
    for(let i=0;i<24;i++) {
        const a=i*Math.PI*2/24, r=55.5;
        const group=new THREE.Group();
        group.position.copy(trackAt(i*trackLength/24,11).p);
        group.rotation.y=-a;
        scene.add(group);
        mesh(new THREE.CylinderGeometry(0.09,0.12,5,8),poleMat,0,2.5,0,group);
        mesh(flagGeo,flagMats[i%4],1.25,4.2,0,group);
    }
    // ピット風の建物（コース外）
    for(const a of [0.65, 2.6]) {
        const building=new THREE.Group();
        building.position.set(Math.cos(a)*90,0,Math.sin(a)*90);
        building.rotation.y=-a-Math.PI/2;
        scene.add(building);
        block(23,5,9,concrete,0,2.5,0,building);
        block(24,0.5,10,roof,0,5.2,0,building);
        for(let i=0;i<5;i++) {
            block(3.3,2.8,0.15,glass,-8+i*4,2.1,4.58,building);
            block(3.3,0.2,0.2,roof,-8+i*4,3.6,4.7,building);
        }
    }
    // 遠景の山と雪の頂上
    const mountainMats=[mat(0x527c78),mat(0x648e79),mat(0x779b91)];
    const snow=mat(0xf4f8ff);
    for(let i=0;i<16;i++) {
        const a=i*Math.PI*2/16, r=135+(i%3)*15;
        const h=26+(i*7%23), radius=20+(i%4)*3;
        const x=Math.cos(a)*r,z=Math.sin(a)*r;
        mesh(new THREE.ConeGeometry(radius,h,7),mountainMats[i%3],x,h/2,z);
        mesh(new THREE.ConeGeometry(radius*0.29,h*0.29,7),snow,x,h*0.855+0.03,z);
    }
    // 空に浮かぶ雲
    const cloudMat=new THREE.MeshBasicMaterial({color:0xf7fbff});
    const cloudGeo=new THREE.SphereGeometry(1,12,8);
    for(let i=0;i<12;i++) {
        const a=i*Math.PI*2/12, r=110+(i%3)*22;
        const cloud=new THREE.Group();
        cloud.position.set(Math.cos(a)*r,30+(i%4)*6,Math.sin(a)*r);
        scene.add(cloud);
        for(let j=0;j<4;j++) {
            const puff=mesh(cloudGeo,cloudMat,(j-1.5)*5,j%2*1.8,0,cloud);
            puff.scale.set(5.5,2.8+(j%2),3.8);
        }
    }
    scene.fog = new THREE.Fog(0x87ceeb, 115, 240);
    if(courseId===1){scene.background.setHex(0xffba86);scene.fog.color.setHex(0xffba86);}
    if(courseId===2){scene.background.setHex(0xa8d9f3);scene.fog.color.setHex(0xa8d9f3);}
}

// Ver.14: コース別の景色。走行経路・CPU・アイテムは既存の共通処理を使用。
function addThemedScenery() {
    const theme=course.theme;
    const sky={snow:0xbdd9ef,beach:0x74d9f4,city:0x101a38,space:0x090c24}[theme];
    scene.background.setHex(sky);
    scene.fog=new THREE.Fog(sky,100,230);
    const mat=(color,emissive=0)=>new THREE.MeshStandardMaterial({color,emissive,emissiveIntensity:0.65,roughness:0.85});
    const basic=color=>new THREE.MeshBasicMaterial({color});
    function mesh(geo,material,x,y,z,parent=scene){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);parent.add(m);return m;}
    function box(w,h,d,m,x,y,z,parent=scene){return mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,parent);}
    function ring(i,n,r){const a=i*Math.PI*2/n;return [Math.cos(a)*r,Math.sin(a)*r];}
    if(theme==='snow'){
        const snow=mat(0xf4fbff), ice=mat(0x8bb9da), trunk=mat(0x655444), pine=mat(0x285e72);
        for(let i=0;i<18;i++){
            const [x,z]=ring(i,18,115+(i%3)*14),h=24+(i*13%30),r=16+i%5*3;
            mesh(new THREE.ConeGeometry(r,h,7),ice,x,h/2,z);
            mesh(new THREE.ConeGeometry(r*.46,h*.46,7),snow,x,h*.77+.04,z);
        }
        for(let i=0;i<36;i++){
            const [x,z]=ring(i,36,77+i%3*5);
            mesh(new THREE.CylinderGeometry(.25,.4,3,8),trunk,x,1.5,z);
            for(let j=0;j<3;j++){
                mesh(new THREE.ConeGeometry(2.2-j*.45,3,8),pine,x,2.5+j*1.4,z);
                mesh(new THREE.ConeGeometry(1.55-j*.3,2.2,8),snow,x,3.1+j*1.4,z);
            }
        }
        const positions=[];
        for(let i=0;i<420;i++)positions.push(Math.random()*180-90,Math.random()*34+1,Math.random()*180-90);
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        const flakes=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:.32,transparent:true,opacity:.85}));scene.add(flakes);
        let last=gameNow();function snowFall(now){const dt=Math.min((now-last)/1000,.05);last=now;const a=g.attributes.position;for(let i=0;i<a.count;i++){a.array[i*3+1]-=dt*2.4;if(a.array[i*3+1]<.2)a.array[i*3+1]=35;}a.needsUpdate=true;requestAnimationFrame(snowFall);}requestAnimationFrame(snowFall);
    } else if(theme==='beach'){
        const water=mat(0x168faf),foam=basic(0xd5ffff),wood=mat(0x99713c),leaf=mat(0x269e61);
        // 海は砂浜の外側に置き、コースとは重ねない。
        for(const [x,z,w,d] of [[0,-161,500,178],[0,161,500,178],[-161,0,178,144],[161,0,178,144]]){
            const m=mesh(new THREE.PlaneGeometry(w,d),water,x,.015,z);m.rotation.x=-Math.PI/2;
        }
        for(let i=0;i<28;i++){
            const [x,z]=ring(i,28,65+i%3*3);if(nearestTrack({x,z}).distance<12)continue;
            mesh(new THREE.CylinderGeometry(.22,.42,6,9),wood,x,3,z);
            for(let j=0;j<7;j++){const a=j*Math.PI*2/7;const l=mesh(new THREE.SphereGeometry(1,10,6),leaf,x+Math.cos(a)*1.55,6.1,z+Math.sin(a)*1.55);l.scale.set(2.1,.22,.55);l.rotation.y=-a;l.rotation.z=-.18;}
        }
        for(let i=0;i<14;i++){const [x,z]=ring(i,14,66);if(nearestTrack({x,z}).distance<12)continue;mesh(new THREE.CylinderGeometry(.06,.06,3,8),wood,x,1.5,z);mesh(new THREE.ConeGeometry(2,1,10),mat([0xff645c,0xffdc58,0x4bc9e8][i%3]),x,3,z);}
        for(let i=0;i<24;i++){const [x,z]=ring(i,24,85);box(3,.025,.2,foam,x,.04,z);}
    } else if(theme==='city'){
        const walls=[mat(0x37455f),mat(0x29334c),mat(0x52617a)],windowMat=basic(0xffe3a1),neon=[basic(0x4df5ff),basic(0xff4acb),basic(0x8dff76)];
        for(let i=0;i<32;i++){
            const [x,z]=ring(i,32,82+i%3*13),h=12+i*7%31;
            const group=new THREE.Group();group.position.set(x,0,z);group.rotation.y=-Math.atan2(z,x)+Math.PI/2;scene.add(group);
            box(9,h,8,walls[i%3],0,h/2,0,group);box(9.2,.35,8.2,neon[i%3],0,h,0,group);
            for(let y=2;y<h-1;y+=3)for(const xx of [-3,0,3])box(1.2,1.1,.08,windowMat,xx,y,4.05,group);
        }
        for(let i=0;i<30;i++){const {p}=trackAt(i*trackLength/30,10.5);if(nearestTrack(p).distance<9)continue;box(.18,5,.18,walls[0],p.x,2.5,p.z);box(.7,.3,.7,neon[i%3],p.x,5,p.z);}
        trackStrip(-7.35,-7.05,.09,0x30e9ff);trackStrip(7.05,7.35,.09,0xff4acb);
    } else {
        const colors=[0xf55c92,0x9a78ff,0x3be4f0,0xffda5c];
        for(let i=0;i<4;i++){const [x,z]=ring(i,4,137);const planet=mesh(new THREE.SphereGeometry(13+i*2,24,16),mat(colors[i],colors[i]),x,35+i*8,z);if(i===1){const r=mesh(new THREE.RingGeometry(17,24,64),new THREE.MeshBasicMaterial({color:0xffdca6,side:THREE.DoubleSide}),0,0,0,planet);r.rotation.x=1.1;}}
        const stars=[];for(let i=0;i<900;i++){const a=Math.random()*Math.PI*2,r=150+Math.random()*65;stars.push(Math.cos(a)*r,20+Math.random()*130,Math.sin(a)*r);}
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(stars,3));scene.add(new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:.55,fog:false})));
        for(let i=0;i<90;i++){const {p}=trackAt(i*trackLength/90,10.3);if(nearestTrack(p).distance<9)continue;mesh(new THREE.OctahedronGeometry(.7),basic(colors[i%4]),p.x,1.2,p.z);}
        trackStrip(-7.35,-7.05,.09,0xb18aff);trackStrip(7.05,7.35,.09,0x42e6ff);
    }
}

if (!course.theme) addCircuitScenery();
else addThemedScenery();


// Ver.12: Web AudioによるオリジナルBGM・効果音
const kartAudio = (() => {
    let ac, master, engine, engineGain, musicClock, step=0;
    let mode='', lastHit=0, lastSkid=0, muted=false, volume=0.35;
    const melody=[72,76,79,76,74,77,81,77,76,79,84,79,74,77,79,71];
    function tone(hz,duration=0.12,type='sine',level=0.12,delay=0,endHz=hz){
        if(!ac || ac.state!=='running') return;
        const t=ac.currentTime+delay, o=ac.createOscillator(), g=ac.createGain();
        o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,endHz),t+duration);
        g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(level,t+0.012);g.gain.exponentialRampToValueAtTime(0.0001,t+duration);
        o.connect(g);g.connect(master);o.start(t);o.stop(t+duration+0.02);
    }
    const hz=n=>440*Math.pow(2,(n-69)/12);
    function music(){
        if(paused)return;
        const next=raceFinished?'finish':raceStarted?'race':document.getElementById('kart-menu')?'menu':'count';
        if(next!==mode){mode=next;step=0;}
        if(mode!=='race'&&mode!=='menu')return;
        if(mode==='menu'&&step%2){step++;return;}
        const n=mode==='menu'?melody[Math.floor(step/2)%16]:melody[step%16];
        tone(hz(n),0.16,'triangle',0.075);
        if(step%4===0)tone(hz([48,50,52,55][Math.floor(step/4)%4]),0.24,'sine',0.11);
        step++;
    }
    function unlock(){
        try {
            if(!ac){
                const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
                ac=new C();master=ac.createGain();master.gain.value=muted?0:volume;master.connect(ac.destination);
                engine=ac.createOscillator();engine.type='sawtooth';engineGain=ac.createGain();engineGain.gain.value=0;
                const filter=ac.createBiquadFilter();filter.type='lowpass';filter.frequency.value=260;
                engine.connect(filter);filter.connect(engineGain);engineGain.connect(master);engine.start();
                musicClock=setInterval(music,170);
            }
            if(ac.state==='suspended')ac.resume().catch(()=>{});
        }catch(e){console.warn('Audio unavailable',e);}
    }
    function tick(){
        if(ac&&engineGain){const t=ac.currentTime;engine.frequency.setTargetAtTime(45+Math.abs(speed)*3.5,t,0.08);engineGain.gain.setTargetAtTime(raceStarted&&!raceFinished&&!paused?0.025+Math.min(Math.abs(speed),40)*0.0015:0,t,0.08);}
        if(!paused&&raceStarted&&!raceFinished&&drifting&&speed>1&&gameNow()-lastSkid>150){lastSkid=gameNow();tone(210,0.12,'triangle',0.08,0,90);}
        requestAnimationFrame(tick);
    }
    function hit(){if(gameNow()-lastHit>400){lastHit=gameNow();tone(95,0.18,'square',0.12,0,35);}}
    function cue(name){
        if(name==='count')tone(440,0.17,'sine',0.2);
        if(name==='go')tone(880,0.35,'triangle',0.22);
        if(name==='item')[72,76,84].forEach((n,i)=>tone(hz(n),0.17,'triangle',0.18,i*0.07));
        if(name==='use')tone(330,0.32,'triangle',0.18,0,900);
        if(name==='turbo')tone(150,0.45,'sawtooth',0.09,0,650);
        if(name==='finish')[72,76,79,84,79,84].forEach((n,i)=>tone(hz(n),0.28,'triangle',0.2,i*0.15));
    }
    function install(){
        window.addEventListener('pointerdown',unlock,{capture:true});window.addEventListener('keydown',unlock,{capture:true});
        const panel=document.createElement('div');panel.style.cssText='position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:10001;background:#10243cee;color:white;padding:5px 10px;border-radius:9px;display:flex;gap:8px;align-items:center;font:12px sans-serif;';
        panel.innerHTML='<button type="button" style="cursor:pointer">音 ON</button><label>音量 <input aria-label="音量" type="range" min="0" max="100" value="35" style="width:75px;vertical-align:middle"></label>';
        const btn=panel.querySelector('button'),slider=panel.querySelector('input');
        btn.onclick=()=>{muted=!muted;btn.textContent=muted?'音 OFF':'音 ON';if(master)master.gain.setTargetAtTime(muted?0:volume,ac.currentTime,0.03);};
        slider.oninput=()=>{volume=Number(slider.value)/100;if(master)master.gain.setTargetAtTime(muted?0:volume,ac.currentTime,0.03);};
        document.body.appendChild(panel);requestAnimationFrame(tick);
    }
    return {install,cue,hit};
})();

// Ver.13: リザルト・記録・視点切り替え
function formatRaceTime(ms) {
    return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(Math.floor(ms/10)%100).padStart(2,'0');
}
function recordKey(c,d){return 'kart-racing-best-v13:'+c+':'+d;}
function readBest(c,d){try{const raw=localStorage.getItem(recordKey(c,d));const n=Number(raw);return raw!==null&&Number.isFinite(n)&&n>0?n:null;}catch{return null;}}
function showRaceResults(rank){
    const elapsed=gameNow()-raceStartTime;
    const old=readBest(courseId,difficulty);
    const improved=old===null||elapsed<old;
    let saved=true;
    if(improved){try{localStorage.setItem(recordKey(courseId,difficulty),String(elapsed));}catch{saved=false;}}
    const result=document.createElement('section');result.id='kart-results';
    result.style.cssText='position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:#09192acc;color:white;font-family:sans-serif;padding:20px;box-sizing:border-box';
    result.innerHTML=`<div style="background:#10243c;border:2px solid #ffffff55;border-radius:24px;padding:32px;text-align:center;width:min(420px,90%);box-shadow:0 15px 50px #0008;box-sizing:border-box"><div style="letter-spacing:4px;color:#b9d8f2">RACE RESULT</div><h1 style="font-size:60px;color:#ffe66a;margin:15px">${rank}位 / 4</h1><p>${course.name} ・ ${difficultyNames[difficulty]}</p><p>3 LAP COMPLETE</p><div style="font-size:36px;font-weight:bold">${formatRaceTime(elapsed)}</div><p style="color:#ffe66a">${improved?(saved?'NEW BEST!':'新記録（保存不可）'):'BEST '+formatRaceTime(old)}</p><button id="result-retry" style="display:block;width:100%;padding:14px;margin:15px 0;border:0;border-radius:10px;background:#ec9c16;font-size:18px;font-weight:bold;cursor:pointer">もう一度レース</button><button id="result-menu" style="width:100%;padding:12px;border:1px solid white;border-radius:10px;background:#294664;color:white;cursor:pointer">タイトルへ戻る</button></div>`;
    document.body.appendChild(result);
    result.querySelector('#result-retry').onclick=()=>{const u=new URL(location.href);u.searchParams.set('play','1');location.href=u.href;};
    result.querySelector('#result-menu').onclick=()=>{const u=new URL(location.href);u.searchParams.delete('play');location.href=u.href;};
}
function installViewControl(){
    const button=document.createElement('button');button.textContent='視点：標準';button.style.cssText='position:fixed;right:20px;top:210px;z-index:300;background:#182d48;color:white;border:1px solid white;border-radius:8px;padding:9px;cursor:pointer';
    const change=()=>{if(paused||!raceStarted||raceFinished)return;cameraMode=(cameraMode+1)%3;button.textContent='視点：'+['標準','遠方','運転席'][cameraMode];};
    button.onclick=change;window.addEventListener('keydown',e=>{if(e.code==='KeyC'&&!e.repeat)change();});document.body.appendChild(button);
}
// すべての設定完了後に各機能を一度だけ起動
// 起動は全機能の初期化後に行う
// updateRivals は末尾で起動
// updateRace は末尾で起動
// drawMinimap は末尾で起動
// checkCollisions は末尾で起動
// checkBoundary は末尾で起動
// updateDrift は末尾で起動
// updateItems は末尾で起動

// タイトル画面：HTML・CSSをJavaScriptから追加
function installTitleMenu() {
    const style=document.createElement('style');
    style.textContent=`
    #kart-menu{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:linear-gradient(130deg,rgba(9,25,53,.93),rgba(13,65,81,.76));color:white;overflow:auto;font-family:Arial,sans-serif;box-sizing:border-box;padding:20px}
    #kart-panel{margin:auto;width:min(780px,100%);padding:24px;box-sizing:border-box;border:1px solid #ffffff66;border-radius:24px;background:#10243cdd;text-align:center;box-shadow:0 16px 60px #0008}
    #kart-panel h1{font-size:clamp(30px,6vw,56px);font-style:italic;margin:0;color:#ffe66a;letter-spacing:2px;text-shadow:3px 4px #b14e18}
    #kart-panel h2{font-size:16px;margin:18px 0 8px;text-align:left}
    #kart-panel .choices{display:flex;gap:8px;flex-wrap:wrap}
    #kart-panel button{font:inherit;color:white;background:#294664;border:2px solid #ffffff44;border-radius:10px;padding:10px;cursor:pointer;flex:1;min-width:85px}
    #kart-panel button.selected{border-color:#ffe66a;background:#355d7f;box-shadow:0 0 0 2px #ffe66a33}
    #course-choices{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(120px,1fr))} #course-choices button{min-width:0}
    #kart-panel button svg{display:block;margin:auto;width:100%;height:66px}
    #kart-panel #kart-go{background:#ec9c16;color:#172239;font-weight:bold;font-size:22px;width:100%;margin-top:20px;border-color:#ffe66a}
    #kart-back{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:300;background:#182d48;color:white;padding:8px 14px;border:1px solid white;border-radius:8px;cursor:pointer}
    `;
    document.head.appendChild(style);
    const back=document.createElement('button');back.id='kart-back';back.textContent='タイトルに戻る';
    back.onclick=()=>{const url=new URL(location.href);url.searchParams.delete('play');location.href=url.href;};document.body.appendChild(back);
    const retry=document.getElementById('restart');
    if(retry)retry.onclick=()=>{const url=new URL(location.href);url.searchParams.set('play','1');location.href=url.href;};
    if(query.get('play')==='1'){
        const url=new URL(location.href);url.searchParams.delete('play');history.replaceState(null,'',url.href);
        startCountdown();return;
    }
    countdownElement.style.display='none';
    const menu=document.createElement('div');menu.id='kart-menu';
    menu.innerHTML='<div id="kart-panel"><h1>KKレーシング</h1><p>3 LAP GRAND PRIX · FINAL EDITION</p><h2>カートを選択</h2><div class="choices" id="driver-choices"></div><h2>コースを選択</h2><div class="choices" id="course-choices"></div><button id="kart-go">レース開始 ▶</button><p style="font-size:12px;color:#cbd9e8">矢印 / WASD：走行 ／ Space：ドリフト ／ E：アイテム ／ P：一時停止 ／ R：復帰</p></div>';
    document.body.appendChild(menu);
    let selectedDriver=driverId,selectedCourse=courseId;
    const difficultyBox=document.createElement('div');
    difficultyBox.innerHTML='<h2>CPUの難易度</h2><select id="kart-difficulty" style="width:100%;padding:10px;border-radius:8px;background:#294664;color:white;border:1px solid #ffffff66;font-size:16px"><option value="easy">簡単</option><option value="normal">普通</option><option value="hard">難しい</option></select><p id="kart-best" style="font-size:13px;color:#ffe66a"></p>';
    menu.querySelector('#kart-go').before(difficultyBox);
    const difficultySelect=difficultyBox.querySelector('select');difficultySelect.value=difficulty;
    const refreshBest=()=>{const best=readBest(selectedCourse,difficultySelect.value);difficultyBox.querySelector('#kart-best').textContent='ベストタイム：'+(best===null?'未記録':formatRaceTime(best));};
    difficultySelect.onchange=refreshBest;
    function renderChoices(){
        refreshBest();
        const drivers=menu.querySelector('#driver-choices');drivers.replaceChildren();
        driverOptions.forEach((d,i)=>{const btn=document.createElement('button');btn.className=i===selectedDriver?'selected':'';btn.setAttribute('aria-pressed',String(i===selectedDriver));const color='#'+d.color.toString(16).padStart(6,'0');btn.innerHTML=`<svg viewBox="0 0 100 75"><rect x="17" y="15" width="15" height="48" rx="6" fill="#151923"/><rect x="68" y="15" width="15" height="48" rx="6" fill="#151923"/><rect x="29" y="10" width="42" height="59" rx="12" fill="${color}"/><circle cx="50" cy="35" r="17" fill="white"/><path d="M35 34Q50 22 65 34V41H35Z" fill="#202d43"/></svg>${d.name}`;btn.onclick=()=>{selectedDriver=i;renderChoices();};drivers.appendChild(btn);});
        const courses=menu.querySelector('#course-choices');courses.replaceChildren();
        courseOptions.forEach((c,i)=>{const btn=document.createElement('button');btn.className=i===selectedCourse?'selected':'';btn.setAttribute('aria-pressed',String(i===selectedCourse));const points=c.points.map(([x,z])=>`${65+x},${65+z}`).join(' ');btn.innerHTML=`<svg viewBox="0 0 130 130"><rect width="130" height="130" rx="10" fill="#${c.grass.toString(16)}"/><polygon points="${points}" fill="none" stroke="#eee" stroke-width="13" stroke-linejoin="round"/><polygon points="${points}" fill="none" stroke="#444" stroke-width="10" stroke-linejoin="round"/></svg>${c.name}`;btn.onclick=()=>{selectedCourse=i;renderChoices();};courses.appendChild(btn);});
    }
    renderChoices();
    menu.querySelector('#kart-go').onclick=()=>{const url=new URL(location.href);url.searchParams.set('driver',selectedDriver);url.searchParams.set('course',selectedCourse);url.searchParams.set('difficulty',difficultySelect.value);url.searchParams.set('play','1');location.href=url.href;};
    const restart=document.getElementById('restart');
    if(restart)restart.onclick=()=>{const url=new URL(location.href);url.searchParams.set('play','1');location.href=url.href;};
}
kartAudio.install();
installTitleMenu();

installViewControl();

const finalStyle=document.createElement("style");finalStyle.textContent="#kart-back{top:90px!important} #restart{bottom:48px!important}";document.head.appendChild(finalStyle);

// FINAL: 妨害アイテム、グラフィック、操作補助
const hazards=[];
const attacks=[];
const bananaMat=new THREE.MeshStandardMaterial({color:0xffda27,roughness:0.4});
function dropBanana(owner=null){
    const mesh=new THREE.Group();
    for(let i=0;i<3;i++){
        const peel=new THREE.Mesh(new THREE.CapsuleGeometry(0.14,0.65,4,8),bananaMat);
        const a=i*Math.PI*2/3;
        peel.position.set(Math.cos(a)*0.3,0.32,Math.sin(a)*0.3);
        peel.rotation.z=Math.sin(a)*0.85;peel.rotation.x=Math.cos(a)*0.85;mesh.add(peel);
    }
    const source=owner?owner.mesh:car, heading=owner?owner.mesh.rotation.y:angle;
    mesh.position.copy(source.position);mesh.position.x+=Math.sin(heading)*3;mesh.position.z+=Math.cos(heading)*3;
    scene.add(mesh);hazards.push({mesh,owner,until:gameNow()+20000,armed:gameNow()+1000});
}
function launchProjectile(owner=null){
    const source=owner?owner.mesh:car;
    const candidates=rivals.filter(r=>r!==owner && r.progress<trackLength*3).map(r=>({r,mesh:r.mesh}));
    if(owner)candidates.push({r:null,mesh:car});
    if(!candidates.length)return;
    const target=candidates.reduce((a,b)=>a.mesh.position.distanceTo(source.position)<b.mesh.position.distanceTo(source.position)?a:b);
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(0.48,16,12),new THREE.MeshStandardMaterial({color:0xff3333,emissive:0xff3311,emissiveIntensity:0.6}));
    mesh.position.copy(source.position);mesh.position.y=0.65;scene.add(mesh);
    attacks.push({mesh,target,until:gameNow()+8000});
}
function hitRacer(r,now,duration){
    if(r){if(now>=r.shieldUntil)r.slowUntil=Math.max(r.slowUntil,now+duration);}
    else if(now>=shieldUntil){playerSlowUntil=Math.max(playerSlowUntil,now+duration);speed*=0.45;turboTime=0;kartAudio.hit();}
}
const fxClock=new THREE.Clock();
const shieldMesh=new THREE.Mesh(new THREE.SphereGeometry(1.55,24,16),new THREE.MeshBasicMaterial({color:0x4fdfff,transparent:true,opacity:0.2,depthWrite:false}));
shieldMesh.position.y=0.95;shieldMesh.visible=false;car.add(shieldMesh);
for(const r of rivals){r.shieldMesh=shieldMesh.clone();r.mesh.add(r.shieldMesh);}
function finalEffects(){
    requestAnimationFrame(finalEffects);
    const dt=Math.min(fxClock.getDelta(),0.05),now=gameNow();
    if(paused)return;
    shieldMesh.visible=raceStarted&&!raceFinished&&now<shieldUntil;
    for(const r of rivals)r.shieldMesh.visible=raceStarted&&!raceFinished&&now<r.shieldUntil;
    if(!raceStarted||raceFinished)return;
    for(let i=hazards.length-1;i>=0;i--){
        const h=hazards[i];let hit=false;
        if(now>h.armed){
            for(const r of rivals)if(r!==h.owner&&r.progress<trackLength*3&&r.mesh.position.distanceTo(h.mesh.position)<1.8){hitRacer(r,now,2800);hit=true;break;}
            if(!hit&&h.owner&&car.position.distanceTo(h.mesh.position)<1.8){hitRacer(null,now,1500);hit=true;}
        }
        if(hit||now>h.until){scene.remove(h.mesh);h.mesh.traverse(m=>{if(m.geometry)m.geometry.dispose();});hazards.splice(i,1);if(hit)kartAudio.hit();}
    }
    for(let i=attacks.length-1;i>=0;i--){
        const a=attacks[i],target=a.target.mesh.position.clone();target.y=0.65;
        const delta=target.sub(a.mesh.position),d=delta.length();
        if(d<1.3){hitRacer(a.target.r,now,3500);if(a.target.r)kartAudio.hit();}
        if(d<1.3||now>a.until||(a.target.r && a.target.r.progress>=trackLength*3)){scene.remove(a.mesh);a.mesh.geometry.dispose();a.mesh.material.dispose();attacks.splice(i,1);}
        else a.mesh.position.addScaledVector(delta.normalize(),Math.min(d,48*dt));
    }
    for(let i=0;i<itemBoxes.length;i++){const b=itemBoxes[i];b.position.y=1.6+0.22*Math.sin(now/350+i);}
}
// 中央の破線、光沢のあるアイテム、コース別の色調
const dashGeo=new THREE.BoxGeometry(0.14,0.018,2.2);
const dashMat=new THREE.MeshBasicMaterial({color:0xe5e8ec});
for(let d=7;d<trackLength-5;d+=7){const {p,t}=trackAt(d);const m=new THREE.Mesh(dashGeo,dashMat);m.position.set(p.x,0.058,p.z);m.rotation.y=Math.atan2(t.x,t.z);scene.add(m);}
itemTexture.colorSpace=THREE.SRGBColorSpace;
itemBoxes.forEach(b=>{b.material=new THREE.MeshStandardMaterial({map:itemTexture,emissive:0x5125a0,emissiveIntensity:0.35,roughness:0.35});const edges=new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry),new THREE.LineBasicMaterial({color:0xf0ddff}));b.add(edges);});
const assist=document.createElement('button');assist.id='auto-accelerator';assist.textContent='自動アクセル OFF';
assist.style.cssText='position:fixed;left:20px;bottom:132px;z-index:250;padding:10px 14px;border:2px solid white;border-radius:10px;background:#214b6d;color:white;cursor:pointer;font-weight:bold';
assist.onclick=()=>{autoAccel=!autoAccel;assist.textContent='自動アクセル '+(autoAccel?'ON':'OFF');assist.style.background=autoAccel?'#16844d':'#214b6d';};document.body.appendChild(assist);
window.addEventListener('blur',()=>{assist.textContent='自動アクセル OFF';assist.style.background='#214b6d';});
const polished=document.createElement('style');polished.textContent=`#hud,#race-info,#item-display,#drift-meter{box-shadow:0 4px 18px #0005;border:1px solid #ffffff66;background:linear-gradient(145deg,#132338ed,#243b51e8)} #controls button,#drift-button,#item-button{box-shadow:0 4px 0 #0005;font-size:clamp(12px,2vw,18px);white-space:nowrap} #controls button:active,#drift-button:active,#item-button:active{transform:scale(.94)} #minimap{box-shadow:0 4px 18px #0005} @media(max-width:700px){#controls button{width:64px!important;height:56px!important}.steering,.pedals{padding:0 8px!important;gap:6px!important} #drift-button,#item-button{width:90px!important;right:8px!important;height:48px!important} #drift-button{bottom:100px!important} #item-button{bottom:155px!important} #minimap{width:110px;height:110px} #auto-accelerator{left:8px!important;bottom:100px!important;font-size:11px} #drift-meter{width:110px!important;bottom:125px!important} #race-info{min-width:70px!important;padding:8px!important} #rank{font-size:28px!important} #lap,#timer{font-size:13px!important}}`;
document.head.appendChild(polished);
// 最終仕上げ：一時停止・復帰・アイテム状態表示
const polishUI=document.createElement('style');
polishUI.textContent=`#kart-pause,#kart-reset{position:fixed;z-index:310;top:140px;background:#172d47;color:white;border:1px solid #ffffff99;border-radius:9px;padding:9px 12px;cursor:pointer;font-weight:bold}#kart-pause{left:20px}#kart-reset{left:112px}#kart-status{position:fixed;top:72px;left:50%;transform:translateX(-50%);background:#14283de8;color:#fff;border-radius:9px;padding:6px 12px;z-index:240;font: bold 13px sans-serif;pointer-events:none}#kart-pause-overlay{position:fixed;inset:0;z-index:10000;background:#09192acc;display:grid;place-items:center;color:white;font-family:sans-serif}#kart-pause-overlay[hidden]{display:none}#kart-pause-overlay button{display:block;width:100%;margin:10px 0;padding:12px;border:1px solid white;border-radius:10px;background:#294664;color:white;font-size:16px;cursor:pointer}#item-button:disabled{opacity:.55;cursor:default}#kart-panel button:focus-visible,button:focus-visible{outline:3px solid #ffe66a;outline-offset:2px}@media(max-width:700px){#kart-pause,#kart-reset{top:135px;font-size:11px;padding:5px}#kart-reset{left:82px}#kart-status{top:65px;font-size:10px}}`;
document.head.appendChild(polishUI);
const pauseButton=document.createElement('button');pauseButton.id='kart-pause';pauseButton.textContent='一時停止';document.body.appendChild(pauseButton);
const resetButton=document.createElement('button');resetButton.id='kart-reset';resetButton.textContent='コース復帰';document.body.appendChild(resetButton);
const statusText=document.createElement('div');statusText.id='kart-status';document.body.appendChild(statusText);
const pauseOverlay=document.createElement('div');pauseOverlay.id='kart-pause-overlay';pauseOverlay.hidden=true;
pauseOverlay.innerHTML='<div style="background:#10243c;padding:28px;border-radius:20px;width:min(360px,85vw);text-align:center;box-sizing:border-box"><h1>PAUSE</h1><p>矢印 / WASD：走行<br>Space：ドリフト　E：アイテム<br>C：視点　P：一時停止　R：コース復帰</p><button id="kart-resume">レース再開</button><button id="kart-pause-retry">最初から</button><button id="kart-pause-menu">タイトルへ戻る</button></div>';
document.body.appendChild(pauseOverlay);
function clearDriving(){for(const k in keys)keys[k]=false;drifting=false;autoAccel=false;steerSmooth=0;assist.textContent='自動アクセル OFF';assist.style.background='#214b6d';}
function togglePause(){
    if(!raceStarted||raceFinished)return;
    if(paused){pausedTotal+=performance.now()-pausedAt;paused=false;clearDriving();pauseOverlay.hidden=true;}
    else{pausedAt=performance.now();paused=true;clearDriving();pauseOverlay.hidden=false;}
}
pauseButton.onclick=togglePause;pauseOverlay.querySelector('#kart-resume').onclick=togglePause;
pauseOverlay.querySelector('#kart-pause-retry').onclick=()=>{const u=new URL(location.href);u.searchParams.set('play','1');location.href=u.href;};
pauseOverlay.querySelector('#kart-pause-menu').onclick=()=>{const u=new URL(location.href);u.searchParams.delete('play');location.href=u.href;};
function recoverKart(){
    if(paused||!raceStarted||raceFinished)return;
    const pose=trackAt(previousDistance);car.position.copy(pose.p);angle=Math.atan2(-pose.t.x,-pose.t.z);car.rotation.y=angle;
    speed=0;turboTime=0;driftCharge=0;clearDriving();
}
resetButton.onclick=recoverKart;
window.addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='KeyP'||e.code==='Escape'){e.preventDefault();togglePause();}if(e.code==='KeyR')recoverKart();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&raceStarted&&!raceFinished&&!paused)togglePause();});
function updateFinalUI(){
    requestAnimationFrame(updateFinalUI);
    const active=raceStarted&&!raceFinished,now=gameNow();
    pauseButton.hidden=!active;resetButton.hidden=!active;statusText.hidden=!active;
    document.getElementById('item-button').disabled=!active||paused||!currentItem;
    const messages=[];
    if(now<shieldUntil)messages.push('シールド '+Math.ceil((shieldUntil-now)/1000)+'秒');
    if(now<playerSlowUntil)messages.push('妨害を受けています');
    if(turboTime>0)messages.push('ターボ '+Math.ceil(turboTime)+'秒');
    statusText.textContent=messages.join(' / ');statusText.hidden=!active||!messages.length;
}
updateFinalUI();

// 各ループは一度だけ起動
animate();updateRivals();updateRace();drawMinimap();checkCollisions();checkBoundary();updateDrift();updateItems();finalEffects();