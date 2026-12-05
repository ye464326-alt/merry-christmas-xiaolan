import * as THREE from 'three';
import { FLOOR, TIP, TAU, GOLDEN_ANGLE, treeRadius, helix, galaxyPoint, randomSource } from './particles.js';

const shapeVertex = [
  'varying vec2 vUv;',
  'void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
].join('\n');

const output = ['#include <tonemapping_fragment>', '#include <colorspace_fragment>'].join('\n');
const uniforms = () => ({ uTime: { value: 0 }, uFade: { value: 1 }, uIntro: { value: 1 }, uFlare: { value: 0 } });

export function createBackdrop(scene) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uAspect: { value: 1.77 }, uSpread: { value: 0 } },
    depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: [
      'uniform float uAspect, uSpread;',
      'varying vec2 vUv;',
      'void main(){',
      '  vec2 p=(vUv-vec2(0.5,0.43))*vec2(max(0.72,uAspect*0.71),1.0);',
      '  float halo=exp(-dot(p*vec2(2.7,1.73),p*vec2(2.7,1.73))*2.0);',
      '  float surround=exp(-dot(p*vec2(1.39,1.38),p*vec2(1.39,1.38))*2.8);',
      '  vec3 ground=vec3(0.0040,0.0015,0.00058);',
      '  vec3 warm=vec3(0.016,0.0051,0.00095)*surround+vec3(0.028,0.0093,0.0017)*halo;',
      '  vec2 n=p*vec2(0.91,2.4);',
      '  n.y+=p.x*0.52;',
      '  float nebula=exp(-dot(n,n)*4.3)*(0.74+0.14*sin(p.x*19.+p.y*10.)+0.12*sin(p.y*28.));',
      '  gl_FragColor=vec4(ground+mix(warm,warm*0.58+vec3(0.021,0.0065,0.0011)*nebula,uSpread),1.);',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  canvas.frustumCulled = false;
  canvas.renderOrder = -20;
  scene.add(canvas);
  return material.uniforms;
}

