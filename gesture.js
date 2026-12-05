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

function classify(landmarks) {
  const distance = (a,b) => Math.hypot(landmarks[a].x-landmarks[b].x,landmarks[a].y-landmarks[b].y);
  const palm = Math.max(0.0001,distance(0,9));
  const fingers = [[8,6],[12,10],[16,14],[20,18]];
  const extended = fingers.filter(([tip,joint]) => distance(tip,0)>distance(joint,0)*1.22).length;
  if (distance(4,8)/palm<0.31 && distance(8,0)>distance(5,0)*1.10) return 'photo';
  if (extended===4) return 'scatter';
  if (extended<=1) return 'form';
  return '';
}

export function createGestureControl({button,announce,onState,onTurn,onPhoto}) {
  const panel=document.querySelector('#gesture-panel');
  const preview=document.querySelector('#gesture-preview');
  const toggle=document.querySelector('#gesture-preview-toggle');
  const video=document.querySelector('#gesture-video');
  const status=document.querySelector('#gesture-status');
  const labels={scatter:'张掌 · 已散开',form:'握拳 · 已聚拢',photo:'捏合 · 已切换相册'};
  let active;
  toggle.addEventListener('click',() => {
    preview.hidden=!preview.hidden;
    toggle.setAttribute('aria-expanded',String(!preview.hidden));
    toggle.textContent=preview.hidden ? '展开手势预览' : '收起手势预览';
  });

  function showStatus(message) {
    if (status.textContent!==message) status.textContent=message;
  }
  function stop() {
    const session = active;
    active = undefined;
    button.setAttribute('aria-pressed','false');
    panel.hidden=true;
    if (!session) return;
    cancelAnimationFrame(session.frame);
    for (const track of session.stream?.getTracks() ?? []) track.stop();
    video.pause();
    video.srcObject=null;
    session.landmarker?.close();
  }
  function predict(session) {
    if (active!==session) return;
    try {
      const now=performance.now();
      if (video.readyState>=2 && now-session.at>=66 && session.previousVideo!==video.currentTime) {
        session.previousVideo=video.currentTime;
        session.at=now;
        const hands=session.landmarker.detectForVideo(video,now).landmarks;
        if (hands.length) {
          const hand=hands[0];
          session.lastHand=now;
          const action=classify(hand);
          if (action!==session.candidate) {
            session.candidate=action;
            session.since=now;
          }
          if (now-session.since>=205 && action!==session.pose) {
            session.pose=action;
            if (action==='photo' && now-session.lastPhoto>=650) {
              onPhoto();
              session.lastPhoto=now;
            }
            if (action==='scatter') onState(true);
            if (action==='form') onState(false);
            showStatus(labels[action] ?? '已识别手掌');
          }

          const mirrorX=1-hand[9].x;
          session.x=session.x===undefined ? mirrorX : session.x+(mirrorX-session.x)*0.32;
          session.anchor??=session.x;
          const delta=session.x-session.anchor;
          if (action==='photo' || action==='form' || Math.abs(delta)>0.22) {
            session.anchor=session.x;
          } else if (Math.abs(delta)>=0.018) {
            onTurn(Math.max(-0.18,Math.min(0.18,delta*4.1)));
            session.anchor=session.x;
            showStatus('挥手 · 旋转中');
          } else if (session.pose===session.candidate) {
            showStatus(labels[session.pose] ?? '已识别手掌');
          }
        } else {
          session.x=session.anchor=session.candidate=undefined;
          if (now-session.lastHand>370) {
            session.pose=undefined;
            showStatus('等待手掌进入画面');
          }
        }
      }
      session.frame=requestAnimationFrame(() => predict(session));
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
    const session={at:0,lastHand:-Infinity,lastPhoto:-Infinity,since:0};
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
