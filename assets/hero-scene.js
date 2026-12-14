import * as THREE from 'three';

const host = document.querySelector('.hero-scene');
const toggle = document.getElementById('motion-toggle');
const particlesToggle = document.getElementById('particles-toggle');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');
const isLight = () => getComputedStyle(document.documentElement).getPropertyValue('--icon').trim() === '0';

// Follow one closed knot with a flattened, rounded cross-section. The transported
// frame avoids the sudden twists of a world-up vector at the top of each loop.
class RibbonPath extends THREE.Curve {
  getPoint(fraction, result = new THREE.Vector3()) {
    const angle = fraction * Math.PI * 2;
    return result.set(
      Math.sin(angle) + 1.98 * Math.sin(2 * angle),
      Math.cos(angle) - 1.98 * Math.cos(2 * angle),
      -1.07 * Math.sin(3 * angle)
    );
  }
}

function ribbonGeometry() {
  const path = new RibbonPath();
  const segments = 384;
  const sides = 56;
  const frames = path.computeFrenetFrames(segments, true);
  const vertices = [], texture = [], indices = [];
  const route = new Float32Array(segments * 3 * 4);
  const along = new THREE.Vector3();
  const around = new THREE.Vector3();
  const softSquare = value => Math.sign(value) * Math.pow(Math.abs(value), .69);
  for (let step = 0; step < segments; step++) {
    const progress = step / segments;
    const center = path.getPointAt(progress);
    const twist = Math.PI * 2 * progress + .46 * Math.sin(progress * Math.PI * 6) + .47;
    const normal = frames.normals[step], binormal = frames.binormals[step];
    along.copy(normal).multiplyScalar(Math.cos(twist)).addScaledVector(binormal, Math.sin(twist));
    around.copy(binormal).multiplyScalar(Math.cos(twist)).addScaledVector(normal, -Math.sin(twist));
    center.toArray(route, 4*step);
    along.toArray(route, 4*(segments+step));
    around.toArray(route, 4*(2*segments+step));
    for (let side = 0; side < sides; side++) {
      const angle = 2 * Math.PI * side / sides;
      const cross = softSquare(Math.cos(angle));
      const point = center.clone().addScaledVector(along, .65 * cross)
        .addScaledVector(around, .30 * softSquare(Math.sin(angle)));
      vertices.push(...point.toArray());
      texture.push(cross, Math.sin(angle));
      const next = (step + 1) % segments, right = (side + 1) % sides;
      const a = step * sides + side, b = step * sides + right;
      const c = next * sides + right, d = next * sides + side;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(texture, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const origin = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-origin.x, -origin.y, -origin.z);
  for (let i = 0; i < segments; i++) {
    route[4*i] -= origin.x;
    route[4*i + 1] -= origin.y;
    route[4*i + 2] -= origin.z;
  }
  const track = new THREE.DataTexture(route, segments, 3, THREE.RGBAFormat, THREE.FloatType);
  track.needsUpdate = true;
  return { geometry, track };
}

// Sample the same curve and moving frame as the ribbon in the vertex shader.
// This keeps particles attached through drags, without streaming new positions every frame.
function particleStream(track, daylight) {
  const geometry = new THREE.BufferGeometry();
  const seeds = [];
  const count = 7200;
  const random = () => THREE.MathUtils.seededRandom();
  THREE.MathUtils.seededRandom(47);
  for (let i = 0; i < count; i++) {
    seeds.push((i * .618033989) % 1, random(), random());
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { track: {value:track}, time: {value:0}, size: {value:1}, daylight },
    vertexShader: `
      uniform sampler2D track;
      uniform float time, size, daylight;
      varying vec4 tint;
      vec3 sampleFrame(float u, int row) {
        int width = textureSize(track,0).x;
        float f = fract(u)*float(width);
        int a = int(f);
        return mix(texelFetch(track,ivec2(a,row),0).xyz,
                   texelFetch(track,ivec2((a+1)%width,row),0).xyz,fract(f));
      }
      void main() {
        const float tau = 6.2831853;
        float lane = floor(position.y*6.);
        float scatter = fract(position.y*6.);
        float u = position.x + time*(.036+.002*lane);
        float bend = .5+.5*cos(tau*3.*u);
        float angle = lane*tau/6. + .32*sin(tau*u*3.+lane) + (scatter-.5)*(.14+.24*bend);
        float spread = .06 + (.13+.64*bend)*pow(scatter,2.) + .05*sin(u*tau*6.+lane);
        vec3 center = sampleFrame(u,0);
        vec3 point = center + sampleFrame(u,1)*(.75+spread)*cos(angle)
          + sampleFrame(u,2)*(.38+spread)*sin(angle);
        vec4 view = modelViewMatrix * vec4(point,1.);
        float pulse = .5 + .5*sin(tau*(position.x*4.+lane*.07-time*.073));
        float brilliance = pow(position.z, 5.);
        float depth = smoothstep(-3.5,2.5,view.z+12.);
        vec3 ice = mix(vec3(.44,.85,1.), vec3(.17,.44,.66), daylight);
        vec3 amber = mix(vec3(1.,.68,.49),vec3(.8,.36,.17),daylight);
        vec3 color = mix(ice,amber,smoothstep(.6,.95,sin(tau*2.*u+lane*.8)));
        tint = vec4(mix(color, vec3(1.-daylight*.6), brilliance*.6),
          (.5+.5*depth)*(.4+.6*pulse)*(1.-.45*scatter)*(1.-.26*daylight));
        gl_Position = projectionMatrix * view;
        gl_PointSize = max(1.,size*(1.1+1.65*brilliance+.68*pulse)*12./-view.z);
      }`,
    fragmentShader: `
      varying vec4 tint;
      void main() {
        float distanceToCenter = length(gl_PointCoord-.5);
        gl_FragColor = vec4(tint.rgb, tint.a*(1.-smoothstep(.24,.5,distanceToCenter)));
      }`
  });
  const stream = new THREE.Points(geometry,material);
  stream.frustumCulled = false;
  return stream;
}

// Analytic studio reflections keep the metallic surface usable offline, without
// a separate HDR texture or the cost of a multi-pass transmission material.
function titanium() {
  return new THREE.ShaderMaterial({
    uniforms: { daylight: {value: Number(isLight())} },
    vertexShader: `
      varying vec3 surface, facing;
      varying vec2 strip;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        surface = view.xyz;
        facing = normalMatrix * normal;
        strip = uv;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float daylight;
      varying vec3 surface, facing;
      varying vec2 strip;
      float band(float x, float width) { float a = x/width; return exp(-a*a); }
      void main() {
        vec3 n = normalize(facing);
        vec3 v = normalize(-surface);
        vec3 r = reflect(-v, n);
        float edge = pow(1.0 - max(dot(n,v),0.0), 3.0);
        float h = r.y + .23*r.x + .12*r.z;
        float k = r.x - .52*r.y + .23*r.z;
        float high = smoothstep(.04,.34,h) * (1.0-smoothstep(.52,.84,h));
        vec3 pearl = vec3(.87,.94,1.0);
        vec3 cyan = vec3(.20,.79,1.0);
        vec3 rose = vec3(1.,.51,.32);
        vec3 steel = mix(vec3(.046,.067,.115),vec3(.17,.205,.26),daylight);
        vec3 color = steel * (.4+.65*(r.y+.9)) + vec3(.008,.012,.022);
        color += pearl * (.65*high + .66*band(h-.13,.029) + .3*band(h+.59,.24));
        color += mix(cyan,pearl,.28) * (.72*band(h+.76,.09) + .48*band(k+.83,.18));
        color += rose * (.83*band(k-.81,.19) + .45*band(h+.35,.04));
        color += vec3(.82,.85,1.) * (1.35*band(k+.36,.08) + 1.5*band(k-.69,.039));
        color *= .38 + .62*smoothstep(-2.1,1.3, surface.z+12.0);
        float rim = abs(strip.x);
        color *= 1.0 - .58*band(rim-.922,.018);
        color += mix(cyan,rose,.5+.5*r.x) * (.72*band(rim-.958,.014)+.23*band(rim-.875,.008));
        color += edge * mix(vec3(.89,.97,1.),vec3(.09,.15,.24),daylight);
        color = color / (.98 + color * .42);
        color *= .97 - daylight*.16;
        gl_FragColor = vec4(color,1.0);
        #include <colorspace_fragment>
      }`
  });
}

function initScene(renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 24);
  camera.position.z = 12;
  const {geometry, track} = ribbonGeometry();
  const ribbon = new THREE.Mesh(geometry, titanium());
  const stream = particleStream(track, ribbon.material.uniforms.daylight);
  ribbon.add(stream);
  scene.add(ribbon);
  const canvas = renderer.domElement;
  host.append(canvas);
  let paused = reduced.matches || navigator.connection?.saveData === true;
  let active = true, frame = 0, previous = 0, clock = 0;
  let drag, yaw = 0, pitch = 0;
  const pointer = new THREE.Vector2();
  const smooth = new THREE.Vector2();

  function render(now) {
    frame = 0;
    if (!active || document.hidden || renderer.getContext().isContextLost()) return;
    if (!paused && !drag) {
      frame = requestAnimationFrame(render);
      if (now - previous < 1000 / 60 - 1) return;
      clock += Math.min((now - previous) / 1000, .06);
      smooth.lerp(pointer, .095);
    }
    previous = now;
    ribbon.rotation.set(.29 + pitch + .16*Math.sin(clock*.46) + smooth.y,
      -.36 + yaw + .34*Math.sin(clock*.32) + smooth.x,
      -.23 + clock*.083, 'YXZ');
    stream.material.uniforms.time.value = clock;
    renderer.render(scene, camera);
    if (!host.dataset.ready) host.dataset.ready = 'true';
  }
  function wake() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.zoom = .84 * Math.min(1, camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    stream.material.uniforms.size.value = renderer.getPixelRatio() * Math.min(1.2, Math.max(.72, Math.min(width, height)/510));
    stream.geometry.setDrawRange(0, width < 520 ? 3300 : Infinity);
    renderer.setSize(width, height, false);
    wake();
  }
  function label() {
    const zh = document.body.dataset.lang === 'zh';
    toggle.title = paused ? (zh ? '播放动效' : 'Play animation') : (zh ? '暂停动效' : 'Pause animation');
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-pressed', String(!paused));
    particlesToggle.title = stream.visible ? (zh ? '隐藏粒子' : 'Hide particles') : (zh ? '显示粒子' : 'Show particles');
    particlesToggle.setAttribute('aria-label', particlesToggle.title);
    particlesToggle.setAttribute('aria-pressed', String(stream.visible));
  }
  function setPaused(value) {
    paused = value;
    label();
    wake();
  }
  toggle.onclick = () => setPaused(!paused);
  particlesToggle.onclick = () => {
    stream.visible = !stream.visible;
    label();
    wake();
  };
  reduced.addEventListener('change', () => setPaused(reduced.matches));
  new MutationObserver(label).observe(document.body, {attributes:true,attributeFilter:['data-lang']});
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {x: event.clientX, y: event.clientY, yaw, pitch};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    if (drag) {
      yaw = drag.yaw + (event.clientX - drag.x) * .012;
      pitch = drag.pitch + (event.clientY - drag.y) * .012;
      wake();
    } else if (event.pointerType === 'mouse' && !paused) {
      pointer.set((event.offsetX / host.clientWidth - .5)*.65,(event.offsetY / host.clientHeight - .5)*.5);
    }
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; wake(); });
  canvas.addEventListener('pointerleave', () => pointer.set(0,0));
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    delete host.dataset.ready;
    toggle.hidden = particlesToggle.hidden = true;
  });
  canvas.addEventListener('webglcontextrestored', () => { toggle.hidden = particlesToggle.hidden = false; resize(); });
  document.addEventListener('visibilitychange', wake);
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    if (active) wake();
  }).observe(host);
  toggle.hidden = particlesToggle.hidden = false;
  label();
  resize();
  return () => { ribbon.material.uniforms.daylight.value = Number(isLight()); wake(); };
}

