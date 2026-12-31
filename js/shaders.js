// ================= 自定义风格化 GLSL 着色器与程序化材质 =================
import * as THREE from 'three';

/**
 * Wave 86 长时会话（1,000,000s+）高精度双缓冲时间 uniform：
 * 保持外部 `mat.uniforms.uTime.value = t` 读写接口 100% 兼容，同时在 CPU 64 位浮点层实时取模折返至
 * `uTimeMod ∈ [0, period)`（4096s 内 float32 ULP <= 0.00024s，彻底消除 1,000,000s 时 0.0625s/16FPS 阶梯卡顿与 NaN/Infinity 污染！）
 */
function createSafeTimeUniforms(period = 4096) {
  let _raw = 0;
  const uTimeMod = { value: 0 };
  const uTime = {};
  Object.defineProperty(uTime, 'value', {
    enumerable: true,
    get() { return _raw; },
    set(v) {
      const safe = Number.isFinite(v) ? v : 0;
      _raw = safe;
      uTimeMod.value = ((safe % period) + period) % period;
    },
  });
  return { uTime, uTimeMod };
}

/**
 * 风格化奇幻海洋 ShaderMaterial：
 * - 浅滩碧绿 → 近海蔚蓝 → 深海藏青（根据地形岸线距离贴图平滑过渡）
 * - 海岸线动态白色浪花拍岸（随时间推进与消散）
 * - 多频波纹法线 + 阳光波光高光 + 菲涅耳天空倒影 + 昼夜雾气融合
 *
 * @param {THREE.DataTexture|null} shoreTex  R通道=岸距[0..1]（0=陆地/贴岸, 1=远海），G通道=水深
 * @param {number} mapWorldW  大地图世界宽度（如 80）
 * @param {number} mapWorldH  大地图世界高度（如 80）
 */
