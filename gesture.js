/* Hand classification adapted from wangxj26/starlit-christmas-tree (Apache-2.0). */
import { OneEuro, OneEuroVector } from './one-euro.js';

let loaderQueue = Promise.resolve();

const standalone=typeof __STANDALONE__ !== 'undefined' && __STANDALONE__;
const loadLandmarker=typeof __STANDALONE__ !== 'undefined' && __STANDALONE__ ? null : function (preferred = 'GPU') {
  const load = loaderQueue.then(async () => {
    const {FilesetResolver,HandLandmarker}=await import('./vendor/mediapipe/vision_bundle.mjs');
    const local=await FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm');
    const previous=globalThis.Module;
    const config={
      ...previous,
      printErr(message) {
        // Emscripten sends both informational startup diagnostics and delegate failures here.
        // The rejected initialization promise handles failed startup and recovery.
        console.debug(message);
      }
    };
    globalThis.Module=config;
    try {
      const create = delegate => HandLandmarker.createFromOptions(local,{
        baseOptions:{modelAssetPath:'./vendor/hand_landmarker.task',delegate},
        runningMode:'VIDEO',numHands:1
      });
      for (const delegate of preferred==='GPU' ? ['GPU','CPU'] : ['CPU']) {
        try {
          return { landmarker: await create(delegate), delegate };
        } catch (error) {
          if (delegate==='CPU') throw error;
          console.info('MediaPipe GPU unavailable; trying CPU.');
        }
      }
    } finally {
      if (globalThis.Module===config || globalThis.Module===undefined) globalThis.Module=previous;
    }
  });
  loaderQueue=load.catch(() => {});
  return load;
};

