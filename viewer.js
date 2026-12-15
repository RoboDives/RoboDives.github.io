'use strict';
// All scene coordinates are metres, Z up. These are illustrative trajectories,
// not sampled joint logs. The first task uses the two reported bowl locations.
async function createTabletop({$, $$, text, press, playIcon, label, load, reduce}) {
  const T = THREE;
  const {PI, sin, cos, hypot, atan2} = Math;
  const clamp = (n,lo,hi) => Math.max(lo,Math.min(n,hi));
  const mix = (a,b,t) => a + (b-a)*t;
  const step = (x,a,b) => {
    const t = clamp((x-a)/(b-a),0,1);
    return t*t*t*(10+t*(-15+6*t));
  };
  const viewer = $('#viewer'), stage = $('.stage');
  let canvas = $('#scene'), renderer, software = false;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(31,1,.025,12);
  camera.up.set(0,0,1);
  try {
    const options = {alpha:false,antialias:true,powerPreference:'low-power'};
    const context = canvas.getContext('webgl2',options) || canvas.getContext('webgl',options);
    if (!context) throw new Error('WebGL unavailable');
    renderer = new T.WebGLRenderer({canvas,context,...options});
    renderer.setClearColor(0xffffff);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
  } catch {
    software = true;
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
    await load('fallback.js');
    renderer = makeFallbackRenderer(T,canvas);
  }

  const {pose,layouts,tip,trajectory} = createWorkbench(T,scene);
  // Project the same gripper positions into each camera view. A separate layer
  // keeps the path legible behind the wrist and works with both renderers.
  const path = document.createElement('canvas');
  path.setAttribute('aria-hidden','true');
  path.className = 'trace';
  canvas.after(path);
  const pen = path.getContext('2d');
  const traces = layouts.map((_,i) => trajectory(i));
  const toggle = $('#path-toggle');
  toggle.onclick = () => {
    path.hidden = !path.hidden;
    toggle.setAttribute('aria-pressed',!path.hidden);
    request();
  };
  function trace() {
    if (path.hidden) return;
    const w = path.width, h = path.height, ratio = w/canvas.clientWidth;
    const point = new T.Vector3();
    const points = traces[task];
    const index = Math.round(progress * (points.length - 1));
    pen.clearRect(0,0,w,h);
    pen.lineJoin = pen.lineCap = 'round';
    function line(a,b,solid) {
      pen.beginPath();
      for(let i=a;i<=b;i++) {
        point.copy(points[i]).project(camera);
        pen.lineTo((1+point.x)*w/2, (1-point.y)*h/2);
      }
      pen.setLineDash(solid ? [] : [3*ratio,5*ratio]);
      pen.lineWidth = (solid ? 4 : 3)*ratio;
      pen.strokeStyle = 'rgba(255,255,255,.83)';
      pen.stroke();
      pen.lineWidth = (solid ? 2.25 : 1.5)*ratio;
      pen.strokeStyle = '#2459dd';
      pen.stroke();
    }
    line(index,points.length-1,false);
    line(0,index,true);
    point.copy(tip).project(camera);
    pen.beginPath();
    pen.arc((1+point.x)*w/2,(1-point.y)*h/2,4.4*ratio,0,PI*2);
    pen.fillStyle = '#2459dd'; pen.fill();
    pen.strokeStyle = '#fff'; pen.lineWidth=1.8*ratio; pen.stroke();
  }
  const sky = new T.HemisphereLight(0xeaf2ff,0xffe6ca,.365);
  sky.position.set(0,0,2);
  const sun = new T.DirectionalLight(0xfff5e6,.645);
  sun.position.set(1.45,-1.35,2.75);
  sun.target.position.set(.29,0,.12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-.88,right:.88,bottom:-.88,top:.88,near:.15,far:6});
  sun.shadow.normalBias = .0017;
  sun.shadow.bias = -.00015;
  const fill = new T.DirectionalLight(0xe5edff,.195);
  fill.position.set(-1.1,1.2,.9);
  scene.add(sky,sun,sun.target,fill);

  const controls = $$('.views button');
  const slider = $('#motion'), player = $('#motion-play'), expand = $('#expand-view');
  let task = 0, progress = 0, playing = false, visible = false, frame = 0, lastTime = 0;
  const defaultAngle = 1.88;
  let yaw = defaultAngle, elevation = .56, scale = 1, transition = null, viewIndex = 0;
  function labels() {
    playIcon(player,playing,playing ? text('Pause movement','暂停动作') : text('Play movement','播放动作'));
    const expanded = viewer.classList.contains('expanded');
    label(expand,expanded ? text('Close full view','退出全屏') : text('Expand view','全屏查看'));
    expand.querySelector('use').setAttribute('href',expanded ? '#shrink' : '#expand');
  }
  function paint() {
    slider.style.setProperty('--progress',progress*100+'%');
    const top = step(elevation,.85,1.54);
    const center = new T.Vector3(.318,0,.16-.133*top);
    const distance = Math.max(2.49-top*.32,2.82/camera.aspect)/scale;
    camera.position.set(cos(yaw)*cos(elevation),sin(yaw)*cos(elevation),sin(elevation))
      .multiplyScalar(distance).add(center);
    camera.lookAt(center);
    pose(task,progress);
    renderer.render(scene,camera);
    trace();
  }
  function update(now) {
    frame = 0;
    if (!visible) return;
    if (transition) {
      const t = step(now,transition.start,transition.start+transition.duration);
      yaw = mix(transition.az,transition.toAz,t);
      elevation = mix(transition.el,transition.toEl,t);
      scale = mix(transition.scale,1,t);
      if (t===1) transition = null;
    }
    if (playing) {
      progress = Math.min(1,progress+Math.min(now-lastTime,100)/[6800,4900,9800][task]);
      slider.value = Math.round(progress*1000);
      if (progress===1) { playing = false; labels(); }
    }
    lastTime = now;
    paint();
    if (playing || transition) request();
  }
  function request() { if (visible && !frame) frame = requestAnimationFrame(update); }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const pixelRatio = Math.min(devicePixelRatio,2,Math.sqrt((software ? 580000 : 2350000)/(w*h)));
    renderer.setSize(Math.round(w*pixelRatio),Math.round(h*pixelRatio),false);
    path.width = Math.round(w*Math.min(2,devicePixelRatio));
    path.height = Math.round(h*Math.min(2,devicePixelRatio));
    path.style.height = h+'px';
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    request();
  }
  function view(i,duration=720) {
    viewIndex = i;
    press(controls,i);
    const az = [defaultAngle,PI/2,PI/2][i];
    const end = yaw+atan2(sin(az-yaw),cos(az-yaw));
    const el = [.56,.16,PI/2-.0001][i];
    transition = null;
    if (!duration || reduce.matches) {
      yaw = end; elevation = el; scale = 1;
    } else transition = {start:performance.now(),az:yaw,el:elevation,scale,toAz:end,toEl:el,duration};
    request();
  }
  controls.forEach((button,i) => button.onclick = () => view(i));
  function zoom(delta) {
    transition = null;
    scale = clamp(scale*delta,.75,1.95);
    request();
  }
  $('#zoom-in').onclick = () => zoom(1.18);
  $('#zoom-out').onclick = () => zoom(1/1.18);
  $('#reset-view').onclick = () => view(0);
  function fullScreen(active) {
    viewer.classList.toggle('expanded',active);
    $('.nav').inert = active;
    for (const item of $$('section:not(#explore),footer,#explore>.scenes,.motion-pair>figure')) item.inert = active;
    labels();
    resize();
    expand.focus({preventScroll:true});
  }
  expand.onclick = () => fullScreen(!viewer.classList.contains('expanded'));
  document.addEventListener('keydown',e => {
    if (e.key === 'Escape' && viewer.classList.contains('expanded')) fullScreen(false);
  });
  player.onclick = () => {
    if (progress>=1) progress = 0;
    playing = !playing;
    lastTime = performance.now();
    labels(); request();
  };
  slider.oninput = () => {
    progress = slider.value / 1000;
    playing = false;
    labels(); request();
  };
  function orbit(dx,dy) {
    transition = null;
    yaw -= dx*.009;
    elevation = clamp(elevation+dy*.008,.05,PI/2-.0001);
    if (viewIndex !== 0) {viewIndex = 0; press(controls,0);}
    request();
  }
  const touches = new Map();
  const separation = () => {
    const [a,b] = touches.values();
    return hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  };
  canvas.onpointerdown = e => {
    if (e.button !== 0) return;
    transition = null;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,e);
  };
  canvas.onpointermove = e => {
    const old = touches.get(e.pointerId);
    if (!old) return;
    const initial = touches.size===2 && separation();
    touches.set(e.pointerId,e);
    if (initial) zoom(separation()/initial);
    else orbit(e.clientX-old.clientX,e.clientY-old.clientY);
  };
  canvas.onlostpointercapture = canvas.onpointerup = canvas.onpointercancel = e => touches.delete(e.pointerId);
  canvas.onkeydown = e => {
    const commands = {
      ArrowUp:()=>orbit(0,12),ArrowDown:()=>orbit(0,-12),
      ArrowLeft:()=>orbit(-14,0),ArrowRight:()=>orbit(14,0),
      '+':()=>zoom(1.1),'=':()=>zoom(1.1),'-':()=>zoom(1/1.1),Home:()=>view(0),' ':()=>player.click()
    };
    if (commands[e.key]) { e.preventDefault(); commands[e.key](); }
  };
  canvas.addEventListener('wheel',e => {
    if (viewer.classList.contains('expanded') || e.ctrlKey) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY*.002));
    }
  },{passive:false});
  new ResizeObserver(resize).observe(stage);
  // Introduce the workbench with a single orbit. Manual input always takes over.
  const reveal = new IntersectionObserver((entries) => {
    const e = entries[entries.length-1];
    if (e.intersectionRatio < .45) return;
    reveal.disconnect();
    if (reduce.matches || software || transition || scale !== 1 || yaw !== defaultAngle || playing) return;
    yaw = .50;
    elevation = .83;
    view(0,3900);
  }, {threshold:.45});
  reveal.observe(stage);
  viewer.addEventListener('pointerdown', () => {
    reveal.disconnect();
    if (transition && transition.duration > 720) transition = null;
  });
  new IntersectionObserver((entries) => {
    const e = entries[entries.length-1];
    visible = e.isIntersecting;
    lastTime = performance.now();
    if (visible) { resize(); request(); }
  },{rootMargin:'240px'}).observe(stage);
  function choose(i) {
    task = i;
    progress = 0;
    playing = false;
    slider.value = 0;
    layouts.forEach((layout,n) => layout.visible = i===n);
    labels(); request();
  }
  return {choose, labels};
}
