import * as THREE from 'three';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';
import { createParticles, FLOOR, TIP } from './particles.js';
import { createBackdrop, createRibbons, createStar, createPool, createOrnaments, makeStudio } from './details.js';
import { createFireworks } from './fireworks.js';
import { createGestureControl } from './gesture.js';
import { customize } from './customize.js';
import { createIntro } from './intro.js';

const canvasHost=document.querySelector('#canvas');
const scatterButton=document.querySelector('#scatter');
const fireworksButton=document.querySelector('#fireworks');
const status=document.querySelector('#status');
const preference=matchMedia('(prefers-reduced-motion: reduce)');
const small=matchMedia('(max-width: 700px), (pointer:coarse)');
let toastTimer;

class RadialBloomPass extends UnrealBloomPass {
  getSeperableBlurMaterial(radius) {
    const material=super.getSeperableBlurMaterial(radius);
    // A Gaussian with enough samples to reach its tail avoids boxy halos on isolated lights.
    const sigma=Math.max(0.72,(radius-1)/2.8);
    material.uniforms.gaussianCoefficients.value=Array.from({length:radius},(_,index) => {
      return Math.exp(-0.5*(index/sigma)**2);
    });
    return material;
  }
}

function announce(message) {
  clearTimeout(toastTimer);
  status.textContent=message;
  status.hidden=false;
  toastTimer=setTimeout(() => {status.hidden=true;},4800);
}