const palmJoints = [0, 5, 9, 13, 17];
const fingertips = [4, 8, 12, 16, 20];
const fingerBones = [
  [0,1],[1,2],[2,3],[3,4], [0,5],[5,6],[6,7],[7,8], [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16], [13,17],[17,18],[18,19],[19,20],[17,0]
];
const lostAfter = 420;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const endStops = openness => clamp((openness-0.075)/0.85,0,1);
const jointDirection = (from,to) => [to.x-from.x,to.y-from.y,to.z-from.z];
const length = vector => Math.hypot(...vector);
const distance3D = (a,b) => length(jointDirection(a,b));
const cosine = (a,b) => clamp((a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/Math.max(1e-10,length(a)*length(b)),-1,1);
const remap = (value, closed, open) => clamp((value-closed)/(open-closed),0,1);

export function worldPalmOpenness(joints) {
  if (joints?.length!==21 || !joints.every(p => [p.x,p.y,p.z].every(Number.isFinite))) return undefined;
  const wrist = joints[0];
  const palmWidth = distance3D(joints[5],joints[17]);
  const palmSize = palmWidth+distance3D(wrist,joints[9]);
  if (palmSize<1e-5) return undefined;
  const fingers = [5,9,13,17].map(mcp => {
    const [root,pip,dip,tip] = joints.slice(mcp,mcp+4);
    const proximal = jointDirection(root,pip);
    const middle = jointDirection(pip,dip);
    const distal = jointDirection(dip,tip);
    const alignment = 0.51*cosine(proximal,middle)+0.28*cosine(proximal,jointDirection(pip,tip))+0.21*cosine(middle,distal);
    const curl = remap(alignment,0.10,0.91);
    const base = remap(cosine(jointDirection(wrist,root),proximal),-0.42,0.68);
    return curl*(0.64+0.36*base);
  });
  const [cmc,mcp,ip,tip] = joints.slice(1,5);
  const across = jointDirection(joints[17],joints[5]);
  const extend = (cosine(jointDirection(cmc,mcp),jointDirection(mcp,ip))+
    cosine(jointDirection(mcp,ip),jointDirection(ip,tip)))/2;
  const away = cosine(across,jointDirection(joints[5],tip));
  const thumb = 0.48*remap(extend,0.18,0.92)+0.52*remap(away,-0.25,0.83);
  const openness = endStops(0.10*thumb+0.225*fingers.reduce((sum,value) => sum+value,0));
  return { openness, fingers, pinchGap: () => distance3D(tip,joints[8])/palmSize };
}

function readHand(landmarks, aspect) {
  const center = {x:0,y:0,z:0};
  for (const joint of palmJoints) {
    center.x += landmarks[joint].x / palmJoints.length;
    center.y += landmarks[joint].y / palmJoints.length;
    center.z += (landmarks[joint].z ?? 0) / palmJoints.length;
  }
  // MediaPipe x and z share a scale. Convert y to match x before measuring.
  const distance = (a,b) => Math.hypot(a.x-b.x, (a.y-b.y)/aspect, 0.8*((a.z??0)-(b.z??0)));
  const wrist = landmarks[0];
  const palm = Math.max(0.0001, distance(wrist,landmarks[9])+distance(landmarks[5],landmarks[17]));
  const reach = fingertips.map(joint => (0.68*distance(landmarks[joint],wrist)+0.32*distance(landmarks[joint],center))/palm);
  // The thumb is shorter and contributes less than the four long fingers.
  const thumb = clamp((reach[0]-0.28)/0.28, 0, 1);
  const fingers = reach.slice(1).map((value,index) => {
    const closed = [0.46,0.45,0.41,0.37][index];
    const open = [0.96,1.05,0.98,0.83][index];
    return clamp((value-closed)/(open-closed), 0, 1);
  });
  const openness = 0.10*thumb+0.225*fingers.reduce((sum,value) => sum+value,0);
  return {
    openness: clamp((openness-0.08)/0.84, 0, 1),
    fingers,
    pinchGap: () => distance(landmarks[4],landmarks[8])/palm,
    x: 1-(center.x+landmarks[9].x)/2,
    y: (center.y+landmarks[9].y)/2
  };
}

export function createGestureControl({button,announce,onHand,onLoss,onTurn,onPhoto,hasPhotos,onTip}) {
  const panel = document.querySelector('#gesture-panel');
  const preview = document.querySelector('#gesture-preview');
  const toggle = document.querySelector('#gesture-preview-toggle');
  const video = document.querySelector('#gesture-video');
  const overlay = document.querySelector('#gesture-overlay');
  const ink = overlay.getContext('2d');
  const status = document.querySelector('#gesture-status');
  const meter = document.querySelector('#gesture-meter');
  const percentage = document.querySelector('#gesture-percentage');
  let active;

  function clearSkeleton() {
    ink.clearRect(0,0,overlay.width,overlay.height);
  }

  toggle.addEventListener('click',() => {
    preview.hidden = !preview.hidden;
    toggle.setAttribute('aria-expanded',String(!preview.hidden));
    toggle.textContent = preview.hidden ? '展开手势预览' : '收起手势预览';
    if (preview.hidden) clearSkeleton();
  });

  function showStatus(message) {
    if (status.textContent!==message) status.textContent=message;
  }

  function showOpenness(openness) {
    const value = Math.round(openness*100);
    if (meter.value!==value || meter.hidden) {
      meter.value = value;
      percentage.textContent = '开合 '+value+'%';
    }
    meter.hidden = percentage.hidden = false;
  }

  function drawSkeleton(hand) {
    clearSkeleton();
    if (preview.hidden) return;
    // Match the letterboxing of the video. Both layers are mirrored by CSS.
    const scale = Math.min(overlay.width/video.videoWidth,overlay.height/video.videoHeight);
    const width = video.videoWidth*scale, height = video.videoHeight*scale;
    const left = (overlay.width-width)/2, top = (overlay.height-height)/2;
    const points = hand.map(({x,y}) => [left+x*width,top+y*height]);
    ink.lineCap = 'round';
    ink.lineJoin = 'round';
    ink.lineWidth = 4;
    ink.strokeStyle = '#f7d79c';
    ink.shadowColor = '#fabc58';
    ink.shadowBlur = 9;
    ink.beginPath();
    for (const [from,to] of fingerBones) {
      ink.moveTo(...points[from]);
      ink.lineTo(...points[to]);
    }
    ink.stroke();
    for (const [index,[x,y]] of points.entries()) {
      const tip = fingertips.includes(index);
      ink.shadowBlur = tip ? 13 : 0;
      ink.fillStyle = tip ? '#fff4cf' : '#eac386';
      ink.beginPath();
      ink.arc(x,y,tip ? 5.6 : 3.15,0,2*Math.PI);
      ink.fill();
    }
  }

  function finishPose(session) {
    clearTimeout(session.lossTimer);
    if (session.openness!==undefined) onLoss(session.openness);
    onTip(null);
    session.openness = session.anchor = session.pinchSince = undefined;
    session.raw = undefined;
    session.opennessFilter.reset();
    session.palmFilter.reset();
    session.tipFilter.reset();
    session.pinched = false;
    session.freezeUntil = 0;
    clearSkeleton();
    meter.hidden = percentage.hidden = true;
  }

  function stop() {
    const session = active;
    active = undefined;
    button.setAttribute('aria-pressed','false');
    panel.hidden = true;
    if (!session) return;
    if (session.frameSource==='video') video.cancelVideoFrameCallback(session.frame);
    else cancelAnimationFrame(session.frame);
    finishPose(session);
    for (const track of session.stream?.getTracks() ?? []) track.stop();
    video.pause();
    video.srcObject = null;
    session.landmarker?.close();
  }

  function updatePinch(session, hand, now) {
    if (!hasPhotos()) {
      session.pinchSince = undefined;
      session.pinched = false;
      session.freezeUntil = 0;
      return false;
    }
    const gap = hand.pinchGap();
    const otherFingersOpen = hand.fingers.slice(1).every(value => value>0.38);
    if (!otherFingersOpen || gap>0.22) {
      session.pinchSince = undefined;
      session.pinched = false;
    } else if (gap<0.15 || session.pinchSince!==undefined) {
      session.pinchSince ??= now;
      if (!session.pinched && now-session.pinchSince>=170 && now-session.lastPhoto>=600) {
        session.pinched = true;
        session.lastPhoto = now;
        session.freezeUntil = now+230;
        onPhoto();
      }
    }
    return session.pinchSince!==undefined || now<session.freezeUntil;
  }

  function follow(session,landmarks,world,now) {
    const screen = readHand(landmarks,video.videoWidth/video.videoHeight);
    const spatial = worldPalmOpenness(world);
    const hand = spatial ?? screen;
    session.landmarks = spatial ? 'world' : 'normalized';
    session.raw = hand.openness;
    const filtered = session.opennessFilter.filter(hand.openness,now/1000);
    const frozen = updatePinch(session,hand,now);
    if (session.openness===undefined || !frozen) {
      session.openness = clamp((filtered-0.012)/0.976,0,1);
    }

    const position = session.palmFilter.filter(screen,now/1000);
    const anchor = session.anchor ??= {x:position.x,y:position.y};
    const dx = position.x-clamp(anchor.x,position.x-0.004,position.x+0.004);
    const dy = position.y-clamp(anchor.y,position.y-0.004,position.y+0.004);
    anchor.x += dx;
    anchor.y += dy;
    const {x,y,z} = landmarks[8];
    onTip(session.tipFilter.filter({x:clamp(1-x,0,1),y:clamp(y,0,1),z},now/1000));
    clearTimeout(session.lossTimer);
    session.lossTimer = setTimeout(() => {
      if (active!==session) return;
      finishPose(session);
      showStatus('等待手掌进入画面');
    },lostAfter);
    onTurn(dx*(2*Math.PI/0.72),dy*1.75);
    onHand(session.openness);
    drawSkeleton(landmarks);
    showOpenness(session.openness);
    showStatus(session.pinched || now<session.freezeUntil ? '已切换相册' : '跟手过渡中');
  }

  function schedule(session) {
    const handler = (now,metadata) => predict(session,now,metadata?.mediaTime ?? video.currentTime);
    session.frame = session.frameSource==='video' ? video.requestVideoFrameCallback(handler) : requestAnimationFrame(handler);
  }

  async function useDelegate(session, preferred) {
    const {landmarker,delegate} = await loadLandmarker(preferred);
    if (active!==session) {
      landmarker.close();
      return;
    }
    session.landmarker = landmarker;
    session.delegate = delegate;
    console.info('MediaPipe hand tracking: '+delegate+' / '+session.frameSource);
    showStatus('等待手掌进入画面');
    schedule(session);
  }

  async function predict(session,now,mediaTime) {
    if (active!==session) return;
    try {
      if (video.readyState>=2 && mediaTime!==session.previousVideo) {
        session.previousVideo = mediaTime;
        const result = session.landmarker.detectForVideo(video,now);
        session.frames++;
        const hand = result.landmarks[0];
        if (hand) follow(session,hand,result.worldLandmarks?.[0],now);
        else {
          onTip(null);
          clearSkeleton();
          session.pinchSince = undefined;
        }
      }
      schedule(session);
    } catch {
      if (session.delegate==='GPU') {
        session.landmarker.close();
        session.landmarker = undefined;
        finishPose(session);
        try {
          await useDelegate(session,'CPU');
          return;
        } catch {
          if (active!==session) return;
        }
      }
      stop();
      announce('手势识别已停止，可继续用鼠标或触屏。');
    }
  }

  async function start() {
    if (standalone || location.protocol==='file:') {
      announce('双击版受本地文件权限限制。使用手势请打开线上版，或双击完整版中的「点我打开圣诞树.bat」。');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      announce('此页面无法访问摄像头，可继续用鼠标或触屏。');
      return;
    }
    const session={
      lastPhoto:-Infinity,freezeUntil:0,frames:0,
      frameSource:typeof video.requestVideoFrameCallback==='function' ? 'video' : 'animation',
      opennessFilter:new OneEuro(1.2,0.48),
      palmFilter:new OneEuroVector(1.85,2.75),
      tipFilter:new OneEuroVector(2.6,4.4)
    };
    active=session;
    button.setAttribute('aria-pressed','true');
    panel.hidden=false;
    showStatus('等待摄像头授权…');
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:480},height:{ideal:360},facingMode:'user'}});
      if (active!==session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream=stream;
      stream.getVideoTracks()[0]?.addEventListener('ended',() => {
        if (active!==session) return;
        stop();
        announce('摄像头已断开。');
      },{once:true});
      showStatus('正在加载本地手势识别…');
      video.srcObject=stream;
      await video.play();
      if (active!==session) return;
      await useDelegate(session,'GPU');
    } catch (error) {
      if (active!==session) return;
      stop();
      const reason={
        NotAllowedError:'摄像头权限未开启',
        NotFoundError:'未找到摄像头',
        NotReadableError:'摄像头暂时无法使用'
      }[error.name] ?? '本地手势识别未能启动';
      announce(reason+'，可继续用鼠标或触屏。');
    }
  }
  button.addEventListener('click',() => {
    if (active) {
      stop();
      announce('手势已关闭');
    } else {
      void start();
    }
  });
  window.addEventListener('pagehide',stop);
  return {
    stop,
    read: () => active && ({
      delegate:active.delegate, frameSource:active.frameSource, frames:active.frames,
      landmarks:active.landmarks, openness:active.openness, rawOpenness:active.raw
    })
  };
}
