/* Hand classification adapted from wangxj26/starlit-christmas-tree (Apache-2.0). */
let loaderQueue = Promise.resolve();

const standalone=typeof __STANDALONE__ !== 'undefined' && __STANDALONE__;
const loadLandmarker=typeof __STANDALONE__ !== 'undefined' && __STANDALONE__ ? null : function () {
  const load = loaderQueue.then(async () => {
    const {FilesetResolver,HandLandmarker}=await import('./vendor/mediapipe/vision_bundle.mjs');
    const local=await FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm');
    const previous=globalThis.Module;
    const config={
      ...previous,
      printErr(message) {
        // Emscripten sends this successful startup diagnostic to stderr.
        if (message==='INFO: Created TensorFlow Lite XNNPACK delegate for CPU.') console.info(message);
        else if (previous?.printErr) previous.printErr(message);
        else console.error(message);
      }
    };
    globalThis.Module=config;
    try {
      // CPU keeps the hand tracker independent of the scene's WebGL context.
      return await HandLandmarker.createFromOptions(local,{
        baseOptions:{modelAssetPath:'./vendor/hand_landmarker.task',delegate:'CPU'},
        runningMode:'VIDEO',numHands:1
      });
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
const alpha = (elapsed, timeConstant) => 1 - Math.exp(-elapsed / timeConstant);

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

export function createGestureControl({button,announce,onHand,onLoss,onTurn,onPhoto,hasPhotos}) {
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
    if (meter.value!==value) {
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
    if (session.openness!==undefined) onLoss(session.openness);
    session.openness = session.filtered = session.position = session.pinchSince = undefined;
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
    cancelAnimationFrame(session.frame);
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

  function follow(session,landmarks,now) {
    const elapsed = clamp(now-session.lastHand,1,150);
    session.lastHand = now;
    const hand = readHand(landmarks,video.videoWidth/video.videoHeight);
    const frozen = updatePinch(session,hand,now);
    if (session.openness===undefined || !frozen) {
      // With a large hand movement the EMA responds faster. Rate limiting then
      // catches isolated outliers; small changes get extra smoothing near rest.
      session.filtered ??= hand.openness;
      session.openness ??= hand.openness;
      const change = Math.abs(hand.openness-session.filtered);
      session.filtered += (hand.openness-session.filtered)*alpha(elapsed,change>0.09 ? 55 : 115);
      const limit = elapsed*0.0055;
      session.openness += clamp(session.filtered-session.openness,-limit,limit);
      if (hand.openness===0 && session.openness<0.008) session.openness=0;
      if (hand.openness===1 && session.openness>0.992) session.openness=1;
    }

    const position = session.position ??= {x:hand.x,y:hand.y,anchorX:hand.x,anchorY:hand.y};
    const response = alpha(elapsed,78);
    position.x += (hand.x-position.x)*response;
    position.y += (hand.y-position.y)*response;
    const dx = position.x-clamp(position.anchorX,position.x-0.004,position.x+0.004);
    const dy = position.y-clamp(position.anchorY,position.y-0.004,position.y+0.004);
    position.anchorX += dx;
    position.anchorY += dy;
    onTurn(dx*(2*Math.PI/0.72),dy*1.75);
    onHand(session.openness);
    drawSkeleton(landmarks);
    showOpenness(session.openness);
    showStatus(session.pinched || now<session.freezeUntil ? '已切换相册' : '跟手过渡中');
  }

  function predict(session) {
    if (active!==session) return;
    try {
      const now = performance.now();
      if (video.readyState>=2 && now-session.at>=33 && session.previousVideo!==video.currentTime) {
        session.previousVideo = video.currentTime;
        session.at = now;
        const hand = session.landmarker.detectForVideo(video,now).landmarks[0];
        if (hand) follow(session,hand,now);
        else {
          clearSkeleton();
          session.pinchSince = undefined;
        }
      }
      if (session.openness!==undefined && now-session.lastHand>=lostAfter) {
        finishPose(session);
        showStatus('等待手掌进入画面');
      }
      session.frame = requestAnimationFrame(() => predict(session));
    } catch {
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
    const session={at:-Infinity,lastHand:-Infinity,lastPhoto:-Infinity,freezeUntil:0};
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
      const walker=await loadLandmarker();
      if (active!==session) {
        walker.close();
        return;
      }
      session.landmarker=walker;
      showStatus('等待手掌进入画面');
      predict(session);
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
}
