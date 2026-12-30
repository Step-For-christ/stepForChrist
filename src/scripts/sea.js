// The sea at the fourth watch of the night (Matthew 14).
// A word stands on the horizon and lights a path across the water.
// render(t) depends only on its inputs, so the same code draws the live hero,
// the still artwork and every frame of the videos.

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime, uHorizon, uCenter, uGlow, uDawn, uRough, uPath, uDay;
uniform sampler2D uWord;
uniform vec3 uLight;
uniform vec4 uStep[12];

const vec3 DAWN = vec3(1., .640, .270);
#define SKY_TOP mix(vec3(.010, .105, .140), vec3(1., .702, .278), uDay)
#define SKY_LOW mix(vec3(.050, .290, .345), vec3(1., .790, .450), uDay)
#define DEEP    mix(vec3(.006, .080, .104), vec3(.012, .250, .300), uDay)

float hash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// The sky and the lit word, looked up by screen position above the horizon.
vec3 heaven(vec2 uv, float soft) {
  float up = max(uv.y - uHorizon, 0.);
  float aspect = uRes.x / uRes.y;
  float side = abs(uv.x - uCenter) * aspect;
  vec3 c = mix(SKY_LOW, SKY_TOP, 1. - exp(-up * 5.2));
  float band = exp(-up * 17.) * exp(-side * side * 1.5);
  float sun = exp(-up * 60.) * exp(-side * 1.1);
  c += DAWN * (band * .34 + sun * .30) * uDawn * (1. - uDay);
  c = mix(c, vec3(1., .955, .835), clamp((band * .55 + sun * .5) * uDawn, 0., 1.) * uDay);
  if (uv.x > 0. && uv.x < 1. && uv.y < 1.) {
    vec4 w = texture2D(uWord, uv);
    c += uLight * (w.g * .85) * uGlow;
    c = mix(c, uLight * 1.25, w.r * soft * uGlow);
  }
  return c;
}