export function createRibbons(root) {
  return [false, true].map(secondary => {
    const path = new THREE.CatmullRomCurve3(Array.from({length: 220}, (_, i) => helix(i / 219, secondary)));
    const tube = new THREE.TubeGeometry(path, 420, 1, 5, false);
    const positions = tube.attributes.position;
    const uv = tube.attributes.uv;
    const point = new THREE.Vector3();
    const center = new THREE.Vector3();
    for (let i = 0; i < positions.count; i++) {
      const t = uv.getX(i);
      path.getPointAt(t, center);
      const thickness = (0.019 + 0.011 * (1 - t)) * (secondary ? 0.51 : 1);
      point.fromBufferAttribute(positions, i).sub(center).multiplyScalar(thickness).add(center);
      positions.setXYZ(i, point.x, point.y, point.z);
      // Match the pulse to the vertical parametrization used by the dust, not arc length.
      uv.setX(i, (center.y - FLOOR - 0.88 - (secondary ? 0.10 : 0)) / (TIP - FLOOR - 1.04));
    }
    const material = new THREE.ShaderMaterial({
      defines: { SECONDARY: secondary ? 1 : 0 },
      uniforms: uniforms(),
      vertexShader: [
        'varying vec2 vUv; varying float vFront;',
        'void main(){vUv=uv;vec4 pos=modelViewMatrix*vec4(position,1.);',
        'vFront=((modelViewMatrix*vec4(position.x,0.,position.z,1.)).z-modelViewMatrix[3].z);',
        'gl_Position=projectionMatrix*pos;}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime,uFade,uIntro; varying vec2 vUv; varying float vFront;',
        'void main(){',
        ' float d=fract(vUv.x-uTime*0.23+0.5)-0.5;',
        ' float wave=exp(-d*d*740.);',
        ' float taper=smoothstep(0.,0.045,vUv.x)*(1.-smoothstep(0.943,1.,vUv.x));',
        ' float form=0.39+0.55*smoothstep(-2.6,3.1,vFront);',
        ' vec3 tint=mix(vec3(0.78,0.34,0.062),vec3(3.6,2.55,1.39),wave);',
        ' float front = uIntro * 1.16 - vUv.x;',
        ' float growing = smoothstep(0.00, 0.061, front);',
        ' float edge = (front-0.055)*21.0;',
        ' float leading = exp(-edge*edge) * (1.0-step(1.0,uIntro));',
        ' tint += vec3(3.5,2.0,0.75)*leading;',
        ' float opacity=(0.66+0.28*wave+0.40*leading)*uFade*taper*form*growing;',
        '#if SECONDARY == 1',
        ' opacity *= 0.35;',
        '#endif',
        ' gl_FragColor=vec4(tint,opacity);',
        output,
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(tube, material);
    mesh.renderOrder = 2;
    root.add(mesh);
    return material.uniforms;
  });
}

export function createPool(scene) {
  const material = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: shapeVertex,
    fragmentShader: [
      'uniform float uFade,uTime,uIntro; varying vec2 vUv;',
      'void main(){',
      ' vec2 p=vUv*2.-1.; float r=length(p);',
      ' float outer=exp(-r*r*6.6)*(1.-smoothstep(0.61,1.,r));',
      ' float inner=exp(-r*r*30.0);',
      ' float softRing=exp(-pow((r-0.37)*15.,2.))*0.052;',
      ' float ripple=0.95+0.05*sin(r*21.-uTime*0.9);',
      ' vec3 tint=mix(vec3(0.36,0.125,0.012),vec3(0.85,0.38,0.074),inner);',
      ' float edge = (r-uIntro*3.4)*16.0;',
      ' float opening = exp(-edge*edge) * (1.0-smoothstep(0.08,0.27,uIntro));',
      ' gl_FragColor=vec4(tint,(outer*0.22+inner*0.43+softRing+opening*0.37)*uFade*ripple*smoothstep(0.0,0.075,uIntro));',
      output,
      '}'
    ].join('\n'),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(23, 24), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, FLOOR - 0.27, 0);
  mesh.renderOrder = 0;
  scene.add(mesh);
  return material.uniforms;
}

function starGeometry() {
  const positions = [];
  const shades = [];
  const outline = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI / 2 + TAU * i / 10;
    const radius = i % 2 ? 0.49 : 1.04;
    return new THREE.Vector3(Math.cos(angle)*radius, Math.sin(angle)*radius, 0);
  });
  function face(a,b,c,shade) {
    positions.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    shades.push(shade, shade, shade);
  }
  const front = new THREE.Vector3(0, 0.018, 0.37);
  const back = new THREE.Vector3(0, 0.018, -0.37);
  for (let i = 0; i < 10; i++) {
    const a = outline[i], b = outline[(i + 1) % 10];
    const fa = a.clone().multiplyScalar(0.90).setZ(0.086);
    const fb = b.clone().multiplyScalar(0.90).setZ(0.086);
    const ba = fa.clone().setZ(-0.086), bb = fb.clone().setZ(-0.086);
    const shade = [0.75, 1.0, 0.50, 0.76, 0.55, 0.92, 0.61, 0.86, 0.72, 1.0][i];
    face(front, fa, fb, shade);
    face(fa,a,b,0.78); face(fa,b,fb,0.85);
    face(back, bb, ba, shade * 0.93);
    face(ba,b,a,0.71); face(ba,bb,b,0.82);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('aShade', new THREE.Float32BufferAttribute(shades,1));
  geometry.computeVertexNormals();
  return geometry;
}

export function createStar(root, mobile) {
  const rig = new THREE.Group();
  rig.position.y = TIP + 0.84;
  root.add(rig);
  const star = new THREE.Mesh(starGeometry(), new THREE.ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: [
      'attribute float aShade; varying float vShade; varying vec3 vNormal,vView,vLocal;',
      'void main(){vec4 p=modelViewMatrix*vec4(position,1.); vLocal=position; vShade=aShade;',
      'vNormal=normalize(normalMatrix*normal);vView=-p.xyz;gl_Position=projectionMatrix*p;}'
    ].join('\n'),
    fragmentShader: [
      'uniform float uFade,uTime; varying float vShade; varying vec3 vNormal,vView,vLocal;',
      'void main(){',
      ' vec3 n=normalize(vNormal), v=normalize(vView);',
      ' float bevel=pow(1.-max(0.,dot(n,v)),2.55);',
      ' float key=pow(max(0.,dot(n,normalize(vec3(-.64,.72,1.)))) ,2.7);',
      ' float hot=exp(-dot(vLocal.xy,vLocal.xy)*27.0);',
      ' vec3 tint=mix(vec3(0.33,0.112,0.019),vec3(1.30,0.79,0.31),0.55*key+0.32*vShade);',
      ' tint*=0.66+0.52*vShade;',
      ' tint+=vec3(0.91,0.49,0.18)*bevel+vec3(1.85,1.28,0.71)*hot;',
      ' gl_FragColor=vec4(tint,uFade);',
      output,
      '}'
    ].join('\n'), transparent: true
  }));
  rig.add(star);
  star.renderOrder = 1;

  const halo = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 5.3), new THREE.ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: [
      'varying vec2 vUv;',
      'void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy;gl_Position=projectionMatrix*p;}'
    ].join('\n'),
    fragmentShader: [
      'uniform float uFade,uTime,uFlare; varying vec2 vUv;',
      'void main(){',
      ' vec2 q=(vUv*2.-1.)*vec2(1.55,1.);float r=length(q);',
      ' float disc=exp(-r*r*11.)*0.19+exp(-r*r*44.)*0.19;',
      ' float h=exp(-abs(q.y)*155.-abs(q.x)*5.2)*0.35;',
      ' float v=exp(-abs(q.x)*140.-abs(q.y)*10.5)*0.27;',
      ' float cutoff=(1.-smoothstep(0.65,1.0,abs(q.y)))*(1.-smoothstep(1.15,1.55,abs(q.x)));',
      ' gl_FragColor=vec4(vec3(1.45,0.79,0.31),(disc*(1.0+uFlare*3.0)+(h+v)*(1.0+uFlare*2.0))*uFade*cutoff*(0.92+0.08*sin(uTime*1.3)));',
      output,
      '}'
    ].join('\n'),
    transparent:true, depthWrite:false, depthTest:false, blending:THREE.AdditiveBlending
  }));
  halo.renderOrder = 6;
  rig.add(halo);

  const random = randomSource(259);
  const orbit = new THREE.Group();
  rig.add(orbit);
  const satelliteCount = mobile ? 48 : 72;
  const vertices = [];
  for (let i=0; i<satelliteCount; i++) {
    const angle = i * GOLDEN_ANGLE;
    const r = 0.66 + random()*1.46;
    vertices.push(Math.cos(angle)*r, (random()-0.5)*1.04+Math.sin(angle)*0.16, Math.sin(angle)*r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  const orbitMaterial = new THREE.ShaderMaterial({
    uniforms: { ...uniforms(), uPixels: {value:1} },
    vertexShader: [
      'uniform float uTime,uPixels;varying float vGlow;',
      'void main(){ vec4 v=modelViewMatrix*vec4(position,1.);',
      'vGlow=0.28+0.72*pow(0.5+0.5*sin(position.x*40.+position.z*20.+uTime*2.),3.);',
      'gl_Position=projectionMatrix*v;gl_PointSize=max(1.,0.081*uPixels/-v.z); }'
    ].join('\n'),
    fragmentShader: [
      'uniform float uFade; varying float vGlow;',
      'void main(){float r=length(gl_PointCoord*2.-1.);',
      'gl_FragColor=vec4(1.,0.72,0.32,uFade*vGlow*(1.-smoothstep(0.13,1.,r)));',
      output,
      '}'
    ].join('\n'), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
  });
  orbit.add(new THREE.Points(geo,orbitMaterial));
  return { rig, star, orbit, materials: [star.material.uniforms, halo.material.uniforms, orbitMaterial.uniforms] };
}

export function makeStudio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#29150a');
  const geo = new THREE.PlaneGeometry(1, 1);
  const panels = [
    [[-4,4,5], [4.8,3.1], '#fff0cf', 6.0],
    [[3,2,3], [1.8,5.5], '#ffcd80', 3.4],
    [[-2,1,-3], [3.2,2.8], '#ff9e4a', 1.35],
    [[0,6,0.8], [3.4,3.4], '#fff8e6', 5.0],
    [[0,-1.9,4], [3.3,0.42], '#ffe2ac', 1.4]
  ];
  for (const [at, dimensions, color, energy] of panels) {
    const card = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(energy),side:THREE.DoubleSide}));
    card.position.set(...at);
    card.scale.set(...dimensions,1);
    card.lookAt(0,0,0);
    room.add(card);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room,0.032,0.1,25);
  for (const object of room.children) object.material.dispose();
  geo.dispose();
  pmrem.dispose();
  return target;
}

