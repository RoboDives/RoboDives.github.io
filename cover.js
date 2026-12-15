'use strict';
// A sampled surface study of the same articulated model used by the viewer.
// Each sample belongs to a link, so it follows that link through the grasp.
async function createCover(canvas) {
  const T = THREE;
  const options = {alpha:true, antialias:false, powerPreference:'low-power'};
  const context = canvas.getContext('webgl2',options) || canvas.getContext('webgl',options);
  if (!context) return null;
  const renderer = new T.WebGLRenderer({canvas,context,...options});
  const detail = canvas.clientWidth < 760 ? .16 : .3;
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,.02,20);
  camera.up.set(0,0,1);
  const {panda, layouts, trajectory, pose, bowl, mugs, drawer} = createWorkbench(T,scene,true);
  const pointSize = {value:1.4}, gridSize = {value:1.4};
  const arm = new Set();
  panda.root.traverse(o => arm.add(o));
  const targets = new Set();
  for(const part of [bowl,drawer,...mugs]) part.traverse(o => targets.add(o));
  const objects = [];
  scene.traverse(o => { if (o.isMesh) objects.push(o); });
  let seed = 23178;
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;

  // A dark depth pass keeps the surface samples on the far side out of view.
  const base = new T.ShaderMaterial({
    vertexShader: `
      varying vec3 n;
      void main(){
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 n;
      void main(){
        vec3 d = normalize(n);
        float rim = pow(1.-abs(d.z),3.);
        float k = max(0.,dot(d,vec3(-.4,.8,.4)));
        gl_FragColor=vec4(vec3(.02,.051,.145)+vec3(.15,.22,.35)*k+rim*vec3(.06,.15,.35),1.);
      }`
  });
  const speckle = new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{pointSize,accent:{value:0}},
    vertexShader:`
      uniform float pointSize;
      attribute float intensity;
      attribute float grain;
      uniform float accent;
      varying vec4 ink;
      void main(){
        vec3 n=normalize(normalMatrix*normal);
        float rim=pow(1.-abs(n.z),2.);
        float key=max(0.,dot(n,normalize(vec3(-.65,.7,.43))));
        float tone=clamp((.45+.65*key+.24*rim)*intensity*(.72+.6*grain),0.,1.);
        vec3 c=mix(vec3(.12,.32,.89),vec3(.82,.935,1.),smoothstep(.15,.89,tone));
        c=mix(c,mix(vec3(.91,.3,.09),vec3(1.,.87,.53),tone),accent);
        ink=vec4(c+vec3(.18)*rim,clamp(tone*1.28+.08+rim*.6,0.,1.));
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.z+=.0014;
        gl_Position=projectionMatrix*p;
        gl_PointSize=pointSize*(.66+.63*grain);
      }`,
    fragmentShader:`
      varying vec4 ink;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(ink.rgb,ink.a*(1.-smoothstep(.24,.51,r)));
      }`
  });
  const accent = speckle.clone();
  accent.uniforms.pointSize = pointSize;
  accent.uniforms.accent.value = 1;
  function sampleSurface(mesh) {
    const geo = mesh.geometry, {position:p,normal:n,color:ao} = geo.attributes;
    const density = (arm.has(mesh) ? 480000 : 325000) * detail;
    const groups = geo.groups.length && Array.isArray(mesh.material)
      ? geo.groups : [{start:0,count:geo.index.count,materialIndex:0}];

    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    const na = new T.Vector3(), nb = new T.Vector3(), nc = new T.Vector3();
    // Count each triangle's points once so we can write straight into GPU buffers.
    let capacity = 0, cursor = 0;
    const samples = new Uint32Array(geo.index.count/3);
    for (const group of groups) {
      for (let i=group.start; i<group.start+group.count; i+=3) {
        a.fromBufferAttribute(p,geo.index.getX(i));
        b.fromBufferAttribute(p,geo.index.getX(i+1)).sub(a);
        c.fromBufferAttribute(p,geo.index.getX(i+2)).sub(a);
        const count = Math.floor(random() + b.cross(c).length()*.5*density);
        samples[i/3] = count;
        capacity += count;
      }
    }
    const xyz = new Float32Array(capacity*3), normals = new Float32Array(capacity*3);
    const intensity = new Float32Array(capacity), grain = new Float32Array(capacity);
    for (const group of groups) {
      const paint = Array.isArray(mesh.material) ? mesh.material[group.materialIndex] : mesh.material;
      const white = paint.color.r;
      const brightness = arm.has(mesh) ? (white < .05 ? .22 : white < .65 ? .7 : 1.04) : (.6+white*.4);
      for (let i=group.start; i<group.start+group.count; i+=3) {
        const ia=geo.index.getX(i), ib=geo.index.getX(i+1), ic=geo.index.getX(i+2);
        const count = samples[i/3];
        if (!count) continue;
        a.fromBufferAttribute(p,ia); b.fromBufferAttribute(p,ib); c.fromBufferAttribute(p,ic);
        na.fromBufferAttribute(n,ia); nb.fromBufferAttribute(n,ib); nc.fromBufferAttribute(n,ic);
        const la=ao ? ao.getX(ia) : 1, lb=ao ? ao.getX(ib) : 1, lc=ao ? ao.getX(ic) : 1;
        for (let k=0;k<count;k++) {
          const u=Math.sqrt(random()), va=1-u, vb=u*random(), vc=u-vb;
          const j=cursor*3;
          xyz[j]=a.x*va+b.x*vb+c.x*vc; xyz[j+1]=a.y*va+b.y*vb+c.y*vc; xyz[j+2]=a.z*va+b.z*vb+c.z*vc;
          normals[j]=na.x*va+nb.x*vb+nc.x*vc; normals[j+1]=na.y*va+nb.y*vb+nc.y*vc; normals[j+2]=na.z*va+nb.z*vb+nc.z*vc;
          intensity[cursor]=brightness*(la*va+lb*vb+lc*vc);
          grain[cursor++]=random();
        }
      }
    }
    const sampled = new T.BufferGeometry();
    sampled.setAttribute('position',new T.BufferAttribute(xyz,3));
    sampled.setAttribute('normal',new T.BufferAttribute(normals,3));
    sampled.setAttribute('intensity',new T.BufferAttribute(intensity,1));
    sampled.setAttribute('grain',new T.BufferAttribute(grain,1));
    mesh.material = base;
    mesh.add(new T.Points(sampled,targets.has(mesh) ? accent : speckle));
  }
  let slice = performance.now();
  for (const obj of objects) {
    sampleSurface(obj);
    if (performance.now()-slice > 8) {
      await new Promise(requestAnimationFrame);
      slice = performance.now();
    }
  }

  // Ground samples are spaced 10 mm apart. An occasional brighter point
  // marks a 100 mm intersection.
  const plane = new T.BufferGeometry(), floor = [], levels = [];
  for(let i=-115; i<=175; i++) for(let j=-120; j<=150; j++) {
    floor.push(i/100,j/100,-.001);
    const radius = Math.hypot(i*.007-.17,j*.009);
    levels.push((i%10===0 && j%10===0 ? 1 : .45 + .38*random())*Math.max(0,1-radius));
  }
  plane.setAttribute('position',new T.Float32BufferAttribute(floor,3));
  plane.setAttribute('level',new T.Float32BufferAttribute(levels,1));
  scene.add(new T.Points(plane,new T.ShaderMaterial({
    uniforms:{pointSize:gridSize},transparent:true,depthWrite:false,
    vertexShader:`
      attribute float level; varying float v; uniform float pointSize;
      void main(){
        v=level; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=pointSize*max(.53,1.75*level);
      }`,
    fragmentShader:`
      varying float v;
      void main(){gl_FragColor=vec4(.32,.57,1.,v*.79*(1.-smoothstep(.17,.52,length(gl_PointCoord-.5))));}`
  })));

  const paths = layouts.map((parent,i) => {
    const vertices = trajectory(i);
    const geo = new T.BufferGeometry().setFromPoints(vertices);
    const line = new T.Line(geo,new T.LineDashedMaterial({color:0xd7ecff,dashSize:.009,gapSize:.006,transparent:true,opacity:.82}));
    line.computeLineDistances();
    const covered = new T.Line(geo.clone(),new T.LineBasicMaterial({color:0xffba60}));
    parent.add(line,covered);
    const locator = new T.Mesh(new T.SphereGeometry(.0055,16,12),new T.MeshBasicMaterial({color:0xffc06d}));
    parent.add(locator);
    return {vertices,covered,locator};
  });

  let viewWidth, viewHeight, center;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio,2,Math.sqrt(1450000/(w*h)));
    const width = Math.round(w*ratio), height = Math.round(h*ratio);
    if (center && canvas.width===width && canvas.height===height) return false;
    renderer.setSize(width,height,false);
    const aspect = w/h, portrait = aspect < 1.15;
    viewHeight = portrait ? Math.max(1.1,1.09/aspect) : Math.max(1.12,1.84/aspect);
    viewWidth = viewHeight*aspect;
    const left = portrait ? .50 : .728;
    center = new T.Vector3(.295,0,portrait ? .37 : .34);
    camera.left = -viewWidth*left; camera.right = viewWidth*(1-left);
    camera.top = viewHeight*.5; camera.bottom = -viewHeight*.5;
    camera.updateProjectionMatrix();
    gridSize.value = Math.max(1.05, h*ratio/viewHeight*.00254);
    pointSize.value = Math.max(1.35, h*ratio/viewHeight*.0022 / Math.sqrt(detail));
    return true;
  }
  function draw(index,fraction) {
    if (!center) return;
    for (const [i,l] of layouts.entries()) l.visible = i===index;
    const progress = Math.min(1,.096+fraction*.895);
    pose(index,progress);
    const {vertices,covered,locator} = paths[index];
    const step = Math.round(progress*(vertices.length-1));
    covered.geometry.setDrawRange(0,step+1);
    locator.position.copy(vertices[step]);
    const azimuth = (index===1 ? 2.18 : 1.94)+.29*(fraction-.5);
    const height = .29+.07*Math.sin(Math.PI*fraction);
    camera.position.set(Math.cos(azimuth),Math.sin(azimuth),height).multiplyScalar(3).add(center);
    camera.lookAt(center);
    renderer.render(scene,camera);
  }
  resize();
  return {resize,draw};
}