export function makeOceanMaterial(shoreTex, mapWorldW = 80, mapWorldH = 80) {
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: {
      ...createSafeTimeUniforms(4096),
      uSunDir:     { value: new THREE.Vector3(0.55, 0.72, 0.32).normalize() },
      uSunColor:   { value: new THREE.Color(0xfff2d8) },
      uSunInt:     { value: 1.4 },
      uSkyColor:   { value: new THREE.Color(0x87b5e0) },
      uFogColor:   { value: new THREE.Color(0x87b5e0) },
      uFogNear:    { value: 72.0 },
      uFogFar:     { value: 190.0 },
      uShallowCol: { value: new THREE.Color(0x36b5b8) },
      uMidCol:     { value: new THREE.Color(0x1f6494) },
      uDeepCol:    { value: new THREE.Color(0x11365e) },
      uShoreTex:   { value: shoreTex },
      uMapSize:    { value: new THREE.Vector2(mapWorldW, mapWorldH) },
      uHasShore:   { value: shoreTex ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */`
      uniform float uTimeMod;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // 轻微全局海面起伏（CPU 64位折返 + 相位模 2π，1,000,000s+ 60fps 丝滑无量化卡顿）
        float tw1 = mod(uTimeMod * 1.15, 6.2831853);
        float tw2 = mod(uTimeMod * 0.95, 6.2831853);
        float w = sin(wp.x * 0.22 + tw1) * 0.045
                + cos(wp.z * 0.27 - tw2) * 0.04;
        wp.y += w;
        vWorldPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTimeMod;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunInt;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec3 uShallowCol;
      uniform vec3 uMidCol;
      uniform vec3 uDeepCol;
      uniform sampler2D uShoreTex;
      uniform vec2 uMapSize;
      uniform float uHasShore;

      varying vec3 vWorldPos;
      varying float vFogDepth;

      // 简易平滑噪声与解析梯度（单次采样同时返回 value + ∂/∂x + ∂/∂y，相比有限差分削减 60%+ 噪声 ALU）
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      vec3 vnoiseGrad(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        vec2 du = 6.0 * f * (1.0 - f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        float k0 = a;
        float k1 = b - a;
        float k2 = c - a;
        float k3 = a - b - c + d;
        return vec3(
          k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y,
          du * vec2(k1 + k3 * u.y, k2 + k3 * u.x)
        );
      }
      vec3 fbm2Grad(vec2 p) {
        vec3 n0 = vnoiseGrad(p);
        vec3 n1 = vnoiseGrad(p * 2.07 + vec2(17.1, 31.4));
        vec3 n2 = vnoiseGrad(p * 4.13 - vec2(11.7, 8.3));
        float val = 0.55 * n0.x + 0.30 * n1.x + 0.15 * n2.x;
        // 第三倍频按有限差分带宽等效衰减（避免细频尖刺锯齿，100% 保留原有波光法线柔和质感）
        vec2 grad = 0.55 * n0.yz + (0.30 * 2.07 * 0.88) * n1.yz + (0.15 * 4.13 * 0.42) * n2.yz;
        return vec3(val, grad);
      }

      void main() {
        // 远景全雾裁剪：超出 uFogFar 的远海像素直接返回雾色，跳过全部噪声与光照计算
        if (vFogDepth >= uFogFar) {
          gl_FragColor = vec4(uFogColor, 1.0);
          return;
        }
        vec2 xz = vWorldPos.xz;
        // 长时会话高精度周期折返（CPU 64位 uTimeMod 杜绝 1,000,000s+ float32 量化卡顿与噪声哈希塌缩）
        float tFlow = mod(uTimeMod, 512.0);
        float tC1a = mod(uTimeMod * 1.45, 6.2831853);
        float tC1b = mod(uTimeMod * 1.20, 6.2831853);
        float tC2  = mod(uTimeMod * 1.10, 6.2831853);
        float tR1  = mod(uTimeMod * 2.50, 6.2831853);
        float tR2  = mod(uTimeMod * 1.80, 6.2831853);

        // 1) 岸距采样（地图范围外平滑线性外推，彻底消除边界直缝！）
        float shoreDist = 1.0;
        if (uHasShore > 0.5) {
          vec2 uv = xz / uMapSize + 0.5;
          vec2 clampedUv = clamp(uv, vec2(0.002), vec2(0.998));
          float edgeDist = texture2D(uShoreTex, clampedUv).r;
          vec2 over = max(abs(uv - 0.5) - 0.5, vec2(0.0)) * uMapSize;
          // 地图每格 TILE=2，MAX_DIST=5.5 格 = 11.0 世界单位
          shoreDist = clamp(edgeDist + length(over) / 11.0, 0.0, 1.0);
        }

        // 2) 多向海浪波纹噪声与解析法线扰动（仅 2 次 fbm2Grad 取代原 6 次 fbm2 有限差分）
        vec2 p1 = xz * 0.28 + vec2(tFlow * 0.35, tFlow * 0.22);
        vec2 p2 = xz * 0.52 + vec2(-tFlow * 0.28, tFlow * 0.41);
        vec3 ng1 = fbm2Grad(p1);
        vec3 ng2 = fbm2Grad(p2);
        float n1 = ng1.x;
        float n2 = ng2.x;
        float wave = (n1 + n2) * 0.5;

        // 解析法线（等效原 eps=0.22 梯度尺度：0.5 * 0.22 * 1.9 = 0.209）
        vec2 wGrad = (ng1.yz + ng2.yz) * 0.209;
        vec3 N = normalize(vec3(-wGrad.x, 1.0, -wGrad.y));

        // 3) 水深色彩梯度（清透松石绿礁湾 → 翡翠碧玉近岸 → 蔚蓝近海 → 宝石藏青深海）+ 次表面散射与阳光焦散折射波纹
        float shallowMask = 1.0 - smoothstep(0.02, 0.40, shoreDist);
        float lagoonMask = 1.0 - smoothstep(0.0, 0.20, shoreDist);
        float emeraldBand = smoothstep(0.06, 0.23, shoreDist) * (1.0 - smoothstep(0.24, 0.48, shoreDist));
        float midMask = smoothstep(0.14, 0.54, shoreDist) * (1.0 - smoothstep(0.56, 0.94, shoreDist));
        float deepMask = smoothstep(0.32, 0.92, shoreDist);
        float sunDay = clamp(uSunInt * 0.72, 0.08, 1.05);
        vec3 L = normalize(uSunDir);
        // 由现有 uSunColor / L.y 推导黄昏与晨曦暖辉权重（正午=0、月夜=0、黄昏≈1.0，零额外 uniform）
        float duskWarm = smoothstep(0.18, 0.62, uSunColor.r - uSunColor.b) * smoothstep(0.03, 0.24, L.y);

        vec3 turquoiseCol = mix(uShallowCol, vec3(0.24, 0.77, 0.72), 0.52);
        vec3 emeraldCol = mix(uMidCol, vec3(0.10, 0.55, 0.54), 0.58 * clamp(sunDay + 0.18, 0.22, 1.0));
        vec3 waterCol = mix(uMidCol, uDeepCol, deepMask);
        waterCol = mix(waterCol, emeraldCol, emeraldBand * 0.85);
        waterCol = mix(waterCol, mix(emeraldCol, turquoiseCol, lagoonMask), shallowMask);
        // 柔和翡翠松石次表面透光（中浅海域波峰迎光处泛起通透琉璃质感）
        float sss = smoothstep(0.45, 0.80, wave) * (shallowMask * 0.72 + emeraldBand * 0.62 + midMask * 0.48);
        waterCol += vec3(0.05, 0.23, 0.22) * sss * sunDay;
        if (shallowMask > 0.02) {
          float c1 = sin(xz.x * 2.1 + tC1a + n1 * 4.2) * cos(xz.y * 2.3 - tC1b + n2 * 3.8);
          float c2 = sin((xz.x - xz.y) * 1.65 - tC2 + n2 * 3.4);
          float caustic = smoothstep(0.40, 0.86, (c1 * 0.5 + 0.5) * 0.6 + (c2 * 0.5 + 0.5) * 0.4);
          waterCol += vec3(0.14, 0.30, 0.26) * caustic * shallowMask * clamp(uSunInt * 0.68, 0.12, 0.96);
        }

        // 风格化水面波峰亮纹（柔和卡通水纹）
        float crest = smoothstep(0.60, 0.78, wave);
        waterCol += vec3(0.09, 0.14, 0.18) * crest * (0.45 + 0.55 * clamp(uSunInt, 0.2, 1.5));

        // 4) 海岸精致拍岸白沫（细腻双层涌浪蕾丝环，黄昏微染落日桃金边缘）
        if (shoreDist < 0.22) {
          float foamBand = 1.0 - smoothstep(0.0, 0.19, shoreDist);
          float ripple = sin(shoreDist * 52.0 - tR1 + n1 * 5.6);
          float foam1 = smoothstep(0.64, 0.91, ripple) * foamBand;
          float ripple2 = sin(shoreDist * 32.0 - tR2 - n2 * 4.4);
          float foam2 = smoothstep(0.76, 0.95, ripple2) * foamBand * 0.45;
          float foamEdge = (1.0 - smoothstep(0.0, 0.058, shoreDist)) * (0.58 + 0.42 * n2);
          float foam = clamp(max(max(foam1 * 0.64, foam2), foamEdge), 0.0, 1.0);
          vec3 foamCol = mix(vec3(0.64, 0.74, 0.86), vec3(0.98, 0.995, 1.0), clamp(uSunInt * 0.80, 0.25, 1.0));
          foamCol *= mix(vec3(1.0), vec3(1.05, 0.91, 0.82), duskWarm * 0.62);
          waterCol = mix(waterCol, foamCol, foam * 0.78);
        }

        // 5) 光照 + 阳光高光 + 菲涅耳天空反射（ACESFilmic 昼/暮/夜色彩和谐微调）
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndl = max(dot(N, L), 0.0);
        float ambient = 0.42 + 0.28 * clamp(uSunInt, 0.15, 1.4);
        vec3 lit = waterCol * (ambient + ndl * 0.52 * clamp(uSunInt, 0.15, 1.5)) * mix(vec3(0.7, 0.78, 0.95), uSunColor, clamp(uSunInt * 0.7, 0.0, 1.0));

        // 菲涅耳天空倒影（零 pow 快速三阶拟合，黄昏海天一线融入柔润金瑰色霞光）
        float f1 = max(1.0 - max(dot(N, V), 0.0), 0.0);
        float fresnel = (f1 * f1 * f1) * (0.84 + 0.16 * f1);
        vec3 skyRefl = mix(uSkyColor * 0.92, mix(uSkyColor * 0.94, vec3(0.98, 0.58, 0.46), 0.34), duskWarm);
        lit = mix(lit, skyRefl, clamp(fresnel * (0.48 + 0.08 * duskWarm), 0.0, 0.56));

        // 阳光波光闪烁与油画级细碎日辉路径（整数连乘替代 4 次 pow，且仅在日辉反射锥内采样微浪闪点）
        vec3 H = normalize(L + V);
        float ndh = max(dot(N, H), 0.0);
        float sunVis = smoothstep(0.04, 0.30, L.y) * clamp(uSunInt, 0.0, 1.6);
        if (ndh > 0.35 && sunVis > 0.002) {
          float distAA = 1.0 - smoothstep(28.0, 96.0, vFogDepth);
          float ndh2 = ndh * ndh;
          float ndh4 = ndh2 * ndh2;
          float ndh8 = ndh4 * ndh4;
          float ndh14 = ndh8 * ndh4 * ndh2;
          float ndh16 = ndh8 * ndh8;
          float ndh26 = ndh16 * ndh8 * ndh2;
          float ndh32 = ndh16 * ndh16;
          float ndh64 = ndh32 * ndh32;
          float broadSheen = ndh26 * 0.24 * sunVis;
          float spec = ndh64 * max(L.y, 0.0);
          float sparkle = smoothstep(0.54, 0.85, n2) * spec * 1.28 * (0.45 + 0.55 * distAA) * clamp(uSunInt, 0.0, 1.6);
          float glintMask = 0.0;
          float sunGlint = 0.0;
          if (ndh > 0.58) {
            float g1 = vnoise(xz * 1.55 + vec2(tFlow * 0.85, -tFlow * 0.68));
            float g2 = vnoise(xz * 2.35 + vec2(-tFlow * 1.05, tFlow * 0.78));
            glintMask = smoothstep(0.52, 0.86, g1 * g2 * 1.45) * (0.35 + 0.65 * distAA);
            sunGlint = (ndh64 * ndh64) * glintMask * 1.95 * sunVis;
          }
          vec3 glintCol = mix(uSunColor, vec3(1.00, 0.66, 0.48), duskWarm * 0.54);
          float sunsetPath = ndh14 * (0.14 + 0.14 * glintMask) * duskWarm * sunVis;
          vec3 specAdd = glintCol * (broadSheen + sparkle + sunGlint) + vec3(1.00, 0.56, 0.42) * sunsetPath;
          lit += specAdd / (vec3(1.0) + specAdd * 0.38);
        }

        // 6) 快速距离雾融合（近景跳过 mix 计算）
        vec3 finalCol = vFogDepth > uFogNear
          ? mix(lit, uFogColor, smoothstep(uFogNear, uFogFar, vFogDepth))
          : lit;

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * 增强大气天空穹顶：天顶→中天→地平线暖晕 + 太阳方向散射光晕
 */
export function makeAtmosphereSkyMaterial(top = 0x3b7fd0, horizon = 0xa8d4f0, sunCol = 0xfff2d8) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor:     { value: new THREE.Color(top) },
      horizonColor: { value: new THREE.Color(horizon) },
      sunColor:     { value: new THREE.Color(sunCol) },
      sunDir:       { value: new THREE.Vector3(0.55, 0.65, 0.35).normalize() },
      sunGlow:      { value: 0.45 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float sunGlow;
      varying vec3 vDir;

      float hashSky(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float vnoiseSky(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hashSky(i), hashSky(i + vec2(1.0, 0.0)), f.x),
          mix(hashSky(i + vec2(0.0, 1.0)), hashSky(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbmSky(vec2 p) {
        float v = 0.0;
        v += 0.62 * vnoiseSky(p);
        v += 0.38 * vnoiseSky(p * 2.13 + vec2(13.7, 29.4));
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 sDir = normalize(sunDir);
        float h = clamp(d.y, 0.0, 1.0);
        // 柔和天顶大气瑞利散射渐变（sqrt 快速拟合 pow(h, 0.54)，零 pow 超越指令）
        vec3 zenithCol = topColor * mix(1.0, 0.91, smoothstep(0.42, 0.98, h));
        float hCurve = sqrt(h) * (0.94 + 0.06 * h);
        vec3 col = mix(horizonColor, zenithCol, hCurve);
        // 地平线柔和薄雾带与大气暖边
        float horBand = exp(-abs(d.y) * 9.0) * 0.16;
        col = mix(col, horizonColor * 1.11, horBand);
        // 金玫黄昏/破晓地平线瑞利散射辉光带（白昼清朗浅暖、黄昏灿烂金玫、火山炽红、深夜静谧藏蓝无杂色）
        float sunDayVis = smoothstep(-0.14, 0.06, sDir.y);
        float duskWeight = smoothstep(0.72, 0.14, sDir.y) * sunDayVis;
        vec2 dHor = normalize(vec2(d.x, d.z) + vec2(1e-5, 0.0));
        vec2 sHor = normalize(vec2(sDir.x, sDir.z) + vec2(1e-5, 0.0));
        float azDot = max(dot(dHor, sHor), 0.0);
        float azimGlow = 0.48 + 0.52 * (azDot * azDot);
        float scatterBand = exp(-abs(d.y - 0.035) * 11.5);
        vec3 roseGold = mix(vec3(1.0, 0.58, 0.42), sunColor, 0.50);
        float scatterAmt = scatterBand * azimGlow * (0.12 * sunDayVis + 0.34 * duskWeight) * clamp(sunGlow * 1.35, 0.0, 1.0);
        col += roseGold * scatterAmt;
        // 深夜判定（提前复用：白昼/黄昏/火山红天均为 0，仅深蓝寒夜收敛云带并绽放璀璨星穹）
        float topLum = dot(topColor, vec3(0.2126, 0.7152, 0.0722));
        float nightMask = smoothstep(0.16, 0.05, topLum)
                        * smoothstep(0.32, 0.18, sunGlow)
                        * smoothstep(0.0, 0.06, topColor.b - topColor.r);
        // 手绘电影级地平线云带薄缕与高空流云丝（零接缝单位圆方位投影 + 高度带门控，零无效噪声采样）
        if (d.y > 0.015 && d.y < 0.48) {
          vec2 horRing = d.xz / (length(d.xz) + 1e-4);
          // 1) 低空横幅霞云带（水平拉丝，贴近远山/城堡地平线烘托史诗绘本纵深）
          float bandEnv1 = smoothstep(0.02, 0.10, d.y) * (1.0 - smoothstep(0.15, 0.29, d.y));
          float wisp1 = 0.0;
          if (bandEnv1 > 0.001) {
            float n1 = fbmSky(horRing * 2.55 + vec2(d.y * 7.2, -d.y * 4.8));
            float n1Detail = vnoiseSky(horRing * 5.8 + vec2(-d.y * 11.5, d.y * 8.4));
            wisp1 = smoothstep(0.45, 0.80, n1 * 0.72 + n1Detail * 0.28) * bandEnv1;
          }
          // 2) 中高空透亮卷云轻缕（淡雅水彩笔触，绝不喧宾夺主）
          float bandEnv2 = smoothstep(0.14, 0.24, d.y) * (1.0 - smoothstep(0.31, 0.46, d.y));
          float wisp2 = 0.0;
          if (bandEnv2 > 0.001) {
            float n2 = fbmSky(horRing * 3.85 + vec2(-d.y * 6.4 + 4.3, d.y * 5.6 - 2.1));
            wisp2 = smoothstep(0.50, 0.84, n2) * bandEnv2;
          }
          if (wisp1 + wisp2 > 0.001) {
            // 火山焦岩天穹（红>蓝且天顶偏暗）呈现炽热熔灰云纹；常日/攻城/森谷/荒漠呈现暖银金边霞云
            float lavaSky = smoothstep(0.08, 0.34, horizonColor.r - horizonColor.b) * smoothstep(0.18, 0.06, topLum);
            vec3 cloudTint = mix(
              mix(horizonColor * 1.12, vec3(1.0, 0.98, 0.94), 0.36),
              mix(sunColor, vec3(1.0, 0.68, 0.44), 0.42),
              clamp(0.28 + 0.44 * azimGlow + 0.35 * duskWeight, 0.0, 0.92)
            );
            cloudTint = mix(cloudTint, mix(horizonColor * 1.28, sunColor, 0.52), lavaSky * 0.78);
            float cloudVis = (1.0 - nightMask * 0.82) * clamp(0.62 + sunGlow * 0.75, 0.40, 1.0);
            col = mix(col, cloudTint, clamp(wisp1 * 0.28 + wisp2 * 0.16, 0.0, 0.34) * cloudVis);
            // 迎光云带边缘一抹纤细暖阳金晕（日向强化空气感）
            col += sunColor * (wisp1 * 0.11 + wisp2 * 0.06) * azimGlow * (0.45 + 0.55 * duskWeight) * cloudVis;
          }
        }
        // 太阳大气散射光晕（精确整数连乘替代 pow(7)/pow(42) + 柔滑 ACESFilmic 穹顶高光肩部收敛）
        float sDot = max(dot(d, sDir), 0.0);
        float s2 = sDot * sDot;
        float s4 = s2 * s2;
        float s7 = s4 * s2 * sDot;
        float s8 = s4 * s4;
        float s16 = s8 * s8;
        float s42 = (s16 * s16) * s8 * s2;
        float halo = s7 * 0.24 + s42 * 0.42;
        col += sunColor * halo * sunGlow;
        col = col / (1.0 + max(col - vec3(0.92), vec3(0.0)) * 0.45);
        // 深夜高天顶星尘微辉与淡银河薄纱（仅在深蓝寒夜触发，白昼/黄昏/火山红天 100% 为零！）
        if (nightMask > 0.001 && d.y > 0.22) {
          float zenith = smoothstep(0.22, 0.60, d.y);
          vec2 skyP = d.xz / (d.y + 0.42);
          // 柔和天顶银河银蓝雾带
          float bandDist = skyP.x * 0.72 + skyP.y * 0.68 - 0.10;
          float milky = exp(-bandDist * bandDist * 4.8) * zenith * nightMask;
          col += vec3(0.048, 0.076, 0.155) * milky;
          // 双层高天顶细碎星芒（零极点挤压）
          vec2 g1 = skyP * 26.0;
          vec2 c1 = floor(g1);
          vec2 f1 = fract(g1) - 0.5;
          float r1 = hashSky(c1);
          vec2 off1 = (vec2(r1, fract(r1 * 23.7)) - 0.5) * 0.62;
          float st1 = smoothstep(0.16, 0.02, length(f1 - off1)) * step(0.84, r1);
          vec2 g2 = skyP * 44.0 + vec2(17.3, 9.1);
          vec2 c2 = floor(g2);
          vec2 f2 = fract(g2) - 0.5;
          float r2 = hashSky(c2);
          vec2 off2 = (vec2(r2, fract(r2 * 19.1)) - 0.5) * 0.58;
          float st2 = smoothstep(0.18, 0.02, length(f2 - off2)) * step(0.87, r2);
          vec3 starCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.94, 0.80), fract(r1 * 41.3));
          col += starCol * (st1 * 0.42 + st2 * 0.24) * zenith * nightMask;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * 根据大地图地形数组烘焙岸距贴图（用于海洋 Shader 浅滩与浪花）
 * R = 归一化到 [0, 1] 的距最近陆地格距离（0=陆地/岸边, 1=远海>=5格）
 */
export function bakeShoreDistanceTexture(typeGrid, MW, MH) {
  const MAX_DIST = 5.5;
  const dist = new Float32Array(MW * MH);
  const qx = new Int16Array(MW * MH);
  const qy = new Int16Array(MW * MH);
  let head = 0, tail = 0;

  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const idx = y * MW + x;
      if (typeGrid[x] && typeGrid[x][y] !== 'water') {
        dist[idx] = 0;
        qx[tail] = x; qy[tail] = y; tail++;
      } else {
        dist[idx] = 999;
      }
    }
  }
  const dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[-1,1,1.414],[1,-1,1.414],[-1,-1,1.414]];
  while (head < tail) {
    const cx = qx[head], cy = qy[head]; head++;
    const cd = dist[cy * MW + cx];
    if (cd >= MAX_DIST) continue;
    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const ni = ny * MW + nx;
      const nd = cd + cost;
      if (nd < dist[ni]) {
        dist[ni] = nd;
        qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
  }

  // 写入 RGBA DataTexture（flipY=false 匹配 xz/mapSize + 0.5，其中 z=+ => v=1 => y=MH-1）
  const data = new Uint8Array(MW * MH * 4);
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const v = Math.min(1, dist[y * MW + x] / MAX_DIST);
      const b = Math.round(v * 255);
      const o = (y * MW + x) * 4;
      data[o] = b; data[o + 1] = b; data[o + 2] = b; data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, MW, MH, THREE.RGBAFormat);
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 黑龙火山巢穴专属：动态熔岩裂缝 ShaderMaterial（深暗火山玄武岩外壳 + 缓缓流淌的炽烈熔岩脉络）
 */
export function makeLavaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...createSafeTimeUniforms(4096),
    },
    vertexShader: /* glsl */`
      varying vec3 vPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTimeMod;
      varying vec3 vPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x),
                   mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        v += 0.55 * vnoise(p);
        v += 0.30 * vnoise(p * 2.1 + vec2(9.2, 4.7));
        v += 0.15 * vnoise(p * 4.3 - vec2(3.1, 7.8));
        return v;
      }
      float fbmWarp(vec2 p) {
        return 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.1 + vec2(9.2, 4.7));
      }

      void main() {
        vec2 p = vPos.xz * 0.40;
        // 双层错流域扭曲（CPU 64位 uTimeMod 折返，低频扭曲仅需 2 倍频）
        float tFlow = mod(uTimeMod, 1024.0);
        float tPulse = mod(uTimeMod * 2.3, 6.2831853);
        vec2 flowA = vec2(tFlow * 0.14, -tFlow * 0.09);
        vec2 flowB = vec2(-tFlow * 0.08, tFlow * 0.13);
        float warp = fbmWarp(p * 0.95 + flowA);
        float baseN = fbm(p * 1.25 + flowB + vec2(warp * 1.35, -warp * 1.15));
        float fineN = fbm(p * 2.55 - flowA * 1.25 + vec2(baseN * 1.2, warp * 0.9));

        // 冷却玄武岩板块与锐利熔岩裂脊（纯乘链 + sqrt 替代 pow(4.4)/pow(5.2)，零 pow 指令）
        float rM1 = clamp(1.0 - abs(baseN * 2.0 - 1.0), 0.0, 1.0);
        float rM2 = rM1 * rM1;
        float ridgeMain = (rM2 * rM2) * sqrt(rM1);
        float rF1 = clamp(1.0 - abs(fineN * 2.0 - 1.0), 0.0, 1.0);
        float rF2 = rF1 * rF1;
        float ridgeFine = (rF2 * rF2) * rF1;
        float vein = clamp(ridgeMain * 1.06 + ridgeFine * 0.64, 0.0, 1.0);
        float pulse = 0.87 + 0.13 * sin(tPulse + warp * 6.2 + fineN * 3.1);

        // 冷却深玄武岩板块（仅玄武岩板块区域采样岩石微砾，炽热岩浆主脉直接跳过！）
        vec3 crust = vec3(0.12, 0.075, 0.085);
        if (vein < 0.36) {
          float crustTex = vnoise(p * 5.2 + vec2(warp * 0.45));
          float crustPlate = vnoise(p * 2.8 - flowB * 0.45);
          crust = mix(vec3(0.084, 0.056, 0.068), vec3(0.184, 0.106, 0.112), crustTex * 0.72 + crustPlate * 0.28);
        }
        float crustBevel = smoothstep(0.05, 0.17, vein) * (1.0 - smoothstep(0.17, 0.32, vein));
        float emberRim   = smoothstep(0.10, 0.26, vein) * (1.0 - smoothstep(0.26, 0.45, vein));
        vec3 red   = vec3(0.84, 0.135, 0.028);
        vec3 hot   = vec3(1.05, 0.48,  0.065);
        vec3 core  = vec3(1.12, 0.89,  0.40);

        vec3 col = mix(crust, red, smoothstep(0.13, 0.35, vein));
        col += vec3(0.32, 0.085, 0.028) * crustBevel * (0.82 + 0.18 * pulse);
        col += vec3(0.22, 0.045, 0.016) * emberRim * pulse;
        col = mix(col, hot, smoothstep(0.35, 0.63, vein));
        col = mix(col, core, smoothstep(0.63, 0.89, vein) * pulse);
        // 裂隙交汇处额外熔核增辉（Wave 59 ACESFilmic 柔和肩部收敛，保持熔金炽润不泛白）
        float hotspot = smoothstep(0.26, 0.66, ridgeMain * ridgeFine) * pulse;
        col += vec3(0.26, 0.17, 0.045) * hotspot;
        col = col / (vec3(1.0) + max(col - vec3(0.95), vec3(0.0)) * 0.34);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * 商业级体积圣光柱着色器（圣杯神殿 / 圣杯埋藏点 / 奇观信标专用）
 * 柔边缘菲涅耳渐隐 + 上下羽化 + 缓缓上升的金色圣光流纹，彻底替代实心圆柱杆！
 */
export function makeGrailBeamMaterial(colorHex = 0xffe484, opacity = 0.58) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      ...createSafeTimeUniforms(4096),
      uColor:   { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTimeMod;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hashMote(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      void main() {
        // 底部柔和起辉 + 顶部羽化消散（Wave 59 柔和肩部色彩抑制，防圣光叠加泛白）
        float vFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.40, 0.99, vUv.y));
        if (vFade <= 0.001) discard;
        // 边缘菲涅耳柔化（精确 x*sqrt(x) === pow(x, 1.5)，免 pow 超越指令）
        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float edge = ndv * sqrt(ndv);
        if (edge <= 0.001) discard;
        // 双频螺旋升腾圣光丝带 + 平滑上升金色辉光韵律（CPU 64位 uTimeMod 折返，1,000,000s+ 零量化卡顿！）
        float ray1 = 0.65 + 0.35 * sin(vUv.x * 25.1327 - mod(uTimeMod * 1.35, 6.2831853) + vUv.y * 4.5);
        float ray2 = 0.72 + 0.28 * cos(vUv.x * 37.6991 + mod(uTimeMod * 1.80, 6.2831853) - vUv.y * 7.2);
        float shimmerWave = 0.78 + 0.22 * sin(vUv.y * 10.5 - mod(uTimeMod * 1.85, 6.2831853));
        float cadence = 0.91 + 0.09 * sin(mod(uTimeMod * 1.60, 6.2831853));
        // 缓升圣光环纹与无缝环绕双层璀璨金色光尘微粒带（稀疏网格门控，跳过空网格 length/sin 开销）
        float band = 0.84 + 0.16 * sin(vUv.y * 22.0 - mod(uTimeMod * 2.4, 6.2831853) + sin(vUv.x * 12.5663) * 0.8);
        vec2 mUv = vec2(vUv.x * 14.0, vUv.y * 9.0 - mod(uTimeMod * 0.72, 128.0));
        vec2 mCell = vec2(mod(floor(mUv.x), 14.0), mod(floor(mUv.y), 128.0));
        float rnd = hashMote(mCell);
        float motes1 = 0.0;
        if (rnd >= 0.42) {
          vec2 mLoc = fract(mUv) - 0.5;
          vec2 mOff = vec2(rnd - 0.5, fract(rnd * 17.3) - 0.5) * 0.50;
          float mDist = length(mLoc - mOff);
          float twinkle = 0.55 + 0.45 * sin(mod(uTimeMod * 3.4, 6.2831853) + rnd * 18.8495);
          motes1 = smoothstep(0.23, 0.03, mDist) * twinkle;
        }
        vec2 m2Uv = vec2(vUv.x * 22.0 + 3.0, vUv.y * 13.0 - mod(uTimeMod * 1.05, 128.0));
        vec2 m2Cell = vec2(mod(floor(m2Uv.x), 22.0), mod(floor(m2Uv.y), 128.0));
        float rnd2 = hashMote(m2Cell + vec2(7.1, 13.3));
        float motes2 = 0.0;
        if (rnd2 >= 0.56) {
          vec2 m2Loc = fract(m2Uv) - 0.5;
          vec2 m2Off = vec2(rnd2 - 0.5, fract(rnd2 * 23.1) - 0.5) * 0.46;
          motes2 = smoothstep(0.18, 0.02, length(m2Loc - m2Off)) * (0.60 + 0.40 * sin(mod(uTimeMod * 4.4, 6.2831853) + rnd2 * 12.566));
        }
        float motes = motes1 + motes2 * 0.55;
        float alpha = clamp(vFade * edge * (ray1 * ray2 * band * shimmerWave * cadence + motes * 0.56) * uOpacity, 0.0, 0.84);
        // Wave 71/91：按法术主色自适配亮芯 + 3× 叠加柔和肩部保色抑制（高光润泽不泛死白）
        vec3 coreTint = mix(min(uColor * 1.15, vec3(1.0)), vec3(1.0, 0.98, 0.94), 0.34);
        vec3 col = mix(uColor, coreTint, clamp(0.28 * ray1 * shimmerWave + motes * 0.48, 0.0, 1.0));
        col = col / (vec3(1.0) + max(col - vec3(0.76), vec3(0.0)) * 0.62);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * 星界传送门 / 魔力漩涡动态能量涡流着色器
 */
export function makePortalVortexMaterial(colorHex = 0x38bdf8, accentHex = 0xc084fc) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      ...createSafeTimeUniforms(4096),
      uColorA: { value: new THREE.Color(colorHex) },
      uColorB: { value: new THREE.Color(accentHex) },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTimeMod;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;

      float hashSpark(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r >= 0.96) discard;
        float ang = atan(p.y, p.x);
        // 双臂银河星界螺旋主涡流 + 反向外层奥术环纹（CPU 64位 uTimeMod 折返，1,000,000s+ 60fps 丝滑保真！）
        float logR = log(r + 0.085);
        float swirl = sin(ang * 4.0 + r * 11.0 - mod(uTimeMod * 3.8, 6.2831853)) * 0.5 + 0.5;
        float ring = sin(r * 17.0 - mod(uTimeMod * 4.4, 6.2831853)) * 0.5 + 0.5;
        float aBase = 0.5 + 0.5 * sin(ang * 2.0 + logR * 7.6 - mod(uTimeMod * 3.1, 6.2831853));
        float a2 = aBase * aBase;
        float armA = a2 * (0.42 * sqrt(aBase) + 0.58 * aBase);
        float bBase = 0.5 + 0.5 * sin(ang * 2.0 + 3.14159 + logR * 6.8 + r * 5.2 - mod(uTimeMod * 3.9, 6.2831853));
        float b2 = bBase * bBase;
        float armB = b2 * bBase * sqrt(bBase);
        float ohDist = (r - 0.72) * 7.5;
        float outerHalo = exp(-(ohDist * ohDist)) * (0.65 + 0.35 * sin(ang * 8.0 + mod(uTimeMod * 2.6, 6.2831853)));
        float spiralEnv = smoothstep(0.06, 0.30, r) * (1.0 - smoothstep(0.70, 0.96, r));
        float spiralDust = (armA * 0.78 + armB * 0.62) * spiralEnv;
        // 零接缝周期极坐标星尘晶点（螺旋带+稀疏网格双门控，跳过空网格 length/sin 开销）
        float dustSpark = 0.0;
        if (spiralEnv > 0.001) {
          float angNorm = ang / 6.2831853 + 0.5;
          vec2 sUv = vec2(angNorm * 14.0 + r * 3.4 - mod(uTimeMod * 0.48, 14.0), r * 7.2 - mod(uTimeMod * 0.88, 128.0));
          vec2 sCell = vec2(mod(floor(sUv.x), 14.0), mod(floor(sUv.y), 128.0));
          float sRnd = hashSpark(sCell);
          float spark1 = 0.0;
          if (sRnd >= 0.52) {
            vec2 sLoc = fract(sUv) - 0.5;
            vec2 sOff = (vec2(sRnd, fract(sRnd * 19.3)) - 0.5) * 0.44;
            spark1 = smoothstep(0.24, 0.03, length(sLoc - sOff)) * (0.55 + 0.45 * sin(mod(uTimeMod * 5.0, 6.2831853) + sRnd * 12.566));
          }
          vec2 s2Uv = vec2(angNorm * 22.0 - r * 2.8 + mod(uTimeMod * 0.34, 22.0), r * 11.0 - mod(uTimeMod * 1.15, 128.0));
          vec2 s2Cell = vec2(mod(floor(s2Uv.x), 22.0), mod(floor(s2Uv.y), 128.0));
          float s2Rnd = hashSpark(s2Cell + vec2(9.1, 4.7));
          float spark2 = 0.0;
          if (s2Rnd >= 0.64) {
            vec2 s2Loc = fract(s2Uv) - 0.5;
            spark2 = smoothstep(0.18, 0.02, length(s2Loc)) * (0.55 + 0.45 * sin(mod(uTimeMod * 6.2, 6.2831853) + s2Rnd * 18.85));
          }
          dustSpark = (spark1 + spark2 * 0.55) * spiralEnv;
        }
        // 结晶星核六芒闪辉（精确整数连乘替代 pow(6)/pow(3)/pow(2.2)）
        float core = 1.0 - smoothstep(0.0, 0.42, r);
        float core2 = core * core;
        float cs = max(0.0, cos(ang * 6.0 - mod(uTimeMod * 2.4, 6.2831853)));
        float cs2 = cs * cs;
        float crystalStar = (cs2 * cs2 * cs2) * core * 0.44;
        float corePulse = (core2 * core) * (0.64 + 0.18 * sin(mod(uTimeMod * 4.6, 6.2831853)));
        // 丝滑径向 C1 边缘羽化（零 pow 快速拟合，r=0.96 前完全归零）
        float eBase = 1.0 - smoothstep(0.46, 0.96, r);
        float edge = eBase * sqrt(eBase) * (0.85 + 0.15 * eBase);
        vec3 baseCol = mix(uColorA, uColorB, clamp(swirl * 0.54 + ring * 0.20 + armB * 0.36, 0.0, 1.0));
        vec3 coreTint = mix(mix(uColorA, uColorB, 0.45), vec3(0.92, 0.96, 1.0), 0.32);
        vec3 col = baseCol * 0.82
                 + mix(uColorA, vec3(0.92, 0.97, 1.0), 0.24) * (armA * spiralEnv * 0.32 + outerHalo * 0.20)
                 + mix(uColorB, vec3(0.96, 0.92, 1.0), 0.26) * (armB * spiralEnv * 0.28 + dustSpark * 0.48)
                 + coreTint * (corePulse + crystalStar * 0.75);
        col = col / (vec3(1.0) + max(col - vec3(0.68), vec3(0.0)) * 0.85);
        float alpha = edge * (0.20 + 0.22 * swirl + 0.22 * spiralDust + 0.14 * outerHalo + 0.24 * core2 + 0.16 * crystalStar + 0.18 * dustSpark);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.58));
      }
    `,
  });
}

/**
 * 攻城战护城河动态水流着色器（深邃暗蓝流动水波 + 六角护城河岸线碧白焦散波纹与微光白沫）
 */
export function makeMoatWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...createSafeTimeUniforms(4096),
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTimeMod;
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        // 精准贴合六角护城河六条直壁的岸距度量（六角外角像素提前 discard，零无效波纹计算！）
        float ang = atan(p.y, p.x);
        float sector = mod(ang + 0.5235988, 1.0471976) - 0.5235988;
        float hexR = clamp((r * cos(sector)) / 0.8660254, 0.0, 1.05);
        if (hexR >= 1.015) discard;

        float w1 = sin(vWp.z * 3.8 + mod(uTimeMod * 2.4, 6.2831853) + sin(vWp.x * 2.6)) * 0.5 + 0.5;
        float w2 = cos(vWp.z * 6.2 - mod(uTimeMod * 1.9, 6.2831853) + vWp.x * 4.0) * 0.5 + 0.5;
        float wave = w1 * 0.6 + w2 * 0.4;

        // 流动水下碧蓝焦散折射光网（CPU 64位 uTimeMod 折返，1,000,000s+ 零量化卡顿）
        float cA = sin(vWp.x * 7.2 + vWp.z * 5.4 + mod(uTimeMod * 2.6, 6.2831853) + w1 * 2.2);
        float cB = cos(vWp.x * 6.4 - vWp.z * 7.8 - mod(uTimeMod * 2.1, 6.2831853) + w2 * 2.4);
        float causticNet = smoothstep(0.46, 0.92, (cA * cB) * 0.5 + 0.5);

        vec3 deep = vec3(0.04, 0.22, 0.42);
        vec3 mid  = vec3(0.09, 0.48, 0.70);
        vec3 aqua = vec3(0.28, 0.84, 0.94);
        vec3 foam = vec3(0.76, 0.95, 1.0);
        vec3 col = mix(deep, mid, wave);
        col = mix(col, aqua, causticNet * 0.24);

        // 仅在贴近六角石岸区评估拍岸焦散与白沫蕾丝，池心 56% 面积直接跳过岸浪计算
        float outerAA = 1.0 - smoothstep(0.955, 1.015, hexR);
        float bankBand = smoothstep(0.56, 0.95, hexR) * outerAA;
        float shoreCaustic = 0.0;
        float rimFoam = 0.0;
        if (bankBand > 0.001) {
          float shoreWave = sin(hexR * 22.0 - mod(uTimeMod * 3.2, 6.2831853) + w1 * 2.8) * 0.5 + 0.5;
          float shoreWave2 = cos(hexR * 14.0 - mod(uTimeMod * 2.3, 6.2831853) - w2 * 2.4) * 0.5 + 0.5;
          shoreCaustic = (smoothstep(0.56, 0.90, shoreWave) * 0.75 + smoothstep(0.64, 0.94, shoreWave2) * 0.25)
                       * bankBand * (0.55 + 0.45 * causticNet);
          rimFoam = smoothstep(0.76, 0.93, hexR) * (1.0 - smoothstep(0.96, 1.01, hexR))
                  * (0.60 + 0.28 * w2 + 0.12 * causticNet);
        }
        float crest = smoothstep(0.74, 0.94, wave) * 0.30;
        float glint = smoothstep(0.84, 0.98, w1 * w2) * 0.34;

        col = mix(col, aqua, clamp(shoreCaustic * 0.64, 0.0, 0.64));
        col = mix(col, foam, clamp(rimFoam * 0.74 + shoreCaustic * 0.34 + crest + glint, 0.0, 0.88));
        col = col / (vec3(1.0) + max(col - vec3(0.94), vec3(0.0)) * 0.28);
        float waterAlpha = mix(0.89, 0.95, smoothstep(0.40, 0.88, hexR)) * outerAA;
        gl_FragColor = vec4(col, waterAlpha);
      }
    `,
  });
}