export function createOrnaments(root, mobile) {
  const random = randomSource(6784);
  const jewelCount = mobile ? 49 : 78;
  const bulbCount = mobile ? 126 : 168;
  const cutGem = new THREE.SphereGeometry(1,16,11);
  const roundGem = new THREE.SphereGeometry(1,16,12);
  const socket = new THREE.CylinderGeometry(0.63,0.72,0.50,10);
  const tinyBulb = new THREE.IcosahedronGeometry(1,1);
  const red = new THREE.MeshPhysicalMaterial({
    color:'#852335', metalness:0.32, roughness:0.23, clearcoat:0.72,
    clearcoatRoughness:0.16, envMapIntensity:1.34, flatShading:true
  });
  const gold = new THREE.MeshStandardMaterial({color:'#e6aa4d',metalness:0.96, roughness:0.21,envMapIntensity:1.29});
  const bulb = new THREE.MeshBasicMaterial({color:new THREE.Color('#ffdf9c').multiplyScalar(2.8)});
  const rubyCount = Math.round(jewelCount*0.61);
  const ruby = new THREE.InstancedMesh(cutGem,red,rubyCount);
  const champagne = new THREE.InstancedMesh(roundGem,gold,jewelCount-rubyCount);
  const cap = new THREE.InstancedMesh(socket,gold,jewelCount);
  const lamps = new THREE.InstancedMesh(tinyBulb,bulb,bulbCount);
  for (const mesh of [ruby,champagne,cap,lamps]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
  }
  const jewels = [];
  const lights = [];
  let rubyIndex=0, goldIndex=0;
  for(let i=0;i<jewelCount;i++) {
    const t = 0.077 + 0.87*Math.pow((i+0.7)/jewelCount,1.35);
    const a = i*GOLDEN_ANGLE + 0.22;
    const r = treeRadius(t)*(0.91+0.13*random());
    const p = new THREE.Vector3(Math.cos(a)*r,FLOOR+(TIP-FLOOR)*t,Math.sin(a)*r);
    const direction = galaxyPoint(random,mobile,0.87);
    const size = (0.15 + random()*0.105)*(1-0.44*t);
    const isRuby=Math.floor((i+1)*rubyCount/jewelCount)>Math.floor(i*rubyCount/jewelCount);
    const tint = new THREE.Color('#ffffff').lerp(new THREE.Color(isRuby ? '#c27179' : '#f5cb82'),random()*0.38);
    const mesh = isRuby ? ruby : champagne;
    const slot = isRuby ? rubyIndex++ : goldIndex++;
    mesh.setColorAt(slot,tint);
    jewels.push({p,direction,size,mesh,slot,tint,phase:random()*TAU});
  }
  for(let i=0;i<bulbCount;i++) {
    const t = 0.038+0.92*(i+random()*0.65)/bulbCount;
    const p = helix(t);
    const spread = i%4>0;
    if (spread) {
      const a = i*GOLDEN_ANGLE+0.37;
      const r = treeRadius(t)*(0.84+0.15*random());
      p.set(Math.cos(a)*r,p.y+(random()-0.5)*0.74,Math.sin(a)*r);
    }
    const tone = new THREE.Color('#ffd68f').lerp(new THREE.Color('#ffffff'),random()*0.56);
    lights.push({p,direction:galaxyPoint(random,mobile,1.05),size:(0.038+0.037*random())*(1-0.36*t),phase:random()*TAU,tone});
  }
  for (const mesh of [ruby,champagne]) mesh.instanceColor.needsUpdate = true;
  const pose = new THREE.Object3D();
  const tone = new THREE.Color();
  const accent = new THREE.Color(1.45,1.19,0.89);
  const reveal = (y,intro) => THREE.MathUtils.smoothstep(intro - (y-FLOOR)/(TIP-FLOOR)*0.88,0.015,0.10);
  const pulse = reveal => 4 * reveal * (1-reveal);
  let previousIntro = 1;
  return {
    counts: {jewels:jewelCount,bulbs:bulbCount},
    update(time,progress,intro) {
      const blend = THREE.MathUtils.smoothstep(progress,0.10,0.97);
      jewels.forEach(({p,direction,size,mesh,slot,phase,tint},i) => {
        const lit = reveal(p.y,intro);
        const shine = pulse(lit);
        pose.position.lerpVectors(p,direction,blend);
        pose.position.y += Math.sin(phase+time*0.75)*0.043;
        pose.rotation.set(0.2*Math.sin(phase+time*0.25),phase+time*(0.23+0.21*blend),0.15*Math.sin(phase));
        pose.scale.setScalar(Math.max(0.0001,size*(1-0.43*blend)*lit*(1+0.32*shine)));
        pose.updateMatrix();
        mesh.setMatrixAt(slot,pose.matrix);
        if (intro<1 || previousIntro<1) mesh.setColorAt(slot,tone.copy(tint).lerp(accent,shine*0.32));
        pose.position.y += size*0.98*(1-0.43*blend);
        pose.scale.multiplyScalar(0.57);
        pose.updateMatrix();
        cap.setMatrixAt(i,pose.matrix);
      });
      lights.forEach(({p,direction,size,phase,tone:base},i) => {
        const lit = reveal(p.y,intro);
        const shine = pulse(lit);
        const breath = 0.64+0.36*(0.5+0.5*Math.sin(time*(0.85+0.19*Math.sin(phase))+phase));
        pose.position.lerpVectors(p,direction,blend);
        pose.position.y += Math.sin(phase+time*0.83)*0.031;
        pose.rotation.set(0,phase,0);
        pose.scale.setScalar(Math.max(0.0001,size*(0.86+0.23*breath)*lit*(1+0.44*shine)));
        pose.updateMatrix();
        lamps.setMatrixAt(i,pose.matrix);
        tone.copy(base).multiplyScalar(breath*(1+1.7*shine));
        lamps.setColorAt(i,tone);
      });
      for (const mesh of [ruby,champagne,cap,lamps]) mesh.instanceMatrix.needsUpdate=true;
      if (intro<1 || previousIntro<1) ruby.instanceColor.needsUpdate=champagne.instanceColor.needsUpdate=true;
      previousIntro=intro;
      lamps.instanceColor.needsUpdate=true;
    }
  };
}
