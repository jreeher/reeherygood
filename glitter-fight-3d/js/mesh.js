// Loads the sculpted models (js/models-*.js) and holds the shader they share.
'use strict';
{
  const GF = window.GF, cache = {};
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); });
  // GF.geo('smashy', 'torso') -> BufferGeometry with position, normal, color (linear) and mr = metal, rough, glow
  GF.geo = (set, part) => {
    const key = set + '.' + part; if (cache[key]) return cache[key];
    const m = (GF_MESH[set] || {})[part]; if (!m) return null; const u = bytes(m.d), dv = new DataView(u.buffer), n = m.nv, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), R = new Float32Array(n * 3); let o = 0;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++, o += 2) P[i * 3 + k] = m.lo[k] + dv.getUint16(o, true) / 65535 * (m.hi[k] - m.lo[k]);
    for (let i = 0; i < n * 3; i++) N[i] = dv.getInt8(o++) / 127; for (let i = 0; i < n * 3; i++) C[i] = lin[u[o++]]; for (let i = 0; i < n * 3; i++) R[i] = u[o++] / 255; if (n & 1) o++;
    const big = n > 65535, I = big ? new Uint32Array(m.ni) : new Uint16Array(m.ni); for (let i = 0; i < m.ni; i++, o += big ? 4 : 2) I[i] = big ? dv.getUint32(o, true) : dv.getUint16(o, true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('mr', new THREE.BufferAttribute(R, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    return cache[key] = g;
  };
  GF.time = { value: 0 };

  // Eyes full of moving lava: the picture's red channel says where the lava is, the rest is charred rock around it
  const LAVA = `float lm = dc.r; vec3 lq = vec3(vOP.x * 26.0, vOP.y * 26.0 - uT * .55, uT * .35); float l1 = gfN(lq + 2.2 * gfN(lq * .7 + vec3(uT * .25, 0.0, 3.0))), l2 = gfN(lq * 2.3 - vec3(uT * .5, uT * .3, 0.0));
          float vein = 1.0 - smoothstep(0.0, .20, abs(l1 - .5)), hot = clamp(vein * .75 + l2 * .35 + dc.g * .40, 0.0, 1.0);
          vec3 lc = mix(vec3(.30, .018, .0), vec3(1.0, .17, .0), smoothstep(.08, .42, hot)); lc = mix(lc, vec3(1.0, .40, .015), smoothstep(.42, .78, hot)); lc = mix(lc, vec3(1.0, .74, .20), smoothstep(.86, 1.08, hot)); dc.rgb = mix(vec3(.045, .012, .008), lc, lm);`;
  // the light the lava throws on the stone around it
  const SPILL = `{ float sx = abs(vOP.x) - .144, sy = vOP.y - .445; float sd = sx * sx * 62.0 + sy * sy * 95.0; dGlow += vec3(1.0, .27, .02) * exp(-sd) * step(.05, vOP.z) * smoothstep(-.2, .5, vON.z) * (.50 + .10 * sin(uT * 2.3) + .05 * sin(uT * 7.1)) * (mod(dOff.x, 2.0) > .5 ? .3 : 1.0) * (1.0 - dc.a * .9); }`;
  // Sequins: every cell of a grid holds one tilted mirror flake. Two sizes, so there is always something catching the light
  const FLAKES = `vec3 gfFlake(vec3 p, out float edge, out float id){ p = mat3(.36, .48, -.80, -.80, .60, .0, .48, .64, .60) * p; float lz = floor(p.z); p.xy += vec2(gfH(vec3(lz, 2.0, 5.0)), gfH(vec3(lz, 8.0, 3.0))) * 7.0; p.x += gfH(vec3(floor(p.y), lz, 1.0)) * 5.0; vec3 c = floor(p); vec3 j = vec3(gfH(c + 1.3), gfH(c + 4.1), gfH(c + 9.7)); vec3 q = fract(p) - .5 - (j - .5) * .4; edge = 1.0 - smoothstep(.34, .72, length(q)); id = gfH(c + 17.9); return normalize(j - .5 + 1e-4); }`;
  // Hero shader: standard lighting, plus reflections of a painted sky, a rim light, fine surface grain and pearl sheen.
  // opt: grain 0..1 (stone texture), sheen 0..1 (rainbow pearl), rim, glitter (uniform 0..1 that covers the model in glitter)
  GF.hero = (opt = {}) => {
    const { grain = 0, gscale = 1.6, sheen = 0, rim = .5, glitter, env = 1, lift = 0, decal, tint, art, unit = 1, rock = false, flow = false, ...o } = opt;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...o });
    m.onBeforeCompile = s => {
      s.uniforms.uT = GF.time; if (glitter) s.uniforms.uG = glitter; if (decal) { s.uniforms.decalTex = { value: decal.tex }; s.uniforms.dRect = { value: decal.rect }; s.uniforms.dOff = decal.off; } if (tint) s.uniforms.uTint = tint; if (art) s.uniforms.artTex = { value: art }; if (grain) s.uniforms.grainTex = { value: rock ? GF.rockTex() : GF.grainTex() };
      s.vertexShader = (flow ? 'uniform float uT;\n' : '') + (art ? 'attribute vec3 ft; varying vec3 vFt;\n' : '') + 'attribute vec3 mr; varying vec3 vMr; varying vec3 vOP; varying vec3 vON;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMr = mr; vOP = position; vON = normal;' + (art ? ' vFt = ft;' : '') + (flow ? ` { float hm = max(step(.32, position.y) * step(position.z, -.055), step(-.06, position.y) * step(.27, position.x) * step(position.z, -.1)) * smoothstep(.02, .45, position.x); // small ripples that travel down the hair
 transformed += normal * hm * (.010 * sin(position.x * 17.0 + position.y * 8.0 - uT * 4.2) + .006 * sin(position.y * 31.0 - position.x * 9.0 - uT * 5.7)); }` : ''));
      let f = s.fragmentShader;
      f = `varying vec3 vMr; varying vec3 vOP; varying vec3 vON; uniform float uT; ${glitter ? 'uniform float uG;' : ''} ${decal ? 'uniform sampler2D decalTex; uniform vec4 dRect; uniform vec2 dOff;' : ''} ${tint ? 'uniform vec4 uTint;' : ''} ${art ? 'uniform sampler2D artTex; varying vec3 vFt;' : ''} ${grain ? 'uniform sampler2D grainTex;' : ''}
        vec3 gfSky(vec3 d){ float h = d.y; vec3 c = mix(vec3(.62,.50,.78), vec3(1.0,.80,.88), smoothstep(-.7,.05,h)); c = mix(c, vec3(.55,.74,1.0), smoothstep(.05,.6,h)); c += vec3(1.0,.93,.8) * (pow(max(dot(d, normalize(vec3(-.34,.80,.50))),0.0), 40.0) * 2.4 + pow(max(dot(d, normalize(vec3(.6,.5,.6))),0.0), 14.0) * .35); return c; }
        float gfH(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float gfN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(mix(gfH(i),gfH(i+vec3(1,0,0)),f.x),mix(gfH(i+vec3(0,1,0)),gfH(i+vec3(1,1,0)),f.x),f.y),mix(mix(gfH(i+vec3(0,0,1)),gfH(i+vec3(1,0,1)),f.x),mix(gfH(i+vec3(0,1,1)),gfH(i+vec3(1,1,1)),f.x),f.y),f.z); }
        ${glitter ? FLAKES : ''}
        ` + f;
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gMr = vMr; ${art ? `{ vec2 au = clamp(vOP.xy * .5 + .5, .003, .997); vec3 fa = texture2D(artTex, vec2(au.x * .5, au.y)).rgb, fb2 = texture2D(artTex, vec2(au.x * .5 + .5, au.y)).rgb; float wt = vFt.x + vFt.y; vec3 pc = (fa * vFt.x + fb2 * vFt.y) / max(wt, .001);
        float gold = smoothstep(.22, .5, (pc.r - pc.b) / max(pc.r, .02)) * step(pc.b, pc.g) * gMr.x * min(wt, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, pc, min(wt, 1.0)) * vFt.z * 1.2; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, .92, .6), gold * .7); gMr.x = gold * .75; gMr.y = mix(gMr.y, .3, gold); }` : ''}
        ${decal ? `vec3 dGlow = vec3(0.0); float eyeM = 0.0; vec2 du = (vOP.xy - dRect.xy) / dRect.zw; vec4 dc = texture2D(decalTex, vec2((clamp(du.x, .004, .996) + dOff.x) * dOff.y, du.y)); if (vON.z > .1 && vOP.z > .1 && du.x > 0.0 && du.x < 1.0 && du.y > 0.0 && du.y < 1.0) { ${decal.lava ? LAVA + ' eyeM = smoothstep(.3, .8, dc.a);' : ''} diffuseColor.rgb = mix(diffuseColor.rgb, dc.rgb, dc.a * smoothstep(.1, .3, vON.z)); ${decal.glow ? 'dGlow = dc.rgb * dc.a * ' + decal.glow.toFixed(2) + ';' : ''} } ${decal.lava ? SPILL : ''}` : ''}
        ${grain ? `vec3 tw3 = pow(abs(normalize(vON)), vec3(4.0)); tw3 /= tw3.x + tw3.y + tw3.z; vec3 gp = vOP * ${(gscale * unit).toFixed(2)};
        vec4 gr = texture2D(grainTex, gp.yz) * tw3.x + texture2D(grainTex, gp.xz) * tw3.y + texture2D(grainTex, gp.xy) * tw3.z;
        diffuseColor.rgb *= mix(1.0, .45 + gr.r * 1.1, ${grain.toFixed(2)});` : ''}
        ${glitter ? `float gz = gfN(vOP * ${(1.7 * unit).toFixed(2)}) * .62 + gfN(vOP * ${(5 * unit).toFixed(2)}) * .28; float gm = smoothstep(-.03, .03, uG * 1.02 - gz - .04)${decal ? ' * (1.0 - eyeM)' : ''}; float ge = 0.0, gh = 0.0, ge2 = 0.0, gh2 = 0.0; vec3 gfl = vec3(0.0), gf2 = vec3(0.0); if (gm > 0.0) { gfl = gfFlake(vOP * ${(29 * unit).toFixed(1)}, ge, gh); gf2 = gfFlake(vOP * ${(15 * unit).toFixed(1)} + 3.7, ge2, gh2); }
        vec3 gcol = .52 + .48 * cos(6.2831 * (gh * .55 + vOP.y * ${(.13 * unit).toFixed(2)} + vOP.x * ${(.07 * unit).toFixed(2)} + vec3(0.0,.33,.67))); diffuseColor.rgb = mix(diffuseColor.rgb, gcol * (.44 + .4 * ge), gm);` : ''}`);
      f = f.replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(gMr.y, .08, 1.0); ${glitter ? 'roughnessFactor = mix(roughnessFactor, .3, gm);' : ''}`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMr.x * .55;');
      if (grain) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 gn = vec3(gr.g - .5, gr.b - .5, 0.0); vec3 dp = tw3.x * vec3(0.0, gn.x, gn.y) + tw3.y * vec3(gn.x, 0.0, gn.y) + tw3.z * vec3(gn.x, gn.y, 0.0); normal = normalize(normal - normalMatrixF * dp * ${(grain * 1.5).toFixed(2)}); }`).replace('uniform float uT;', 'uniform float uT; uniform mat3 uNM; \n#define normalMatrixF uNM\n');
      f = f.replace('#include <opaque_fragment>', `{
        vec3 vd = normalize(vViewPosition); float nv = clamp(dot(vd, normal), 0.0, 1.0), fr = pow(1.0 - nv, 4.0); vec3 rw = inverseTransformDirection(reflect(-vd, normal), viewMatrix), nw = inverseTransformDirection(normal, viewMatrix); vec3 sk = gfSky(rw); float gls = 1.0 - roughnessFactor;
        outgoingLight += sk * mix(vec3(fr * gls * .8 + gls * gls * .06), diffuseColor.rgb * (.35 + .9 * gls), gMr.x) * ${env.toFixed(2)};
        ${sheen ? `vec3 ir = .5 + .5 * cos(6.2831 * ((1.0 - nv) * 1.05 + nw.y * .4 + nw.x * .22 + vOP.y * .12 + vec3(0.0,.33,.67))); outgoingLight = mix(outgoingLight, outgoingLight * (.55 + .85 * ir), ${sheen.toFixed(2)} * (1.0 - gMr.x));` : ''}
        outgoingLight += vec3(1.0,.86,.95) * pow(1.0 - nv, 3.0) * (.35 + .65 * clamp(nw.y * .7 + .5, 0.0, 1.0)) * ${rim.toFixed(2)} * (.35 + diffuseColor.rgb);
        outgoingLight += diffuseColor.rgb * (gMr.z * 1.6 + ${lift.toFixed(2)});
        ${decal && decal.glow ? 'outgoingLight += dGlow;' : ''}
        ${glitter ? `if (gm > 0.0) { vec3 vw = inverseTransformDirection(vd, viewMatrix), L1 = normalize(vec3(-.34, .80, .50)), L2 = normalize(vec3(.6, .5, .6)), L3 = normalize(vec3(-.7, .25, .65));
          vec3 wob = .10 * vec3(sin(uT * 2.1 + gh * 40.0), cos(uT * 1.7 + gh * 70.0), sin(uT * 2.6 + gh * 55.0)), n1 = normalize(nw + gfl * .62 + wob), n2 = normalize(nw + gf2 * .8 - wob), r1 = reflect(-vw, n1), r2 = reflect(-vw, n2);
          float s1 = pow(max(dot(r1, L1), 0.0), 34.0) + .8 * pow(max(dot(r1, L2), 0.0), 40.0) + .7 * pow(max(dot(r1, L3), 0.0), 46.0), s2 = pow(max(dot(r2, L1), 0.0), 60.0) + pow(max(dot(r2, L2), 0.0), 70.0) + pow(max(dot(r2, L3), 0.0), 70.0);
          float tw = pow(max(0.0, sin(gh2 * 80.0 + uT * (1.6 + gh2 * 2.6))), 26.0) * step(.55, gh);   // a few flakes flare on their own
          vec3 mir = gcol * gfSky(r1) * (.35 + .75 * max(r1.y * .5 + .5, 0.0)); outgoingLight = mix(outgoingLight, outgoingLight * .62 + mir * (.35 + .65 * ge) * .8, gm);
          outgoingLight += gm * (ge * s1 * (gcol + 1.1) * 2.6 + ge2 * s2 * (vec3(1.0) + gcol * .5) * 2.2 + ge2 * tw * 2.6); }` : ''}
      }
        { float pk = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (pk > .62) outgoingLight *= (.62 + .38 * (1.0 - exp(-(pk - .62) / .55))) / pk; }
      ${tint ? 'outgoingLight = mix(outgoingLight, uTint.rgb, uTint.a);' : ''}
      #include <opaque_fragment>`);
      if (grain) { s.uniforms.uNM = { value: new THREE.Matrix3() }; m.userData.nm = s.uniforms.uNM; }
      s.fragmentShader = f;
    };
    // the object's own normal matrix, needed to tilt the stone grain with the model
    if (grain) m.onBeforeRender = (r, sc, cam, geo, obj) => { };
    m.customProgramCacheKey = () => ['hero', grain, gscale, sheen, rim, !!glitter, env, lift, !!decal, !!tint, !!art, unit, rock, flow, decal && decal.glow, decal && !!decal.lava].join('_');
    return m;
  };
  // GF.rig('queen') -> { mesh, bones } : a skinned model with its skeleton at rest
  GF.rig = (name, mat) => {
    const m = GF_RIG[name], key = 'rig.' + name; let g = cache[key];
    if (!g) {
      const u = bytes(m.d), dv = new DataView(u.buffer), n = m.nv; g = cache[key] = new THREE.BufferGeometry(); let o = n * 6; const P = new Float32Array(n * 3), take = (c, f) => { const a = new Float32Array(n * c); for (let i = 0; i < n * c; i++) a[i] = f(u[o++]); return a; }, at = (k, a, c = 3) => g.setAttribute(k, new THREE.BufferAttribute(a, c));
      for (let i = 0; i < n * 3; i++) P[i] = m.lo[i % 3] + dv.getUint16(i * 2, true) / 65535 * (m.hi[i % 3] - m.lo[i % 3]); at('position', P); at('normal', take(3, v => (v > 127 ? v - 256 : v) / 127)); at('color', take(3, v => lin[v])); at('mr', take(3, v => v / 255)); at('ft', take(3, v => v / 255));
      const si = new Uint16Array(n * 4); for (let i = 0; i < n * 4; i++) si[i] = u[o++]; g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); at('skinWeight', take(4, v => v / 255), 4); if (o & 1) o++;
      const I = new Uint16Array(m.ni); for (let i = 0; i < m.ni; i++, o += 2) I[i] = dv.getUint16(o, true); g.setIndex(new THREE.BufferAttribute(I, 1));
    }
    const mesh = new THREE.SkinnedMesh(g, mat), B = {}, list = m.bones.map(([k, p, x, y, z]) => { const b = new THREE.Bone(), q = p < 0 ? [0, 0, 0] : m.bones[p].slice(2); b.position.set(x - q[0], y - q[1], z - q[2]); b.userData.rest = b.position.clone(); B[k] = b; return b; });
    m.bones.forEach(([, p], i) => (p < 0 ? mesh : list[p]).add(list[i])); mesh.normalizeSkinWeights(); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list), mesh.matrixWorld); mesh.frustumCulled = false; return { mesh, bones: B };
  };
  // mesh whose stone grain follows its own rotation
  GF.heroMesh = (geo, mat) => { const o = new THREE.Mesh(geo, mat); if (mat.userData && mat.customProgramCacheKey().startsWith('hero')) o.onBeforeRender = () => { const u = mat.userData.nm; if (u) { u.value.copy(o.normalMatrix); mat.uniformsNeedUpdate = true; } }; return o; };

  // give a plain geometry the attributes the hero shader wants
  GF.withMr = (g, metal, rough, glow) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new Float32Array(n * 3).fill(1); for (let i = 0; i < n; i++) a.set([metal, rough, glow], i * 3); g.setAttribute('mr', new THREE.BufferAttribute(a, 3)); if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  // image texture from the art list
  GF.imgTex = k => { const t = GF.canvasTex(GF.img[k] ? GF.img[k].width : 8, GF.img[k] ? GF.img[k].height : 8, g => { if (GF.img[k]) g.drawImage(GF.img[k], 0, 0); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

  // stone grain: r = shade, g/b = slope. Drawn once at start.
  let gt; GF.grainTex = () => {
    if (gt) return gt; const n = 256, h = new Float32Array(n * n); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const add = (cells, amp, pw) => { const g = new Float32Array(cells * cells).map(rnd); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * cells, v = y / n * cells, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (p, r) => g[(p % cells) + (r % cells) * cells]; let w = (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; if (pw) w = 1 - Math.pow(Math.abs(w * 2 - 1), .45); h[y * n + x] += w * amp; } };
    add(5, .25); add(11, .25); add(24, .22); add(60, .18); add(120, .12); add(7, -.16, 1); add(13, -.10, 1);
    let lo = 9, hi = -9; h.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }); const d = new Uint8Array(n * n * 4), H = (x, y) => (h[((y + n) % n) * n + (x + n) % n] - lo) / (hi - lo);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = H(x, y) * 255; d[i + 1] = 127 + GF.clamp((H(x + 1, y) - H(x - 1, y)) * 2.2, -1, 1) * 127; d[i + 2] = 127 + GF.clamp((H(x, y + 1) - H(x, y - 1)) * 2.2, -1, 1) * 127; d[i + 3] = 255; }
    gt = new THREE.DataTexture(d, n, n); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.magFilter = THREE.LinearFilter; gt.minFilter = THREE.LinearMipmapLinearFilter; gt.generateMipmaps = true; gt.needsUpdate = true; return gt;
  };
  // chipped stone with cracks, for the big rock characters
  let rt; GF.rockTex = () => {
    if (rt) return rt; const n = 512, h = new Float32Array(n * n), a = new Float32Array(n * n), b = new Float32Array(n * n); let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const add = (out, cells, amp) => { const g = new Float32Array(cells * cells).map(rnd), I = [], T = []; for (let x = 0; x < n; x++) { const u = x / n * cells, i = u | 0, f = u - i; I.push(i); T.push(f * f * (3 - 2 * f)); } for (let y = 0; y < n; y++) { const j = I[y], v = T[y], r0 = j * cells, r1 = (j + 1) % cells * cells; for (let x = 0; x < n; x++) { const i = I[x], u = T[x], k = (i + 1) % cells; out[y * n + x] += amp * ((g[r0 + i] * (1 - u) + g[r0 + k] * u) * (1 - v) + (g[r1 + i] * (1 - u) + g[r1 + k] * u) * v); } } };
    add(h, 6, .3); add(h, 15, .26); add(h, 37, .2); add(h, 90, .16); add(h, 200, .12); add(a, 5, .7); add(a, 13, .2); add(a, 40, .1); add(b, 4, .7); add(b, 17, .3);
    for (let i = 0; i < n * n; i++) { const c = Math.abs(a[i] - .5) / .011, e = Math.abs(b[i] - .47) / .009; h[i] -= .42 * Math.exp(-c * c) * (b[i] > .42 ? 1 : 0) + .28 * Math.exp(-e * e) * (a[i] > .5 ? 1 : 0); }
    const d = new Uint8Array(n * n * 4), H = (x, y) => h[((y + n) % n) * n + (x + n) % n]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = GF.clamp(.5 + (H(x, y) - .52) * 1.5, 0, 1) * 255; d[i + 1] = 127 + GF.clamp((H(x + 1, y) - H(x - 1, y)) * 3, -1, 1) * 127; d[i + 2] = 127 + GF.clamp((H(x, y + 1) - H(x, y - 1)) * 3, -1, 1) * 127; d[i + 3] = 255; }
    rt = new THREE.DataTexture(d, n, n); rt.wrapS = rt.wrapT = THREE.RepeatWrapping; rt.magFilter = THREE.LinearFilter; rt.minFilter = THREE.LinearMipmapLinearFilter; rt.generateMipmaps = true; rt.anisotropy = 4; rt.needsUpdate = true; return rt;
  };

  // Springy bones for hair and cloth. Each bone's tip is a small weight in the world: it lags, swings, sags and catches the breeze,
  // and a spring pulls it back toward the pose. list: [bone, tip offset from its joint, spring, drag, gravity, breeze]
  GF.springs = list => {
    const S = list.map(([b, tip, k, drag, grav, wind], i) => ({ b, tip, len: tip.length(), k, drag, grav, wind, i, p: new THREE.Vector3(), o: new THREE.Vector3(), j: new THREE.Vector3(), q: new THREE.Quaternion(), on: false }));
    const J = new THREE.Vector3(), T = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), sc = new THREE.Vector3(), qp = new THREE.Quaternion(), dq = new THREE.Quaternion(), H = 1 / 90; let acc = 0;
    return { S, step(root, dt, t, gust = 0) {
      acc = Math.min(acc + dt, .06); const n = Math.floor(acc / H); acc -= n * H; root.updateMatrixWorld(true);
      for (const s of S) {
        const b = s.b; b.parent.matrixWorld.decompose(E, qp, sc); J.copy(b.position).applyMatrix4(b.parent.matrixWorld); s.q.multiplyQuaternions(qp, b.quaternion); const L = s.len * sc.y; T.copy(s.tip).normalize().applyQuaternion(s.q); D.copy(J).addScaledVector(T, L);
        if (!s.on || s.p.distanceToSquared(J) > L * L * 9 + 4) { s.p.copy(D); s.o.copy(D); s.j.copy(J); s.on = true; }
        E.copy(J).sub(s.j).multiplyScalar(.82); s.p.add(E); s.o.add(E); s.j.copy(J);   // most of her own travel carries over, the rest is felt as wind
        const w = s.wind * (1 + gust), ph = s.i * .85, ax = (Math.sin(t * 1.7 - ph) + .6 * Math.sin(t * 3.1 - ph * 1.6 + 1)) * w, ay = (Math.sin(t * 2.3 - ph * 1.2 + 2) + .5 * Math.sin(t * 4.3 - ph * 1.9)) * w - s.grav, az = (Math.cos(t * 1.9 - ph * 1.1) + .5 * Math.sin(t * 3.7 - ph * 1.4 + 3)) * w;
        for (let i = 0; i < n; i++) {
          const f = Math.exp(-s.drag * H), vx = (s.p.x - s.o.x) * f, vy = (s.p.y - s.o.y) * f, vz = (s.p.z - s.o.z) * f; s.o.copy(s.p);
          s.p.x += vx + (ax + (D.x - s.p.x) * s.k) * H * H; s.p.y += vy + (ay + (D.y - s.p.y) * s.k) * H * H; s.p.z += vz + (az + (D.z - s.p.z) * s.k) * H * H;
          E.copy(s.p).sub(J); const l = E.length() || 1; s.p.copy(J).addScaledVector(E, L / l);
        }
        E.copy(s.p).sub(J).normalize(); const c = E.dot(T); if (c < .72) { E.addScaledVector(T, .8 - c).normalize(); s.p.copy(J).addScaledVector(E, L); }   // never kinks
        dq.setFromUnitVectors(T, E); s.q.premultiply(dq); b.quaternion.copy(qp.invert().multiply(s.q)); b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix); b.children.forEach(c2 => { c2.updateMatrix(); });
      }
    } };
  };
  // soft light around glowing things
  let gl; GF.glow = (color, size, op = .8) => { gl = gl || GF.canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.55)'); r.addColorStop(.5, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gl, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); s.userData.noShadow = true; return s; };
}
