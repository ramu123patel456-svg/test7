import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { gsap } from "gsap";

// The project uses its bundled local fallback model so the scene never depends on a third-party host.

function makeIsland(radius, height, seed = 1) {
  const rings = 7, segments = 32, positions = [], indices = [];
  for (let y = 0; y <= rings; y++) {
    const t = y / rings;
    const ringRadius = radius * (y === 0 ? 1 : (1 - t * .58));
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const wobble = 1 + .08 * Math.sin(a * 5 + seed) + .045 * Math.cos(a * 9 + seed * 2);
      const x = Math.cos(a) * ringRadius * wobble;
      const z = Math.sin(a) * ringRadius * wobble;
      const yPos = height * (1 - t) - .16 * Math.sin(a * 4 + seed) * (1 - t);
      positions.push(x, yPos, z);
    }
  }
  for (let y = 0; y < rings; y++) for (let i = 0; i < segments; i++) {
    const a = y * (segments + 1) + i, b = a + segments + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function makeHeartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -1.1);
  s.bezierCurveTo(-.35, -.72, -1.42, -.02, -1.42, .78);
  s.bezierCurveTo(-1.42, 1.75, -.18, 1.78, 0, .92);
  s.bezierCurveTo(.18, 1.78, 1.42, 1.75, 1.42, .78);
  s.bezierCurveTo(1.42, -.02, .35, -.72, 0, -1.1);
  return s;
}

