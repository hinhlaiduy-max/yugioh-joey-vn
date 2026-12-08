// Controller chính cho Yu-Gi-Oh! Joey the Passion - Bản Việt Hóa (iPhone PWA)
(() => {
  const E = window.DuelEngine;
  const R = window.CardRenderer;

  // Lưu trữ tiến trình người chơi
  const STORAGE_KEY = 'joey_vn_save_v1';
  let saveData = loadSave();

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.deck) && Array.isArray(parsed.unlocked)) return parsed;
      }
    } catch (_) {}
    const starterIds = window.CARD_DB.filter((c) => c.starter).map((c) => c.id);
    return {
      wins: 0,
      unlocked: starterIds,
      deck: [...window.DEFAULT_PLAYER_DECK]
    };
  }

  function persistSave() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData));
  }

  // Đăng ký Service Worker cho PWA Offline (bỏ qua trên scheme native capacitor:// của iOS IPA)
  if ('serviceWorker' in navigator && /^https?:$/i.test(window.location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Trạng thái UI
  let duelState = null;
  let attackingFromSlot = null;
  let deckTab = 'current';
  let rewardHandled = false;
  const LIB_PAGE_SIZE = 50;
  let libPage = 1;
  const DECK_PAGE_SIZE = 60;
  let deckPage = 1;

  // Chuyển màn hình (tự động tắt GPU 3D khi rời bàn đấu để mát máy trên iPhone)
  function showScreen(name) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById(`screen-${name}`).classList.add('active');
    window.DuelFX3D?.setActive(name === 'duel');
    if (name === 'home') updateHomeStats();
    if (name === 'deck') renderDeckBuilder();
    if (name === 'library') renderLibrary();
  }

  function updateHomeStats() {
    const joey = window.getJoeyProfile ? window.getJoeyProfile(saveData.wins) : { title: 'Joey Wheeler', nextLevelWins: null };
    const nextHint = joey.nextLevelWins ? ` (Còn ${joey.nextLevelWins - saveData.wins} thắng → Lên cấp)` : ' (Cấp tối đa!)';
    document.getElementById('home-wins').textContent = `Thắng: ${saveData.wins}${nextHint}`;
    document.getElementById('home-unlocked').textContent = `Bài mở khóa: ${saveData.unlocked.length}/${window.CARD_DB.length}`;
    const nameEl = document.querySelector('.joey-name');
    if (nameEl) nameEl.textContent = joey.title;
    const quoteEl = document.querySelector('.joey-quote');
    if (quoteEl && joey.speech) quoteEl.textContent = `"${joey.speech}"`;
  }

  // ==================== KHỞI TẠO SỰ KIỆN HOME ====================
  document.getElementById('btn-start-duel').addEventListener('click', startNewDuel);
  document.getElementById('btn-open-deck').addEventListener('click', () => showScreen('deck'));
  document.getElementById('btn-open-library').addEventListener('click', () => showScreen('library'));
  document.getElementById('btn-open-ios-guide').addEventListener('click', () => showScreen('ios'));
  document.querySelectorAll('.btn-back').forEach((btn) => {
    btn.addEventListener('click', () => showScreen(btn.dataset.back));
  });

  // ==================== DUEL ARENA ====================
  function startNewDuel() {
    if (saveData.deck.length < 40) {
      alert('Bộ bài cần ít nhất 40 lá! Hãy kiểm tra lại trong phần Xây dựng Bộ bài.');
      return;
    }
    rewardHandled = false;
    attackingFromSlot = null;
    const joey = window.getJoeyProfile
      ? window.getJoeyProfile(saveData.wins)
      : { title: 'JOEY WHEELER', speech: 'Nào, đấu bài thôi!', deck: window.JOEY_DECK, extraDeck: window.JOEY_EXTRA_DECK };

    duelState = E.createDuel(
      saveData.deck,
      window.DEFAULT_EXTRA_DECK,
      joey.deck,
      joey.extraDeck
    );
    duelState.joeySpeech = joey.speech;
    const aiLabel = document.querySelector('.ai-lp-block .poc-player-sub');
    if (aiLabel) aiLabel.textContent = joey.title.toUpperCase();
    const mAiLabel = document.querySelector('.mobile-lp-bar .m-lp-who');
    if (mAiLabel) mAiLabel.textContent = `JOEY CẤP ${joey.level || 1}`;
    showScreen('duel');
    window.DuelFX3D?.init(document.querySelector('.poc-arena'));
    renderDuel();
  }

  document.getElementById('btn-exit-duel').addEventListener('click', () => {
    if (duelState && !duelState.winner) {
      if (!confirm('Bạn muốn thoát trận đấu hiện tại?')) return;
    }
    duelState = null;
    showScreen('home');
  });

  document.getElementById('btn-mute').addEventListener('click', (e) => {
    const muted = window.SoundFX.toggleMute();
    e.currentTarget.textContent = muted ? '🔇' : '🔊';
  });

  const ARENA_LIST = [
    { key: 'kaiba', label: 'Đấu Trường Battle City (KaibaCorp)' },
    { key: 'pharaoh', label: 'Đền Thờ Ngàn Năm Ai Cập' },
    { key: 'shadow', label: 'Vương Quốc Bóng Tối (Shadow Realm)' }
  ];
  let arenaIdx = Math.max(0, ARENA_LIST.findIndex((a) => a.key === (localStorage.getItem('joey_vn_arena') || 'kaiba')));

  const btnArenaTheme = document.getElementById('btn-arena-theme');
  if (btnArenaTheme) {
    btnArenaTheme.addEventListener('click', () => {
      arenaIdx = (arenaIdx + 1) % ARENA_LIST.length;
      const picked = ARENA_LIST[arenaIdx];
      const arenaEl = document.querySelector('.poc-arena');
      if (arenaEl) arenaEl.setAttribute('data-arena', picked.key);
      window.DuelFX3D?.setArenaTheme(picked.key);
      if (duelState) {
        duelState.joeySpeech = `🏟️ Đấu trường: ${picked.label}!`;
        document.getElementById('joey-speech').textContent = duelState.joeySpeech;
      }
    });
  }

  function openGraveyardViewer(who) {
    if (!duelState) return;
    const side = duelState.players[who];
    const modal = document.getElementById('prompt-modal');
    document.getElementById('prompt-title').textContent = `☥ Mộ Bài của ${side.name} (${side.graveyard.length} lá)`;
    document.getElementById('prompt-subtitle').textContent =
      side.graveyard.length === 0
        ? 'Hiện chưa có lá bài nào trong Mộ.'
        : 'Chạm vào lá bài để xem chi tiết hiệu ứng tiếng Việt:';
    const list = document.getElementById('prompt-list');
    list.innerHTML = '';
    [...side.graveyard].reverse().forEach((g) => {
      const c = E.getCard(g.cardId);
      if (!c) return;
      const btn = document.createElement('button');
      btn.className = 'prompt-item';
      btn.textContent = E.isMonster(c) ? `${c.nameVi} (ATK ${c.atk})` : `[${c.subType}] ${c.nameVi}`;
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        openCardDetailModal(c, []);
      });
      list.appendChild(btn);
    });
    document.getElementById('prompt-cancel').onclick = () => modal.classList.add('hidden');
    modal.classList.remove('hidden');
  }

  document.getElementById('player-gy-pile')?.addEventListener('click', () => openGraveyardViewer('player'));
  document.getElementById('ai-gy-pile')?.addEventListener('click', () => openGraveyardViewer('ai'));
  document.getElementById('player-extra-pile')?.addEventListener('click', () => {
    if (!duelState) return;
    const ex = duelState.players.player.extraDeck;
    const modal = document.getElementById('prompt-modal');
    document.getElementById('prompt-title').textContent = `✦ Extra Deck của Bạn (${ex.length} lá)`;
    document.getElementById('prompt-subtitle').textContent = 'Các quái thú Dung hợp sẵn sàng triệu hồi bằng lá "Dung Hợp":';
    const list = document.getElementById('prompt-list');
    list.innerHTML = '';
    ex.forEach((id) => {
      const c = E.getCard(id);
      if (!c) return;
      const btn = document.createElement('button');
      btn.className = 'prompt-item';
      btn.textContent = `${c.nameVi} (ATK ${c.atk} / DEF ${c.def})`;
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        openCardDetailModal(c, []);
      });
      list.appendChild(btn);
    });
    document.getElementById('prompt-cancel').onclick = () => modal.classList.add('hidden');
    modal.classList.remove('hidden');
  });

  const btnCam3D = document.getElementById('btn-cam3d');
  if (btnCam3D) {
    btnCam3D.addEventListener('click', () => {
      if (!window.DuelFX3D) return;
      const modeName = window.DuelFX3D.cycleCameraMode();
      if (duelState) {
        duelState.joeySpeech = `🎥 Đã chuyển góc nhìn bàn đấu: ${modeName}!`;
        document.getElementById('joey-speech').textContent = duelState.joeySpeech;
      }
    });
  }

  document.getElementById('btn-log').addEventListener('click', () => {
    if (!duelState) return;
    const list = document.getElementById('log-list');
    list.innerHTML = duelState.logs.map((l) => `<div class="log-item">${l}</div>`).join('');
    document.getElementById('log-modal').classList.remove('hidden');
  });
  document.getElementById('log-close').addEventListener('click', () => {
    document.getElementById('log-modal').classList.add('hidden');
  });

  document.getElementById('btn-next-phase').addEventListener('click', () => {
    if (!duelState || duelState.winner || duelState.activePlayer !== 'player') return;
    attackingFromSlot = null;
    E.nextPhase(duelState);
    if (duelState.activePlayer === 'player' && duelState.phase === 'BATTLE') {
      duelState.joeySpeech = '⚔️ Chiến Đấu: Chọn 1 quái thú bên bạn, sau đó chọn quái thú đối phương để tấn công!';
    }
    renderDuel();
    if (duelState.activePlayer === 'ai' && !duelState.winner) {
      triggerAITurn();
    }
  });

  async function triggerAITurn() {
    await window.JoeyAI.runTurn(duelState, renderDuel);
    renderDuel();
  }

  function renderDuel() {
    if (!duelState) return;
    const s = duelState;
    const p = s.players.player;
    const ai = s.players.ai;

    // LP & Bars (Desktop + Mobile)
    document.getElementById('ai-lp-text').textContent = ai.lp;
    document.getElementById('player-lp-text').textContent = p.lp;
    document.getElementById('m-ai-lp').textContent = ai.lp;
    document.getElementById('m-player-lp').textContent = p.lp;
    document.getElementById('ai-lp-bar').style.width = `${Math.min(100, (ai.lp / 8000) * 100)}%`;
    document.getElementById('player-lp-bar').style.width = `${Math.min(100, (p.lp / 8000) * 100)}%`;

    document.getElementById('turn-indicator').textContent = `Lượt ${s.turnCount}`;
    document.getElementById('joey-speech').textContent = s.joeySpeech;
    document.getElementById('ai-deck-count').textContent = ai.deck.length;
    document.getElementById('ai-gy-count').textContent = ai.graveyard.length;
    document.getElementById('player-deck-count').textContent = p.deck.length;
    document.getElementById('player-gy-count').textContent = p.graveyard.length;
    const exCountEl = document.getElementById('player-extra-count');
    if (exCountEl) exCountEl.textContent = `EX ${p.extraDeck.length}`;

    const ownerBadge = document.getElementById('turn-owner-badge');
    ownerBadge.textContent = s.activePlayer === 'player' ? 'Lượt của Bạn' : 'Lượt Joey...';
    ownerBadge.style.color = s.activePlayer === 'player' ? '#86efac' : '#fca5a5';

    // AI Hand mini
    document.getElementById('ai-hand-view').innerHTML = ai.hand
      .map(() => `<div class="ai-hand-card-mini"></div>`)
      .join('');

    // Phase bar & Rail
    document.querySelectorAll('#phase-steps span, .rail-phase').forEach((sp) => {
      sp.classList.toggle('active', sp.dataset.p === s.phase);
    });
    const phaseBtn = document.getElementById('btn-next-phase');
    phaseBtn.disabled = s.activePlayer !== 'player' || !!s.winner;
    if (s.phase === 'MAIN1') {
      phaseBtn.textContent = s.turnCount === 1 ? 'Kết Thúc Lượt ▶' : 'Sang Chiến Đấu ▶';
    } else if (s.phase === 'BATTLE') {
      phaseBtn.textContent = 'Sang Chính 2 ▶';
    } else {
      phaseBtn.textContent = 'Kết Thúc Lượt ▶';
    }

    // Sân đấu
    renderMonsterRow('ai-monster-row', 'ai');
    renderSTRow('ai-st-row', 'ai');
    renderMonsterRow('player-monster-row', 'player');
    renderSTRow('player-st-row', 'player');
    renderPlayerHand();
    window.DuelFX3D?.syncField(s);

    // Kiểm tra pendingAction (ví dụ Graceful Charity discard)
    if (s.pendingAction && s.pendingAction.type === 'DISCARD_HAND') {
      openDiscardPrompt();
    }

    // Kiểm tra kết thúc trận
    if (s.winner && !rewardHandled) {
      rewardHandled = true;
      handleDuelEnd();
    }
  }

  function renderMonsterRow(elId, who) {
    const row = document.getElementById(elId);
    const side = duelState.players[who];
    row.innerHTML = '';

    const oppHasMonsters = duelState.players.ai.monsters.some(Boolean);

    for (let i = 0; i < 5; i++) {
      const m = side.monsters[i];
      const slotEl = document.createElement('div');
      slotEl.className = 'field-slot';

      if (m) {
        if (m.pos === 'DEF') slotEl.classList.add('is-def');
        const card = m.isToken
          ? { id: 'sheep', nameVi: 'Cừu Thế Mạng', cardType: 'normal', subType: 'Quái Thú', attribute: 'EARTH', level: 1, atk: 0, def: 0, art: { bg1: '#1a2b1e', bg2: '#3f6e49', accent: '#fff', motif: 'beast' } }
          : E.getCard(m.cardId);

        if (m.faceUp) {
          const curAtk = E.getMonsterAtk(duelState, who, i);
          const curDef = E.getMonsterDef(duelState, who, i);
          const holoClass = `monster-holo-3d holo-attr-${card.attribute || 'DARK'} ${card.level >= 5 ? 'boss-holo' : ''}`;
          const holoHtml = m.isToken
            ? ''
            : `<div class="${holoClass}">
                <div class="holo-frame">
                  <img src="./assets/cards/${card.id}.jpg" alt="${card.nameVi}" onerror="this.style.display='none'" />
                  <div class="holo-scanline"></div>
                </div>
                <div class="holo-base"></div>
              </div>`;
          slotEl.innerHTML = R.renderMiniCard(card, { currentAtk: curAtk, currentDef: curDef }) +
            holoHtml +
            `<div class="slot-atk-badge">${m.pos === 'ATK' ? 'ATK ' + curAtk : 'DEF ' + curDef}</div>`;
        } else {
          slotEl.innerHTML = R.renderCardBack();
        }

        // Highlight quái có thể tấn công & quái đang được chọn
        if (
          who === 'player' &&
          duelState.activePlayer === 'player' &&
          duelState.phase === 'BATTLE' &&
          duelState.turnCount > 1 &&
          m.faceUp &&
          m.pos === 'ATK' &&
          side.swordsTurnsLeft === 0
        ) {
          const maxA = (card.effectId === 'double_attack' || card.id === 'hayabusa_knight') ? 2 : 1;
          if (m.attacksUsed < maxA) slotEl.classList.add('can-attack');
          if (attackingFromSlot === i) slotEl.classList.add('selected-attacker');
        }

        // Highlight mục tiêu bị tấn công bên Joey
        if (who === 'ai' && attackingFromSlot !== null) {
          slotEl.classList.add('targetable');
        }

        slotEl.addEventListener('mouseenter', () => {
          if (m.faceUp || who === 'player') updateSidePreview(card);
        });
        slotEl.addEventListener('click', () => onMonsterSlotTap(who, i));
      } else if (who === 'ai' && attackingFromSlot !== null && !oppHasMonsters) {
        // Sân Joey trống: cho phép bấm trực tiếp lên ô hàng quái của Joey để đánh trực tiếp!
        slotEl.classList.add('targetable', 'direct-target');
        slotEl.innerHTML = `<span class="direct-atk-hint">💥 ĐÁNH</span>`;
        slotEl.addEventListener('click', () => executeDirectAttack());
      }
      row.appendChild(slotEl);
    }
  }

  function renderSTRow(elId, who) {
    const row = document.getElementById(elId);
    const side = duelState.players[who];
    row.innerHTML = '';

    for (let i = 0; i < 5; i++) {
      const st = side.spellTraps[i];
      const slotEl = document.createElement('div');
      slotEl.className = 'field-slot';
      if (st) {
        const card = E.getCard(st.cardId);
        if (st.faceUp || who === 'player') {
          slotEl.innerHTML = R.renderMiniCard(card);
          if (!st.faceUp) slotEl.style.opacity = '0.78';
        } else {
          slotEl.innerHTML = R.renderCardBack();
        }
        slotEl.addEventListener('click', () => {
          if (st.faceUp || who === 'player') {
            const actions = [];
            const isMyMain =
              who === 'player' &&
              !st.faceUp &&
              card.cardType === 'trap' &&
              st.setTurn < duelState.turnCount &&
              duelState.activePlayer === 'player' &&
              (duelState.phase === 'MAIN1' || duelState.phase === 'MAIN2');
            const activatableTrapEff =
              card.effectId === 'draw_1' ||
              card.effectId === 'mst' ||
              card.effectId === 'call_haunted' ||
              card.effectId === 'monster_reborn' ||
              card.effectId === 'ring_destruction' ||
              card.effectId === 'ceasefire' ||
              /^(?:burn_lp|heal_lp|boost_temp)_\d+$/.test(card.effectId || '');
            if (isMyMain && activatableTrapEff) {
              actions.push({
                label: '⚡ Kích Hoạt Bài Bẫy',
                cls: 'btn-primary',
                fn: () => {
                  const res = E.activateTrapFromField(duelState, 'player', i);
                  if (!res.ok) alert(res.msg);
                  closeCardModal();
                  renderDuel();
                }
              });
            }
            openCardDetailModal(card, actions);
          }
        });
      }
      row.appendChild(slotEl);
    }
  }

  function renderPlayerHand() {
    const row = document.getElementById('player-hand-row');
    const hand = duelState.players.player.hand;
    row.innerHTML = '';
    hand.forEach((inst, idx) => {
      const card = E.getCard(inst.cardId);
      const wrap = document.createElement('div');
      wrap.className = 'hand-card-wrap';
      wrap.innerHTML = R.renderMiniCard(card);
      wrap.addEventListener('mouseenter', () => updateSidePreview(card));
      wrap.addEventListener('click', () => onHandCardTap(idx));
      row.appendChild(wrap);
    });
  }

  // ==================== TƯƠNG TÁC CHẠM TRONG TRẬN ====================
  function onHandCardTap(handIdx) {
    if (!duelState) return;
    const inst = duelState.players.player.hand[handIdx];
    if (!inst) return;
    const card = E.getCard(inst.cardId);
    const canAct = duelState.activePlayer === 'player' && (duelState.phase === 'MAIN1' || duelState.phase === 'MAIN2');
    const actions = [];

    if (canAct) {
      if (E.isMonster(card)) {
        if (!duelState.players.player.normalSummonedThisTurn) {
          const req = E.getTributeCount(card);
          const tribText = req > 0 ? ` (Hiến tế ${req} quái)` : '';
          actions.push({
            label: `⚔️ Triệu Hồi Tấn Công${tribText}`,
            cls: 'btn-primary',
            fn: () => handlePlayerSummon(handIdx, 'ATK', req)
          });
          actions.push({
            label: `🛡️ Úp Phòng Thủ${tribText}`,
            cls: 'btn-secondary',
            fn: () => handlePlayerSummon(handIdx, 'DEF', req)
          });
        }
      } else if (card.cardType === 'spell') {
        actions.push({
          label: '✨ Kích Hoạt Bài Phép',
          cls: 'btn-primary',
          fn: () => handlePlayerActivateSpell(handIdx)
        });
        actions.push({
          label: '⬇️ Úp Xuống Sân',
          cls: 'btn-secondary',
          fn: () => {
            const res = E.setSpellTrap(duelState, 'player', handIdx);
            if (!res.ok) alert(res.msg);
            closeCardModal();
            renderDuel();
          }
        });
      } else if (card.cardType === 'trap') {
        actions.push({
          label: '⬇️ Úp Bài Bẫy Xuống Sân',
          cls: 'btn-primary',
          fn: () => {
            const res = E.setSpellTrap(duelState, 'player', handIdx);
            if (!res.ok) alert(res.msg);
            closeCardModal();
            renderDuel();
          }
        });
      }
    }

    openCardDetailModal(card, actions);
  }

  function handlePlayerSummon(handIdx, mode, reqTributes) {
    closeCardModal();
    if (reqTributes === 0) {
      const res = E.summonMonster(duelState, 'player', handIdx, mode, []);
      if (!res.ok) alert(res.msg);
      renderDuel();
      return;
    }

    // Chọn quái để hiến tế
    const p = duelState.players.player;
    const candidates = p.monsters
      .map((m, idx) => (m ? { idx, name: m.isToken ? 'Cừu Thế Mạng' : E.getCard(m.cardId).nameVi, atk: E.getMonsterAtk(duelState, 'player', idx) } : null))
      .filter(Boolean);

    if (candidates.length < reqTributes) {
      alert(`Bạn cần ${reqTributes} quái thú trên sân để hiến tế!`);
      return;
    }

    openMultiSelectPrompt(
      `Chọn ${reqTributes} quái thú để Hiến tế`,
      'Chạm vào các quái thú bạn muốn hiến tế:',
      candidates.map((c) => ({ value: c.idx, label: `${c.name} (ATK ${c.atk})` })),
      reqTributes,
      (selectedSlots) => {
        const res = E.summonMonster(duelState, 'player', handIdx, mode, selectedSlots);
        if (!res.ok) alert(res.msg);
        renderDuel();
      }
    );
  }

  function handlePlayerActivateSpell(handIdx) {
    const inst = duelState.players.player.hand[handIdx];
    const card = E.getCard(inst.cardId);
    const eff = card.effectId;
    closeCardModal();

    // Các lá cần chọn mục tiêu trực quan
    if (card.id === 'change_of_heart' || eff === 'change_of_heart') {
      const targets = duelState.players.ai.monsters
        .map((m, i) => (m ? { value: i, label: m.faceUp ? `${E.getCard(m.cardId).nameVi} (ATK ${E.getMonsterAtk(duelState, 'ai', i)})` : `Quái úp #${i + 1}` } : null))
        .filter(Boolean);
      if (!targets.length) return alert('Đối thủ không có quái thú!');
      return openMultiSelectPrompt(card.nameVi, 'Chọn 1 quái thú đối thủ để chiếm quyền:', targets, 1, (sel) => {
        const res = E.activateSpell(duelState, 'player', handIdx, { monsterSlot: sel[0] });
        if (!res.ok) alert(res.msg);
        renderDuel();
      });
    }

    if (eff === 'destroy_monster_1') {
      const targets = duelState.players.ai.monsters
        .map((m, i) => (m ? { value: i, label: m.faceUp ? `${E.getCard(m.cardId).nameVi} (ATK ${E.getMonsterAtk(duelState, 'ai', i)})` : `Quái úp #${i + 1}` } : null))
        .filter(Boolean);
      if (!targets.length) return alert('Đối thủ không có quái thú!');
      return openMultiSelectPrompt(card.nameVi, 'Chọn 1 quái thú đối thủ để phá hủy:', targets, 1, (sel) => {
        const res = E.activateSpell(duelState, 'player', handIdx, { monsterSlot: sel[0] });
        if (!res.ok) alert(res.msg);
        renderDuel();
      });
    }

    if (
      card.id === 'axe_of_despair' ||
      card.id === 'united_we_stand' ||
      eff === 'equip_united' ||
      eff === 'equip_mage_power' ||
      /^equip_atk_\d+$/.test(eff || '') ||
      /^boost_temp_\d+$/.test(eff || '')
    ) {
      const targets = duelState.players.player.monsters
        .map((m, i) => (m && m.faceUp ? { value: i, label: `${E.getCard(m.cardId).nameVi} (ATK ${E.getMonsterAtk(duelState, 'player', i)})` } : null))
        .filter(Boolean);
      if (!targets.length) return alert('Cần có quái thú ngửa trên sân bạn!');
      return openMultiSelectPrompt(card.nameVi, 'Chọn quái thú để tăng sức mạnh:', targets, 1, (sel) => {
        const res = E.activateSpell(duelState, 'player', handIdx, { monsterSlot: sel[0] });
        if (!res.ok) alert(res.msg);
        renderDuel();
      });
    }

    if (card.id === 'mst' || eff === 'mst') {
      const targets = duelState.players.ai.spellTraps
        .map((st, i) => (st ? { value: i, label: st.faceUp ? E.getCard(st.cardId).nameVi : `Lá Phép/Bẫy úp #${i + 1}` } : null))
        .filter(Boolean);
      if (!targets.length) return alert('Đối thủ không có Phép/Bẫy nào!');
      return openMultiSelectPrompt(card.nameVi, 'Chọn 1 Phép/Bẫy đối thủ để phá hủy:', targets, 1, (sel) => {
        const res = E.activateSpell(duelState, 'player', handIdx, { stSlot: sel[0] });
        if (!res.ok) alert(res.msg);
        renderDuel();
      });
    }

    const res = E.activateSpell(duelState, 'player', handIdx);
    if (!res.ok) alert(res.msg);
    renderDuel();
  }

  function executeDirectAttack() {
    if (!duelState || attackingFromSlot === null) return;
    if (duelState.players.ai.monsters.some(Boolean)) return;
    const fromSlot = attackingFromSlot;
    attackingFromSlot = null;
    const res = E.declareAttack(duelState, 'player', fromSlot, null);
    if (!res.ok) alert(res.msg);
    renderDuel();
  }

  // Cho phép chạm vào cả thanh LP Joey hoặc khung trên của Joey để tấn công trực tiếp khi sân Joey trống
  document.querySelector('.ai-lp-block')?.addEventListener('click', executeDirectAttack);
  document.querySelector('.ai-top-zone')?.addEventListener('click', executeDirectAttack);
  document.querySelector('.mobile-lp-bar .m-lp-item')?.addEventListener('click', executeDirectAttack);

  function onMonsterSlotTap(who, slotIdx) {
    const m = duelState.players[who].monsters[slotIdx];
    if (!m) return;

    // Bước 2 Chiến Đấu: Đã chọn quái bên mình -> chạm vào quái bên Joey để tấn công ngay!
    if (who === 'ai' && attackingFromSlot !== null) {
      const fromSlot = attackingFromSlot;
      attackingFromSlot = null;
      const res = E.declareAttack(duelState, 'player', fromSlot, slotIdx);
      if (!res.ok) alert(res.msg);
      renderDuel();
      return;
    }

    const card = m.isToken
      ? { id: 'sheep', nameVi: 'Cừu Thế Mạng', cardType: 'normal', subType: 'Quái Thú', attribute: 'EARTH', level: 1, atk: 0, def: 0, descVi: 'Lá chắn thế mạng tạo từ Bầy Cừu Thế Mạng.' }
      : E.getCard(m.cardId);

    if (who === 'ai') {
      if (m.faceUp) openCardDetailModal(card, []);
      return;
    }

    // Bước 1 Chiến Đấu: Chạm trực tiếp vào quái bên mình để chọn quái đi tấn công (không bật popup rườm rà!)
    const isMyTurn = duelState.activePlayer === 'player';
    if (isMyTurn && duelState.phase === 'BATTLE') {
      updateSidePreview(card);
      if (duelState.turnCount <= 1) {
        duelState.joeySpeech = '⚠️ Lượt đầu tiên của trận đấu không được tấn công!';
        renderDuel();
        return;
      }
      if (duelState.players.player.swordsTurnsLeft > 0) {
        duelState.joeySpeech = `⚠️ Đang bị khóa tấn công (${duelState.players.player.swordsTurnsLeft} lượt)!`;
        renderDuel();
        return;
      }
      const maxA = (card.effectId === 'double_attack' || card.id === 'hayabusa_knight') ? 2 : 1;
      if (m.faceUp && m.pos === 'ATK' && m.attacksUsed < maxA) {
        if (attackingFromSlot === slotIdx) {
          attackingFromSlot = null;
          duelState.joeySpeech = 'Đã hủy chọn quái tấn công. Chọn 1 quái thú bên bạn để đánh!';
        } else {
          attackingFromSlot = slotIdx;
          window.SoundFX?.set();
          const oppHasMonsters = duelState.players.ai.monsters.some(Boolean);
          duelState.joeySpeech = oppHasMonsters
            ? `⚔️ Đã chọn "${card.nameVi}"! Giờ hãy chọn quái thú bên Joey để tấn công!`
            : `💥 Đã chọn "${card.nameVi}"! Sân Joey trống — chạm vào ô đỏ bên sân Joey để đánh trực tiếp!`;
        }
        renderDuel();
        return;
      }
    }

    // Chạm quái của mình ở Main Phase (hoặc quái phòng thủ/đã đánh xong) -> mở tùy chọn chi tiết
    const actions = [];

    if (isMyTurn && (duelState.phase === 'MAIN1' || duelState.phase === 'MAIN2')) {
      if (m.summonedTurn < duelState.turnCount && m.changedPosTurn < duelState.turnCount && m.lockPosUntilTurn < duelState.turnCount) {
        actions.push({
          label: !m.faceUp ? '🔄 Lật Triệu Hồi (ATK)' : m.pos === 'ATK' ? '🛡️ Chuyển Phòng Thủ' : '⚔️ Chuyển Tấn Công',
          cls: 'btn-secondary',
          fn: () => {
            const res = E.changePosition(duelState, 'player', slotIdx);
            if (!res.ok) alert(res.msg);
            closeCardModal();
            renderDuel();
          }
        });
      }
      if (m.faceUp && m.cardId === 'time_wizard' && m.usedEffectTurn !== duelState.turnCount) {
        actions.push({
          label: '🪙 Tung Đồng Xu (Pháp Sư Thời Gian)',
          cls: 'btn-primary',
          fn: () => {
            E.activateTimeWizard(duelState, 'player', slotIdx);
            closeCardModal();
            renderDuel();
          }
        });
      }
      if (m.faceUp && card.effectId === 'god_obelisk' && m.usedEffectTurn !== duelState.turnCount && m.attacksUsed === 0) {
        const others = duelState.players.player.monsters
          .map((om, idx) => (om && idx !== slotIdx ? { value: idx, label: `${om.isToken ? 'Cừu Thế Mạng' : E.getCard(om.cardId).nameVi}` } : null))
          .filter(Boolean);
        if (others.length >= 2) {
          actions.push({
            label: '⚡ Hiệu Ứng Obelisk (Hiến Tế 2 Quái Quét Sân)',
            cls: 'btn-primary',
            fn: () => {
              closeCardModal();
              openMultiSelectPrompt(
                'Thần Hủy Diệt Obelisk',
                'Chọn 2 quái thú khác trên sân để hiến tế:',
                others,
                2,
                (sel) => {
                  const res = E.activateGodObelisk(duelState, 'player', slotIdx, sel);
                  if (!res.ok) alert(res.msg);
                  renderDuel();
                }
              );
            }
          });
        }
      }
    }

    openCardDetailModal(card, actions);
  }

  // ==================== MODALS & PROMPTS ====================
  function updateSidePreview(card) {
    if (!card) return;
    const prev = document.getElementById('poc-side-preview');
    if (prev) prev.innerHTML = R.renderFullCard(card);
    const titleEl = document.getElementById('poc-side-title');
    const typeEl = document.getElementById('poc-side-type');
    const descEl = document.getElementById('poc-side-desc');
    if (titleEl) titleEl.textContent = `${card.nameVi} (${card.nameEn})`;
    if (typeEl) {
      const aStr = card.displayAtk ?? card.atk;
      const dStr = card.displayDef ?? card.def;
      typeEl.textContent = E.isMonster(card)
        ? `[${card.subType}] • Cấp ${card.level}★ • ATK/${aStr} DEF/${dStr}`
        : `[${card.subType}]`;
    }
    if (descEl) descEl.textContent = card.descVi;
  }

  function openCardDetailModal(card, actions) {
    updateSidePreview(card);
    document.getElementById('modal-card-preview').innerHTML = R.renderMiniCard(card);
    document.getElementById('modal-card-title').textContent = `${card.nameVi} (${card.nameEn})`;
    const isMon = E.isMonster(card);
    const aStr = card.displayAtk ?? card.atk;
    const dStr = card.displayDef ?? card.def;
    document.getElementById('modal-card-meta').textContent = isMon
      ? `${card.subType} • Cấp ${card.level}★ • ATK ${aStr} / DEF ${dStr}`
      : `${card.subType}`;
    document.getElementById('modal-card-desc').textContent = card.descVi;

    const actWrap = document.getElementById('modal-actions');
    actWrap.innerHTML = '';
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.className = a.cls;
      b.textContent = a.label;
      b.addEventListener('click', a.fn);
      actWrap.appendChild(b);
    });

    // Nút mở Phòng Ngắm & Xoay 360° Quái Vật 3D kiểu Duel Links cho mọi lá Quái thú
    if (isMon && card.id !== 'sheep' && window.MonsterModels3D) {
      const btn3d = document.createElement('button');
      btn3d.className = 'btn-secondary';
      btn3d.textContent = '✨ Ngắm Thẻ 3D Pop-Out Foil (Duel Links)';
      btn3d.addEventListener('click', () => {
        closeCardModal();
        window.MonsterModels3D.openViewer3D(card);
      });
      actWrap.appendChild(btn3d);
    }

    document.getElementById('card-modal').classList.remove('hidden');
  }

  function closeCardModal() {
    document.getElementById('card-modal').classList.add('hidden');
  }
  document.getElementById('modal-close').addEventListener('click', closeCardModal);

  function openMultiSelectPrompt(title, subtitle, items, requiredCount, onDone) {
    const modal = document.getElementById('prompt-modal');
    document.getElementById('prompt-title').textContent = title;
    document.getElementById('prompt-subtitle').textContent = subtitle;
    const list = document.getElementById('prompt-list');
    list.innerHTML = '';
    const selected = [];

    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'prompt-item';
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        const idx = selected.indexOf(item.value);
        if (idx >= 0) {
          selected.splice(idx, 1);
          btn.classList.remove('selected');
        } else {
          selected.push(item.value);
          btn.classList.add('selected');
        }
        if (selected.length === requiredCount) {
          modal.classList.add('hidden');
          onDone(selected);
        }
      });
      list.appendChild(btn);
    });

    document.getElementById('prompt-cancel').onclick = () => modal.classList.add('hidden');
    modal.classList.remove('hidden');
  }

  function openDiscardPrompt() {
    const p = duelState.players.player;
    const count = Math.min(duelState.pendingAction.count, p.hand.length);
    duelState.pendingAction = null;
    if (count <= 0) return;

    openMultiSelectPrompt(
      'Từ Thiện Cao Quý',
      `Chọn ${count} lá bài trên tay để bỏ xuống Mộ:`,
      p.hand.map((h, i) => ({ value: i, label: E.getCard(h.cardId).nameVi })),
      count,
      (sel) => {
        sel.sort((a, b) => b - a).forEach((idx) => {
          const [disc] = p.hand.splice(idx, 1);
          p.graveyard.push(disc);
        });
        E.addLog(duelState, `Bạn đã bỏ ${count} lá xuống Mộ.`);
        renderDuel();
      }
    );
  }

  // ==================== KẾT THÚC TRẬN & MỞ KHÓA BÀI ====================
  function handleDuelEnd() {
    const isWin = duelState.winner === 'player';
    document.getElementById('result-title').textContent = isWin ? '🏆 CHIẾN THẮNG!' : '💀 THẤT BẠI!';
    document.getElementById('result-reason').textContent = duelState.winReason;

    const rewardBox = document.getElementById('result-reward');
    if (isWin) {
      const prevLevel = window.getJoeyProfile ? window.getJoeyProfile(saveData.wins).level : 1;
      saveData.wins++;
      const newProfile = window.getJoeyProfile ? window.getJoeyProfile(saveData.wins) : null;
      const levelUpNotice =
        newProfile && newProfile.level > prevLevel
          ? `<div style="margin-top:8px;color:#fde047;font-weight:800;">⚡ Đối thủ nâng cấp lên: ${newProfile.title}!</div>`
          : '';
      const locked = window.CARD_DB.filter((c) => !saveData.unlocked.includes(c.id));
      let picked = null;
      if (locked.length > 0) {
        const r = Math.floor(Math.random() * locked.length);
        picked = locked[r];
        saveData.unlocked.push(picked.id);
      }
      persistSave();
      if (picked) {
        rewardBox.classList.remove('hidden');
        rewardBox.innerHTML = `
          <div class="reward-title">🎁 BẠN MỞ KHÓA ĐƯỢC 1 LÁ BÀI MỚI!</div>
          <div class="reward-card-wrap">${R.renderFullCard(picked)}</div>
          <div class="reward-card-name">${picked.nameVi} (${picked.nameEn})</div>
          <button id="btn-quick-add-reward" class="btn-secondary reward-add-btn">➕ Thêm ngay vào Bộ bài</button>
          ${levelUpNotice}
        `;
        const quickAddBtn = document.getElementById('btn-quick-add-reward');
        quickAddBtn.addEventListener('click', () => {
          const cnt = countInDeck(picked.id);
          if (cnt < (picked.limit || 3) && saveData.deck.length < 60) {
            saveData.deck.push(picked.id);
            persistSave();
            quickAddBtn.textContent = `✅ Đã thêm vào Bộ bài (${saveData.deck.length} lá)`;
            quickAddBtn.disabled = true;
          } else {
            quickAddBtn.textContent = 'Bộ bài đã đạt giới hạn lá này';
            quickAddBtn.disabled = true;
          }
        });
      } else {
        rewardBox.classList.remove('hidden');
        rewardBox.textContent = `🎉 Bạn đã mở khóa toàn bộ ${window.CARD_DB.length} thẻ bài trong phiên bản này!`;
      }
    } else {
      rewardBox.classList.add('hidden');
    }

    document.getElementById('result-modal').classList.remove('hidden');
  }

  document.getElementById('btn-rematch').addEventListener('click', () => {
    document.getElementById('result-modal').classList.add('hidden');
    startNewDuel();
  });
  document.getElementById('btn-result-home').addEventListener('click', () => {
    document.getElementById('result-modal').classList.add('hidden');
    duelState = null;
    showScreen('home');
  });

  // ==================== DECK BUILDER ====================
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      deckTab = btn.dataset.dtab;
      deckPage = 1;
      renderDeckBuilder();
    });
  });
  document.getElementById('deck-search').addEventListener('input', () => {
    deckPage = 1;
    renderDeckBuilder();
  });
  document.getElementById('deck-type-filter').addEventListener('change', () => {
    deckPage = 1;
    renderDeckBuilder();
  });
  document.getElementById('deck-prev').addEventListener('click', () => {
    if (deckPage > 1) {
      deckPage--;
      renderDeckBuilder();
    }
  });
  document.getElementById('deck-next').addEventListener('click', () => {
    deckPage++;
    renderDeckBuilder();
  });
  document.getElementById('btn-reset-deck').addEventListener('click', () => {
    saveData.deck = [...window.DEFAULT_PLAYER_DECK];
    persistSave();
    deckPage = 1;
    renderDeckBuilder();
  });

  function countInDeck(cardId) {
    return saveData.deck.filter((id) => id === cardId).length;
  }

  function renderDeckBuilder() {
    document.getElementById('deck-count').textContent = saveData.deck.length;
    const q = document.getElementById('deck-search').value.trim().toLowerCase();
    const typeFilter = document.getElementById('deck-type-filter').value;
    const grid = document.getElementById('deck-grid');
    grid.innerHTML = '';

    const sourceCards =
      deckTab === 'current'
        ? [...new Set(saveData.deck)].map((id) => window.CARD_MAP[id]).filter(Boolean)
        : window.CARD_DB;

    const cards = sourceCards.filter((c) => {
      if (!c) return false;
      if (deckTab === 'current' && c.cardType === 'fusion') return false;
      if (typeFilter === 'monster' && !E.isMonster(c)) return false;
      if (typeFilter === 'spell' && c.cardType !== 'spell') return false;
      if (typeFilter === 'trap' && c.cardType !== 'trap') return false;
      if (q && !c.nameVi.toLowerCase().includes(q) && !c.nameEn.toLowerCase().includes(q)) return false;
      return true;
    });

    const totalDeckPages = Math.max(1, Math.ceil(cards.length / DECK_PAGE_SIZE));
    if (deckPage > totalDeckPages) deckPage = totalDeckPages;
    if (deckPage < 1) deckPage = 1;
    const pageCards = cards.slice((deckPage - 1) * DECK_PAGE_SIZE, deckPage * DECK_PAGE_SIZE);

    const deckPager = document.getElementById('deck-pager');
    if (totalDeckPages > 1) {
      deckPager.classList.remove('hidden');
      document.getElementById('deck-page-info').textContent = `${deckPage} / ${totalDeckPages}`;
      document.getElementById('deck-prev').disabled = deckPage <= 1;
      document.getElementById('deck-next').disabled = deckPage >= totalDeckPages;
    } else {
      deckPager.classList.add('hidden');
    }

    pageCards.forEach((card) => {
      const unlocked = saveData.unlocked.includes(card.id);
      const cnt = countInDeck(card.id);
      const item = document.createElement('div');
      item.className = 'grid-card-item';

      if (!unlocked) {
        item.innerHTML = `
          <div class="grid-card-box">${R.renderCardBack()}</div>
          <div class="grid-card-badge">🔒</div>
        `;
        item.addEventListener('click', () => {
          alert('🔒 Lá bài này chưa mở khóa! Hãy đấu thắng Joey Wheeler để mở thêm bài mới.');
        });
      } else {
        const badgeText = card.cardType === 'fusion' ? 'EXTRA' : `${cnt}/${card.limit || 3}`;
        item.innerHTML = `
          <div class="grid-card-box">${R.renderMiniCard(card)}</div>
          <div class="grid-card-badge">${badgeText}</div>
        `;
        item.addEventListener('click', () => {
          const actions = [];
          if (card.cardType !== 'fusion') {
            if (cnt < (card.limit || 3) && saveData.deck.length < 60) {
              actions.push({
                label: `➕ Thêm vào Bộ bài (${cnt}/${card.limit || 3})`,
                cls: 'btn-primary',
                fn: () => {
                  saveData.deck.push(card.id);
                  persistSave();
                  closeCardModal();
                  renderDeckBuilder();
                }
              });
            }
            if (cnt > 0) {
              actions.push({
                label: '➖ Bỏ 1 lá khỏi Bộ bài',
                cls: 'btn-danger',
                fn: () => {
                  const i = saveData.deck.indexOf(card.id);
                  if (i >= 0) saveData.deck.splice(i, 1);
                  persistSave();
                  closeCardModal();
                  renderDeckBuilder();
                }
              });
            }
          }
          openCardDetailModal(card, actions);
        });
      }
      grid.appendChild(item);
    });
    grid.scrollTop = 0;
  }

  // ==================== THƯ VIỆN BÀI (CARD LIST PHÂN TRANG CHUẨN POC) ====================
  document.getElementById('lib-search').addEventListener('input', () => {
    libPage = 1;
    renderLibrary();
  });
  document.getElementById('lib-type-filter').addEventListener('change', () => {
    libPage = 1;
    renderLibrary();
  });
  document.getElementById('lib-first').addEventListener('click', () => {
    libPage = 1;
    renderLibrary();
  });
  document.getElementById('lib-prev').addEventListener('click', () => {
    if (libPage > 1) {
      libPage--;
      renderLibrary();
    }
  });
  document.getElementById('lib-next').addEventListener('click', () => {
    libPage++;
    renderLibrary();
  });
  document.getElementById('lib-last').addEventListener('click', () => {
    libPage = 9999;
    renderLibrary();
  });

  function updateLibPreview(card) {
    if (!card) return;
    const prev = document.getElementById('lib-preview-card');
    if (prev) prev.innerHTML = R.renderFullCard(card);
    document.getElementById('lib-preview-title').textContent = `${card.nameVi} (${card.nameEn})`;
    const aStr = card.displayAtk ?? card.atk;
    const dStr = card.displayDef ?? card.def;
    document.getElementById('lib-preview-type').textContent = E.isMonster(card)
      ? `[${card.subType}] • Cấp ${card.level}★ • ATK/${aStr} DEF/${dStr}`
      : `[${card.subType}]`;
    document.getElementById('lib-preview-desc').textContent = card.descVi;
  }

  function renderLibrary() {
    const q = document.getElementById('lib-search').value.trim().toLowerCase();
    const filterEl = document.getElementById('lib-type-filter');
    const typeFilter = filterEl.value;
    if (filterEl.options[0]) {
      filterEl.options[0].textContent = `Tất cả (${window.CARD_DB.length})`;
    }
    const grid = document.getElementById('library-grid');
    grid.innerHTML = '';

    const unlockedSet = new Set(saveData.unlocked);
    const pct = ((saveData.unlocked.length / window.CARD_DB.length) * 100).toFixed(1);
    document.getElementById('lib-percent').textContent = `${pct}%`;
    document.getElementById('lib-count').textContent = `${saveData.unlocked.length}/${window.CARD_DB.length}`;

    const list = window.CARD_DB.filter((c) => {
      if (typeFilter === 'unlocked' && !unlockedSet.has(c.id)) return false;
      if (typeFilter === 'locked' && unlockedSet.has(c.id)) return false;
      if (typeFilter === 'monster' && !E.isMonster(c)) return false;
      if (typeFilter === 'spell' && c.cardType !== 'spell') return false;
      if (typeFilter === 'trap' && c.cardType !== 'trap') return false;
      if (typeFilter === 'fusion' && c.cardType !== 'fusion') return false;
      if (typeFilter === 'god' && !c.isGod) return false;
      if (
        q &&
        !c.nameVi.toLowerCase().includes(q) &&
        !c.nameEn.toLowerCase().includes(q) &&
        !c.descVi.toLowerCase().includes(q) &&
        !c.subType.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(list.length / LIB_PAGE_SIZE));
    if (libPage > totalPages) libPage = totalPages;
    if (libPage < 1) libPage = 1;

    document.getElementById('lib-page-info').textContent = `${libPage} / ${totalPages}`;
    document.getElementById('lib-first').disabled = libPage <= 1;
    document.getElementById('lib-prev').disabled = libPage <= 1;
    document.getElementById('lib-next').disabled = libPage >= totalPages;
    document.getElementById('lib-last').disabled = libPage >= totalPages;

    const pageItems = list.slice((libPage - 1) * LIB_PAGE_SIZE, libPage * LIB_PAGE_SIZE);

    let firstUnlocked = null;
    pageItems.forEach((card) => {
      const unlocked = unlockedSet.has(card.id);
      if (unlocked && !firstUnlocked) firstUnlocked = card;

      const item = document.createElement('div');
      item.className = 'cardlist-slot';
      item.innerHTML = unlocked ? R.renderMiniCard(card) : R.renderCardBack();

      item.addEventListener('mouseenter', () => {
        if (unlocked) updateLibPreview(card);
      });
      item.addEventListener('click', () => {
        if (unlocked) {
          updateLibPreview(card);
          openCardDetailModal(card, []);
        }
      });
      grid.appendChild(item);
    });
    grid.scrollTop = 0;

    if (firstUnlocked) updateLibPreview(firstUnlocked);
  }

  updateHomeStats();
})();
