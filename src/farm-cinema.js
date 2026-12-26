import * as THREE from 'three';

/* MANNVASAM interactive 3D paddy-field experience */
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const mount = () => {
    const main = document.querySelector('main');
    const hero = main?.querySelector('section:first-of-type');
    if (!main || !hero || document.querySelector('.mv-3d-farm')) return false;

    const section = document.createElement('section');
    section.className = 'mv-3d-farm';
    section.innerHTML = `
      <div class="mv-3d-copy">
        <span class="mv-3d-kicker">FROM OUR SOIL TO YOUR SOUL</span>
        <h2>A living story,<br><i>grown with care.</i></h2>
        <p>Travel through the paddy fields and discover the journey behind every grain of MANNVASAM traditional rice.</p>
        <div class="mv-3d-controls"><button type="button" data-scene="field" class="active">THE FIELD</button><button type="button" data-scene="grain">THE GRAIN</button><button type="button" data-scene="harvest">THE HARVEST</button></div>
        <span class="mv-3d-hint">DRAG TO EXPLORE · MOVE YOUR POINTER</span>
      </div>
      <div class="mv-3d-stage" aria-label="Interactive three-dimensional paddy field">
        <div class="mv-3d-label">01 / THE ORIGIN <span>ANIMATED IN 3D</span></div>
        <div class="mv-3d-canvas"></div>
        <div class="mv-3d-product"><img src="/images/mannvasam-shivan-samba-hero.png" alt="MANNVASAM Shiva Samba rice packet"><span>FROM THE FIELD TO YOUR HOME</span></div>
      </div>`;
    hero.insertAdjacentElement('afterend', section);

    const host = section.querySelector('.mv-3d-canvas');
    let renderer, scene, camera, field, grains, clock, pointerX = 0, pointerY = 0, mode = 'field';
    try {
      scene = new THREE.Scene();
      scene.background = new THREE.Color('#c8d6b4');
      scene.fog = new THREE.Fog('#c8d6b4', 12, 30);
      camera = new THREE.PerspectiveCamera(42, 1, .1, 80);
      camera.position.set(0, 5.4, 12.5);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
      // Keep fill-rate and battery use modest on small mobile screens.
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth <= 800 ? 1 : 1.5));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      host.appendChild(renderer.domElement);
      scene.add(new THREE.HemisphereLight('#fff3d4', '#405b32', 2.1));
      const sun = new THREE.DirectionalLight('#ffe0a0', 3.2); sun.position.set(-5, 9, 5); scene.add(sun);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshStandardMaterial({color:'#657d3e',roughness:1}));
      ground.rotation.x = -Math.PI/2; ground.position.y = -.12; scene.add(ground);
      const water = new THREE.Mesh(new THREE.PlaneGeometry(28, 18), new THREE.MeshStandardMaterial({color:'#9eb7a0',roughness:.24,metalness:.12,transparent:true,opacity:.55}));
      water.rotation.x=-Math.PI/2; water.position.set(0,.015,-1); scene.add(water);
      const hillMat = new THREE.MeshStandardMaterial({color:'#82945b',roughness:1});
      for(let i=0;i<5;i++){const hill=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),hillMat);hill.scale.set(4+i*.8,1.1+i*.15,1.2);hill.position.set((i-2)*4,-.4,-8-i*.5);scene.add(hill);}
      field = new THREE.Group(); scene.add(field);
      const stemGeo = new THREE.CylinderGeometry(.018,.032,1.35,5);
      const stemMat = new THREE.MeshStandardMaterial({color:'#b0a94c',roughness:.8});
      const stems = new THREE.InstancedMesh(stemGeo,stemMat,520);
      const dummy = new THREE.Object3D();
      for(let i=0;i<520;i++){const x=(Math.random()-.5)*18,z=(Math.random()-.5)*13-1;dummy.position.set(x,.55+Math.random()*.2,z);dummy.rotation.set((Math.random()-.5)*.2,Math.random()*6,(Math.random()-.5)*.35);dummy.scale.setScalar(.65+Math.random()*.6);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix);}
      field.add(stems);
      const bladeGeo = new THREE.ConeGeometry(.075,.85,5);
      const bladeMat = new THREE.MeshStandardMaterial({color:'#9da94c',roughness:.8});
      const blades = new THREE.InstancedMesh(bladeGeo,bladeMat,520);
      for(let i=0;i<520;i++){const x=(Math.random()-.5)*18,z=(Math.random()-.5)*13-1;dummy.position.set(x,1.2+Math.random()*.2,z);dummy.rotation.set(0,Math.random()*6,(Math.random()-.5)*.5);dummy.updateMatrix();blades.setMatrixAt(i,dummy.matrix);}
      field.add(blades);
      const grainGeo = new THREE.SphereGeometry(.075,8,6);
      const grainMat = new THREE.MeshStandardMaterial({color:'#e8c16b',roughness:.45});
      grains = new THREE.InstancedMesh(grainGeo,grainMat,90);
      const grainData=[];
      for(let i=0;i<90;i++){grainData.push({x:(Math.random()-.5)*10,y:Math.random()*5+1,z:(Math.random()-.5)*8});}
      grains.userData.points=grainData;scene.add(grains);
      clock = new THREE.Clock();
      const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
      new ResizeObserver(resize).observe(host);resize();
      host.addEventListener('pointermove',e=>{const r=host.getBoundingClientRect();pointerX=(e.clientX-r.left)/r.width-.5;pointerY=(e.clientY-r.top)/r.height-.5;});
      host.addEventListener('pointerleave',()=>{pointerX=pointerY=0;});
      let dragging=false,lastX=0;
      host.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;host.setPointerCapture(e.pointerId);});
      host.addEventListener('pointerup',()=>dragging=false);
      host.addEventListener('pointermove',e=>{if(dragging){camera.position.x=Math.max(-3,Math.min(3,camera.position.x+(lastX-e.clientX)*.012));lastX=e.clientX;}});
      section.querySelectorAll('[data-scene]').forEach(btn=>btn.addEventListener('click',()=>{mode=btn.dataset.scene;section.querySelectorAll('[data-scene]').forEach(b=>b.classList.toggle('active',b===btn));}));
      let animationFrame = 0;
      let visible = false;
      const animate=()=>{
        if(!section.isConnected){
          cancelAnimationFrame(animationFrame);
          visibilityObserver.disconnect();
          renderer.dispose();
          scene.traverse(object=>{
            if(object.geometry) object.geometry.dispose();
            if(object.material){
              const materials=Array.isArray(object.material)?object.material:[object.material];
              materials.forEach(material=>material.dispose());
            }
          });
          return;
        }
        if(!visible) return;
        animationFrame=requestAnimationFrame(animate);
        const t=clock.getElapsedTime();
        field.rotation.z=Math.sin(t*.42)*.018;
        grains.userData.points.forEach((p,i)=>{
          const lift=mode==='grain'?2.2:mode==='harvest'?1.1:0;
          dummy.position.set(p.x+Math.sin(t*.55+i)*.16,p.y+Math.sin(t*1.2+i)*.12+lift,p.z);
          dummy.scale.setScalar(mode==='field'?.48:1.05);
          dummy.updateMatrix();
          grains.setMatrixAt(i,dummy.matrix);
        });
        grains.instanceMatrix.needsUpdate=true;
        camera.position.y=5.4+pointerY*.6;
        camera.position.x+=(pointerX*1.8-camera.position.x)*.018;
        camera.lookAt(0,1,0);
        renderer.render(scene,camera);
      };
      const visibilityObserver=new IntersectionObserver(entries=>{
        visible=entries.some(entry=>entry.isIntersecting);
        if(visible && !animationFrame) animate();
        else if(!visible && animationFrame){
          cancelAnimationFrame(animationFrame);
          animationFrame=0;
        }
      },{threshold:.05});
      visibilityObserver.observe(section);
    } catch (err) { host.innerHTML='<div class="mv-3d-fallback">A field of tradition. A future grown with care.</div>'; console.warn('3D scene unavailable',err); }
    return true;
  };
  if(!mount()){const obs=new MutationObserver(()=>{if(mount())obs.disconnect();});obs.observe(document.documentElement,{childList:true,subtree:true});}
})();