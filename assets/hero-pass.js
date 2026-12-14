// Only two fixed draws are needed. Keep Three.js geometry and camera math,
// without shipping its general-purpose renderer and catalog of materials.
export function createPass(gl, {attributes, index, vertexShader, fragmentShader}) {
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, `
    in vec3 position;
    uniform mat4 projectionMatrix, modelViewMatrix;
    ${vertexShader}`);
  attach(gl.FRAGMENT_SHADER, `out vec4 result;\n${fragmentShader}`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(program).map(shader => gl.getShaderInfoLog(shader));
    throw new Error([gl.getProgramInfoLog(program), ...log].join('\n'));
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  for (const [name, attribute] of Object.entries(attributes)) {
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, attribute.array, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, attribute.itemSize, gl.FLOAT, false, 0, 0);
  }
  if (index) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index.array, gl.STATIC_DRAW);
  }
  const uniform = name => gl.getUniformLocation(program, name);
  const projection = uniform('projectionMatrix');
  const modelView = uniform('modelViewMatrix');
  const light = uniform('daylight');
  return {
    count: attributes.position.count,
    normalMatrix: uniform('normalMatrix'),
    time: uniform('time'),
    size: uniform('size'),
    bind(camera, object, daylight) {
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniformMatrix4fv(projection, false, camera.projectionMatrix.elements);
      gl.uniformMatrix4fv(modelView, false, object.modelViewMatrix.elements);
      gl.uniform1f(light, daylight);
    }
  };
}
