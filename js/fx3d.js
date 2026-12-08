// Hệ thống Sân khấu Quái vật 3D Nổi Khối & Kỹ xảo Chiến đấu WebGL (Three.js v2.0)
// Hỗ trợ 100% Offline trên iPhone Safari & PC
window.DuelFX3D = (() => {
  const ATTR_COLORS = {
    DARK: 0xc084fc,
    LIGHT: 0xfef08a,
    FIRE: 0xff5757,
    WATER: 0x38bdf8,
    WIND: 0x4ade80,
    EARTH: 0xf59e0b,
    DIVINE: 0xffd700,
    SPELL: 0x2dd4bf,
    TRAP: 0xf472b6
  };

  const CAMERA_PRESETS = [
    { name: '3D Chuẩn', tiltDeg: 22, camY: -1.4, camZ: 12.2, scale: 0.97 },
    { name: '3D Điện Ảnh', tiltDeg: 33, camY: -3.1, camZ: 11.5, scale: 0.94 },
    { name: '3D Chiến Thuật', tiltDeg: 11, camY: -0.5, camZ: 12.6, scale: 0.99 },
    { name: '2D Tiết Kiệm Pin', tiltDeg: 12, camY: -0.8, camZ: 12.5, scale: 0.98, lowPower2D: true }
  ];

  const ARENA_THEMES = {
    kaiba: { crystal: 0x38bdf8, accent: 0xfbbf24, pillar: 0x1e293b },
    pharaoh: { crystal: 0xfbbf24, accent: 0xef4444, pillar: 0x2c1d10 },
    shadow: { crystal: 0xc084fc, accent: 0x34d399, pillar: 0x1f1138 }
  };

  let scene = null;
  let camera = null;
  let renderer = null;
  let container = null;
  let canvasEl = null;
  let arenaRoot = null;
  let monsterRoot = null;
  let fxRoot = null;
  let flashLight = null;
  let texLoader = null;
  let rafId = null;
  let screenActive = true;
  let currentTheme = localStorage.getItem('joey_vn_arena') || 'kaiba';
  let arenaCrystals = [];
  let arenaDust = null;

  const textureCache = new Map();
  const unitMap = new Map(); // uid -> MonsterUnit3D
  let runeTexture = null;
  let fxList = [];
  let lastState = null;

  // Điều khiển góc nhìn 3D & Parallax
  let camPresetIdx = parseInt(localStorage.getItem('joey_vn_cam3d') || '1', 10) % CAMERA_PRESETS.length;
  let targetParallax = { x: 0, y: 0 };
  let curParallax = { x: 0, y: 0 };
  let clockStart = performance.now();

  function isReady() {
    return !!renderer;
  }

  // Tạo texture Ấn Cổ Ngữ Ma Pháp Ai Cập bằng Canvas 2D (không cần file ảnh ngoài)
  function createRuneTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const cx = 128, cy = 128;

    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';

    // Vòng tròn kép ngoài
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, 118, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 102, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.stroke();

    // Ngôi sao lục giác ma pháp kép (Hexagram)
    for (let s = 0; s < 2; s++) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const ang = (s * Math.PI) / 3 + (i * Math.PI * 2) / 3;
        const x = cx + Math.cos(ang) * 98;
        const y = cy + Math.sin(ang) * 98;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // Các ký tự cổ ngữ xung quanh vành
    ctx.font = 'bold 14px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyphs = ['◈', '▲', '☥', '✦', '❖', '⚶', '✧', '⬢', '◈', '▲', '☥', '✦'];
    glyphs.forEach((g, idx) => {
      const a = (idx / glyphs.length) * Math.PI * 2;
      const gx = cx + Math.cos(a) * 110;
      const gy = cy + Math.sin(a) * 110;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(g, 0, 0);
      ctx.restore();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Tạo bảng tên + chỉ số ATK/DEF nổi 3D sắc nét
  function createStatSprite(text, borderHex) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');

    const hexStr = '#' + borderHex.toString(16).padStart(6, '0');
    ctx.fillStyle = 'rgba(8, 13, 22, 0.88)';
    ctx.strokeStyle = hexStr;
    ctx.lineWidth = 4;

    const r = 14;
    ctx.beginPath();
    ctx.moveTo(12 + r, 8);
    ctx.lineTo(244 - r, 8);
    ctx.quadraticCurveTo(244, 8, 244, 8 + r);
    ctx.lineTo(244, 56 - r);
    ctx.quadraticCurveTo(244, 56, 244 - r, 56);
    ctx.lineTo(12 + r, 56);
    ctx.quadraticCurveTo(12, 56, 12, 56 - r);
    ctx.lineTo(12, 8 + r);
    ctx.quadraticCurveTo(12, 8, 12 + r, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff5b8';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 6;
    ctx.fillText(text, 128, 33);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(1.22, 0.31, 1);
    sp.renderOrder = 20;
    return sp;
  }

  function loadCardTexture(cardId) {
    if (textureCache.has(cardId)) {
      const existing = textureCache.get(cardId);
      textureCache.delete(cardId);
      textureCache.set(cardId, existing);
      return existing;
    }
    // Giới hạn tối đa 36 texture trong VRAM để iPhone chơi lâu không bao giờ nóng/tràn RAM
    if (textureCache.size >= 36) {
      const oldestKey = textureCache.keys().next().value;
      const oldTex = textureCache.get(oldestKey);
      oldTex?.dispose();
      textureCache.delete(oldestKey);
    }
    if (!texLoader) texLoader = new THREE.TextureLoader();
    const tex = texLoader.load(`./assets/cards/${cardId}.jpg`);
    textureCache.set(cardId, tex);
    return tex;
  }

  // Dựng 4 Cột Trụ Pha Lê Obelisk 3D & Bụi Tinh Tú Đấu Trường
  function buildArenaArchitecture() {
    if (!scene) return;
    if (arenaRoot) {
      scene.remove(arenaRoot);
      disposeObject3D(arenaRoot);
    }
    arenaRoot = new THREE.Group();
    arenaCrystals = [];
    const th = ARENA_THEMES[currentTheme] || ARENA_THEMES.kaiba;

    const corners = [
      [-4.65, 2.85],
      [4.65, 2.85],
      [-4.85, -2.95],
      [4.85, -2.95]
    ];

    const pillarMat = new THREE.MeshStandardMaterial({
      color: th.pillar,
      metalness: 0.85,
      roughness: 0.25,
      emissive: th.crystal,
      emissiveIntensity: 0.14
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: th.crystal,
      metalness: 0.35,
      roughness: 0.12,
      emissive: th.crystal,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.92
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: th.accent,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });

    corners.forEach(([cx, cy], idx) => {
      const grp = new THREE.Group();
      grp.position.set(cx, cy, -0.15);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.95, 6), pillarMat);
      base.rotation.x = Math.PI / 2;
      base.position.z = 0.42;
      grp.add(base);

      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat);
      crystal.position.z = 1.25;
      grp.add(crystal);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.018, 8, 28), ringMat);
      halo.position.z = 1.25;
      grp.add(halo);

      arenaCrystals.push({ crystal, halo, phase: idx * 1.4 });
      arenaRoot.add(grp);
    });

    // Bụi Tinh Tú Đấu Trường (36 hạt cực nhẹ tạo chiều sâu không gian)
    const dCount = 36;
    const dPos = new Float32Array(dCount * 3);
    for (let i = 0; i < dCount; i++) {
      dPos[i * 3] = (Math.random() - 0.5) * 11;
      dPos[i * 3 + 1] = (Math.random() - 0.5) * 7.5;
      dPos[i * 3 + 2] = 0.2 + Math.random() * 2.8;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    const dMat = new THREE.PointsMaterial({
      color: th.crystal,
      size: 0.075,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending
    });
    arenaDust = new THREE.Points(dGeo, dMat);
    arenaRoot.add(arenaDust);

    scene.add(arenaRoot);
  }

  function setArenaTheme(themeKey) {
    currentTheme = ARENA_THEMES[themeKey] ? themeKey : 'kaiba';
    localStorage.setItem('joey_vn_arena', currentTheme);
    if (container) container.setAttribute('data-arena', currentTheme);
    if (scene) buildArenaArchitecture();
  }

  function init(arenaEl) {
    if (!window.THREE || !arenaEl) return;
    container = arenaEl;
    container.setAttribute('data-arena', currentTheme);
    if (renderer) {
      setActive(true);
      applyCameraPreset();
      resize();
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.id = 'fx3d-canvas';
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:25;';
    container.appendChild(canvas);
    canvasEl = canvas;

    // Xử lý an toàn WebGL context trên iOS Safari
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      stopLoop();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (screenActive) startLoop();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else if (screenActive) startLoop();
    });

    scene = new THREE.Scene();
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);

    // Hệ thống ánh sáng 3D tạo khối kim loại & tinh thể thật
    const ambLight = new THREE.AmbientLight(0xffffff, 0.82);
    scene.add(ambLight);

    const dirLight = new THREE.DirectionalLight(0xfff6e0, 0.78);
    dirLight.position.set(4, 7, 10);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.65);
    rimLight.position.set(-6, -4, 5);
    scene.add(rimLight);

    flashLight = new THREE.PointLight(0xffd700, 0, 18);
    flashLight.position.set(0, 0, 4);
    scene.add(flashLight);

    runeTexture = createRuneTexture();

    monsterRoot = new THREE.Group();
    fxRoot = new THREE.Group();
    scene.add(monsterRoot);
    scene.add(fxRoot);

    buildArenaArchitecture();
    applyCameraPreset();
    bindParallaxEvents();
    window.addEventListener('resize', () => {
      resize();
      if (lastState) syncField(lastState);
    });
    setActive(true);
  }

  function bindParallaxEvents() {
    if (!container) return;
    container.addEventListener('pointermove', (e) => {
      const r = container.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
      targetParallax.x = nx * 0.75;
      targetParallax.y = -ny * 0.45;
    });
    container.addEventListener('pointerleave', () => {
      targetParallax.x = 0;
      targetParallax.y = 0;
    });
  }

  function applyCameraPreset() {
    const preset = CAMERA_PRESETS[camPresetIdx] || CAMERA_PRESETS[0];
    const is2D = !!preset.lowPower2D;
    if (container) {
      container.classList.toggle('webgl-3d-active', !is2D);
    }
    if (canvasEl) {
      canvasEl.style.display = is2D ? 'none' : 'block';
    }
    if (is2D) {
      stopLoop();
    } else if (screenActive) {
      startLoop();
    }
    if (camera) {
      camera.position.set(curParallax.x, preset.camY + curParallax.y, preset.camZ);
      camera.lookAt(0, 0.15, 0);
    }
    const board = document.querySelector('.chalk-board');
    if (board) {
      const isMobile = window.innerWidth <= 740;
      const tilt = isMobile ? Math.max(10, preset.tiltDeg - 6) : preset.tiltDeg;
      board.style.setProperty('--board-tilt', `${tilt}deg`);
      board.style.setProperty('--board-scale', `${preset.scale}`);
    }
    return preset;
  }

  function startLoop() {
    if (!renderer) return;
    const preset = CAMERA_PRESETS[camPresetIdx] || CAMERA_PRESETS[0];
    if (preset.lowPower2D || rafId !== null) return;
    rafId = requestAnimationFrame(animate);
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setActive(active) {
    screenActive = !!active;
    if (!screenActive) stopLoop();
    else startLoop();
  }

  function cycleCameraMode() {
    camPresetIdx = (camPresetIdx + 1) % CAMERA_PRESETS.length;
    localStorage.setItem('joey_vn_cam3d', String(camPresetIdx));
    const preset = applyCameraPreset();
    setTimeout(() => {
      if (lastState) syncField(lastState);
    }, 60);
    return preset.name;
  }

  function getCameraModeName() {
    return (CAMERA_PRESETS[camPresetIdx] || CAMERA_PRESETS[0]).name;
  }

  function resize() {
    if (!renderer || !container || !camera) return;
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  // Giao điểm tia nhìn từ màn hình tới mặt phẳng bàn đấu z = 0
  function screenToWorld(clientX, clientY) {
    if (!container || !camera) return new THREE.Vector3(0, 0, 0);
    const rect = container.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    const rayVec = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
    const dir = rayVec.sub(camera.position).normalize();
    const t = -camera.position.z / (dir.z || -0.001);
    return camera.position.clone().add(dir.multiplyScalar(t));
  }

  function getSlotInfo(who, slotIdx) {
    const rowId = who === 'ai' ? 'ai-monster-row' : 'player-monster-row';
    const row = document.getElementById(rowId);
    if (!row || !row.children[slotIdx]) {
      return { pos: new THREE.Vector3(0, who === 'ai' ? 2 : -2, 0), unitScale: 1 };
    }
    const r = row.children[slotIdx].getBoundingClientRect();
    const center = screenToWorld(r.left + r.width / 2, r.top + r.height / 2);
    const rightEdge = screenToWorld(r.right, r.top + r.height / 2);
    const slotWorldW = Math.max(0.55, center.distanceTo(rightEdge) * 2);
    return { pos: center, unitScale: Math.min(1.35, Math.max(0.62, slotWorldW / 1.15)) };
  }

  // Xây dựng phụ kiện khối 3D theo chủng tộc quái thú
  function buildArchetypeRig(card, color) {
    const rig = new THREE.Group();
    const sub = card.subType || '';
    const metalMat = new THREE.MeshStandardMaterial({
      color: card.isGod ? 0xffd700 : 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.2,
      emissive: color,
      emissiveIntensity: 0.28
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });

    if (card.isGod) {
      // Tam Thần Ai Cập: Kim Tự Tháp Ngàn Năm Vàng 3D + 3 Vòng Thần Quang Đa Trục
      const pyrGeo = new THREE.ConeGeometry(0.32, 0.44, 4);
      const pyrMat = new THREE.MeshStandardMaterial({
        color: 0xffd700,
        metalness: 0.9,
        roughness: 0.15,
        emissive: 0xb45309,
        emissiveIntensity: 0.5
      });
      const pyr = new THREE.Mesh(pyrGeo, pyrMat);
      pyr.position.set(0, 0.92, 0);
      pyr.rotation.x = Math.PI;
      rig.add(pyr);
      rig.userData.pyramid = pyr;

      const rings = [];
      for (let i = 0; i < 3; i++) {
        const tGeo = new THREE.TorusGeometry(0.72 + i * 0.11, 0.018, 8, 40);
        const tMesh = new THREE.Mesh(tGeo, glowMat);
        tMesh.rotation.set(i * 0.8, i * 0.6, 0);
        rig.add(tMesh);
        rings.push(tMesh);
      }
      rig.userData.gyroRings = rings;
      return rig;
    }

    if (sub.includes('Rồng') || sub.includes('Có Cánh') || sub.includes('Khủng Long') || sub.includes('Thủy Long')) {
      // Đôi Cánh Rồng 3D nhiều lưỡi năng lượng vỗ hai bên
      const leftWing = new THREE.Group();
      const rightWing = new THREE.Group();
      for (let f = 0; f < 3; f++) {
        const bladeGeo = new THREE.ConeGeometry(0.11 - f * 0.02, 0.78 - f * 0.12, 4);
        const lb = new THREE.Mesh(bladeGeo, f === 0 ? metalMat : glowMat);
        lb.position.set(-0.34 - f * 0.14, 0.18 - f * 0.12, -0.05);
        lb.rotation.z = 0.85 + f * 0.28;
        leftWing.add(lb);

        const rb = new THREE.Mesh(bladeGeo, f === 0 ? metalMat : glowMat);
        rb.position.set(0.34 + f * 0.14, 0.18 - f * 0.12, -0.05);
        rb.rotation.z = -(0.85 + f * 0.28);
        rightWing.add(rb);
      }
      rig.add(leftWing, rightWing);
      rig.userData.wings = { leftWing, rightWing };
    } else if (sub.includes('Chiến Binh') || sub.includes('Thú Chiến')) {
      // Song Kiếm 3D đan chéo uy dũng sau lưng
      const swords = [];
      [-1, 1].forEach((dir) => {
        const sw = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.025), metalMat);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.2, 4), metalMat);
        tip.position.y = 0.62;
        tip.rotation.y = Math.PI / 4;
        const guard = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.05, 0.05),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 })
        );
        guard.position.y = -0.36;
        sw.add(blade, tip, guard);
        sw.position.set(dir * 0.26, 0.08, -0.12);
        sw.rotation.z = -dir * 0.58;
        rig.add(sw);
        swords.push(sw);
      });
      rig.userData.swords = swords;
    } else if (sub.includes('Máy Móc') || sub.includes('Sấm Sét') || sub.includes('Đá')) {
      // Vòng Gyroscope Cơ Khí 3D xoay đa trục
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.024, 8, 32), metalMat);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.018, 8, 32), glowMat);
      r2.rotation.x = Math.PI / 2;
      rig.add(r1, r2);
      rig.userData.gyroRings = [r1, r2];
    } else {
      // Phù Thủy / Ác Quỷ / Thiên Thần / Tự Nhiên: 3 Tinh thể Ma pháp bay quỹ đạo + Vòng Hào Quang
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.62, 6), glowMat);
      halo.position.z = -0.12;
      rig.add(halo);
      const orbs = [];
      const octGeo = new THREE.OctahedronGeometry(0.09, 0);
      for (let i = 0; i < 3; i++) {
        const o = new THREE.Mesh(octGeo, metalMat);
        rig.add(o);
        orbs.push(o);
      }
      rig.userData.magicOrbs = orbs;
      rig.userData.halo = halo;
    }

    return rig;
  }

  // Xây dựng một Đơn vị Quái thú 3D hoàn chỉnh trên ô bài
  function createMonsterUnit(m, card, who) {
    const color = ATTR_COLORS[card.attribute] || 0x38bdf8;
    const isBoss = (card.level || 1) >= 7 || card.isGod;
    const root = new THREE.Group();

    // 1. Ấn Cổ Ngữ Ma Pháp kép xoay dưới chân (nằm trên mặt sân z = 0.04)
    const sealSize = isBoss ? 1.48 : 1.18;
    const sealMat = new THREE.MeshBasicMaterial({
      map: runeTexture,
      color,
      transparent: true,
      opacity: isBoss ? 0.92 : 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(sealSize, sealSize), sealMat);
    seal.position.set(0, 0, 0.05);
    root.add(seal);

    // Đế Lăng Trụ Kim Loại 3D
    const pedGeo = new THREE.CylinderGeometry(0.36, 0.45, 0.12, 6);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.8,
      roughness: 0.25,
      emissive: color,
      emissiveIntensity: 0.35
    });
    const pedestal = new THREE.Mesh(pedGeo, pedMat);
    pedestal.rotation.x = Math.PI / 2;
    pedestal.position.set(0, 0, 0.08);
    root.add(pedestal);

    // 2. Nhóm Thân Quái Thú Nổi Khối 3D (dựng đứng theo trục Z của bàn đấu hướng lên mắt người chơi)
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 0.05, isBoss ? 0.78 : 0.66);
    // Dựng đứng khối tượng đối diện góc nhìn camera
    bodyGroup.rotation.x = 0.42;
    root.add(bodyGroup);

    if (m.isToken) {
      // Token Cừu Thế Mạng 3D khối bông trắng hồng
      const woolMat = new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.6 });
      const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 1), woolMat);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshStandardMaterial({ color: 0xfda4af }));
      head.position.set(0, 0.05, 0.24);
      bodyGroup.add(core, head);
    } else if (window.MonsterModels3D) {
      // ===== LINH ẢNH QUÁI VẬT GỐC TÁCH NỀN 2.5D/3D PHÙ ĐIÊU CHUẨN DUEL LINKS =====
      const artTex = loadCardTexture(card.id);
      const spiritRoot = new THREE.Group();
      // Dựng góc nghiêng đối diện thẳng với camera người chơi để bức vẽ Anime gốc 100% sắc nét, nổi khối 3D!
      spiritRoot.rotation.x = 1.05;
      spiritRoot.position.set(0, -0.08, 0.08);
      const spirit = window.MonsterModels3D.buildFieldSpiritUnit(card, artTex);
      spiritRoot.add(spirit.group);
      root.add(spiritRoot);
      root.userData.spirit = spirit;
      root.userData.spiritRoot = spiritRoot;

      // Vòng Ngọc Sao Cấp Độ 3D nổi phía trên linh ảnh
      const starsCount = Math.min(12, Math.max(1, card.level || 4));
      const starGroup = new THREE.Group();
      const starGeo = new THREE.SphereGeometry(0.035, 8, 8);
      const starMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        metalness: 0.5,
        roughness: 0.2
      });
      const arcSpan = Math.min(1.15, starsCount * 0.115);
      for (let s = 0; s < starsCount; s++) {
        const frac = starsCount === 1 ? 0 : s / (starsCount - 1) - 0.5;
        const orb = new THREE.Mesh(starGeo, starMat);
        orb.position.set(frac * arcSpan, (isBoss ? 1.24 : 1.08) - Math.abs(frac) * 0.09, 0.14);
        starGroup.add(orb);
      }
      spiritRoot.add(starGroup);

      bodyGroup.rotation.x = 0;
      bodyGroup.position.set(0, 0, 0.52);
    } else {
      // Fallback: Khối Tinh Thể Chạm Khắc 3D (khi chưa nạp được module mô hình)
      const w = isBoss ? 0.88 : 0.74;
      const h = isBoss ? 1.04 : 0.88;
      const depth = isBoss ? 0.11 : 0.08;
      const artTex = loadCardTexture(card.id);
      const sideMat = new THREE.MeshStandardMaterial({ color, metalness: 0.88, roughness: 0.18 });
      const faceMat = new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.32 });
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, depth),
        [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]
      );
      bodyGroup.add(slab);
      const rig = buildArchetypeRig(card, color);
      bodyGroup.add(rig);
      root.userData.rig = rig;
    }

    // 3. Mái Vòm Khiên Lực Lục Giác 3D (chỉ bật khi ở thế Phòng Thủ DEF)
    const domeGeo = new THREE.IcosahedronGeometry(isBoss ? 0.72 : 0.6, 1);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending
    });
    const shieldDome = new THREE.Mesh(domeGeo, domeMat);
    bodyGroup.add(shieldDome);

    // 4. Hạt Năng Lượng 3D bay xoắn ốc quanh bệ
    const pCount = isBoss ? 22 : 12;
    const pArr = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = (i / pCount) * Math.PI * 2;
      const rad = 0.35 + Math.random() * 0.25;
      pArr[i * 3] = Math.cos(a) * rad;
      pArr[i * 3 + 1] = Math.sin(a) * rad;
      pArr[i * 3 + 2] = Math.random() * 1.2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const pMat = new THREE.PointsMaterial({
      color,
      size: isBoss ? 0.12 : 0.085,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(pGeo, pMat);
    root.add(particles);

    root.userData = {
      ...root.userData,
      uid: m.uid,
      cardId: m.cardId,
      who,
      color,
      isBoss,
      seal,
      bodyGroup,
      shieldDome,
      particles,
      statSprite: null,
      statKey: '',
      phaseOffset: Math.random() * Math.PI * 2,
      lungeOffset: new THREE.Vector3(0, 0, 0),
      spawnScale: 0.05
    };

    return root;
  }

  function disposeObject3D(obj) {
    obj.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }

  // Đồng bộ toàn bộ quái thú trên bàn đấu với Sân khấu 3D
  function syncField(state) {
    if (!scene || !monsterRoot || !state) return;
    lastState = state;

    const activeUids = new Set();

    ['player', 'ai'].forEach((who) => {
      state.players[who].monsters.forEach((m, idx) => {
        if (!m || !m.faceUp) return;
        activeUids.add(m.uid);

        const card = m.isToken
          ? { id: 'sheep', nameVi: 'Cừu Thế Mạng', attribute: 'EARTH', level: 1, subType: 'Quái Thú' }
          : window.CARD_MAP[m.cardId];
        if (!card) return;

        let unit = unitMap.get(m.uid);
        if (!unit || unit.userData.cardId !== m.cardId) {
          if (unit) {
            monsterRoot.remove(unit);
            disposeObject3D(unit);
          }
          unit = createMonsterUnit(m, card, who);
          unitMap.set(m.uid, unit);
          monsterRoot.add(unit);
        }

        const { pos, unitScale } = getSlotInfo(who, idx);
        unit.userData.basePos = pos;
        unit.userData.slotIdx = idx;
        unit.userData.who = who;
        unit.userData.targetScale = unitScale;
        unit.userData.isDef = m.pos === 'DEF';

        // Bật/tắt Mái Vòm Khiên Lực 3D khi ở thế Phòng Thủ
        unit.userData.shieldDome.visible = m.pos === 'DEF';

        // Cập nhật Bảng Chỉ Số Nổi 3D (ATK / DEF)
        const E = window.DuelEngine;
        const curAtk = E ? E.getMonsterAtk(state, who, idx) : card.atk || 0;
        const curDef = E ? E.getMonsterDef(state, who, idx) : card.def || 0;
        const labelText = m.pos === 'ATK' ? `⚔ ATK ${curAtk}` : `🛡 DEF ${curDef}`;
        if (unit.userData.statKey !== labelText) {
          if (unit.userData.statSprite) {
            unit.remove(unit.userData.statSprite);
            unit.userData.statSprite.material.map?.dispose();
            unit.userData.statSprite.material.dispose();
          }
          const sp = createStatSprite(labelText, m.pos === 'ATK' ? unit.userData.color : 0x38bdf8);
          sp.position.set(0, -0.44, 0.24);
          unit.add(sp);
          unit.userData.statSprite = sp;
          unit.userData.statKey = labelText;
        }
      });
    });

    // Xóa các quái thú đã rời sân
    for (const [uid, unit] of unitMap.entries()) {
      if (!activeUids.has(uid)) {
        monsterRoot.remove(unit);
        disposeObject3D(unit);
        unitMap.delete(uid);
      }
    }
  }

  // Tạo tia sét 3D gãy khúc từ bầu trời đánh xuống ô triệu hồi
  function spawnLightningBolt(targetPos, color, count = 3) {
    for (let b = 0; b < count; b++) {
      const pts = [];
      const segs = 9;
      const topZ = 5.5;
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const jitter = i === segs ? 0 : (1 - f) * 0.45;
        pts.push(
          new THREE.Vector3(
            targetPos.x + (Math.random() - 0.5) * jitter * 2,
            targetPos.y + (1 - f) * 1.8 + (Math.random() - 0.5) * jitter,
            f === 1 ? 0.1 : topZ * (1 - f)
          )
        );
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: b === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending
      });
      const line = new THREE.Line(geo, mat);
      fxRoot.add(line);

      fxList.push({
        age: 0,
        maxAge: 18 + b * 4,
        update(t) {
          mat.opacity = (1 - t) * (Math.random() > 0.25 ? 1 : 0.2);
        },
        cleanup() {
          fxRoot.remove(line);
          geo.dispose();
          mat.dispose();
        }
      });
    }
  }

  // Kỹ xảo Triệu hồi 3D: Tia Sét + Cột Lốc Năng Lượng + Ấn Cổ Ngữ Mở Rộng
  function playSummonFX(who, slotIdx, card) {
    if (!scene) return;
    const { pos } = getSlotInfo(who, slotIdx);
    const color = ATTR_COLORS[card?.attribute] || 0xfde047;
    const isBoss = (card?.level || 0) >= 7 || card?.isGod;

    // Bùng sáng ánh sáng động trên sân
    if (flashLight) {
      flashLight.color.setHex(color);
      flashLight.position.set(pos.x, pos.y, 2.5);
      flashLight.intensity = isBoss ? 4.5 : 2.5;
    }

    // Cột sáng trụ đôi xoắn 3D
    const cylGeo = new THREE.CylinderGeometry(isBoss ? 0.62 : 0.38, isBoss ? 0.8 : 0.5, 6.5, 24, 1, true);
    const cylMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const beam = new THREE.Mesh(cylGeo, cylMat);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(pos.x, pos.y, 3.0);
    fxRoot.add(beam);

    // Ấn Cổ Ngữ Khổng Lồ bung mở trên mặt đất
    const sealGeo = new THREE.PlaneGeometry(isBoss ? 2.6 : 1.8, isBoss ? 2.6 : 1.8);
    const sealMat = new THREE.MeshBasicMaterial({
      map: runeTexture,
      color,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const bigSeal = new THREE.Mesh(sealGeo, sealMat);
    bigSeal.position.set(pos.x, pos.y, 0.08);
    fxRoot.add(bigSeal);

    spawnLightningBolt(pos, color, isBoss ? 5 : 2);
    if (isBoss) shakeBoard();

    // Cutscene triệu hồi toàn màn hình kiểu Duel Links cho quái 5★+, Dung hợp, Thần & quái biểu tượng
    if (card && window.MonsterModels3D?.shouldPlayCutscene(card)) {
      setTimeout(() => window.MonsterModels3D.playSummonCutscene(card, who === 'ai' ? 'JOEY' : 'BẠN'), 260);
    }

    fxList.push({
      age: 0,
      maxAge: isBoss ? 48 : 32,
      update(t) {
        beam.material.opacity = 0.82 * (1 - t);
        beam.scale.set(1 + t * 0.7, 1, 1 + t * 0.7);
        beam.rotation.y += 0.12;
        bigSeal.rotation.z += 0.08;
        bigSeal.scale.setScalar(0.4 + t * 1.4);
        bigSeal.material.opacity = 0.95 * (1 - t);
      },
      cleanup() {
        fxRoot.remove(beam);
        fxRoot.remove(bigSeal);
        cylGeo.dispose(); cylMat.dispose();
        sealGeo.dispose(); sealMat.dispose();
      }
    });
  }

  // Kỹ xảo Tấn công 3D: Tượng Quái thú 3D lao vút tới + Nhát Chém Bán Nguyệt 3D + Sóng Nổ!
  function playAttackFX(fromWho, fromSlot, toWho, toSlot, attr = 'FIRE') {
    if (!scene) return;
    const start = getSlotInfo(fromWho, fromSlot).pos;
    const end =
      toSlot !== null && toSlot !== undefined
        ? getSlotInfo(toWho, toSlot).pos
        : new THREE.Vector3(0, toWho === 'ai' ? 3.6 : -3.6, 0.4);

    const color = ATTR_COLORS[attr] || 0xff5757;

    // Tìm đơn vị Quái thú 3D đang tấn công để diễn hoạt lao chém (3D Lunge)
    let attackerUnit = null;
    for (const u of unitMap.values()) {
      if (u.userData.who === fromWho && u.userData.slotIdx === fromSlot) {
        attackerUnit = u;
        break;
      }
    }

    // Lưỡi Chém Bán Nguyệt 3D (Crescent Energy Slash)
    const slashGeo = new THREE.TorusGeometry(0.48, 0.06, 8, 24, Math.PI * 1.15);
    const slashMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });
    const slash = new THREE.Mesh(slashGeo, slashMat);
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    slash.rotation.z = angle - Math.PI / 2;
    slash.rotation.x = 0.35;
    slash.position.copy(start);
    fxRoot.add(slash);

    // Lõi cầu xung kích trắng sáng
    const coreGeo = new THREE.SphereGeometry(0.22, 14, 14);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.copy(start);
    fxRoot.add(core);

    const delta = end.clone().sub(start);
    let impacted = false;

    fxList.push({
      age: 0,
      maxAge: 30,
      update(t) {
        // Diễn hoạt Quái thú 3D nhún lấy đà -> lao vút tới -> lùi về
        if (attackerUnit) {
          attackerUnit.userData.attackProgress = t < 0.7 ? Math.max(0.01, t / 0.7) : 0;
          if (t < 0.2) {
            const back = -(t / 0.2) * 0.25;
            attackerUnit.userData.lungeOffset.copy(delta).multiplyScalar(back * 0.35);
          } else if (t < 0.58) {
            const p = (t - 0.2) / 0.38;
            attackerUnit.userData.lungeOffset.copy(delta).multiplyScalar(p * 0.58);
            attackerUnit.userData.lungeOffset.z = Math.sin(p * Math.PI) * 0.65;
          } else {
            const backP = 1 - (t - 0.58) / 0.42;
            attackerUnit.userData.lungeOffset.copy(delta).multiplyScalar(Math.max(0, backP) * 0.58);
          }
        }

        if (t < 0.62) {
          const p = t / 0.62;
          slash.position.lerpVectors(start, end, p);
          slash.position.z = 0.55 + Math.sin(p * Math.PI) * 0.9;
          slash.scale.setScalar(0.8 + p * 0.9);

          core.position.copy(slash.position);
        } else {
          if (!impacted) {
            impacted = true;
            spawnShockwaveAndExplosion(end, color);
            shakeBoard();
          }
          slash.material.opacity = 0;
          core.material.opacity = 0;
        }
      },
      cleanup() {
        if (attackerUnit) {
          attackerUnit.userData.lungeOffset.set(0, 0, 0);
          attackerUnit.userData.attackProgress = 0;
        }
        fxRoot.remove(slash);
        fxRoot.remove(core);
        slashGeo.dispose(); slashMat.dispose();
        coreGeo.dispose(); coreMat.dispose();
      }
    });
  }

  // Kỹ xảo Quái thú Vỡ Vụn thành 26 Mảnh Tinh Thể 3D rơi nảy vật lý trên bàn đấu!
  function playDestroyFX(who, slotIdx, card) {
    if (!scene) return;
    const { pos } = getSlotInfo(who, slotIdx);
    const color = ATTR_COLORS[card?.attribute] || 0xf97316;

    const shardGroup = new THREE.Group();
    const shardGeo = new THREE.TetrahedronGeometry(0.14, 0);
    const shards = [];

    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xffffff : color,
        metalness: 0.8,
        roughness: 0.2,
        emissive: color,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(shardGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.3,
        pos.y + (Math.random() - 0.5) * 0.3,
        0.55 + Math.random() * 0.4
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.04 + Math.random() * 0.11;
      shards.push({
        mesh,
        mat,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 0.08 + Math.random() * 0.14,
        rx: (Math.random() - 0.5) * 0.35,
        ry: (Math.random() - 0.5) * 0.35
      });
      shardGroup.add(mesh);
    }
    fxRoot.add(shardGroup);
    spawnShockwaveAndExplosion(pos, color);

    fxList.push({
      age: 0,
      maxAge: 42,
      update(t) {
        shards.forEach((s) => {
          s.mesh.position.x += s.vx;
          s.mesh.position.y += s.vy;
          s.mesh.position.z += s.vz;
          s.vz -= 0.012; // Trọng lực 3D
          if (s.mesh.position.z < 0.06) {
            s.mesh.position.z = 0.06;
            s.vz = Math.abs(s.vz) * 0.45; // Nảy trên mặt bàn xi măng!
          }
          s.mesh.rotation.x += s.rx;
          s.mesh.rotation.y += s.ry;
          s.mat.opacity = 1 - t * 0.95;
        });
      },
      cleanup() {
        fxRoot.remove(shardGroup);
        shardGeo.dispose();
        shards.forEach((s) => s.mat.dispose());
      }
    });
  }

  function spawnShockwaveAndExplosion(pos, color) {
    if (!scene) return;
    if (flashLight) {
      flashLight.color.setHex(color);
      flashLight.position.set(pos.x, pos.y, 2.2);
      flashLight.intensity = 3.5;
    }

    // Quả cầu sóng xung kích 3D nở rộng
    const sphGeo = new THREE.SphereGeometry(0.25, 18, 18);
    const sphMat = new THREE.MeshBasicMaterial({
      color,
      wireframe: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending
    });
    const sphere = new THREE.Mesh(sphGeo, sphMat);
    sphere.position.set(pos.x, pos.y, 0.45);
    fxRoot.add(sphere);

    // Vết Chém Ánh Sáng Chéo Đôi (Dual X-Slash) chuẩn Yu-Gi-Oh! Duel Links!
    const xSlashGrp = new THREE.Group();
    xSlashGrp.position.set(pos.x, pos.y, 0.65);
    const slashBeamGeo = new THREE.PlaneGeometry(1.85, 0.14);
    const slashBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const b1 = new THREE.Mesh(slashBeamGeo, slashBeamMat);
    b1.rotation.z = Math.PI / 4;
    const b2 = new THREE.Mesh(slashBeamGeo, slashBeamMat);
    b2.rotation.z = -Math.PI / 4;
    xSlashGrp.add(b1, b2);
    xSlashGrp.rotation.x = 0.6;
    fxRoot.add(xSlashGrp);

    fxList.push({
      age: 0,
      maxAge: 22,
      update(t) {
        sphere.scale.setScalar(1 + t * 4.2);
        sphere.rotation.z += 0.1;
        sphMat.opacity = 0.85 * (1 - t);
        xSlashGrp.scale.set(0.5 + t * 1.1, 1 - t * 0.7, 1);
        slashBeamMat.opacity = 0.95 * (1 - t);
      },
      cleanup() {
        fxRoot.remove(sphere);
        fxRoot.remove(xSlashGrp);
        sphGeo.dispose();
        sphMat.dispose();
        slashBeamGeo.dispose();
        slashBeamMat.dispose();
      }
    });
  }

  // Kỹ xảo Kích hoạt Bài Phép / Bài Bẫy: Thẻ Ma Pháp 3D lật sáng giữa không trung + Ấn Cổ Ngữ Kép!
  function playSpellTrapFX(type = 'SPELL', cardId = null) {
    if (!scene) return;
    const color = type === 'TRAP' ? ATTR_COLORS.TRAP : ATTR_COLORS.SPELL;

    const grp = new THREE.Group();
    grp.position.set(0, 0, 1.2);

    const cardGeo = new THREE.BoxGeometry(1.15, 1.62, 0.05);
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.9, roughness: 0.2 });
    const frontMat = cardId
      ? new THREE.MeshBasicMaterial({ map: loadCardTexture(cardId), transparent: true, opacity: 0.95 })
      : new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const cardMesh = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, frontMat]);
    cardMesh.rotation.x = 0.32;
    grp.add(cardMesh);

    const ringGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const ringMat = new THREE.MeshBasicMaterial({
      map: runeTexture,
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.z = -0.2;
    grp.add(ring);

    fxRoot.add(grp);
    if (flashLight) {
      flashLight.color.setHex(color);
      flashLight.position.set(0, 0, 3);
      flashLight.intensity = 3.2;
    }

    fxList.push({
      age: 0,
      maxAge: 36,
      update(t) {
        if (t < 0.35) {
          const p = t / 0.35;
          cardMesh.rotation.y = (1 - p) * Math.PI;
          cardMesh.scale.setScalar(0.4 + p * 0.75);
        } else {
          const fade = (t - 0.35) / 0.65;
          cardMesh.position.z = fade * 0.9;
          frontMat.opacity = 0.95 * (1 - fade);
        }
        ring.rotation.z += 0.07;
        ring.scale.setScalar(0.6 + t * 1.3);
        ringMat.opacity = 0.9 * (1 - t);
      },
      cleanup() {
        fxRoot.remove(grp);
        cardGeo.dispose(); edgeMat.dispose(); frontMat.dispose();
        ringGeo.dispose(); ringMat.dispose();
      }
    });
  }

  // Hiệu ứng nổ Con Số Sát Thương (-1800) & Chớp Đỏ chuẩn Yu-Gi-Oh! Duel Links!
  function spawnDamagePopup(targetWho, amount) {
    const arena = container || document.querySelector('.poc-arena');
    if (!arena || amount <= 0) return;

    const pop = document.createElement('div');
    pop.className = `dl-damage-popup ${targetWho === 'ai' ? 'dmg-ai' : 'dmg-player'}`;
    pop.textContent = `-${amount}`;
    arena.appendChild(pop);

    const flash = document.createElement('div');
    flash.className = 'dl-damage-flash';
    arena.appendChild(flash);

    shakeBoard();
    setTimeout(() => {
      pop.remove();
      flash.remove();
    }, 1150);
  }

  function shakeBoard() {
    const board = document.querySelector('.chalk-board');
    if (!board) return;
    board.classList.remove('board-shake');
    void board.offsetWidth;
    board.classList.add('board-shake');
  }

  function animate() {
    rafId = null;
    if (!screenActive || document.hidden) return;
    const preset = CAMERA_PRESETS[camPresetIdx] || CAMERA_PRESETS[0];
    if (preset.lowPower2D || !renderer || !scene || !camera) return;
    rafId = requestAnimationFrame(animate);

    const elapsed = (performance.now() - clockStart) * 0.001;

    // Diễn hoạt 4 Cột Trụ Pha Lê Đấu Trường 3D & Bụi Tinh Tú
    arenaCrystals.forEach((item) => {
      item.crystal.rotation.z = elapsed * 1.1 + item.phase;
      item.crystal.rotation.x = Math.sin(elapsed * 1.5 + item.phase) * 0.25;
      item.crystal.position.z = 1.25 + Math.sin(elapsed * 2.2 + item.phase) * 0.09;
      item.halo.rotation.x = Math.sin(elapsed + item.phase) * 0.55;
      item.halo.rotation.y = elapsed * 0.9;
    });
    if (arenaDust) {
      arenaDust.rotation.z = elapsed * 0.03;
    }

    // Cập nhật Camera Parallax 3D mượt mà
    curParallax.x += (targetParallax.x - curParallax.x) * 0.08;
    curParallax.y += (targetParallax.y - curParallax.y) * 0.08;
    camera.position.set(curParallax.x, preset.camY + curParallax.y, preset.camZ);
    camera.lookAt(0, 0.15, 0);

    if (flashLight && flashLight.intensity > 0.02) {
      flashLight.intensity *= 0.88;
    } else if (flashLight) {
      flashLight.intensity = 0;
    }

    // Diễn hoạt từng Khối Quái Thú 3D trên sân (bay lơ lửng, vỗ cánh, xoay kiếm, quét laser hologram!)
    for (const unit of unitMap.values()) {
      const ud = unit.userData;
      if (!ud.basePos) continue;

      // Hiệu ứng trồi lên mượt mà khi mới ra sân
      ud.spawnScale += ((ud.targetScale || 1) - ud.spawnScale) * 0.16;
      unit.scale.setScalar(ud.spawnScale);

      unit.position.copy(ud.basePos).add(ud.lungeOffset);

      // Ấn cổ ngữ xoay dưới chân
      ud.seal.rotation.z += ud.isBoss ? 0.028 : 0.018;

      // Thân tượng 3D lơ lửng & xoay nhẹ tạo chiều sâu khối thật
      const bob = Math.sin(elapsed * 2.4 + ud.phaseOffset) * 0.07;
      const sway = Math.sin(elapsed * 1.5 + ud.phaseOffset) * 0.14;
      const baseZ = ud.isBoss ? 0.78 : 0.66;
      ud.bodyGroup.position.z = baseZ + bob;
      ud.bodyGroup.rotation.y = sway + curParallax.x * 0.25;

      // Diễn hoạt Linh Ảnh 2.5D/3D tách nền chuẩn Duel Links (nổi khối phù điêu, ánh kim Foil & nghiêng theo Parallax!)
      if (ud.spirit && window.MonsterModels3D) {
        window.MonsterModels3D.animateFieldSpirit(ud.spirit, elapsed, ud.phaseOffset, ud.attackProgress || 0);
        if (ud.spiritRoot) {
          ud.spiritRoot.rotation.y = sway * 0.45 + curParallax.x * 0.28;
          ud.spiritRoot.position.z = 0.08 + Math.max(0, ud.lungeOffset.z) * 0.45;
        }
      }

      // Thanh quét Laser Hologram chạy dọc khối tinh thể
      if (ud.scanBar && ud.slabH) {
        ud.scanBar.position.y = Math.sin(elapsed * 3.1 + ud.phaseOffset) * (ud.slabH * 0.46);
      }

      // Mái vòm khiên lực xoay khi phòng thủ
      if (ud.shieldDome && ud.shieldDome.visible) {
        ud.shieldDome.rotation.y += 0.02;
        ud.shieldDome.rotation.z += 0.01;
      }

      // Diễn hoạt Vũ khí & Đôi cánh 3D theo Chủng tộc
      const rig = ud.rig;
      if (rig) {
        if (rig.userData.wings) {
          const flap = Math.sin(elapsed * 4.2 + ud.phaseOffset) * 0.34;
          rig.userData.wings.leftWing.rotation.y = flap;
          rig.userData.wings.rightWing.rotation.y = -flap;
        }
        if (rig.userData.swords) {
          const pulse = Math.sin(elapsed * 3.0 + ud.phaseOffset) * 0.08;
          rig.userData.swords[0].rotation.z = 0.58 + pulse;
          rig.userData.swords[1].rotation.z = -0.58 - pulse;
        }
        if (rig.userData.gyroRings) {
          rig.userData.gyroRings.forEach((r, idx) => {
            r.rotation.x += 0.025 * (idx + 1);
            r.rotation.y += 0.03 * (idx % 2 === 0 ? 1 : -1);
          });
        }
        if (rig.userData.pyramid) {
          rig.userData.pyramid.rotation.y += 0.035;
        }
        if (rig.userData.magicOrbs) {
          rig.userData.magicOrbs.forEach((o, idx) => {
            const a = elapsed * 2.2 + (idx * Math.PI * 2) / 3;
            o.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.42, Math.sin(a * 2) * 0.14);
            o.rotation.x += 0.05;
            o.rotation.y += 0.05;
          });
          if (rig.userData.halo) rig.userData.halo.rotation.z -= 0.015;
        }
      }

      // Hạt năng lượng bay xoắn ốc lên cao
      const pAttr = ud.particles.geometry.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        pAttr.array[i * 3 + 2] += 0.016;
        if (pAttr.array[i * 3 + 2] > 1.35) {
          pAttr.array[i * 3 + 2] = 0.05;
        }
      }
      pAttr.needsUpdate = true;
    }

    // Diễn hoạt các Kỹ xảo Chiến đấu / Sét / Mảnh vỡ 3D
    for (let i = fxList.length - 1; i >= 0; i--) {
      const fx = fxList[i];
      fx.age++;
      const t = Math.min(1, fx.age / fx.maxAge);
      fx.update(t);
      if (fx.age >= fx.maxAge) {
        fx.cleanup();
        fxList.splice(i, 1);
      }
    }

    renderer.render(scene, camera);
  }

  return {
    init,
    isReady,
    setActive,
    setArenaTheme,
    resize,
    syncField,
    playSummonFX,
    playAttackFX,
    playDestroyFX,
    playSpellTrapFX,
    spawnDamagePopup,
    cycleCameraMode,
    getCameraModeName
  };
})();