// Slope of the water. Sharpened sines, each bent by the ones before it.
vec2 slope(vec2 p, float t, float far) {
  vec2 g = vec2(0.);
  float a = 1., f = 1.15, sum = 0., turn = .7;
  for (int i = 0; i < WAVES; i++) {
    vec2 d = vec2(sin(turn), cos(turn));
    float x = dot(p, d) * f + t * (1.05 + f * .16);
    float w = exp(sin(x) - 1.);
    float dw = w * cos(x);
    float keep = a * exp(-f * far * .030);
    g += d * dw * keep;
    p += d * dw * a * .20;
    sum += a;
    a *= .82; f *= 1.23; turn += 2.399;
  }
  return g / sum * 1.55;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec3 c;
  if (uv.y >= uHorizon) {
    c = heaven(uv, 0.);
  } else {
    float dy = uHorizon - uv.y;
    float z = .5 / max(dy, .0012);
    vec2 w = vec2((uv.x - uCenter) * aspect * z, z);
    vec2 g = slope(w * vec2(1.35, 1.), uTime, z) * uRough;
    float ring = 0.;
    for (int i = 0; i < 12; i++) {
      vec4 s = uStep[i];
      if (s.w <= 0.) continue;
      vec2 q = w - s.xy;
      float r = length(q);
      float front = .10 + s.z * .55;
      float e = (r - front) / (.10 + s.z * .10);
      float amp = exp(-e * e) * s.w;
      float wave = sin((r - front) * 30.);
      g += normalize(q + 1e-4) * wave * amp * .42;
      ring += amp * (.5 + .5 * wave);
    }
    // Gather light from the range of facets inside one pixel.
    vec3 sum = vec3(0.);
    float spread = .012 + .10 * smoothstep(2., 26., z);
    float j = hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5;
    float total = 0.;
    for (int i = 0; i < TAPS; i++) {
      float k = (float(i) + .5 + j * .8) / float(TAPS) * 2. - 1.;
      float sy = g.y + k * spread;
      float sx = g.x + k * spread * .23;
      float lift = .62 * uPath * (.55 + 1.5 * dy);
      vec2 look = vec2(uv.x + sx * (dy + .035) * 1.15 / aspect, uHorizon + abs(dy * uPath + sy * lift));
      float weight = 1. - .45 * abs(k);
      sum += heaven(look, 1.) * weight;
      total += weight;
    }
    sum /= total;
    float grazing = pow(1. - clamp(dy * 1.35 - g.y * .25, 0., 1.), 3.);
    c = mix(DEEP, sum, mix(.24 + .72 * grazing, clamp(grazing * 1.25 - .06, 0., 1.), uDay));
    c += sum * sum * .38 * (1. - uDay);
    c += (uLight * .34 + DAWN * .10 + SKY_LOW * .5) * ring * .34 * uGlow;
    c = mix(c, heaven(vec2(uv.x, uHorizon + .002), 0.), exp(-dy * 260.) * .7);
  }
  float edge = length((uv - vec2(uCenter, uHorizon)) * vec2(aspect * .55, .9));
  c *= 1. - .34 * (1. - uDay) * smoothstep(.4, 1.25, edge);
  c = c / (1. + max(c - .82, 0.) * .55 * (1. - uDay));
  c += (hash(gl_FragCoord.xy * .731 + fract(uTime * 7.1)) - .5) * .013;
  gl_FragColor = vec4(c, 1.);
}`;

const NAMES = ['uRes','uTime','uHorizon','uCenter','uGlow','uDawn','uRough','uPath','uDay','uWord','uLight'];
const RED = [1, .300, .225];

export function createSea(canvas, options = {}) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: !!options.acceleratedOnly, preserveDrawingBuffer: !!options.still });
  if (!gl) return null;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
  const { waves = 9, taps = 5 } = options.still ? { waves: 13, taps: 11 } : options;
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#define WAVES ${waves}\n#define TAPS ${taps}\n${FRAG}`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(NAMES.map(n => [n, gl.getUniformLocation(program, n)]));
  const stepAt = gl.getUniformLocation(program, 'uStep[0]');
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const state = { horizon: .5, center: .5, glow: 1, dawn: 1, rough: 1, path: 1, day: 0, light: RED, steps: [], ...options };

  // paint(ctx, width, height) draws the glowing thing in white at screen size.
  // Red keeps its crisp shape. Green keeps its halo.
  function setLight(paint) {
    const w = canvas.width, h = canvas.height;
    const scale = Math.min(1, 1400 / Math.max(w, h));
    const layer = document.createElement('canvas');
    layer.width = Math.max(2, Math.round(w * scale));
    layer.height = Math.max(2, Math.round(h * scale));
    const c = layer.getContext('2d');
    c.fillStyle = '#000';
    c.fillRect(0, 0, layer.width, layer.height);
    if (paint) {
      const shape = document.createElement('canvas');
      shape.width = layer.width; shape.height = layer.height;
      const s = shape.getContext('2d');
      s.scale(scale, scale);
      s.fillStyle = s.strokeStyle = '#fff';
      paint(s, w, h);
      c.globalCompositeOperation = 'lighter';
      for (const [blur, alpha] of [[.022, .55], [.075, .75]]) {
        c.save();
        c.shadowColor = `rgba(0,255,0,${alpha})`;
        c.shadowBlur = blur * layer.height * 2;
        c.shadowOffsetX = layer.width * 2;
        c.drawImage(shape, -layer.width * 2, 0);
        c.restore();
      }
      const tint = shape.getContext('2d');
      tint.setTransform(1, 0, 0, 1, 0, 0);
      tint.globalCompositeOperation = 'source-in';
      tint.fillStyle = '#f00';
      tint.fillRect(0, 0, shape.width, shape.height);
      c.drawImage(shape, 0, 0);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer);
  }
  setLight(null);

  const buffer = new Float32Array(48);
  // steps: {x, z, at, strength}. x and z are in water units, at is in seconds.
  function render(t, overrides) {
    const s = overrides ? { ...state, ...overrides } : state;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.uRes, canvas.width, canvas.height);
    gl.uniform1f(at.uTime, t);
    gl.uniform1f(at.uHorizon, s.horizon);
    gl.uniform1f(at.uCenter, s.center);
    gl.uniform1f(at.uGlow, s.glow);
    gl.uniform1f(at.uDawn, s.dawn);
    gl.uniform1f(at.uRough, s.rough);
    gl.uniform1f(at.uPath, s.path);
    gl.uniform1f(at.uDay, s.day);
    gl.uniform3fv(at.uLight, s.light);
    buffer.fill(0);
    let n = 0;
    for (const step of s.steps) {
      const age = t - step.at;
      if (age < 0 || age > 5 || n > 11) continue;
      buffer.set([step.x, step.z, age, (step.strength ?? 1) * Math.exp(-age * .95) * Math.min(1, age * 9)], n++ * 4);
    }
    gl.uniform4fv(stepAt, buffer);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { gl, state, setLight, render };
}

// Footsteps from the viewer toward the light, left then right.
export const footsteps = (start = .4, count = 9, gap = .52) =>
  Array.from({ length: count }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * .16, z: 1.35 * 1.27 ** i, at: start + i * gap, strength: 1
  }));