let relight;
const viewport = document.createElement('canvas');
const context = viewport.getContext('webgl2', {alpha:true, antialias:true, powerPreference:'low-power'});
if (context) relight = initScene(new THREE.WebGLRenderer({canvas: viewport, context, alpha:true, antialias:true}));

// Render the three model signatures at display resolution, only on size or theme changes.
function drawSignature(canvas) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2.5);
  canvas.width = Math.round(width*ratio);
  canvas.height = Math.round(height*ratio);
  const ctx = canvas.getContext('2d');
  const scale = Math.min(width / 320, height / 162) * ratio;
  ctx.setTransform(scale, 0, 0, scale, canvas.width/2, canvas.height/2);
  const form = canvas.dataset.form;
  const palette = isLight() ? {
    reasoning: ['#21315f','#287af0','#20aeb7'], vision: ['#813051','#f06132','#e99540'], document: ['#134e61','#18aaa0','#187ab5']
  } : {
    reasoning: ['#4b71ff','#b4f3ff','#65bfff'], vision: ['#bc6eec','#ffb788','#ff795b'], document: ['#2882e3','#a7ffed','#36d4cf']
  };
  const tint = ctx.createLinearGradient(-116,-28,116,28);
  palette[form].forEach((color,index) => tint.addColorStop(index/2,color));
  ctx.strokeStyle = tint;
  ctx.lineWidth = 1.15;
  for(let line = 0; line < 44; line++) {
    const phase = line / 43;
    ctx.globalAlpha = .35 + .58*Math.sin(phase*Math.PI);
    ctx.beginPath();
    if (form === 'vision') {
      ctx.ellipse(0,0,99-42*phase,29+10*phase,1.6*phase-.8,0,Math.PI*2);
    } else if (form === 'reasoning') {
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        const wave = Math.sin(Math.PI*t) ** .82;
        ctx.lineTo((t-.5)*296, (62*Math.sin(6.4*t + 2.88*phase) - 14*Math.sin(10*t))*wave + (phase-.5)*21);
      }
    } else {
      const y = 101*(phase-.5);
      const x = 37*(phase-.5);
      ctx.moveTo(x-114,y+5);
      ctx.bezierCurveTo(x-34,y+71-111*phase,x+18,y-94+95*phase,x+114,y-8);
    }
    ctx.stroke();
  }
}
const signatures = document.querySelectorAll('.model-art');
const sizes = new ResizeObserver(entries => entries.forEach(entry => drawSignature(entry.target)));
signatures.forEach(canvas => sizes.observe(canvas));
function repaint() {
  relight?.();
  signatures.forEach(drawSignature);
}
dark.addEventListener('change', repaint);
new MutationObserver(repaint).observe(document.documentElement, {attributes:true,attributeFilter:['data-theme']});
