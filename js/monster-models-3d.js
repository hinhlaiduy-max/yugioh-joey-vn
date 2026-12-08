// Hệ thống Thẻ Bài 3D Pop-Out Foil & Linh Ảnh Tách Nền 2.5D/3D Chuẩn Yu-Gi-Oh! Duel Links / Master Duel
// Dùng chính bức vẽ Anime gốc 100% của toàn bộ 1.113 lá bài với Custom GLSL Depth-Relief & Smart Cutout Shader
window.MonsterModels3D = (() => {
  const ATTR_PALETTE = {
    DARK:   { glow: 0xc084fc, rim: [0.75, 0.42, 0.99], foil: 0x9333ea },
    LIGHT:  { glow: 0xfef08a, rim: [1.0, 0.94, 0.52],  foil: 0xfacc15 },
    FIRE:   { glow: 0xff5757, rim: [1.0, 0.36, 0.24],  foil: 0xef4444 },
    WATER:  { glow: 0x38bdf8, rim: [0.22, 0.78, 1.0],  foil: 0x0284c7 },
    WIND:   { glow: 0x4ade80, rim: [0.29, 0.92, 0.55], foil: 0x10b981 },
    EARTH:  { glow: 0xf59e0b, rim: [0.98, 0.65, 0.12], foil: 0xd97706 },
    DIVINE: { glow: 0xffd700, rim: [1.0, 0.86, 0.15],  foil: 0xfbbf24 }
  };

  const ICONIC_IDS = new Set([
    'red_eyes', 'blue_eyes', 'dark_magician', 'dark_magician_girl', 'summoned_skull',
    'jinzo', 'gilford_lightning', 'thousand_dragon', 'flame_swordsman', 'black_skull_dragon',
    'buster_blader', 'time_wizard', 'obelisk_the_tormentor', 'slifer_the_sky_dragon', 'the_winged_dragon_of_ra'
  ]);

  // ==================== CUSTOM GLSL SHADER: TÁCH NỀN THÔNG MINH & NỔI KHỐI PHÙ ĐIÊU 3D ====================
  // Đọc trực tiếp ảnh gốc của Konami -> Khử viền nền 4 góc -> Đẩy chiều sâu Z-Relief cho nhân vật trung tâm -> Tạo viền hào quang năng lượng ôm theo hình dáng nhân vật!
  const SPIRIT_VERTEX_SHADER = `
    uniform sampler2D uMap;
    uniform float uTime;
    uniform float uRelief;
    uniform float uAttack;
    varying vec2 vUv;
    varying float vDepth;

    void main() {
      vUv = uv;
      vec4 tex = texture2D(uMap, uv);
      float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
      float maxC = max(max(tex.r, tex.g), tex.b);
      float minC = min(min(tex.r, tex.g), tex.b);
      float sat = maxC - minC;

      // Trọng số ưu tiên chủ thể ở trung tâm bức tranh, giảm dần ra mép
      float distCenter = length((uv - 0.5) * vec2(1.05, 0.95));
      float centerMask = smoothstep(0.68, 0.12, distCenter);

      // Độ nổi khối 3D thật theo chi tiết sáng & độ bão hòa màu của quái vật
      float relief = (lum * 0.65 + sat * 0.55) * centerMask;
      vDepth = relief;

      vec3 pos = position;
      // Nhịp thở sống động & độ phồng 3D của cơ thể nhân vật
      float breathe = sin(uTime * 2.8 + uv.y * 4.0) * 0.018 * centerMask;
      float lungeZ = sin(uAttack * 3.14159) * 0.22 * centerMask;
      pos.z += relief * uRelief + breathe + lungeZ;
      pos.x += sin(uTime * 2.0 + uv.y * 5.0) * 0.008 * uv.y;

      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `;

  const SPIRIT_FRAGMENT_SHADER = `
    uniform sampler2D uMap;
    uniform float uTime;
    uniform vec3 uRimColor;
    uniform float uOpacity;
    uniform float uFoilStrength;
    varying vec2 vUv;
    varying float vDepth;

    void main() {
      vec4 col = texture2D(uMap, vUv);

      // Lấy mẫu màu phông nền ở 4 góc ảnh để tự động tách chủ thể ở rìa ngoài!
      vec3 bgTL = texture2D(uMap, vec2(0.04, 0.96)).rgb;
      vec3 bgTR = texture2D(uMap, vec2(0.96, 0.96)).rgb;
      vec3 bgBL = texture2D(uMap, vec2(0.04, 0.04)).rgb;
      vec3 bgBR = texture2D(uMap, vec2(0.96, 0.04)).rgb;
      vec3 bgTop = mix(bgTL, bgTR, vUv.x);
      vec3 bgBot = mix(bgBL, bgBR, vUv.x);
      vec3 bgEst = mix(bgBot, bgTop, vUv.y);

      float bgDiff = distance(col.rgb, bgEst);

      // Mặt nạ elip mềm giữ nguyên 100% chi tiết khuôn mặt & cơ thể nhân vật ở trung tâm,
      // đồng thời cắt bỏ nền phông ở vùng rìa để xóa hoàn toàn khung chữ nhật cứng!
      vec2 d = (vUv - vec2(0.5, 0.48)) * vec2(1.95, 1.88);
      float r = length(d);
      float coreKeep = smoothstep(0.96, 0.48, r);
      float fgCutout = smoothstep(0.09, 0.34, bgDiff) * smoothstep(1.06, 0.72, r);
      float alpha = clamp(max(coreKeep, fgCutout * 1.15), 0.0, 1.0);

      // Bo mềm sát mép cực ngoài để không bao giờ lộ đường cắt thẳng
      float edgeFade = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x)
                     * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
      alpha *= edgeFade;

      if (alpha < 0.03) discard;

      // Viền Hào Quang Năng Lượng (Silhouette Rim Aura) bám sát đường viền tách nền của quái vật!
      float rimBand = smoothstep(0.04, 0.38, alpha) * (1.0 - smoothstep(0.45, 0.88, alpha));
      float pulse = 0.8 + 0.25 * sin(uTime * 4.2 + vUv.y * 8.0);

      // Hiệu ứng Ánh Kim Holographic Foil chạy chéo trên bề mặt nổi 3D
      float sheenWave = sin((vUv.x * 1.4 + vUv.y * 1.1) * 7.0 - uTime * 2.4);
      float sheen = pow(max(0.0, sheenWave), 6.0) * uFoilStrength * (0.4 + vDepth);

      // Tăng nhẹ độ trong & tương phản cho artwork gốc sắc nét rực rỡ
      vec3 artRgb = pow(col.rgb, vec3(0.95)) * (1.04 + vDepth * 0.16);
      vec3 finalRgb = artRgb + uRimColor * rimBand * 1.35 * pulse + (uRimColor * 0.5 + vec3(0.5)) * sheen;

      gl_FragColor = vec4(finalRgb, alpha * uOpacity);
    }
  `;

  function getPalette(card) {
    return ATTR_PALETTE[card?.attribute] || ATTR_PALETTE.DARK;
  }

  // Tạo Linh Ảnh Quái Vật 2.5D/3D Tách Nền đứng trên lá bài chuẩn Duel Links!
  function createSpiritHologramMesh(card, tex, opts = {}) {
    const pal = getPalette(card);
    const isBoss = card.isGod || (card.level || 4) >= 7;
    const w = opts.width || (isBoss ? 1.06 : 0.9);
    const h = opts.height || (isBoss ? 1.18 : 1.0);

    const geo = new THREE.PlaneGeometry(w, h, 44, 44);
    const uniforms = {
      uMap: { value: tex },
      uTime: { value: 0 },
      uRelief: { value: opts.relief !== undefined ? opts.relief : (isBoss ? 0.22 : 0.17) },
      uAttack: { value: 0 },
      uRimColor: { value: new THREE.Vector3(...pal.rim) },
      uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 0.97 },
      uFoilStrength: { value: isBoss ? 0.36 : 0.22 }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SPIRIT_VERTEX_SHADER,
      fragmentShader: SPIRIT_FRAGMENT_SHADER,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const mesh = new THREE.Mesh(geo, mat);
    return { mesh, uniforms };
  }

  // Giữ tương thích API cho fx3d.js: tạo cụm Linh Ảnh Quái Vật 3D Tách Nền trên bàn đấu
  function buildFieldSpiritUnit(card, tex) {
    const group = new THREE.Group();
    const pal = getPalette(card);
    const isBoss = card.isGod || (card.level || 4) >= 7;

    // 1. Lớp Hào Quang Bóng Năng Lượng phía sau (tạo độ dày thể tích 3D thật khi xoay góc camera!)
    const backAura = createSpiritHologramMesh(card, tex, {
      width: isBoss ? 1.16 : 0.98,
      height: isBoss ? 1.28 : 1.08,
      relief: 0.08,
      opacity: 0.38
    });
    backAura.mesh.position.set(0, 0.56, -0.09);
    group.add(backAura.mesh);

    // 2. Lớp Nhân Vật Chính Nổi Khối Phù Điêu 3D sắc nét 100% ở phía trước!
    const mainSpirit = createSpiritHologramMesh(card, tex, {
      width: isBoss ? 1.04 : 0.88,
      height: isBoss ? 1.16 : 0.98,
      relief: isBoss ? 0.24 : 0.18,
      opacity: 0.98
    });
    mainSpirit.mesh.position.set(0, 0.55, 0.04);
    group.add(mainSpirit.mesh);

    return {
      group,
      pal,
      mainUniforms: mainSpirit.uniforms,
      backUniforms: backAura.uniforms
    };
  }

  function animateFieldSpirit(spiritObj, elapsed, phaseOffset = 0, attackProgress = 0) {
    if (!spiritObj) return;
    const t = elapsed + phaseOffset;
    if (spiritObj.mainUniforms) {
      spiritObj.mainUniforms.uTime.value = t;
      spiritObj.mainUniforms.uAttack.value = attackProgress;
    }
    if (spiritObj.backUniforms) {
      spiritObj.backUniforms.uTime.value = t - 0.3;
      spiritObj.backUniforms.uAttack.value = attackProgress * 0.6;
    }
    // Nhịp lơ lửng mềm mại kiểu Hologram Duel Links
    spiritObj.group.position.y = Math.sin(t * 2.5) * 0.04;
  }

  // ==================== SÂN KHẤU CUTSCENE & THẺ BÀI 3D POP-OUT FOIL (XOAY 360°) ====================
  // Nhân vật Anime gốc nhảy vọt ra phía trước mặt lá bài Kim Loại Foil 3D (giống Duel Links Cut-in & Master Duel Royal Finish!)
  let stageOverlay = null;
  let stageRenderer = null;
  let stageScene = null;
  let stageCamera = null;
  let stageRaf = null;
  let stageGroup = null;
  let stageRing = null;
  let stageSpiritUniforms = null;
  let stageParticles = null;
  let stageMode = 'cutscene';
  let stageStartTime = 0;
  let stageAttackTimer = 0;
  let userYaw = 0;
  let userPitch = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let autoCloseTimer = null;

  function ensureStageDOM() {
    if (stageOverlay) return;
    stageOverlay = document.createElement('div');
    stageOverlay.id = 'duel-links-3d-stage';
    stageOverlay.className = 'dl-stage-overlay hidden';
    stageOverlay.innerHTML = `
      <div class="dl-cutin-slash" id="dl-cutin-slash">
        <span id="dl-cutin-who">TRIỆU HỒI CHỦ LỰC!</span>
      </div>
      <canvas id="dl-stage-canvas"></canvas>
      <div class="dl-stage-hud">
        <div class="dl-card-thumb"><img id="dl-thumb-img" src="" alt="" /></div>
        <div class="dl-banner-info">
          <div id="dl-monster-stars" class="dl-stars">★★★★★★★</div>
          <div id="dl-monster-name" class="dl-name">RỒNG ĐEN MẮT ĐỎ</div>
          <div id="dl-monster-stats" class="dl-stats">ATK 2400 / DEF 2000</div>
        </div>
      </div>
      <div id="dl-viewer-controls" class="dl-viewer-controls hidden">
        <span class="dl-drag-hint">👆 Kéo để nghiêng &amp; xoay thẻ 3D Pop-Out Foil</span>
        <div class="dl-viewer-btns">
          <button id="dl-btn-attack" class="btn-primary">⚔️ Bùng Nổ Đòn 3D</button>
          <button id="dl-btn-close" class="btn-secondary">Đóng</button>
        </div>
      </div>
    `;
    document.getElementById('app').appendChild(stageOverlay);

    const canvas = stageOverlay.querySelector('#dl-stage-canvas');
    stageScene = new THREE.Scene();
    stageCamera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);

    stageRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    stageRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    stageScene.add(new THREE.AmbientLight(0xffffff, 0.95));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.25);
    keyLight.position.set(3, 5, 6);
    stageScene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-4, -2, 4);
    stageScene.add(rimLight);

    canvas.addEventListener('pointerdown', (e) => {
      if (stageMode === 'cutscene') {
        closeStage();
        return;
      }
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      userYaw += dx * 0.012;
      userPitch = Math.max(-0.55, Math.min(0.55, userPitch + dy * 0.008));
    });
    window.addEventListener('pointerup', () => {
      isDragging = false;
    });

    stageOverlay.addEventListener('click', (e) => {
      if (stageMode === 'cutscene' && e.target === stageOverlay) closeStage();
    });
    stageOverlay.querySelector('#dl-btn-attack').addEventListener('click', () => {
      stageAttackTimer = 1.0;
      window.SoundFX?.attack();
    });
    stageOverlay.querySelector('#dl-btn-close').addEventListener('click', closeStage);
  }

  // Vẽ mặt lưng thẻ bài Yu-Gi-Oh! xoáy nâu vàng bằng Canvas 2D cho mặt sau của thẻ 3D
  let backTexCache = null;
  function getCardBackTexture() {
    if (backTexCache) return backTexCache;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 372;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 372);
    grad.addColorStop(0, '#6e3613');
    grad.addColorStop(1, '#291003');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 372);
    ctx.strokeStyle = '#d49b27';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 352);

    const vortex = ctx.createRadialGradient(128, 186, 8, 128, 186, 92);
    vortex.addColorStop(0, '#090402');
    vortex.addColorStop(0.55, '#3b1806');
    vortex.addColorStop(1, '#9a5820');
    ctx.fillStyle = vortex;
    ctx.beginPath();
    ctx.ellipse(128, 186, 74, 108, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.stroke();

    backTexCache = new THREE.CanvasTexture(c);
    return backTexCache;
  }

  function openStage(card, mode, summonerLabel = '') {
    if (!window.THREE || !card) return;
    ensureStageDOM();
    if (autoCloseTimer) clearTimeout(autoCloseTimer);

    stageMode = mode;
    stageStartTime = performance.now();
    stageAttackTimer = mode === 'cutscene' ? 0.9 : 0;
    userYaw = 0;
    userPitch = -0.06;

    if (stageGroup) stageScene.remove(stageGroup);
    if (stageRing) stageScene.remove(stageRing);
    if (stageParticles) stageScene.remove(stageParticles);

    const pal = getPalette(card);
    const tex = new THREE.TextureLoader().load(`./assets/cards/${card.id}.jpg`);

    // Cụm Thẻ Bài Royal Foil 3D + Nhân vật Anime Pop-Out 3D nổi vọt ra trước mặt thẻ!
    stageGroup = new THREE.Group();

    // 1. Tấm Khung Thẻ Kim Loại Chạm Vàng 3D (có mặt trước, cạnh vàng ròng, mặt lưng xoáy Yu-Gi-Oh!)
    const frameColors = {
      normal: 0xd4af37,
      effect: 0xc26124,
      fusion: 0x7e3af2,
      spell: 0x0d9488,
      trap: 0xbe185d
    };
    const cardFrameHex = card.isGod ? 0xffd700 : (frameColors[card.cardType] || 0xd4af37);
    const goldEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.92,
      roughness: 0.16
    });
    const frontFrameMat = new THREE.MeshStandardMaterial({
      color: cardFrameHex,
      metalness: 0.65,
      roughness: 0.25
    });
    const backCardMat = new THREE.MeshStandardMaterial({
      map: getCardBackTexture(),
      roughness: 0.35,
      metalness: 0.2
    });

    const cardSlab = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 1.96, 0.06),
      [goldEdgeMat, goldEdgeMat, goldEdgeMat, goldEdgeMat, frontFrameMat, backCardMat]
    );
    stageGroup.add(cardSlab);

    // Khung tranh gốc chìm trên bề mặt thẻ (tạo độ sâu hộp tranh Diorama Shadowbox 3D!)
    const insetArtMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.3,
      metalness: 0.15
    });
    const insetArt = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.18), insetArtMat);
    insetArt.position.set(0, 0.18, 0.033);
    stageGroup.add(insetArt);

    // Viền kim loại khung tranh nổi 3D
    const bezelMat = new THREE.MeshStandardMaterial({
      color: pal.glow,
      metalness: 0.9,
      roughness: 0.15,
      emissive: pal.foil,
      emissiveIntensity: 0.35
    });
    const bezel = new THREE.Mesh(new THREE.RingGeometry(0.79, 0.84, 4), bezelMat);
    bezel.rotation.z = Math.PI / 4;
    bezel.position.set(0, 0.18, 0.036);
    stageGroup.add(bezel);

    // 2. NHÂN VẬT QUÁI VẬT ANIME GỐC NỔI VỌT RA NGOÀI KHUNG THẺ (3D POP-OUT DEPTH RELIEF)!
    const popOut = createSpiritHologramMesh(card, tex, {
      width: 1.44,
      height: 1.52,
      relief: 0.32,
      opacity: 1.0
    });
    popOut.mesh.position.set(0, 0.2, 0.26); // Nổi bật hẳn ra phía trước mặt thẻ 3D!
    stageGroup.add(popOut.mesh);
    stageSpiritUniforms = popOut.uniforms;
    stageSpiritUniforms.uFoilStrength.value = 0.55; // Royal Prismatic Foil!

    stageScene.add(stageGroup);

    // 3. Vòng Ấn Triệu Hồi Kép xoay 3D phía sau lưng thẻ
    const ringGeo = new THREE.RingGeometry(1.18, 1.38, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: pal.glow,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending
    });
    stageRing = new THREE.Mesh(ringGeo, ringMat);
    stageRing.position.set(0, 0.1, -0.35);
    stageScene.add(stageRing);

    // 4. Hạt Hào Quang Tinh Tú bay quanh thẻ Chủ lực
    const pCount = 42;
    const pArr = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 3.2;
      pArr[i * 3 + 1] = (Math.random() - 0.5) * 3.2;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    stageParticles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: pal.glow,
        size: 0.075,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending
      })
    );
    stageScene.add(stageParticles);

    // Cập nhật HUD Vàng Kim Duel Links
    stageOverlay.querySelector('#dl-thumb-img').src = `./assets/cards/${card.id}.jpg`;
    const isMon = card.cardType === 'normal' || card.cardType === 'effect' || card.cardType === 'fusion';
    stageOverlay.querySelector('#dl-monster-stars').textContent = isMon
      ? '★'.repeat(Math.min(12, Math.max(1, card.level || 4)))
      : `[${card.subType}]`;
    stageOverlay.querySelector('#dl-monster-name').textContent = card.nameVi.toUpperCase();
    const atkTxt = card.displayAtk !== undefined ? card.displayAtk : card.atk;
    const defTxt = card.displayDef !== undefined ? card.displayDef : card.def;
    stageOverlay.querySelector('#dl-monster-stats').textContent = isMon
      ? `[${card.subType}] • ATK ${atkTxt} / DEF ${defTxt}`
      : card.descVi;

    const slashEl = stageOverlay.querySelector('#dl-cutin-slash');
    const controlsEl = stageOverlay.querySelector('#dl-viewer-controls');
    if (mode === 'cutscene') {
      slashEl.classList.remove('hidden');
      stageOverlay.querySelector('#dl-cutin-who').textContent = `${summonerLabel} TRIỆU HỒI CHỦ LỰC!`;
      controlsEl.classList.add('hidden');
      autoCloseTimer = setTimeout(closeStage, 1950);
    } else {
      slashEl.classList.add('hidden');
      controlsEl.classList.remove('hidden');
    }

    stageOverlay.classList.remove('hidden');
    const w = stageOverlay.clientWidth || 480;
    const h = stageOverlay.clientHeight || 640;
    stageCamera.aspect = w / h;
    stageCamera.updateProjectionMatrix();
    stageRenderer.setSize(w, h, false);

    if (!stageRaf) renderStageLoop();
  }

  function closeStage() {
    if (autoCloseTimer) {
      clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
    if (stageOverlay) stageOverlay.classList.add('hidden');
    if (stageRaf) {
      cancelAnimationFrame(stageRaf);
      stageRaf = null;
    }
  }

  function renderStageLoop() {
    if (!stageOverlay || stageOverlay.classList.contains('hidden')) {
      stageRaf = null;
      return;
    }
    stageRaf = requestAnimationFrame(renderStageLoop);

    const elapsed = (performance.now() - stageStartTime) * 0.001;
    if (stageAttackTimer > 0) {
      stageAttackTimer = Math.max(0, stageAttackTimer - 0.032);
    }

    if (stageSpiritUniforms) {
      stageSpiritUniforms.uTime.value = elapsed;
      stageSpiritUniforms.uAttack.value = stageAttackTimer > 0 ? 1 - stageAttackTimer : 0;
    }

    if (stageGroup) {
      if (stageMode === 'cutscene') {
        // Thẻ 3D lật xoáy tốc độ cao từ lưng bài sang mặt trước rồi nhân vật phóng vọt ra kiểu Duel Links!
        const intro = Math.min(1, elapsed / 0.48);
        const ease = 1 - Math.pow(1 - intro, 3);
        stageGroup.scale.setScalar(0.35 + ease * 0.72);
        stageGroup.rotation.y = (1 - ease) * Math.PI * 2 + Math.sin(elapsed * 2.0) * 0.24;
        stageGroup.rotation.x = Math.cos(elapsed * 1.6) * 0.1;
        stageCamera.position.set(0, 0.06, 3.45 - ease * 0.35);
        stageCamera.lookAt(0, 0.08, 0);
      } else {
        if (!isDragging) {
          userYaw = Math.sin(elapsed * 1.1) * 0.38;
        }
        const punchZ = stageAttackTimer > 0 ? Math.sin((1 - stageAttackTimer) * Math.PI) * 0.65 : 0;
        stageGroup.rotation.y = userYaw;
        stageGroup.rotation.x = userPitch;
        stageGroup.position.z = punchZ;
        stageCamera.position.set(0, 0.05, 3.25);
        stageCamera.lookAt(0, 0.08, 0);
      }
    }

    if (stageRing) {
      stageRing.rotation.z = -elapsed * 0.8;
    }
    if (stageParticles) {
      stageParticles.rotation.z = elapsed * 0.15;
    }

    stageRenderer.render(stageScene, stageCamera);
  }

  function shouldPlayCutscene(card) {
    if (!card) return false;
    return card.isGod || card.cardType === 'fusion' || (card.level || 0) >= 6 || ICONIC_IDS.has(card.id);
  }

  return {
    getPalette,
    createSpiritHologramMesh,
    buildFieldSpiritUnit,
    animateFieldSpirit,
    shouldPlayCutscene,
    playSummonCutscene: (card, whoName = 'BẠN') => openStage(card, 'cutscene', whoName),
    openViewer3D: (card) => openStage(card, 'viewer')
  };
})();