export function createUniverse(container) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x10051f, 0.023);
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 180);
  camera.position.set(0, 4.1, 17.5);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.35 : 1.8));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.shadowMap.enabled = window.innerWidth > 700;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = "universe-canvas";
  renderer.domElement.setAttribute("aria-label", "Interactive 3D fantasy universe");
  container.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xb9a3ff, 0x180c2c, 2.0));
  const moonLight = new THREE.DirectionalLight(0xffb7e8, 2.4);
  moonLight.position.set(-8, 12, 7); moonLight.castShadow = renderer.shadowMap.enabled; scene.add(moonLight);
  const portalLight = new THREE.PointLight(0xff36d1, 35, 20, 2);
  portalLight.position.set(0, 2.4, 1); scene.add(portalLight);
  const blueLight = new THREE.PointLight(0x5d63ff, 28, 25, 2);
  blueLight.position.set(-7, 1, -5); scene.add(blueLight);

  // Distant star field
  const starCount = window.innerWidth < 700 ? 650 : 1450;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPositions[i*3] = (Math.random() - .5) * 90;
    starPositions[i*3+1] = Math.random() * 35 - 3;
    starPositions[i*3+2] = -Math.random() * 55 - 8;
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffd7f4, size: .075, transparent: true, opacity: .9, sizeAttenuation: true }));
  scene.add(stars);

  // Moon
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.0, 48, 32), new THREE.MeshStandardMaterial({ color: 0xffc7ed, emissive: 0x6f286f, emissiveIntensity: .55, roughness: .92 }));
  moon.position.set(9, 8.8, -17); scene.add(moon);
  const moonHalo = new THREE.Mesh(new THREE.SphereGeometry(2.25, 40, 24), new THREE.MeshBasicMaterial({ color: 0xf68bdf, transparent: true, opacity: .09, side: THREE.BackSide }));
  moon.add(moonHalo);

  // Main floating island: actual triangulated mesh with a rocky underside.
  const island = new THREE.Mesh(makeIsland(7.6, 1.2, 3), new THREE.MeshStandardMaterial({ color: 0x42315f, roughness: .92, metalness: .08, flatShading: true }));
  island.position.set(0, -2.9, -2.5); island.receiveShadow = true; island.castShadow = true; scene.add(island);
  const lowerRock = new THREE.Mesh(new THREE.ConeGeometry(5.9, 5.3, 9, 5), new THREE.MeshStandardMaterial({ color: 0x21172f, roughness: 1, flatShading: true }));
  lowerRock.position.set(0, -5.0, -2.5); lowerRock.rotation.y = .2; scene.add(lowerRock);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(7.1, 64), new THREE.MeshStandardMaterial({ color: 0x21142f, roughness: .7, metalness: .2 }));
  ground.rotation.x = -Math.PI/2; ground.position.set(0, -1.68, -2.5); ground.receiveShadow = true; scene.add(ground);

  // Waterfall ribbons on the island sides.
  const waterfallMat = new THREE.MeshBasicMaterial({ color: 0x9c72ff, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false });
  const waterfalls = [];
  for (const x of [-5.9, 5.9]) {
    const geo = new THREE.PlaneGeometry(1.15, 5.4, 1, 12);
    const water = new THREE.Mesh(geo, waterfallMat.clone());
    water.position.set(x, -4.25, -2.15); water.rotation.y = x < 0 ? .22 : -.22; scene.add(water); waterfalls.push(water);
  }

  // A ringed heart portal, built as a real extruded mesh and emissive tubes.
  const heartGeo = new THREE.ExtrudeGeometry(makeHeartShape(), { depth: .36, bevelEnabled: true, bevelSegments: 5, steps: 1, bevelSize: .12, bevelThickness: .12, curveSegments: 24 });
  const heartMat = new THREE.MeshPhysicalMaterial({ color: 0xf64bc6, emissive: 0x9b087f, emissiveIntensity: 1.8, metalness: .42, roughness: .18, clearcoat: 1, transparent: true, opacity: .93 });
  const heart = new THREE.Mesh(heartGeo, heartMat);
  heart.position.set(0, .5, -1.3); heart.scale.set(1.6, 1.6, 1.6); heart.rotation.x = 0; heart.castShadow = true; scene.add(heart);
  const heartEdges = new THREE.EdgesGeometry(heartGeo, 18);
  const heartWire = new THREE.LineSegments(heartEdges, new THREE.LineBasicMaterial({ color: 0xffc1f1, transparent: true, opacity: .9 }));
  heartWire.position.copy(heart.position); heartWire.scale.copy(heart.scale); scene.add(heartWire);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xff70d8, emissive: 0xff28c4, emissiveIntensity: 2.2, metalness: .7, roughness: .22 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.35, .055, 12, 120), ringMat);
  ring.position.set(0, 1.35, -1.7); ring.rotation.y = .12; scene.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.62, .025, 8, 120), new THREE.MeshBasicMaterial({ color: 0x9a7bff, transparent: true, opacity: .8 }));
  ring2.position.copy(ring.position); ring2.rotation.set(.08, -.08, .03); scene.add(ring2);

  // Bundled local castle model: no external asset host is required at runtime.
  const loader = new GLTFLoader();
  loader.load("/assets/models/castle-fallback.glb", (gltf) => {
    const addCastle = (x, y, z, scale, rotation = 0) => {
      const model = gltf.scene.clone(true);
      model.position.set(x, y, z); model.scale.setScalar(scale); model.rotation.y = rotation;
      model.traverse((obj) => { if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; } });
      scene.add(model);
    };
    addCastle(-4.9, -1.45, -4.2, .78, .35);
    addCastle(4.8, -1.45, -4.4, .82, -.35);
  }, undefined, () => console.warn("Bundled castle model could not be loaded; procedural islands remain active."));

  // Smaller distant islands with castle models and glowing lanterns.
  const farIslands = [];
  for (const [x,y,z,scale,seed] of [[-10,1.2,-9,2.25,5],[10,1.7,-10,2.4,8],[-13,-1.1,-16,1.8,2],[13,-.8,-17,1.9,6]]) {
    const m = new THREE.Mesh(makeIsland(2.3, .65, seed), new THREE.MeshStandardMaterial({ color: 0x45325f, roughness: .9, flatShading: true }));
    m.position.set(x,y,z); m.scale.setScalar(scale); scene.add(m); farIslands.push(m);
    const glow = new THREE.PointLight(0xffa0df, 3, 7); glow.position.set(x,y+1.5,z); scene.add(glow);
  }

  // Floating petals / magical motes.
  const moteCount = window.innerWidth < 700 ? 180 : 420;
  const motePositions = new Float32Array(moteCount*3);
  for (let i=0;i<moteCount;i++) { motePositions[i*3]=(Math.random()-.5)*24; motePositions[i*3+1]=Math.random()*12-3; motePositions[i*3+2]=Math.random()*-22; }
  const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute("position",new THREE.BufferAttribute(motePositions,3));
  const motes = new THREE.Points(moteGeo,new THREE.PointsMaterial({ color:0xff83db,size:.09,transparent:true,opacity:.85,blending:THREE.AdditiveBlending })); scene.add(motes);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(0,0);
  const target = new THREE.Vector2(0,0);
  let isTransitioning = false;
  const onPointerMove = (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    target.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    target.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  };
  const enterPortal = () => {
    if (isTransitioning) return;
    isTransitioning = true;
    gsap.to(camera.position, { x: 0, y: .7, z: 3.0, duration: 2.2, ease: "power3.inOut" });
    gsap.to(heart.scale, { x: 2.1, y: 2.1, z: 2.1, duration: 2.2, ease: "power2.in" });
    gsap.to(portalLight, { intensity: 90, duration: 1.8, yoyo: true, repeat: 1 });
    gsap.delayedCall(2.25, () => document.querySelector("#memories")?.scrollIntoView({ behavior: "smooth" }));
  };
  const onClick = (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.intersectObjects([heart, heartWire, ring], true).length) enterPortal();
  };
  renderer.domElement.addEventListener("pointermove", onPointerMove, { passive: true });
  renderer.domElement.addEventListener("click", onClick);
  const enterButton = document.querySelector("#enterButton");
  enterButton?.addEventListener("click", enterPortal);

  const clock = new THREE.Clock();
  let raf = 0;
  const animate = () => {
    raf = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    pointer.lerp(target, .035);
    if (!isTransitioning) {
      camera.position.x += (pointer.x * .75 - camera.position.x) * .012;
      camera.position.y += (4.1 + pointer.y * .35 - camera.position.y) * .012;
    }
    camera.lookAt(0, .4, -2.3);
    heart.rotation.y = Math.sin(t * .35) * .08;
    heart.position.y = .5 + Math.sin(t * .8) * .08;
    heartWire.position.y = heart.position.y;
    ring.rotation.z = Math.sin(t * .18) * .08;
    ring2.rotation.z = -t * .045;
    island.position.y = -2.9 + Math.sin(t * .35) * .12;
    farIslands.forEach((m,i) => { m.position.y += Math.sin(t*.45+i)*.0009; });
    waterfalls.forEach((w,i) => { w.material.opacity = .32 + .12 * Math.sin(t*2.1+i); w.position.y = -4.25 + Math.sin(t*1.4+i)*.08; });
    motes.rotation.y = t * .012;
    renderer.render(scene, camera);
  };
  animate();

  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.35 : 1.8));
  };
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(container);
  const onVisibilityChange = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) animate();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  return () => {
    cancelAnimationFrame(raf); resizeObserver.disconnect();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    renderer.domElement.removeEventListener("pointermove", onPointerMove);
    renderer.domElement.removeEventListener("click", onClick);
    enterButton?.removeEventListener("click", enterPortal);
    scene.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); if (obj.material) { for (const m of (Array.isArray(obj.material) ? obj.material : [obj.material])) m.dispose(); } });
    renderer.dispose(); renderer.domElement.remove();
  };
}