function start(context,canvas) {
  const scene=new THREE.Scene();
  const root=new THREE.Group();
  scene.add(root);
  const camera=new THREE.PerspectiveCamera(34,1,0.15,270);
  const renderer=new THREE.WebGLRenderer({canvas,context,antialias:false,powerPreference:'high-performance'});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.11;
  renderer.info.autoReset=false;
  canvasHost.append(canvas);

  const composer=new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene,camera));
  const bloom=new RadialBloomPass(new THREE.Vector2(1,1),0.40,0.34,1.12);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const backdrop=createBackdrop(scene);
  const pool=createPool(scene);
  const ribbons=createRibbons(root);
  const studio=makeStudio(renderer);
  scene.environment=studio.texture;

  const firework=createFireworks(document.querySelector('#fireworks-canvas'));
  const personal=customize({announce});
  let mobile;
  let tier;
  let particles;
  let star;
  let ornaments;
  let zoom=1, zoomTarget=1;
  let yaw=0, pitch=0;
  let nextYaw=0, nextPitch=0;
  let inertiaX=0,inertiaY=0;
  let lastInput=-Infinity;
  let morph=0, morphTarget=0, scattered=false;
  let morphRate=2.85;
  let lastHandOpenness;
  let manualHandAnchor;
  let lastFrame=performance.now(), time=0;
  let pixelFactor=1, distance=55;
  let hiddenUI=false;
  const measurements=[];
  const timed=new URLSearchParams(location.search).has('qa');
  const target=new THREE.Vector3();
  const pointerPos=new THREE.Vector3();
  const pointerPlane=new THREE.Plane(new THREE.Vector3(0,0,1),0);
  const raycaster=new THREE.Raycaster();
  const pointerNdc=new THREE.Vector2();
  const projected=new THREE.Vector3();
  let fingertip;
  let pointerStrength=0;
  const projectHeight = y => {
    projected.set(0,y,0).project(camera);
    return { x:(projected.x+1)*innerWidth/2, y:(1-projected.y)*innerHeight/2 };
  };

  const intro=createIntro({
    reducedMotion:preference,
    playMusic:personal.playMusic,
    onDust:lines => firework.releaseWords(lines,projectHeight(FLOOR)),
    onBurst:() => firework.introBurst(projectHeight(TIP+0.84),preference.matches),
    onReplay() {
      gesture.stop();
      setScatter(false);
      morph=morphTarget=0;
      yaw=nextYaw=pitch=nextPitch=inertiaX=inertiaY=0;
      zoom=zoomTarget=1;
      lastHandOpenness=manualHandAnchor=undefined;
      hiddenUI=false;
      document.querySelector('.greeting').hidden=false;
      document.querySelector('.view-tools').hidden=false;
      firework.clearIntro();
      firework.clearForReplay();
    },
    onFinish() {
      firework.clearIntro();
      canvasHost.focus({preventScroll:true});
      indicateInput();
    }
  });

  function replaceTier() {
    if (tier) {
      const geometries=new Set();
      const materials=new Set();
      tier.traverse(o => {
        if (o.geometry) geometries.add(o.geometry);
        if (o.material) materials.add(o.material);
        if (o.isInstancedMesh) o.dispose();
      });
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      root.remove(tier);
    }
    tier=new THREE.Group();
    root.add(tier);
    particles=createParticles(mobile);
    tier.add(...particles.tree,...particles.atmosphere);
    star=createStar(tier,mobile);
    ornaments=createOrnaments(tier,mobile);
  }

  function resize() {
    const useMobile=small.matches && Math.min(innerWidth,innerHeight)<730;
    if (mobile!==useMobile) {
      mobile=useMobile;
      replaceTier();
    }
    const width=canvasHost.clientWidth;
    const height=canvasHost.clientHeight;
    const ratio=Math.min(devicePixelRatio,mobile?1.22:1.35);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width,height,false);
    camera.aspect=width/Math.max(height,1);
    camera.updateProjectionMatrix();
    composer.setPixelRatio(ratio);
    composer.setSize(width,height);
    const bloomScale=mobile?0.85:1;
    bloom.setSize(width*ratio*bloomScale,height*ratio*bloomScale);
    backdrop.uAspect.value=camera.aspect;
    pixelFactor=height*ratio/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
    const verticalFit=15.65/Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    const horizontalFit=(mobile ? 7.85 : 6.92)/(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect);
    distance=Math.max(verticalFit,horizontalFit);
    firework.resize();
  }

  function labelScatter(value) {
    if (scattered===value) return;
    scattered=value;
    scatterButton.setAttribute('aria-pressed',String(value));
    scatterButton.lastChild.textContent=value ? '聚拢' : '散开';
  }

  function setScatter(value) {
    labelScatter(value);
    morphTarget=Number(value);
    morphRate=2.85;
    manualHandAnchor=lastHandOpenness;
  }

  function followHand(openness) {
    lastHandOpenness=openness;
    // An explicit toggle holds until the hand makes a fresh opening or closing motion.
    if (manualHandAnchor!==undefined && Math.abs(openness-manualHandAnchor)<0.065) return;
    manualHandAnchor=undefined;
    morphTarget=openness;
    morphRate=7.8;
    labelScatter(openness>=0.60);
  }

  function releaseHand(openness) {
    lastHandOpenness=undefined;
    if (manualHandAnchor===undefined) {
      const open=openness>=0.60;
      labelScatter(open);
      morphTarget=Number(open);
      morphRate=3.2;
    }
    manualHandAnchor=undefined;
    indicateInput();
  }

  function indicateInput() {
    lastInput=performance.now();
  }
  function zoomBy(factor) {
    zoomTarget=THREE.MathUtils.clamp(zoomTarget*factor,0.54,1.26);
    indicateInput();
  }

  scatterButton.addEventListener('click',() => setScatter(!scattered));
  fireworksButton.addEventListener('click',() => {
    if (firework.trigger()) announce('烟花即将绽放');
  });
  const gesture=createGestureControl({
    button:document.querySelector('#gesture'),announce,
    onHand:followHand,
    onLoss:releaseHand,
    onTip(point) {
      fingertip=point;
      firework.fingertip(point);
    },
    onTurn(turn,tilt) {
      inertiaX=inertiaY=0;
      if (!turn && !tilt) return;
      nextYaw+=turn;
      nextPitch=THREE.MathUtils.clamp(nextPitch+tilt,-0.36,0.36);
      indicateInput();
    },
    hasPhotos:personal.hasPhotos,
    onPhoto:personal.openNext
  });

  const pointers=new Map();
  let origin;
  let lastTap;
  let pinchStart=0;
  let pinchZoom=1;
  const gap=() => {
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  };
  canvasHost.addEventListener('pointerdown',event => {
    if ((event.pointerType==='mouse' && event.button!==0) || pointers.size===2) return;
    canvasHost.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    indicateInput();
    inertiaX=inertiaY=0;
    canvasHost.classList.add('dragging');
    if (pointers.size===1) origin={x:event.clientX,y:event.clientY,moved:false};
    if (pointers.size===2) {
      pinchStart=Math.max(1,gap());
      pinchZoom=zoomTarget;
      origin.moved=true;
      lastTap=undefined;
    }
  });
  canvasHost.addEventListener('pointermove',event => {
    const point=pointers.get(event.pointerId);
    if (!point) return;
    const dx=event.clientX-point.x, dy=event.clientY-point.y;
    point.x=event.clientX;
    point.y=event.clientY;
    indicateInput();
    if (pointers.size===2) {
      zoomTarget=THREE.MathUtils.clamp(pinchZoom*pinchStart/Math.max(1,gap()),0.54,1.26);
      return;
    }
    if (Math.hypot(point.x-origin.x,point.y-origin.y)>5) origin.moved=true;
    nextYaw+=dx*0.008;
    nextPitch=THREE.MathUtils.clamp(nextPitch+dy*0.006,-0.42,0.42);
    inertiaX=THREE.MathUtils.clamp(dx*0.43,-11,11);
    inertiaY=THREE.MathUtils.clamp(dy*0.25,-6,6);
  });
  function endPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (pointers.size) return;
    canvasHost.classList.remove('dragging');
    if (event.type!=='pointerup') return;
    if (performance.now()-lastInput>85) inertiaX=inertiaY=0;
    if (event.pointerType==='mouse' || origin.moved) return;
    const now=performance.now();
    if (lastTap && now-lastTap.at<310 && Math.hypot(lastTap.x-event.clientX,lastTap.y-event.clientY)<30) {
      setScatter(!scattered);
      lastTap=undefined;
    } else {
      lastTap={at:now,x:event.clientX,y:event.clientY};
    }
  }
  for (const action of ['pointerup','pointercancel','lostpointercapture']) canvasHost.addEventListener(action,endPointer);
  canvasHost.addEventListener('dblclick',event => {
    if (event.sourceCapabilities?.firesTouchEvents) return;
    setScatter(!scattered);
  });
  canvasHost.addEventListener('wheel',event => {
    event.preventDefault();
    const units=event.deltaMode===1 ? 16 : event.deltaMode===2 ? innerHeight : 1;
    zoomBy(Math.exp(THREE.MathUtils.clamp(event.deltaY*units,-800,800)*0.00115));
  },{passive:false});
  window.addEventListener('keydown',event => {
    if (intro.frame.phase!=='done' || event.repeat || event.target.matches('input,button,textarea') || document.querySelector('dialog[open]')) return;
    if (event.key.toLowerCase()==='h') {
      hiddenUI=!hiddenUI;
      document.querySelector('.greeting').hidden=hiddenUI;
      document.querySelector('.view-tools').hidden=hiddenUI;
    }
    if (event.target!==canvasHost) return;
    switch (event.key) {
      case ' ': setScatter(!scattered); break;
      case '+': case '=': zoomBy(0.90); break;
      case '-': zoomBy(1.11); break;
      case 'ArrowLeft': nextYaw-=0.24; break;
      case 'ArrowRight': nextYaw+=0.24; break;
      case 'ArrowUp': nextPitch=Math.max(-0.42,nextPitch-0.11); break;
      case 'ArrowDown': nextPitch=Math.min(0.42,nextPitch+0.11); break;
      default: return;
    }
    event.preventDefault();
    indicateInput();
  });

  let primed=false;
  function render(now) {
    const frameStart=performance.now();
    const raw=(now-lastFrame)/1000;
    const dt=THREE.MathUtils.clamp(raw,0,0.05);
    lastFrame=now;
    time+=Math.min(raw,0.12);
    const interactionTime=THREE.MathUtils.clamp(raw,0,0.20);
    const response=1-Math.exp(-interactionTime*9.5);
    const opening=intro.update(now);
    const forming=opening.phase!=='done';
    if (!pointers.size) {
      const dragDamp=Math.exp(-dt*7.5);
      nextYaw+=inertiaX*dt*0.35;
      nextPitch=THREE.MathUtils.clamp(nextPitch+inertiaY*dt*0.22,-0.42,0.42);
      inertiaX*=dragDamp;
      inertiaY*=dragDamp;
      if (!forming && lastHandOpenness===undefined && now-lastInput>2400) {
        nextYaw+=dt*(preference.matches ? 0.018 : 0.084);
      }
    }
    yaw+=(nextYaw-yaw)*response;
    pitch+=(nextPitch-pitch)*response;
    zoom+=(zoomTarget-zoom)*response;
    morph=THREE.MathUtils.damp(morph,morphTarget,morphRate,interactionTime);
    if (Math.abs(morph-morphTarget)<0.004) morph=morphTarget;

    camera.position.set(0,2.6-THREE.MathUtils.clamp(1-zoom,0,0.5)*1.0,distance*zoom);
    target.set(0,(mobile ? 0.79 : 1.54)+THREE.MathUtils.clamp(1-zoom,0,0.46)*10.4*(1-morph),0);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    root.rotation.set(pitch,yaw,0);
    if (fingertip) {
      root.updateMatrixWorld();
      pointerNdc.set(fingertip.x*2-1,1-fingertip.y*2);
      raycaster.setFromCamera(pointerNdc,camera);
      if (raycaster.ray.intersectPlane(pointerPlane,pointerPos)) root.worldToLocal(pointerPos);
    }
    pointerStrength=THREE.MathUtils.damp(pointerStrength,fingertip ? 0.86 : 0,13,interactionTime);
    if (pointerStrength<0.001) pointerStrength=0;
    const timeUniforms=[...particles.tree,...particles.atmosphere];
    for (const layer of timeUniforms) {
      const u=layer.material.uniforms;
      u.uTime.value=time;
      u.uMorph.value=morph;
      u.uPixels.value=pixelFactor;
      u.uIntro.value=opening.progress;
      u.uMotion.value=preference.matches ? 0.4 : 1;
      u.uPointerPos.value.copy(pointerPos);
      u.uPointerStrength.value=pointerStrength;
    }
    // Cancel the component of root rotation applied to the far star field and ground.
    for (const layer of particles.atmosphere) {
      layer.quaternion.copy(root.quaternion).invert();
    }
    const fade=1-THREE.MathUtils.smoothstep(morph,0,0.91);
    backdrop.uSpread.value=morph;
    for (const u of [...ribbons,pool,...star.materials]) {
      u.uFade.value=fade;
      u.uTime.value=time;
      u.uIntro.value=opening.progress;
      if (u.uPixels) u.uPixels.value=pixelFactor;
    }
    const starProgress=opening.star;
    const pop=THREE.MathUtils.smoothstep(starProgress,0,0.23);
    const flare=pop*Math.pow(Math.max(0,1-starProgress),3.5);
    star.rig.visible=starProgress>=0 && fade>0.006;
    star.rig.scale.setScalar(0.08+0.92*pop+0.19*flare);
    for (const u of star.materials) {
      u.uFlare.value=flare;
      u.uFade.value=fade*THREE.MathUtils.smoothstep(starProgress,0,0.13);
    }
    star.rig.rotation.y=-yaw+0.21*Math.sin(time*0.61)+0.16;
    star.rig.rotation.z=0.028*Math.sin(time*0.38)-0.025;
    star.orbit.rotation.y=time*0.16;
    ornaments.update(time,morph,opening.progress);
    firework.paint(dt,Math.min(raw,0.15));
    renderer.info.reset();
    // Prime the same scene once behind the cover before its first visible frame.
    if (opening.elapsed>=4.32 || opening.phase==='done' || !primed) {
      composer.render(dt);
      primed=true;
    }
    if (timed && raw>0 && raw<1 && !document.hidden) {
      measurements.push({ms:raw*1000,cpu:performance.now()-frameStart});
      if (measurements.length>300) measurements.shift();
    }
    requestAnimationFrame(render);
  }

  resize();
  window.addEventListener('resize',resize);
  small.addEventListener('change',resize);
  requestAnimationFrame(render);
  canvasHost.dataset.ready='true';
  if (timed) {
    window.sceneQA={
      reset() {measurements.length=0;},
      read() {
        const ms=measurements.map(frame => frame.ms).sort((a,b) => a-b);
        const cpu=measurements.map(frame => frame.cpu).sort((a,b) => a-b);
        const at=(list,q) => list[Math.floor((list.length-1)*q)] ?? null;
        const debug=context.getExtension('WEBGL_debug_renderer_info');
        return {
          viewport:[innerWidth,innerHeight,devicePixelRatio],renderPixels:[canvas.width,canvas.height],mobile,morph,morphTarget,morphRate,reducedMotion:preference.matches,zoom,zoomTarget,yaw,pitch,
          counts:{...particles.counts,...ornaments.counts},calls:renderer.info.render.calls,
          gpu:debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER),
          samples:ms.length,fps:ms.length ? 1000*ms.length/ms.reduce((sum,n) => sum+n,0) : null,
          frameMedian:at(ms,.50),frameP95:at(ms,.95),submitMedian:at(cpu,.50),submitP95:at(cpu,.95),
          bloom:{strength:bloom.strength,radius:bloom.radius,threshold:bloom.threshold},
          intro:{...intro.frame,ribbonProgress:ribbons[0].uIntro.value,starVisible:star.rig.visible},
          gesture:gesture.read(),pointerStrength,pointerPos:pointerPos.toArray(),fingertip,
          fireworks:firework.active,fineEffects:firework.fineEffects,dialogs:document.querySelectorAll('dialog[open]').length
        };
      }
    };
  }
}

function showCanvasError() {
  document.querySelector('#intro').hidden=true;
  document.querySelector('#scene').inert=false;
  document.body.classList.remove('intro-active');
  announce(document.querySelector('#canvas-error').content.textContent);
}

const canvas=document.createElement('canvas');
const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
if (context) {
  try {
    start(context,canvas);
  } catch (error) {
    console.error(error);
    showCanvasError();
  }
} else {
  showCanvasError();
}
