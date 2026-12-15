'use strict';
// Metres, Z up. Illustrative paths through the task geometry, not measured
// joint logs. The chase uses the two reported positions of the bowl.
function createWorkbench(T, scene, minimal = false) {
  const {PI, sin, cos, hypot, atan2, acos} = Math;
  const clamp = (n,lo,hi) => Math.max(lo,Math.min(n,hi));
  const mix = (a,b,t) => a + (b-a)*t;
  const step = (x,a,b) => {
    const t = clamp((x-a)/(b-a),0,1);
    return t*t*t*(10+t*(-15+6*t));
  };
  const panda = createPanda(T);
  scene.add(panda.root);
  function wood() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d5b589'; ctx.fillRect(0,0,512,512);
    let seed = 68934;
    const random = () => ((seed = Math.imul(seed,16807) >>> 0) / 4294967296);
    for (let i=0; i<3400; i++) {
      const y = random()*520-4, x = random()*660-280;
      ctx.lineWidth = .3 + random()*1.8;
      ctx.strokeStyle = random()<.5 ? '#fff2d51b' : '#68371512';
      ctx.beginPath(); ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+60,y+random()*5-2,x+176,y-2,x+300,y+random()*4-2);
      ctx.stroke();
    }
    for (let y=0;y<512;y+=64) {
      ctx.fillStyle = y % 128 === 0 ? '#572b0a09' : '#fff3d608'; ctx.fillRect(0,y,512,64);
      ctx.fillStyle = '#693d191e'; ctx.fillRect(0,y,512,.7);
    }
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  function finish(color,roughness=.49,metalness=0,map=null) {
    return new T.MeshStandardMaterial({color,roughness,metalness,map});
  }
  const grain = minimal ? null : wood();
  const oak = finish(0xffffff,.61,0,grain), walnut = finish(0x94664a,.57,0,grain);
  const graphite = finish(0x242728,.34,.18), silver = finish(0xb4bec4,.28,.32);
  const ivory = finish(0xfffaed,.23), jade = finish(0x2f6657,.27), yolk = finish(0xe8a327,.26);
  function put(parent,obj,x,y,z) {
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function group(parent,x=0,y=0,z=0) { return put(parent,new T.Group(),x,y,z); }
  function mesh(parent,geo,surface,x,y,z) {
    const m = new T.Mesh(geo,surface);
    m.castShadow = m.receiveShadow = true;
    return put(parent,m,x,y,z);
  }
  function box(parent,material,x,y,z,l,w,h) {
    return mesh(parent,new T.BoxGeometry(l,w,h),material,x,y,z);
  }
  function cylinder(parent,material,x,y,z,r,h) {
    return mesh(parent,new T.CylinderGeometry(r,r,h,32).rotateX(PI/2),material,x,y,z);
  }
  function vessel(parent,surface,points) {
    const profile = points.map(([r,z]) => new T.Vector2(r,z));
    mesh(parent,new T.LatheGeometry(profile,64).rotateX(PI/2),surface,0,0,0);
  }
  function ring(parent,material,r,z,tube=.0016) {
    return mesh(parent,new T.TorusGeometry(r,tube,8,48),material,0,0,z);
  }
  function plate(parent,x,y) {
    const p = group(parent,x,y);
    vessel(p,ivory,[[0,0],[.05,0],[.058,.002],[.093,.012],[.096,.015],[.095,.018],[.09,.018],[.061,.009],[.049,.007],[0,.007]]);
    ring(p,jade,.094,.017,.001);
    ring(p,jade,.087,.017,.0005);
  }
  function cup(parent,striped) {
    const mug = group(parent);
    const finish = striped ? yolk : ivory;
    vessel(mug,finish,[[0,0],[.029,0],[.034,.004],[.036,.012],[.036,.08],[.035,.082],[.032,.082],[.031,.079],[.031,.012],[.028,.007],[0,.007]]);
    const handle = ring(mug,finish,.022,.043,.005);
    handle.rotation.set(PI/2,0,PI/2,"ZYX");
    handle.position.y = .037;
    if (striped) for(const z of [.017,.047]) vessel(mug,ivory,[[.0362,z],[.0362,z+.014]]);
    return mug;
  }
  function cabinet(parent,x,y) {
    const body = group(parent,x,y);
    box(body,walnut,.136,0,.007,.272,.294,.014);
    box(body,walnut,.136,0,.311,.272,.294,.014);
    box(body,walnut,.265,0,.159,.014,.294,.29);
    for (const s of [-1,1]) box(body,walnut,.129,.14*s,.159,.258,.014,.29);
    let drawer;
    for (let i=0; i<3; i++) {
      drawer = group(body,0,0,.065+i*.096);
      box(drawer,walnut,.005,0,0,.016,.26,.09);
      box(drawer,oak,.133,0,-.036,.24,.253,.01);
      for (const s of [-1,1]) {
        box(drawer,oak,.13,.122*s,-.004,.238,.009,.07);
        box(drawer,silver,-.029,.058*s,.01,.052,.008,.009);
      }
      box(drawer,oak,.246,0,-.004,.009,.25,.07);
      const grip = cylinder(drawer,silver,-.054,0,.01,.008,.132);
      grip.rotation.x = PI/2;
    }
    return drawer;
  }

  // Table, mounting hardware and the three task layouts.
  if (!minimal) {
    box(scene,oak,.325,0,-.027,1.05,.81,.054);
    box(scene,graphite,.325,0,-.061,1.025,.788,.014);
    for (const x of [-.125,.777]) for (const y of [-.335,.335]) {
      cylinder(scene,graphite,x,y,-.08,.032,.026);
      cylinder(scene,silver,x,y,-.075,.033,.008);
    }
  }
  const layouts = [group(scene),group(scene),group(scene)];
  const bowl = group(layouts[0]);
  vessel(bowl,graphite,[[0,0],[.026,0],[.03,.004],[.03,.009],[.04,.018],[.049,.033],[.052,.055],[.051,.057],[.047,.057],[.044,.034],[.035,.02],[.022,.011],[0,.011]]);
  ring(bowl,finish(0x8a7864),.05,.056,.0011);
  plate(layouts[0],.444,-.155);
  const ramekin = group(layouts[0],.428,.315);
  ramekin.visible = !minimal;
  vessel(ramekin,jade,[[0,0],[.039,0],[.048,.048],[.048,.051],[.043,.051],[.036,.008],[0,.008]]);
  ring(ramekin,ivory,.046,.051);
  if (!minimal) cabinet(layouts[0],.60,-.227).parent.scale.setScalar(.80);
  const drawer = cabinet(layouts[1],.54,0);
  plate(layouts[1],.46,-.26);
  cup(layouts[1],true).position.set(.57,.238,0);
  const mugs = [cup(layouts[2],false),cup(layouts[2],true)];
  plate(layouts[2],.632,-.139); plate(layouts[2],.632,.139);

  const tip = new T.Vector3();
  // Closed-form IK for vertical grasps, using the Panda link offsets.
  function reach(x,y,z,width) {
    const base = atan2(y,x);
    const r = hypot(x,y)-.088, h = z-.123;
    const l1 = hypot(.316,.0825), l2 = hypot(.384,.0825);
    const bend = acos(clamp((r*r+h*h-l1*l1-l2*l2)/(2*l1*l2), -1,1));
    const shoulder = atan2(r,h)-atan2(l2*sin(bend),l1+l2*cos(bend))-atan2(.0825,.316);
    const elbow = -bend-atan2(.0825,.316)-atan2(.0825,.384);
    tip.set(x,y,z);
    panda.setJoints([base,shoulder,0,elbow,0,shoulder-elbow,base-PI/4],width);
  }
  function carry(object,from,to,u) {
    const travel = step(u,.44,.74);
    const lift = step(u,.34,.49)-step(u,.71,.83);
    object.position.set(mix(from[0],to[0],travel),mix(from[1],to[1],travel),.138*lift+.007*travel);
  }
  function pose(task,t) {
    if (task === 1) {
      const pull = step(t,.39,.73);
      drawer.position.x = -.16 * pull;
      const approach = step(t,0,.21);
      reach(.486+drawer.position.x-.093*(1-approach),-.08*(1-approach),
        .267+.11*(1-step(t,.08,.3)+step(t,.83,1)),.052-.036*(step(t,.3,.38)-step(t,.74,.83)));
      return;
    }
    const chasing = task === 0;
    const u = chasing ? t : (t<.5 ? 2*t : 2*t-1);
    const source = chasing ? bowl : mugs[t<.5 ? 0 : 1];
    if (chasing) {
      const slip = step(t,.075,.14);
      carry(bowl,[.598-.0832*slip,.2038-.1099*slip],[.444,-.155],u);
    } else {
      carry(mugs[0],[.398,-.14],[.632,-.139],Math.min(1,t*2));
      carry(mugs[1],[.398,.14],[.632,.139],Math.max(0,t*2-1));
    }
    const approach = step(u,0,.21), release = step(u,.9,1);
    const s = source.position;
    const rise = 1-step(u,.11,.29)+step(u,.89,1);
    const close = step(u,.29,.34)-step(u,.83,.89);
    const x = s.x+(chasing ? .05 : 0);
    const middle = !chasing && t>=.5;
    const pickup = chasing ? .043 : .066;
    const z = pickup+s.z+(.29-pickup-(u>.5 ? .007:0))*rise;
    reach(mix(mix(middle ? .632 : .385,x,approach),chasing ? .4 : .632,release),
      mix(mix(middle ? -.139 : chasing ? .158 : .01,s.y,approach),chasing ? -.08 : s.y,release),
      z,.08-(chasing ? .074 : .008)*close);
  }

  function trajectory(task, steps=240) {
    const points = [];
    for (let i=0; i<=steps; i++) {
      pose(task, i / steps);
      points.push(tip.clone());
    }
    pose(task, 0);
    return points;
  }
  return {panda, layouts, tip, pose, trajectory, bowl, mugs, drawer};
}
