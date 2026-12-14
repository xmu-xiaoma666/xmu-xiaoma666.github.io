import * as THREE from 'three/src/Three.Core.js';
import { seededRandom } from 'three/src/math/MathUtils.js';
import colorSpace from 'three/src/renderers/shaders/ShaderChunk/colorspace_pars_fragment.glsl.js';
import { createPass } from './hero-pass.js';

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
  const count = segments * sides;
  const vertices = new Float32Array(count * 3);
  const texture = new Float32Array(count * 2);
  const indices = new Uint16Array(count * 6);
  const route = new Float32Array(segments * 3 * 4);
  const point = new THREE.Vector3();
  const along = new THREE.Vector3();
  const around = new THREE.Vector3();
  const softSquare = value => Math.sign(value) * Math.pow(Math.abs(value), .69);
  // The same cross-section is swept along every frame of the path.
  const profile = Array.from({length: sides}, (_, side) => {
    const angle = 2 * Math.PI * side / sides;
    const v = Math.sin(angle);
    return {u: softSquare(Math.cos(angle)), v, height: .30 * softSquare(v)};
  });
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
    const next = (step + 1) % segments;
    for (let side = 0; side < sides; side++) {
      const {u, v, height} = profile[side];
      const right = (side + 1) % sides;
      const a = step * sides + side, b = step * sides + right;
      const c = next * sides + right, d = next * sides + side;
      point.copy(center).addScaledVector(along, .65 * u).addScaledVector(around, height).toArray(vertices, 3*a);
      texture[2*a] = u;
      texture[2*a + 1] = v;
      const offset = a * 6;
      indices[offset] = a; indices[offset+1] = b; indices[offset+2] = d;
      indices[offset+3] = b; indices[offset+4] = c; indices[offset+5] = d;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(texture, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const origin = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-origin.x, -origin.y, -origin.z);
  for (let i = 0; i < segments; i++) {
    route[4*i] -= origin.x;
    route[4*i + 1] -= origin.y;
    route[4*i + 2] -= origin.z;
  }
  return { geometry, route, segments };
}

// Sample the same curve and moving frame as the ribbon in the vertex shader.
// This keeps particles attached through drags, without streaming new positions every frame.
function particleStream(gl) {
  const count = 7200;
  const seeds = new Float32Array(count * 3);
  seededRandom(47);
  for (let i = 0; i < count; i++) {
    seeds[3*i] = (i * .618033989) % 1;
    seeds[3*i + 1] = seededRandom();
    seeds[3*i + 2] = seededRandom();
  }
  return createPass(gl, {
    attributes: {position: new THREE.BufferAttribute(seeds, 3)},
    vertexShader: `
      uniform sampler2D track;
      uniform float time, size, daylight;
      out vec4 tint;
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
      in vec4 tint;
      void main() {
        float distanceToCenter = length(gl_PointCoord-.5);
        result = vec4(tint.rgb, tint.a*(1.-smoothstep(.24,.5,distanceToCenter)));
      }`
  });
}

// Analytic studio reflections keep the metallic surface usable offline, without
// a separate HDR texture or the cost of a multi-pass transmission material.
function titanium(gl, geometry) {
  return createPass(gl, {
    attributes: geometry.attributes,
    index: geometry.index,
    vertexShader: `
      in vec3 normal;
      in vec2 uv;
      uniform mat3 normalMatrix;
      out vec3 surface, facing;
      out vec2 strip;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        surface = view.xyz;
        facing = normalMatrix * normal;
        strip = uv;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      ${colorSpace}
      uniform float daylight;
      in vec3 surface, facing;
      in vec2 strip;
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
        result = sRGBTransferOETF(vec4(color,1.0));
      }`
  });
}

function initScene(gl) {
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 24);
  camera.position.z = 12;
  camera.updateMatrixWorld();
  const ribbon = new THREE.Object3D();
  const {geometry, route, segments} = ribbonGeometry();
  const canvas = gl.canvas;
  let surface, particles, particleCount, pointSize;
  let showParticles = true, daylight = Number(isLight());
  function upload() {
    surface = titanium(gl, geometry);
    particles = particleStream(gl);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, segments, 3, 0, gl.RGBA, gl.FLOAT, route);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  upload();
  host.append(canvas);
  let paused = reduced.matches || navigator.connection?.saveData === true;
  let active = true, frame = 0, previous = 0, clock = 0;
  let drag, yaw = 0, pitch = 0;
  const pointer = new THREE.Vector2();
  const smooth = new THREE.Vector2();

  function render(now) {
    frame = 0;
    if (!active || document.hidden || gl.isContextLost()) return;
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
    ribbon.updateMatrix();
    ribbon.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, ribbon.matrix);
    ribbon.normalMatrix.getNormalMatrix(ribbon.modelViewMatrix);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    surface.bind(camera, ribbon, daylight);
    gl.uniformMatrix3fv(surface.normalMatrix, false, ribbon.normalMatrix.elements);
    gl.drawElements(gl.TRIANGLES, geometry.index.count, gl.UNSIGNED_SHORT, 0);
    if (showParticles) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      particles.bind(camera, ribbon, daylight);
      gl.uniform1f(particles.time, clock);
      gl.uniform1f(particles.size, pointSize);
      gl.drawArrays(gl.POINTS, 0, particleCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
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
    const ratio = Math.min(window.devicePixelRatio, 1.75);
    pointSize = ratio * Math.min(1.2, Math.max(.72, Math.min(width, height)/510));
    particleCount = width < 520 ? 3300 : particles.count;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    // Match Three.js pixel rounding on fractional device scales.
    gl.viewport(0, 0, Math.round(width * ratio), Math.round(height * ratio));
    wake();
  }
  function label() {
    const zh = document.body.dataset.lang === 'zh';
    toggle.title = paused ? (zh ? '播放动效' : 'Play animation') : (zh ? '暂停动效' : 'Pause animation');
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-pressed', String(!paused));
    particlesToggle.title = showParticles ? (zh ? '隐藏粒子' : 'Hide particles') : (zh ? '显示粒子' : 'Show particles');
    particlesToggle.setAttribute('aria-label', particlesToggle.title);
    particlesToggle.setAttribute('aria-pressed', String(showParticles));
  }
  function setPaused(value) {
    paused = value;
    label();
    wake();
  }
  toggle.onclick = () => setPaused(!paused);
  particlesToggle.onclick = () => {
    showParticles = !showParticles;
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
  canvas.addEventListener('webglcontextrestored', () => {
    upload();
    toggle.hidden = particlesToggle.hidden = false;
    resize();
  });
  document.addEventListener('visibilitychange', wake);
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    if (active) wake();
  }).observe(host);
  toggle.hidden = particlesToggle.hidden = false;
  label();
  resize();
  return () => { daylight = Number(isLight()); wake(); };
}

let relight;
const viewport = document.createElement('canvas');
const context = viewport.getContext('webgl2', {alpha:true, antialias:true, powerPreference:'low-power'});
if (context) relight = initScene(context);

dark.addEventListener('change', () => relight?.());
new MutationObserver(() => relight?.()).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
