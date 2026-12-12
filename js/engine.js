// Duel Engine chuẩn luật Yu-Gi-Oh! Power of Chaos (Master Rule 1)
window.DuelEngine = (() => {
  let uidCounter = 1;
  const nextUid = () => `c_${uidCounter++}`;

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function createCardInst(cardId) {
    return { uid: nextUid(), cardId };
  }

  function getCard(cardId) {
    return window.CARD_MAP[cardId];
  }

  function isMonster(card) {
    return card.cardType === 'normal' || card.cardType === 'effect' || card.cardType === 'fusion';
  }

  function getTributeCount(card) {
    if (!card || !isMonster(card)) return 0;
    if (typeof card.tributes === 'number') return card.tributes;
    return card.level >= 7 ? 2 : card.level >= 5 ? 1 : 0;
  }

  function createDuel(playerDeckIds, playerExtraIds, aiDeckIds, aiExtraIds) {
    const pDeck = shuffle(playerDeckIds).map(createCardInst);
    const aDeck = shuffle(aiDeckIds).map(createCardInst);

    const state = {
      turnCount: 1,
      activePlayer: 'player',
      phase: 'MAIN1',
      winner: null,
      winReason: '',
      logs: [],
      joeySpeech: 'Nào, đấu bài thôi! Đừng hòng thắng được Joey Wheeler này!',
      pendingAction: null,
      players: {
        player: {
          name: 'Bạn',
          lp: 8000,
          deck: pDeck,
          extraDeck: [...playerExtraIds],
          hand: [],
          monsters: [null, null, null, null, null],
          spellTraps: [null, null, null, null, null],
          graveyard: [],
          normalSummonedThisTurn: false,
          swordsTurnsLeft: 0,
          wabokuActive: false
        },
        ai: {
          name: 'Joey Wheeler',
          lp: 8000,
          deck: aDeck,
          extraDeck: [...aiExtraIds],
          hand: [],
          monsters: [null, null, null, null, null],
          spellTraps: [null, null, null, null, null],
          graveyard: [],
          normalSummonedThisTurn: false,
          swordsTurnsLeft: 0,
          wabokuActive: false
        }
      }
    };

    for (let i = 0; i < 5; i++) {
      drawCard(state, 'player', true);
      drawCard(state, 'ai', true);
    }
    // Người đi trước (turn 1) rút lá thứ 6 ở bản Power of Chaos cổ điển (hoặc 5 lá nếu theo luật mới, bản Joey PC gốc người đi đầu vẫn rút ở Draw Phase lượt 1 = 6 lá)
    drawCard(state, 'player', true);
    addLog(state, 'Trận đấu bắt đầu! Bạn đi trước với 6 lá trên tay.');
    return state;
  }

  function opponentOf(who) {
    return who === 'player' ? 'ai' : 'player';
  }

  function addLog(state, text) {
    state.logs.unshift(`[Lượt ${state.turnCount}] ${text}`);
    if (state.logs.length > 60) state.logs.pop();
  }

  const EXODIA_PARTS = [
    'exodia_the_forbidden_one',
    'left_leg_of_the_forbidden_one',
    'left_arm_of_the_forbidden_one',
    'right_leg_of_the_forbidden_one',
    'right_arm_of_the_forbidden_one'
  ];

  function checkExodia(state) {
    if (state.winner) return state.winner;
    for (const who of ['player', 'ai']) {
      const handIds = new Set(state.players[who].hand.map((h) => h.cardId));
      if (EXODIA_PARTS.every((id) => handIds.has(id))) {
        state.winner = who;
        state.winReason = `${state.players[who].name} đã tập hợp đủ 5 mảnh Thần Sức Mạnh Exodia trên tay!`;
        state.joeySpeech = who === 'player'
          ? 'Không thể nào!! Đủ 5 mảnh Thần Sức Mạnh Exodia rồi sao?!'
          : 'Haha! Ta đã gọi được Thần Sức Mạnh Exodia!';
        if (who === 'player') window.SoundFX?.win();
        else window.SoundFX?.lose();
        return who;
      }
    }
    return null;
  }

  function checkWinner(state) {
    if (state.winner) return state.winner;
    if (state.players.ai.lp <= 0) {
      state.players.ai.lp = 0;
      state.winner = 'player';
      state.winReason = 'Điểm gốc (LP) của Joey Wheeler đã về 0!';
      state.joeySpeech = 'Không thể nào! Mình đã thua rồi sao?!';
      window.SoundFX?.win();
    } else if (state.players.player.lp <= 0) {
      state.players.player.lp = 0;
      state.winner = 'ai';
      state.winReason = 'Điểm gốc (LP) của bạn đã về 0!';
      state.joeySpeech = 'Haha! Thấy sức mạnh của Joey chưa nào!';
      window.SoundFX?.lose();
    }
    return state.winner;
  }

  function dealDamage(state, targetWho, amount) {
    if (amount <= 0 || state.winner) return;
    state.players[targetWho].lp = Math.max(0, state.players[targetWho].lp - amount);
    window.SoundFX?.damage();
    window.DuelFX3D?.spawnDamagePopup(targetWho, amount);
    checkWinner(state);
  }

  function drawCard(state, who, silent = false) {
    const p = state.players[who];
    if (p.deck.length === 0) {
      state.winner = opponentOf(who);
      state.winReason = `${p.name} đã hết bài trong Bộ bài!`;
      if (state.winner === 'player') window.SoundFX?.win();
      else window.SoundFX?.lose();
      return null;
    }
    const card = p.deck.shift();
    p.hand.push(card);
    if (!silent) {
      window.SoundFX?.draw();
      addLog(state, `${p.name} rút 1 lá bài.`);
    }
    checkExodia(state);
    return card;
  }

  function isTrapNegated(state) {
    for (const who of ['player', 'ai']) {
      for (const m of state.players[who].monsters) {
        if (!m || !m.faceUp || m.isToken) continue;
        if (m.cardId === 'jinzo' || getCard(m.cardId)?.effectId === 'jinzo_lock') return true;
      }
    }
    return false;
  }

  function getMonsterAtk(state, who, slotIdx) {
    const m = state.players[who].monsters[slotIdx];
    if (!m) return 0;
    const card = m.isToken ? null : getCard(m.cardId);
    let base = m.isToken ? 0 : (card?.atk || 0);
    if (card?.effectId === 'god_slifer') {
      base = state.players[who].hand.length * 1000;
    } else if (card?.effectId === 'god_ra') {
      base = m.godBaseAtk !== undefined ? m.godBaseAtk : 4000;
    }
    let total = base + (m.tempAtk || 0) + (m.equipAtk || 0);

    if (!m.isToken && card) {
      const opp = state.players[opponentOf(who)];
      if (m.cardId === 'buster_blader' || card.effectId === 'buster_blader_atk') {
        let dragons = 0;
        opp.monsters.forEach((om) => {
          if (om && om.faceUp && !om.isToken && getCard(om.cardId)?.subType === 'Rồng') dragons++;
        });
        opp.graveyard.forEach((g) => {
          if (getCard(g.cardId)?.subType === 'Rồng') dragons++;
        });
        total += dragons * 500;
      }
      if (m.cardId === 'blade_knight' && state.players[who].hand.length <= 1) {
        total += 400;
      }
      if (m.cardId === 'dark_magician_girl' || card.effectId === 'dmg_boost') {
        let dms = 0;
        [state.players.player, state.players.ai].forEach((side) => {
          side.graveyard.forEach((g) => {
            if (g.cardId === 'dark_magician') dms++;
          });
        });
        total += dms * 300;
      }
    }
    return Math.max(0, total);
  }

  function getMonsterDef(state, who, slotIdx) {
    const m = state.players[who].monsters[slotIdx];
    if (!m) return 0;
    const card = m.isToken ? null : getCard(m.cardId);
    let base = m.isToken ? 0 : (card?.def || 0);
    if (card?.effectId === 'god_slifer') {
      base = state.players[who].hand.length * 1000;
    } else if (card?.effectId === 'god_ra') {
      base = m.godBaseDef !== undefined ? m.godBaseDef : 4000;
    }
    return Math.max(0, base + (m.tempDef || 0) + (m.equipDef || 0));
  }

  function findEmptyMonsterSlot(p) {
    return p.monsters.findIndex((x) => x === null);
  }

  function findEmptySTSlot(p) {
    return p.spellTraps.findIndex((x) => x === null);
  }

  function destroyMonster(state, who, slotIdx, reason = '') {
    const p = state.players[who];
    const m = p.monsters[slotIdx];
    if (!m) return;
    if (reason !== 'Hiến tế' && reason !== 'Dung hợp') {
      window.DuelFX3D?.playDestroyFX(who, slotIdx, m.isToken ? null : getCard(m.cardId));
    }
    p.monsters[slotIdx] = null;

    // Gửi bài trang bị xuống mộ
    p.spellTraps.forEach((st, idx) => {
      if (st && st.targetUid === m.uid) {
        p.spellTraps[idx] = null;
        p.graveyard.push({ uid: st.uid, cardId: st.cardId });
      }
    });

    if (!m.isToken) {
      p.graveyard.push({ uid: m.uid, cardId: m.cardId });
      const card = getCard(m.cardId);
      addLog(state, `${card.nameVi} của ${p.name} bị phá hủy${reason ? ' (' + reason + ')' : ''}.`);
      // Hiệu ứng khi xuống mộ: Sangan / Witch
      if (m.cardId === 'sangan') {
        searchDeckToHand(state, who, (c) => isMonster(c) && c.atk <= 1500, 'Sangan');
      } else if (m.cardId === 'witch_black_forest') {
        searchDeckToHand(state, who, (c) => isMonster(c) && c.def <= 1500, 'Phù Thủy Rừng Đen');
      }
    } else {
      addLog(state, `Cừu Thế Mạng của ${p.name} bị tiêu diệt.`);
    }
  }

  function searchDeckToHand(state, who, predicate, sourceName) {
    const p = state.players[who];
    const idx = p.deck.findIndex((inst) => predicate(getCard(inst.cardId)));
    if (idx >= 0) {
      const [found] = p.deck.splice(idx, 1);
      p.hand.push(found);
      p.deck = shuffle(p.deck);
      addLog(state, `${sourceName}: ${p.name} tìm được "${getCard(found.cardId).nameVi}" lên tay!`);
      checkExodia(state);
    }
  }

  function placeMonster(state, who, inst, pos, faceUp, isSpecial = false) {
    const p = state.players[who];
    const slot = findEmptyMonsterSlot(p);
    if (slot < 0) return -1;
    p.monsters[slot] = {
      uid: inst.uid,
      cardId: inst.cardId,
      pos,
      faceUp,
      summonedTurn: state.turnCount,
      changedPosTurn: state.turnCount,
      attacksUsed: 0,
      tempAtk: 0,
      tempDef: 0,
      equipAtk: 0,
      equipDef: 0,
      lockPosUntilTurn: 0,
      usedEffectTurn: 0,
      isToken: !!inst.isToken
    };
    if (!isSpecial) p.normalSummonedThisTurn = true;
    return slot;
  }

  // Kiểm tra bẫy khi triệu hồi (Trap Hole / Bottomless / Torrential Tribute)
  function checkSummonTraps(state, summonerWho, slotIdx, isNormal) {
    if (isTrapNegated(state)) return;
    const oppWho = opponentOf(summonerWho);
    const opp = state.players[oppWho];
    const m = state.players[summonerWho].monsters[slotIdx];
    if (!m || !m.faceUp) return;
    const summonedCard = m.isToken ? null : getCard(m.cardId);
    if (summonedCard?.isGod) return; // Tam Thần Ai Cập miễn nhiễm bẫy khi triệu hồi
    const atk = getMonsterAtk(state, summonerWho, slotIdx);

    const hasTrap = (effId, legacyId) =>
      opp.spellTraps.findIndex(
        (st) =>
          st &&
          !st.faceUp &&
          !st.skipThisAction &&
          st.setTurn < state.turnCount &&
          (st.cardId === legacyId || getCard(st.cardId)?.effectId === effId)
      );

    // Ưu tiên Trap Hole / Bottomless Trap Hole
    if (atk >= 1500) {
      const bthIdx = hasTrap('bottomless', 'bottomless_trap_hole');
      if (bthIdx >= 0) {
        const st = opp.spellTraps[bthIdx];
        const tCard = getCard(st.cardId);
        opp.spellTraps[bthIdx] = null;
        opp.graveyard.push({ uid: st.uid, cardId: st.cardId });
        window.SoundFX?.trap();
        addLog(state, `${opp.name} kích hoạt Bẫy "${tCard.nameVi}"!`);
        if (oppWho === 'ai') state.joeySpeech = 'Rơi xuống Hố Bẫy Không Đáy rồi nhé!';
        destroyMonster(state, summonerWho, slotIdx, tCard.nameVi);
        return;
      }
    }

    if (isNormal && atk >= 1000) {
      const thIdx = hasTrap('trap_hole', 'trap_hole');
      if (thIdx >= 0) {
        const st = opp.spellTraps[thIdx];
        const tCard = getCard(st.cardId);
        opp.spellTraps[thIdx] = null;
        opp.graveyard.push({ uid: st.uid, cardId: st.cardId });
        window.SoundFX?.trap();
        addLog(state, `${opp.name} kích hoạt Bẫy "${tCard.nameVi}"!`);
        if (oppWho === 'ai') state.joeySpeech = 'Haha! Rơi trúng Hố Bẫy của ta rồi nhé!';
        destroyMonster(state, summonerWho, slotIdx, tCard.nameVi);
        return;
      }
    }

    // Torrential Tribute
    const ttIdx = hasTrap('torrential', 'torrential_tribute');
    if (ttIdx >= 0) {
      const myCount = opp.monsters.filter(Boolean).length;
      const foeCount = state.players[summonerWho].monsters.filter(Boolean).length;
      if (oppWho === 'player' || foeCount >= myCount + 1) {
        const st = opp.spellTraps[ttIdx];
        const tCard = getCard(st.cardId);
        opp.spellTraps[ttIdx] = null;
        opp.graveyard.push({ uid: st.uid, cardId: st.cardId });
        window.SoundFX?.trap();
        addLog(state, `${opp.name} kích hoạt Bẫy "${tCard.nameVi}"!`);
        for (let i = 0; i < 5; i++) {
          if (state.players.player.monsters[i]) destroyMonster(state, 'player', i, tCard.nameVi);
          if (state.players.ai.monsters[i]) destroyMonster(state, 'ai', i, tCard.nameVi);
        }
      }
    }
  }

  function summonMonster(state, who, handIdx, mode, tributeSlots = []) {
    const p = state.players[who];
    if (p.normalSummonedThisTurn) return { ok: false, msg: 'Lượt này bạn đã Triệu hồi Thường rồi!' };
    const inst = p.hand[handIdx];
    if (!inst) return { ok: false, msg: 'Không tìm thấy lá bài.' };
    const card = getCard(inst.cardId);
    const reqTributes = getTributeCount(card);

    if (tributeSlots.length < reqTributes) {
      return { ok: false, msg: `Cần hiến tế ${reqTributes} quái thú để triệu hồi ${card.nameVi}!` };
    }
    const currentMonsters = p.monsters.filter(Boolean).length;
    if (currentMonsters - tributeSlots.length >= 5) {
      return { ok: false, msg: 'Sân quái thú đã đầy!' };
    }

    // Ghi nhận tổng ATK/DEF của các quái hiến tế (cho Thần Ra) trước khi đưa xuống Mộ
    let tributeAtkSum = 0;
    let tributeDefSum = 0;
    tributeSlots.forEach((sIdx) => {
      if (p.monsters[sIdx]) {
        tributeAtkSum += getMonsterAtk(state, who, sIdx);
        tributeDefSum += getMonsterDef(state, who, sIdx);
      }
    });

    // Thực hiện hiến tế
    tributeSlots.forEach((sIdx) => destroyMonster(state, who, sIdx, 'Hiến tế'));
    p.hand.splice(handIdx, 1);

    const isFaceUp = mode === 'ATK';
    const pos = mode === 'ATK' ? 'ATK' : 'DEF';
    const slot = placeMonster(state, who, inst, pos, isFaceUp, false);
    if (slot >= 0 && card.effectId === 'god_ra') {
      p.monsters[slot].godBaseAtk = tributeAtkSum;
      p.monsters[slot].godBaseDef = tributeDefSum;
    }

    if (isFaceUp) {
      window.SoundFX?.summon();
      window.DuelFX3D?.playSummonFX(who, slot, card);
      const summonedAtk = slot >= 0 ? getMonsterAtk(state, who, slot) : card.atk;
      addLog(state, `${p.name} Triệu hồi "${card.nameVi}" (ATK ${summonedAtk})!`);
      if (card.isGod) {
        state.joeySpeech = `Cái gì?! Vị Thần Ai Cập "${card.nameVi}" giáng lâm rồi!!`;
      } else if (who === 'ai' && card.id === 'red_eyes') {
        state.joeySpeech = 'Ra sân đi, Rồng Đen Mắt Đỏ của ta!!';
      } else if (who === 'ai' && card.id === 'jinzo') {
        state.joeySpeech = 'Người Máy Jinzo! Toàn bộ Bẫy trên sân đều vô hiệu!';
      }

      // Gilford 3 tributes
      if (card.id === 'gilford_lightning' && tributeSlots.length >= 3) {
        const opp = opponentOf(who);
        addLog(state, 'Hiệu ứng Chiến Thần Sấm Sét Gilford quét sạch sân đối thủ!');
        for (let i = 0; i < 5; i++) {
          if (state.players[opp].monsters[i]) destroyMonster(state, opp, i, 'Gilford');
        }
      }

      // Marauding Captain
      if (card.id === 'marauding_captain') {
        const ssIdx = p.hand.findIndex((h) => {
          const c = getCard(h.cardId);
          return isMonster(c) && c.level <= 4;
        });
        if (ssIdx >= 0 && findEmptyMonsterSlot(p) >= 0) {
          const [ssInst] = p.hand.splice(ssIdx, 1);
          placeMonster(state, who, ssInst, 'ATK', true, true);
          addLog(state, `Đội Trưởng Tiên Phong triệu hồi đặc biệt "${getCard(ssInst.cardId).nameVi}"!`);
        }
      }

      checkSummonTraps(state, who, slot, true);
    } else {
      window.SoundFX?.set();
      addLog(state, `${p.name} úp 1 quái thú ở thế Phòng Thủ.`);
    }
    return { ok: true, slot };
  }

  function activateGodObelisk(state, who, slotIdx, tributeSlots = []) {
    const p = state.players[who];
    const m = p.monsters[slotIdx];
    if (!m || !m.faceUp || getCard(m.cardId)?.effectId !== 'god_obelisk') {
      return { ok: false, msg: 'Không phải Thần Hủy Diệt Obelisk.' };
    }
    if (m.usedEffectTurn === state.turnCount) {
      return { ok: false, msg: 'Obelisk đã dùng hiệu ứng lượt này rồi!' };
    }
    const others = p.monsters
      .map((x, i) => (x && i !== slotIdx ? i : -1))
      .filter((i) => i >= 0);
    const chosen = tributeSlots.length >= 2 ? tributeSlots.slice(0, 2) : others.slice(0, 2);
    if (chosen.length < 2) {
      return { ok: false, msg: 'Cần hiến tế 2 quái thú khác trên sân để kích hoạt hiệu ứng Obelisk!' };
    }
    chosen.forEach((idx) => destroyMonster(state, who, idx, 'Hiến tế cho Obelisk'));
    m.usedEffectTurn = state.turnCount;
    m.attacksUsed = 1;
    const oppWho = opponentOf(who);
    for (let i = 0; i < 5; i++) {
      if (state.players[oppWho].monsters[i]) destroyMonster(state, oppWho, i, 'Nắm Đấm Thần Hủy Diệt Obelisk');
    }
    window.SoundFX?.spell();
    addLog(state, `${p.name} kích hoạt hiệu ứng Thần Obelisk: Hiến tế 2 quái thú, quét sạch toàn bộ quái đối thủ!`);
    return { ok: true };
  }

  function changePosition(state, who, slotIdx) {
    const p = state.players[who];
    const m = p.monsters[slotIdx];
    if (!m) return { ok: false, msg: 'Ô trống.' };
    if (m.summonedTurn === state.turnCount) return { ok: false, msg: 'Quái thú mới triệu hồi lượt này chưa thể đổi thế.' };
    if (m.changedPosTurn === state.turnCount) return { ok: false, msg: 'Mỗi quái thú chỉ đổi thế 1 lần mỗi lượt.' };
    if (m.lockPosUntilTurn >= state.turnCount) return { ok: false, msg: 'Quái thú này đang bị khóa đổi thế.' };

    m.changedPosTurn = state.turnCount;
    if (!m.faceUp) {
      m.faceUp = true;
      m.pos = 'ATK';
      window.SoundFX?.summon();
      const card = getCard(m.cardId);
      addLog(state, `${p.name} Lật Triệu Hồi "${card.nameVi}"!`);
      triggerFlipEffect(state, who, slotIdx);
      checkSummonTraps(state, who, slotIdx, false);
    } else {
      m.pos = m.pos === 'ATK' ? 'DEF' : 'ATK';
      window.SoundFX?.set();
      addLog(state, `${getCard(m.cardId).nameVi} chuyển sang thế ${m.pos === 'ATK' ? 'Tấn Công' : 'Phòng Thủ'}.`);
    }
    return { ok: true };
  }

  function triggerFlipEffect(state, who, slotIdx) {
    const m = state.players[who].monsters[slotIdx];
    if (!m || m.isToken) return;
    const card = getCard(m.cardId);
    const oppWho = opponentOf(who);
    const opp = state.players[oppWho];

    if (card.effectId === 'flip_destroy_1') {
      const targetIdx = opp.monsters.findIndex(Boolean);
      if (targetIdx >= 0) {
        // Chọn quái mạnh nhất của đối thủ
        let best = targetIdx;
        for (let i = 0; i < 5; i++) {
          if (opp.monsters[i] && getMonsterAtk(state, oppWho, i) > getMonsterAtk(state, oppWho, best)) best = i;
        }
        addLog(state, `Hiệu ứng LẬT của ${card.nameVi}!`);
        destroyMonster(state, oppWho, best, 'Bọ Ăn Thịt Người');
      }
    } else if (card.effectId === 'flip_recover_spell') {
      const p = state.players[who];
      const spIdx = p.graveyard.findIndex((g) => getCard(g.cardId).cardType === 'spell');
      if (spIdx >= 0) {
        const [sp] = p.graveyard.splice(spIdx, 1);
        p.hand.push(sp);
        addLog(state, `Phù Thủy Niềm Tin lấy lại "${getCard(sp.cardId).nameVi}" từ Mộ lên tay!`);
      }
    } else if (card.effectId === 'flip_bounce_2' || card.effectId === 'flip_bounce_1') {
      const limit = card.effectId === 'flip_bounce_1' ? 1 : 2;
      let bounced = 0;
      for (let i = 0; i < 5 && bounced < limit; i++) {
        const om = opp.monsters[i];
        if (om) {
          opp.monsters[i] = null;
          if (!om.isToken) opp.hand.push({ uid: om.uid, cardId: om.cardId });
          bounced++;
        }
      }
      if (bounced > 0) addLog(state, `${card.nameVi} đẩy ${bounced} quái thú đối thủ về lại tay!`);
    } else if (card.effectId === 'flip_draw_1') {
      drawCard(state, who);
      addLog(state, `Hiệu ứng LẬT của ${card.nameVi}: Rút thêm 1 lá bài!`);
    } else if (card.effectId === 'flip_destroy_st') {
      const stIdx = opp.spellTraps.findIndex(Boolean);
      if (stIdx >= 0) {
        const dead = opp.spellTraps[stIdx];
        opp.spellTraps[stIdx] = null;
        opp.graveyard.push({ uid: dead.uid, cardId: dead.cardId });
        addLog(state, `Hiệu ứng LẬT của ${card.nameVi} phá hủy 1 Bài Phép/Bẫy đối thủ!`);
      }
    } else if (card.effectId === 'flip_morphing_jar') {
      addLog(state, `${card.nameVi} kích hoạt! Hai người chơi bỏ toàn bộ bài trên tay và rút 5 lá mới!`);
      [state.players.player, state.players.ai].forEach((side) => {
        while (side.hand.length > 0) side.graveyard.push(side.hand.pop());
      });
      for (let k = 0; k < 5; k++) {
        drawCard(state, 'player', true);
        drawCard(state, 'ai', true);
      }
    } else if (card.effectId === 'flip_cyber_jar') {
      addLog(state, `Bình Thần Kỳ Cyber phát nổ! Toàn bộ quái thú trên sân bị phá hủy!`);
      for (let i = 0; i < 5; i++) {
        if (state.players.player.monsters[i]) destroyMonster(state, 'player', i, 'Cyber Jar');
        if (state.players.ai.monsters[i]) destroyMonster(state, 'ai', i, 'Cyber Jar');
      }
      drawCard(state, 'player');
      drawCard(state, 'player');
      drawCard(state, 'ai');
      drawCard(state, 'ai');
    }
  }

  function activateTimeWizard(state, who, slotIdx) {
    const p = state.players[who];
    const m = p.monsters[slotIdx];
    if (!m || m.cardId !== 'time_wizard' || !m.faceUp) return { ok: false, msg: 'Không hợp lệ.' };
    if (m.usedEffectTurn === state.turnCount) return { ok: false, msg: 'Pháp Sư Thời Gian đã dùng hiệu ứng lượt này rồi!' };
    m.usedEffectTurn = state.turnCount;

    window.SoundFX?.coin();
    const heads = Math.random() < 0.5;
    const oppWho = opponentOf(who);
    if (heads) {
      addLog(state, `Pháp Sư Thời Gian tung đồng xu: TRÚNG! Toàn bộ quái thú đối thủ bị hóa già và phá hủy!`);
      if (who === 'ai') state.joeySpeech = 'Ăn may đỉnh cao! Pháp Sư Thời Gian tung đồng xu trúng phóc!';
      for (let i = 0; i < 5; i++) {
        if (state.players[oppWho].monsters[i]) destroyMonster(state, oppWho, i, 'Pháp Sư Thời Gian');
      }
      // Tiến hóa Rồng Con -> Rồng Ngàn Năm
      const babyIdx = p.monsters.findIndex((x) => x && x.faceUp && x.cardId === 'baby_dragon');
      if (babyIdx >= 0) {
        const baby = p.monsters[babyIdx];
        p.graveyard.push({ uid: baby.uid, cardId: baby.cardId });
        p.monsters[babyIdx] = {
          uid: nextUid(),
          cardId: 'thousand_dragon',
          pos: 'ATK',
          faceUp: true,
          summonedTurn: state.turnCount,
          changedPosTurn: state.turnCount,
          attacksUsed: 0,
          tempAtk: 0,
          tempDef: 0,
          equipAtk: 0,
          equipDef: 0,
          lockPosUntilTurn: 0,
          usedEffectTurn: 0
        };
        window.SoundFX?.summon();
        addLog(state, 'Rồng Con tiến hóa thành "Rồng Ngàn Năm" (ATK 2400)!');
      }
    } else {
      let dmg = 0;
      for (let i = 0; i < 5; i++) {
        if (p.monsters[i]) {
          dmg += Math.floor(getMonsterAtk(state, who, i) / 2);
          destroyMonster(state, who, i, 'Pháp Sư Thời Gian thất bại');
        }
      }
      addLog(state, `Pháp Sư Thời Gian tung đồng xu: TRƯỢT! ${p.name} mất toàn bộ quái và nhận ${dmg} sát thương!`);
      if (who === 'ai') state.joeySpeech = 'Ối dào ơi! Xui quá đi mất!';
      dealDamage(state, who, dmg);
    }
    return { ok: true, heads };
  }

  function setSpellTrap(state, who, handIdx) {
    const p = state.players[who];
    const slot = findEmptySTSlot(p);
    if (slot < 0) return { ok: false, msg: 'Hàng Phép/Bẫy đã đầy (tối đa 5 lá)!' };
    const [inst] = p.hand.splice(handIdx, 1);
    p.spellTraps[slot] = {
      uid: inst.uid,
      cardId: inst.cardId,
      faceUp: false,
      setTurn: state.turnCount,
      targetUid: null,
      counter: 0
    };
    window.SoundFX?.set();
    addLog(state, `${p.name} úp 1 lá Phép/Bẫy.`);
    return { ok: true, slot };
  }

  function activateSpell(state, who, handIdx, targetInfo = {}) {
    const p = state.players[who];
    const oppWho = opponentOf(who);
    const opp = state.players[oppWho];
    const inst = p.hand[handIdx];
    if (!inst) return { ok: false, msg: 'Không tìm thấy lá bài.' };
    const card = getCard(inst.cardId);

    const eff = card.effectId;
    const isEquip = eff === 'equip_united' || eff === 'equip_mage_power' || /^equip_atk_\d+$/.test(eff || '');

    // Kiểm tra điều kiện trước khi tiêu thụ bài
    if (eff === 'monster_reborn' || card.id === 'monster_reborn') {
      const allGrave = [...p.graveyard, ...opp.graveyard].filter((g) => isMonster(getCard(g.cardId)));
      if (allGrave.length === 0) return { ok: false, msg: 'Không có quái thú nào trong Mộ để hồi sinh!' };
      if (findEmptyMonsterSlot(p) < 0) return { ok: false, msg: 'Sân quái thú đã đầy!' };
    }
    if (eff === 'premature_burial' || card.id === 'premature_burial') {
      if (p.lp <= 800) return { ok: false, msg: 'Không đủ 800 LP!' };
      if (!p.graveyard.some((g) => isMonster(getCard(g.cardId)))) return { ok: false, msg: 'Mộ của bạn không có quái thú!' };
      if (findEmptyMonsterSlot(p) < 0) return { ok: false, msg: 'Sân quái thú đã đầy!' };
    }
    if (isEquip) {
      if (!p.monsters.some((m) => m && m.faceUp)) return { ok: false, msg: 'Cần có ít nhất 1 quái thú ngửa trên sân để trang bị!' };
      if (findEmptySTSlot(p) < 0) return { ok: false, msg: 'Hàng Phép/Bẫy đã đầy!' };
    }
    if (eff === 'change_of_heart' || card.id === 'change_of_heart') {
      if (!opp.monsters.some(Boolean) || findEmptyMonsterSlot(p) < 0) {
        return { ok: false, msg: 'Không có quái thú đối thủ hoặc sân bạn đã đầy!' };
      }
    }
    if (eff === 'mst' || card.id === 'mst') {
      if (!opp.spellTraps.some(Boolean)) return { ok: false, msg: 'Đối thủ không có Bài Phép/Bẫy nào trên sân!' };
    }
    if (eff === 'fissure' || eff === 'smashing_ground' || card.id === 'fissure' || card.id === 'smashing_ground') {
      if (!opp.monsters.some((m) => m && m.faceUp)) return { ok: false, msg: 'Đối thủ không có quái thú ngửa!' };
    }
    if (eff === 'destroy_monster_1') {
      if (!opp.monsters.some(Boolean)) return { ok: false, msg: 'Đối thủ không có quái thú nào!' };
    }
    if (eff === 'nobleman' || card.id === 'nobleman_crossout') {
      if (!opp.monsters.some((m) => m && !m.faceUp)) return { ok: false, msg: 'Đối thủ không có quái thú úp!' };
    }
    if (/^boost_temp_\d+$/.test(eff || '')) {
      if (!p.monsters.some((m) => m && m.faceUp)) return { ok: false, msg: 'Cần có ít nhất 1 quái thú ngửa trên sân!' };
    }

    p.hand.splice(handIdx, 1);
    window.SoundFX?.spell();
    window.DuelFX3D?.playSpellTrapFX('SPELL', card.id);
    addLog(state, `${p.name} kích hoạt Bài Phép "${card.nameVi}"!`);

    switch (eff) {
      case 'draw_1':
        drawCard(state, who);
        p.graveyard.push(inst);
        break;

      case 'upstart_goblin':
        drawCard(state, who);
        opp.lp += 1000;
        addLog(state, `${opp.name} được cộng 1000 LP từ hiệu ứng "${card.nameVi}".`);
        p.graveyard.push(inst);
        break;

      case 'draw_2':
        drawCard(state, who);
        drawCard(state, who);
        p.graveyard.push(inst);
        break;

      case 'card_destruction': {
        const pCnt = p.hand.length;
        const oCnt = opp.hand.length;
        while (p.hand.length > 0) p.graveyard.push(p.hand.pop());
        while (opp.hand.length > 0) opp.graveyard.push(opp.hand.pop());
        for (let k = 0; k < pCnt; k++) drawCard(state, who, true);
        for (let k = 0; k < oCnt; k++) drawCard(state, oppWho, true);
        addLog(state, `Cả hai người chơi bỏ toàn bộ bài trên tay và rút lại số lá tương ứng!`);
        p.graveyard.push(inst);
        break;
      }

      case 'giant_trunade': {
        [p, opp].forEach((side) => {
          for (let i = 0; i < 5; i++) {
            const st = side.spellTraps[i];
            if (st) {
              side.spellTraps[i] = null;
              side.hand.push({ uid: st.uid, cardId: st.cardId });
            }
          }
        });
        addLog(state, 'Cơn Lốc Khổng Lồ đẩy toàn bộ Phép/Bẫy trên sân về tay chủ sở hữu!');
        p.graveyard.push(inst);
        break;
      }

      case 'destroy_monster_1': {
        let tIdx = targetInfo.monsterSlot;
        if (tIdx === undefined || !opp.monsters[tIdx]) {
          tIdx = opp.monsters.findIndex(Boolean);
        }
        if (tIdx >= 0) destroyMonster(state, oppWho, tIdx, card.nameVi);
        p.graveyard.push(inst);
        break;
      }

      case 'graceful_charity': {
        drawCard(state, who);
        drawCard(state, who);
        drawCard(state, who);
        // Bỏ 2 lá yếu nhất nếu AI hoặc tự động chọn nếu cần, hoặc mở prompt cho player
        if (who === 'ai' || targetInfo.autoDiscard) {
          for (let d = 0; d < 2 && p.hand.length > 0; d++) {
            const [disc] = p.hand.splice(0, 1);
            p.graveyard.push(disc);
          }
          addLog(state, `${p.name} bỏ 2 lá bài xuống Mộ.`);
        } else {
          state.pendingAction = { type: 'DISCARD_HAND', count: 2, sourceName: card.nameVi };
        }
        p.graveyard.push(inst);
        break;
      }

      case 'dark_hole':
        for (let i = 0; i < 5; i++) {
          if (p.monsters[i]) destroyMonster(state, who, i, 'Hố Đen');
          if (opp.monsters[i]) destroyMonster(state, oppWho, i, 'Hố Đen');
        }
        p.graveyard.push(inst);
        break;

      case 'raigeki':
        for (let i = 0; i < 5; i++) {
          if (opp.monsters[i]) destroyMonster(state, oppWho, i, 'Raigeki');
        }
        p.graveyard.push(inst);
        break;

      case 'feather_duster':
        for (let i = 0; i < 5; i++) {
          if (opp.spellTraps[i]) {
            opp.graveyard.push({ uid: opp.spellTraps[i].uid, cardId: opp.spellTraps[i].cardId });
            opp.spellTraps[i] = null;
          }
        }
        addLog(state, `Toàn bộ Phép/Bẫy của ${opp.name} bị quét sạch!`);
        p.graveyard.push(inst);
        break;

      case 'heavy_storm':
        [p, opp].forEach((side) => {
          for (let i = 0; i < 5; i++) {
            if (side.spellTraps[i]) {
              side.graveyard.push({ uid: side.spellTraps[i].uid, cardId: side.spellTraps[i].cardId });
              side.spellTraps[i] = null;
            }
          }
        });
        addLog(state, 'Bão Tố Dữ Dội phá hủy toàn bộ Phép/Bẫy trên sân!');
        p.graveyard.push(inst);
        break;

      case 'mst': {
        const idx = targetInfo.stSlot !== undefined ? targetInfo.stSlot : opp.spellTraps.findIndex(Boolean);
        if (idx >= 0 && opp.spellTraps[idx]) {
          const dead = opp.spellTraps[idx];
          opp.spellTraps[idx] = null;
          opp.graveyard.push({ uid: dead.uid, cardId: dead.cardId });
          addLog(state, `Cuồng Phong Không Gian phá hủy 1 lá Phép/Bẫy của ${opp.name}!`);
        }
        p.graveyard.push(inst);
        break;
      }

      case 'fissure': {
        let minIdx = -1;
        let minAtk = Infinity;
        for (let i = 0; i < 5; i++) {
          if (opp.monsters[i] && opp.monsters[i].faceUp) {
            const a = getMonsterAtk(state, oppWho, i);
            if (a < minAtk) {
              minAtk = a;
              minIdx = i;
            }
          }
        }
        if (minIdx >= 0) destroyMonster(state, oppWho, minIdx, 'Vết Nứt Tử Thần');
        p.graveyard.push(inst);
        break;
      }

      case 'smashing_ground': {
        let maxIdx = -1;
        let maxDef = -1;
        for (let i = 0; i < 5; i++) {
          if (opp.monsters[i] && opp.monsters[i].faceUp) {
            const d = getMonsterDef(state, oppWho, i);
            if (d > maxDef) {
              maxDef = d;
              maxIdx = i;
            }
          }
        }
        if (maxIdx >= 0) destroyMonster(state, oppWho, maxIdx, 'Đập Nát Mặt Đất');
        p.graveyard.push(inst);
        break;
      }

      case 'nobleman': {
        const idx = opp.monsters.findIndex((m) => m && !m.faceUp);
        if (idx >= 0) destroyMonster(state, oppWho, idx, 'Ám Sát Quái Úp');
        p.graveyard.push(inst);
        break;
      }

      case 'swords_light': {
        for (let i = 0; i < 5; i++) {
          if (opp.monsters[i] && !opp.monsters[i].faceUp) {
            opp.monsters[i].faceUp = true;
            triggerFlipEffect(state, oppWho, i);
          }
        }
        opp.swordsTurnsLeft = 3;
        const slot = findEmptySTSlot(p);
        if (slot >= 0) {
          p.spellTraps[slot] = { uid: inst.uid, cardId: inst.cardId, faceUp: true, setTurn: state.turnCount, counter: 3 };
        } else {
          p.graveyard.push(inst);
        }
        addLog(state, `${opp.name} bị khóa tấn công trong 3 lượt!`);
        break;
      }

      case 'scapegoat': {
        let count = 0;
        for (let i = 0; i < 4; i++) {
          if (findEmptyMonsterSlot(p) >= 0) {
            placeMonster(
              state,
              who,
              { uid: nextUid(), cardId: 'baby_dragon', isToken: true },
              'DEF',
              true,
              true
            );
            count++;
          }
        }
        addLog(state, `Triệu hồi ${count} Cừu Thế Mạng (DEF 0) phòng thủ!`);
        p.graveyard.push(inst);
        break;
      }

      case 'graceful_dice': {
        const roll = Math.floor(Math.random() * 6) + 1;
        const boost = roll * 100;
        window.SoundFX?.coin();
        for (let i = 0; i < 5; i++) {
          if (p.monsters[i] && p.monsters[i].faceUp) {
            p.monsters[i].tempAtk += boost;
            p.monsters[i].tempDef += boost;
          }
        }
        addLog(state, `Xúc Xắc Thiên Thần ra ${roll} điểm! Quái thú của ${p.name} tăng +${boost} ATK/DEF!`);
        p.graveyard.push(inst);
        break;
      }

      case 'monster_reborn': {
        let target = null;
        if (targetInfo.graveOwner && targetInfo.graveIdx !== undefined) {
          const gSide = state.players[targetInfo.graveOwner];
          [target] = gSide.graveyard.splice(targetInfo.graveIdx, 1);
        } else {
          // Lấy quái ATK cao nhất trong cả 2 mộ
          let bestOwner = null;
          let bestIdx = -1;
          let bestAtk = -1;
          ['player', 'ai'].forEach((sideName) => {
            state.players[sideName].graveyard.forEach((g, idx) => {
              const c = getCard(g.cardId);
              if (isMonster(c) && c.atk > bestAtk) {
                bestAtk = c.atk;
                bestOwner = sideName;
                bestIdx = idx;
              }
            });
          });
          if (bestOwner) {
            [target] = state.players[bestOwner].graveyard.splice(bestIdx, 1);
          }
        }
        if (target) {
          placeMonster(state, who, target, 'ATK', true, true);
          window.SoundFX?.summon();
          addLog(state, `${p.name} hồi sinh "${getCard(target.cardId).nameVi}"!`);
        }
        p.graveyard.push(inst);
        break;
      }

      case 'premature_burial': {
        dealDamage(state, who, 800);
        let bestIdx = -1;
        let bestAtk = -1;
        p.graveyard.forEach((g, idx) => {
          const c = getCard(g.cardId);
          if (isMonster(c) && c.atk > bestAtk) {
            bestAtk = c.atk;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0) {
          const [target] = p.graveyard.splice(bestIdx, 1);
          placeMonster(state, who, target, 'ATK', true, true);
          addLog(state, `${p.name} trả 800 LP để hồi sinh "${getCard(target.cardId).nameVi}"!`);
        }
        p.graveyard.push(inst);
        break;
      }

      case 'change_of_heart': {
        let tSlot = targetInfo.monsterSlot;
        if (tSlot === undefined || !opp.monsters[tSlot]) {
          tSlot = opp.monsters.findIndex(Boolean);
        }
        if (tSlot >= 0) {
          const stolen = opp.monsters[tSlot];
          opp.monsters[tSlot] = null;
          const mySlot = findEmptyMonsterSlot(p);
          if (mySlot >= 0) {
            stolen.stolenFrom = oppWho;
            stolen.faceUp = true;
            p.monsters[mySlot] = stolen;
            addLog(state, `${p.name} chiếm quyền điều khiển "${getCard(stolen.cardId).nameVi}" trong lượt này!`);
          }
        }
        p.graveyard.push(inst);
        break;
      }

      case 'polymerization': {
        const result = tryFusion(state, who);
        if (!result) {
          addLog(state, 'Không đủ nguyên liệu dung hợp phù hợp trên tay hoặc sân.');
        }
        p.graveyard.push(inst);
        break;
      }

      case 'equip_atk_1000':
      case 'equip_united':
      case 'equip_mage_power':
      default: {
        const equipM = eff?.match(/^equip_atk_(\d+)$/);
        const healM = eff?.match(/^heal_lp_(\d+)$/);
        const burnM = eff?.match(/^burn_lp_(\d+)$/);
        const boostM = eff?.match(/^boost_temp_(\d+)$/);

        if (equipM || eff === 'equip_united' || eff === 'equip_mage_power') {
          let mSlot = targetInfo.monsterSlot;
          if (mSlot === undefined || !p.monsters[mSlot] || !p.monsters[mSlot].faceUp) {
            mSlot = p.monsters.findIndex((m) => m && m.faceUp);
          }
          const targetM = p.monsters[mSlot];
          if (targetM.cardId === 'gearfried') {
            addLog(state, 'Kiếm Sĩ Sắt Gearfried phá hủy ngay Bài Trang Bị!');
            p.graveyard.push(inst);
          } else {
            const stCount = p.spellTraps.filter(Boolean).length + 1;
            const bonus = equipM
              ? Number(equipM[1])
              : eff === 'equip_united'
              ? p.monsters.filter((m) => m && m.faceUp).length * 800
              : stCount * 500;
            targetM.equipAtk += bonus;
            if (eff === 'equip_united' || eff === 'equip_mage_power') targetM.equipDef += bonus;
            const stSlot = findEmptySTSlot(p);
            if (stSlot >= 0) {
              p.spellTraps[stSlot] = { uid: inst.uid, cardId: inst.cardId, faceUp: true, setTurn: state.turnCount, targetUid: targetM.uid };
            }
            addLog(state, `${getCard(targetM.cardId).nameVi} được trang bị ${card.nameVi} (+${bonus} ATK)!`);
          }
        } else if (healM) {
          const val = Number(healM[1]);
          p.lp += val;
          addLog(state, `${p.name} được hồi +${val} LP!`);
          p.graveyard.push(inst);
        } else if (burnM) {
          const val = Number(burnM[1]);
          addLog(state, `${card.nameVi} gây ${val} sát thương trực tiếp cho ${opp.name}!`);
          dealDamage(state, oppWho, val);
          p.graveyard.push(inst);
        } else if (boostM) {
          const val = Number(boostM[1]);
          let mSlot = targetInfo.monsterSlot;
          if (mSlot === undefined || !p.monsters[mSlot] || !p.monsters[mSlot].faceUp) {
            mSlot = p.monsters.findIndex((m) => m && m.faceUp);
          }
          if (mSlot >= 0 && p.monsters[mSlot]) {
            p.monsters[mSlot].tempAtk += val;
            addLog(state, `${getCard(p.monsters[mSlot].cardId).nameVi} tăng +${val} ATK đến hết lượt!`);
          }
          p.graveyard.push(inst);
        } else {
          p.graveyard.push(inst);
        }
      }
    }

    return { ok: true };
  }

  function activateTrapFromField(state, who, stSlot) {
    if (isTrapNegated(state)) return { ok: false, msg: 'Người Máy Jinzo đang vô hiệu hóa toàn bộ Bài Bẫy!' };
    const p = state.players[who];
    const oppWho = opponentOf(who);
    const opp = state.players[oppWho];
    const st = p.spellTraps[stSlot];
    if (!st || st.faceUp) return { ok: false, msg: 'Không hợp lệ.' };
    if (st.setTurn >= state.turnCount) return { ok: false, msg: 'Bài Bẫy úp cần chờ qua lượt sau mới có thể kích hoạt!' };

    const card = getCard(st.cardId);
    const eff = card.effectId;
    p.spellTraps[stSlot] = null;
    p.graveyard.push({ uid: st.uid, cardId: st.cardId });
    window.SoundFX?.trap();
    addLog(state, `${p.name} kích hoạt Bài Bẫy "${card.nameVi}"!`);

    if (eff === 'draw_1') {
      drawCard(state, who);
    } else if (eff === 'mst') {
      const idx = opp.spellTraps.findIndex(Boolean);
      if (idx >= 0) {
        const dead = opp.spellTraps[idx];
        opp.spellTraps[idx] = null;
        opp.graveyard.push({ uid: dead.uid, cardId: dead.cardId });
        addLog(state, `${card.nameVi} phá hủy 1 Bài Phép/Bẫy của ${opp.name}!`);
      }
    } else if (eff === 'call_haunted' || eff === 'monster_reborn') {
      const gIdx = p.graveyard.findIndex((g) => isMonster(getCard(g.cardId)));
      if (gIdx >= 0 && findEmptyMonsterSlot(p) >= 0) {
        const [rev] = p.graveyard.splice(gIdx, 1);
        placeMonster(state, who, rev, 'ATK', true, true);
        window.SoundFX?.summon();
        addLog(state, `${card.nameVi} hồi sinh "${getCard(rev.cardId).nameVi}" từ Mộ!`);
      }
    } else if (eff === 'ring_destruction') {
      let best = -1;
      let bestAtk = -1;
      opp.monsters.forEach((m, i) => {
        if (m && m.faceUp && !getCard(m.cardId)?.isGod) {
          const a = getMonsterAtk(state, oppWho, i);
          if (a > bestAtk) {
            bestAtk = a;
            best = i;
          }
        }
      });
      if (best >= 0) {
        const baseAtk = getCard(opp.monsters[best].cardId).atk;
        destroyMonster(state, oppWho, best, card.nameVi);
        dealDamage(state, oppWho, baseAtk);
        dealDamage(state, who, baseAtk);
      }
    } else if (eff === 'ceasefire') {
      let effCount = 0;
      [p, opp].forEach((side) => {
        side.monsters.forEach((m) => {
          if (m) {
            m.faceUp = true;
            if (!m.isToken && getCard(m.cardId)?.cardType === 'effect') effCount++;
          }
        });
      });
      const dmg = effCount * 500;
      if (dmg > 0) dealDamage(state, oppWho, dmg);
      addLog(state, `Lệnh Ngừng Bắn lật ngửa toàn bộ quái thú, gây ${dmg} sát thương cho ${opp.name}!`);
    } else {
      const burnM = eff?.match(/^burn_lp_(\d+)$/);
      const healM = eff?.match(/^heal_lp_(\d+)$/);
      const boostM = eff?.match(/^boost_temp_(\d+)$/);
      if (burnM) dealDamage(state, oppWho, Number(burnM[1]));
      if (healM) p.lp += Number(healM[1]);
      if (boostM) {
        const mSlot = p.monsters.findIndex((m) => m && m.faceUp);
        if (mSlot >= 0) p.monsters[mSlot].tempAtk += Number(boostM[1]);
      }
    }
    return { ok: true };
  }

  function tryFusion(state, who) {
    const p = state.players[who];
    if (findEmptyMonsterSlot(p) < 0 && !p.monsters.some(Boolean)) return false;

    const allMaterials = [
      ...p.hand.map((h, i) => ({ src: 'hand', idx: i, cardId: h.cardId, uid: h.uid })),
      ...p.monsters.map((m, i) => (m && !m.isToken ? { src: 'field', idx: i, cardId: m.cardId, uid: m.uid } : null)).filter(Boolean)
    ];

    for (const fusionId of p.extraDeck) {
      const fCard = getCard(fusionId);
      if (!fCard || !Array.isArray(fCard.fusionMaterials) || fCard.fusionMaterials.length < 2) continue;

      const picks = [];
      const usedUids = new Set();
      let allMatched = true;
      for (const reqMat of fCard.fusionMaterials) {
        const found = allMaterials.find((x) => {
          if (usedUids.has(x.uid)) return false;
          if (reqMat === 'any_warrior') return getCard(x.cardId)?.subType === 'Chiến Binh';
          if (reqMat === 'any_fire') return getCard(x.cardId)?.attribute === 'FIRE' || x.cardId === 'rocket_warrior';
          return x.cardId === reqMat;
        });
        if (!found) {
          allMatched = false;
          break;
        }
        usedUids.add(found.uid);
        picks.push(found);
      }
      if (!allMatched) continue;

      // Tiêu thụ nguyên liệu (xóa từ chỉ số lớn đến nhỏ ở tay để không lệch index)
      const handPicks = picks.filter((x) => x.src === 'hand').sort((a, b) => b.idx - a.idx);
      const fieldPicks = picks.filter((x) => x.src === 'field');
      handPicks.forEach((item) => {
        const [rem] = p.hand.splice(item.idx, 1);
        p.graveyard.push(rem);
      });
      fieldPicks.forEach((item) => destroyMonster(state, who, item.idx, 'Dung hợp'));

      const edIdx = p.extraDeck.indexOf(fusionId);
      p.extraDeck.splice(edIdx, 1);
      const fSlot = placeMonster(state, who, { uid: nextUid(), cardId: fusionId }, 'ATK', true, true);
      window.SoundFX?.summon();
      if (fSlot >= 0) window.DuelFX3D?.playSummonFX(who, fSlot, fCard);
      addLog(state, `Triệu hồi Dung hợp thành công: "${fCard.nameVi}" (ATK ${fCard.atk})!`);
      return true;
    }
    return false;
  }

  // Thực hiện tấn công
  function declareAttack(state, attackerWho, attackerSlot, targetSlot = null) {
    if (state.turnCount === 1) return { ok: false, msg: 'Lượt đầu tiên của trận đấu không được tấn công!' };
    if (state.phase !== 'BATTLE') return { ok: false, msg: 'Chỉ có thể tấn công trong Battle Phase!' };

    const p = state.players[attackerWho];
    const oppWho = opponentOf(attackerWho);
    const opp = state.players[oppWho];

    if (p.swordsTurnsLeft > 0) {
      return { ok: false, msg: `Thanh Kiếm Ánh Sáng đang khóa tấn công (còn ${p.swordsTurnsLeft} lượt)!` };
    }

    const atkMon = p.monsters[attackerSlot];
    if (!atkMon || !atkMon.faceUp || atkMon.pos !== 'ATK') {
      return { ok: false, msg: 'Quái thú phải ở thế Tấn Công ngửa mới có thể đánh!' };
    }

    const atkCard = getCard(atkMon.cardId);
    const maxAttacks = atkCard.effectId === 'double_attack' ? 2 : 1;
    if (atkMon.attacksUsed >= maxAttacks) {
      return { ok: false, msg: 'Quái thú này đã hết lượt tấn công trong Battle Phase!' };
    }

    // Panther Warrior cost
    if (atkCard.effectId === 'panther_cost') {
      const otherIdx = p.monsters.findIndex((m, idx) => m && idx !== attackerSlot);
      if (otherIdx < 0) {
        return { ok: false, msg: 'Chiến Binh Báo Đen cần hiến tế 1 quái thú khác trên sân để tấn công!' };
      }
      const sacCard = p.monsters[otherIdx].isToken ? 'Cừu Thế Mạng' : getCard(p.monsters[otherIdx].cardId).nameVi;
      destroyMonster(state, attackerWho, otherIdx, 'Chi phí Chiến Binh Báo Đen');
      state.joeySpeech = `⚔️ ${atkCard.nameVi} hiến tế "${sacCard}" để tung đòn tấn công!`;
    }

    const oppHasMonsters = opp.monsters.some(Boolean);
    if (oppHasMonsters && targetSlot === null) {
      return { ok: false, msg: 'Đối thủ vẫn còn quái thú trên sân, hãy chọn mục tiêu!' };
    }
    if (!oppHasMonsters && targetSlot !== null) {
      targetSlot = null;
    }
    if (targetSlot === null && atkCard.effectId === 'zombyra') {
      return { ok: false, msg: 'Hiệp Sĩ Bóng Đêm Zombyra không thể tấn công trực tiếp vào LP đối thủ!' };
    }

    atkMon.attacksUsed++;
    window.SoundFX?.attack();
    window.DuelFX3D?.playAttackFX(attackerWho, attackerSlot, oppWho, targetSlot, atkCard.attribute);

    // Kiểm tra Bài Bẫy phản công của đối thủ
    if (!isTrapNegated(state)) {
      const trapResult = triggerAttackTraps(state, oppWho, attackerWho, attackerSlot);
      if (trapResult === 'STOPPED') {
        return { ok: true, stopped: true };
      }
    }

    // Kuriboh khi tấn công trực tiếp
    if (targetSlot === null) {
      const kuriIdx = opp.hand.findIndex((h) => h.cardId === 'kuriboh');
      if (kuriIdx >= 0 && (oppWho === 'ai' || true)) {
        const [kuri] = opp.hand.splice(kuriIdx, 1);
        opp.graveyard.push(kuri);
        addLog(state, `${opp.name} bỏ "Quả Cầu Lông Kuriboh" từ trên tay! Sát thương về 0!`);
        if (oppWho === 'ai') state.joeySpeech = 'Hên quá! Có Kuriboh đỡ đòn hộ rồi!';
        return { ok: true };
      }
    }

    let atkPower = getMonsterAtk(state, attackerWho, attackerSlot);

    // Injection Fairy Lily boost
    if (atkCard.id === 'injection_fairy_lily' && p.lp > 2000) {
      p.lp -= 2000;
      atkPower += 3000;
      addLog(state, `${p.name} trả 2000 LP kích hoạt Tiên Nữ Lily (+3000 ATK)!`);
    }

    if (targetSlot === null) {
      // Tấn công trực tiếp
      if (!opp.wabokuActive) {
        addLog(state, `${atkCard.nameVi} tấn công trực tiếp gây ${atkPower} sát thương!`);
        dealDamage(state, oppWho, atkPower);
      } else {
        addLog(state, `${atkCard.nameVi} tấn công nhưng Khiên Hòa Bình Waboku chặn toàn bộ sát thương!`);
      }
    } else {
      const defMon = opp.monsters[targetSlot];
      if (!defMon) return { ok: true };
      const defCard = defMon.isToken ? { nameVi: 'Cừu Thế Mạng', atk: 0, def: 0 } : getCard(defMon.cardId);

      // Lật ngửa nếu đang úp
      let justFlipped = false;
      if (!defMon.faceUp) {
        defMon.faceUp = true;
        justFlipped = true;
        addLog(state, `${defCard.nameVi} bị lật ngửa!`);
      }

      const isRocket = atkCard.id === 'rocket_warrior';
      if (isRocket) {
        defMon.tempAtk -= 500;
        addLog(state, `Chiến Binh Tên Lửa giảm 500 ATK của ${defCard.nameVi}!`);
      }

      if (defMon.pos === 'ATK') {
        const defPower = getMonsterAtk(state, oppWho, targetSlot);
        if (atkPower > defPower) {
          const diff = atkPower - defPower;
          destroyMonster(state, oppWho, targetSlot, 'Chiến đấu');
          state.joeySpeech = `⚔️ ${atkCard.nameVi} (ATK ${atkPower}) tiêu diệt ${defCard.nameVi} (ATK ${defPower})!`;
          if (!opp.wabokuActive) {
            addLog(state, `${atkCard.nameVi} tiêu diệt ${defCard.nameVi}, gây ${diff} sát thương!`);
            dealDamage(state, oppWho, diff);
          }
        } else if (atkPower < defPower) {
          const diff = defPower - atkPower;
          if (!isRocket && !p.wabokuActive) {
            destroyMonster(state, attackerWho, attackerSlot, 'Phản công');
            state.joeySpeech = `💥 ${atkCard.nameVi} (ATK ${atkPower}) thua ${defCard.nameVi} (ATK ${defPower}) và bị phá hủy!`;
            addLog(state, `${atkCard.nameVi} thua ${defCard.nameVi}, ${p.name} nhận ${diff} sát thương!`);
            dealDamage(state, attackerWho, diff);
          } else {
            addLog(state, `Chiến Binh Tên Lửa miễn nhiễm phá hủy và sát thương!`);
          }
        } else {
          if (!isRocket) destroyMonster(state, attackerWho, attackerSlot, 'Hòa trận');
          destroyMonster(state, oppWho, targetSlot, 'Hòa trận');
          state.joeySpeech = `💥 ${atkCard.nameVi} và ${defCard.nameVi} cùng ATK ${atkPower} — cả hai cùng bị phá hủy!`;
          addLog(state, `${atkCard.nameVi} và ${defCard.nameVi} cùng bị phá hủy!`);
        }
      } else {
        // Đánh vào thế Phòng Thủ
        const defPower = getMonsterDef(state, oppWho, targetSlot);
        if (atkPower > defPower) {
          destroyMonster(state, oppWho, targetSlot, 'Chiến đấu');
          if ((atkCard.effectId === 'spear_pierce' || atkCard.effectId === 'pierce_damage') && !opp.wabokuActive) {
            const pierce = atkPower - defPower;
            addLog(state, `${atkCard.nameVi} xuyên giáp gây ${pierce} sát thương!`);
            dealDamage(state, oppWho, pierce);
          } else {
            addLog(state, `${atkCard.nameVi} phá hủy ${defCard.nameVi} đang phòng thủ.`);
          }
        } else if (atkPower < defPower) {
          const diff = defPower - atkPower;
          if (!isRocket && !p.wabokuActive) {
            addLog(state, `${atkCard.nameVi} không xuyên nổi phòng thủ ${defCard.nameVi}, ${p.name} nhận ${diff} sát thương!`);
            dealDamage(state, attackerWho, diff);
          }
        } else {
          addLog(state, `Tấn công hòa với phòng thủ của ${defCard.nameVi}.`);
        }
      }

      // Kích hoạt Flip Effect nếu còn sống hoặc theo luật sau Damage Step
      if (justFlipped && opp.monsters[targetSlot]) {
        triggerFlipEffect(state, oppWho, targetSlot);
      } else if (justFlipped && !opp.monsters[targetSlot]) {
        // Trong Yu-Gi-Oh!, Flip Effect vẫn kích hoạt kể cả khi quái bị tiêu diệt sau chiến đấu
        if (defCard.effectId === 'flip_destroy_1') {
          const alive = p.monsters.findIndex(Boolean);
          if (alive >= 0) {
            const victim = p.monsters[alive].isToken ? 'Cừu Thế Mạng' : getCard(p.monsters[alive].cardId).nameVi;
            state.joeySpeech = `🐛 Hiệu ứng LẬT của ${defCard.nameVi} phá hủy "${victim}"!`;
            addLog(state, `Hiệu ứng LẬT của ${defCard.nameVi} vẫn kích hoạt trước khi vào Mộ!`);
            destroyMonster(state, attackerWho, alive, defCard.nameVi);
          }
        }
      }
    }

    // Goblin Attack Force / Spear Dragon chuyển sang DEF
    if (p.monsters[attackerSlot] && (atkCard.effectId === 'goblin_switch' || atkCard.effectId === 'spear_pierce')) {
      p.monsters[attackerSlot].pos = 'DEF';
      p.monsters[attackerSlot].lockPosUntilTurn = state.turnCount + 2;
      addLog(state, `${atkCard.nameVi} chuyển sang thế Phòng Thủ sau khi tấn công.`);
    }

    return { ok: true };
  }

  function triggerAttackTraps(state, defenderWho, attackerWho, attackerSlot) {
    const def = state.players[defenderWho];
    const atkMon = state.players[attackerWho].monsters[attackerSlot];
    if (!atkMon) return 'OK';
    const atkCard = atkMon.isToken ? null : getCard(atkMon.cardId);
    const atkPower = getMonsterAtk(state, attackerWho, attackerSlot);

    // Tìm bẫy có thể kích hoạt (đã úp từ lượt trước)
    const trapPriority = ['negate_attack', 'mirror_force', 'magic_cylinder', 'draining_shield', 'sakuretsu', 'skull_dice', 'kunai_chain', 'waboku'];
    for (const effKey of trapPriority) {
      const idx = def.spellTraps.findIndex((st) => {
        if (!st || st.faceUp || st.skipThisAction || st.setTurn >= state.turnCount) return false;
        const c = getCard(st.cardId);
        return c?.effectId === effKey || st.cardId === effKey || (effKey === 'sakuretsu' && st.cardId === 'sakuretsu_armor') || (effKey === 'kunai_chain' && st.cardId === 'kunai_with_chain');
      });
      if (idx < 0) continue;

      const st = def.spellTraps[idx];
      const tCard = getCard(st.cardId);
      // Tam Thần Ai Cập miễn nhiễm bẫy tiêu diệt/ép đổi thế
      if (atkCard?.isGod && (effKey === 'sakuretsu' || effKey === 'kunai_chain' || effKey === 'mirror_force')) {
        continue;
      }

      def.spellTraps[idx] = null;
      def.graveyard.push({ uid: st.uid, cardId: st.cardId });
      window.SoundFX?.trap();
      window.DuelFX3D?.playSpellTrapFX('TRAP', st.cardId);
      addLog(state, `${def.name} kích hoạt Bẫy "${tCard.nameVi}"!`);

      if (effKey === 'negate_attack') {
        addLog(state, `Đòn tấn công bị vô hiệu hóa!`);
        return 'STOPPED';
      }
      if (effKey === 'draining_shield') {
        def.lp += atkPower;
        addLog(state, `${tCard.nameVi} chặn đòn đánh và hồi +${atkPower} LP cho ${def.name}!`);
        return 'STOPPED';
      }
      if (effKey === 'mirror_force') {
        if (defenderWho === 'ai') state.joeySpeech = 'Lá Chắn Phản Đòn! Toàn bộ quái tấn công của ngươi tiêu đời!';
        for (let i = 0; i < 5; i++) {
          const m = state.players[attackerWho].monsters[i];
          if (m && m.pos === 'ATK' && !getCard(m.cardId)?.isGod) destroyMonster(state, attackerWho, i, tCard.nameVi);
        }
        return 'STOPPED';
      }
      if (effKey === 'magic_cylinder') {
        addLog(state, `Ống Ma Thuật phản lại ${atkPower} sát thương vào ${state.players[attackerWho].name}!`);
        dealDamage(state, attackerWho, atkPower);
        return 'STOPPED';
      }
      if (effKey === 'sakuretsu') {
        state.joeySpeech = `💥 ${def.name} kích hoạt Bẫy "${tCard.nameVi}" phá hủy ${atkCard?.nameVi || 'quái tấn công'}!`;
        destroyMonster(state, attackerWho, attackerSlot, tCard.nameVi);
        return 'STOPPED';
      }
      if (effKey === 'skull_dice') {
        const roll = Math.floor(Math.random() * 6) + 1;
        const drop = roll * 100;
        window.SoundFX?.coin();
        state.players[attackerWho].monsters.forEach((m) => {
          if (m && m.faceUp) {
            m.tempAtk -= drop;
            m.tempDef -= drop;
          }
        });
        addLog(state, `Xúc Xắc Đầu Lâu ra ${roll}! Quái của ${state.players[attackerWho].name} giảm ${drop} ATK/DEF!`);
        return 'OK';
      }
      if (effKey === 'kunai_chain') {
        atkMon.pos = 'DEF';
        addLog(state, `Phi Tiêu Xích ép ${getCard(atkMon.cardId).nameVi} chuyển sang thế Phòng Thủ!`);
        return 'STOPPED';
      }
      if (effKey === 'waboku') {
        def.wabokuActive = true;
        addLog(state, `Khiên Hòa Bình Waboku bảo vệ ${def.name} trong lượt này!`);
        return 'OK';
      }
    }
    return 'OK';
  }

  function nextPhase(state) {
    if (state.winner) return;
    if (state.phase === 'MAIN1') {
      if (state.turnCount === 1) {
        endTurn(state);
      } else {
        state.phase = 'BATTLE';
      }
    } else if (state.phase === 'BATTLE') {
      state.phase = 'MAIN2';
    } else if (state.phase === 'MAIN2') {
      endTurn(state);
    }
  }

  function endTurn(state) {
    if (state.winner) return;
    const cur = state.activePlayer;
    const p = state.players[cur];
    const oppWho = opponentOf(cur);
    const opp = state.players[oppWho];

    // Giới hạn tối đa 6 lá bài trên tay cuối lượt (Hand Size Limit chuẩn Yu-Gi-Oh!)
    if (p.hand.length > 6) {
      if (cur === 'player') {
        state.pendingAction = {
          type: 'DISCARD_HAND',
          count: p.hand.length - 6,
          sourceName: 'Giới hạn 6 lá cuối lượt',
          endTurnAfter: true
        };
        return;
      } else {
        while (p.hand.length > 6) {
          const [disc] = p.hand.splice(0, 1);
          p.graveyard.push(disc);
        }
        addLog(state, `${p.name} bỏ bớt bài xuống còn 6 lá cuối lượt.`);
      }
    }

    // Trả lại quái thú bị Change of Heart
    for (let i = 0; i < 5; i++) {
      const m = p.monsters[i];
      if (m && m.stolenFrom) {
        p.monsters[i] = null;
        const orig = state.players[m.stolenFrom];
        const slot = findEmptyMonsterSlot(orig);
        if (slot >= 0) {
          delete m.stolenFrom;
          orig.monsters[slot] = m;
          addLog(state, `${getCard(m.cardId).nameVi} quay về sân của ${orig.name}.`);
        } else {
          orig.graveyard.push({ uid: m.uid, cardId: m.cardId });
        }
      }
    }

    // Reset hiệu ứng cuối lượt
    [p, opp].forEach((side) => {
      side.wabokuActive = false;
      side.monsters.forEach((m) => {
        if (m) {
          m.attacksUsed = 0;
          m.tempAtk = 0;
          m.tempDef = 0;
        }
      });
    });

    // Giảm lượt Swords of Revealing Light của người vừa kết thúc lượt
    if (p.swordsTurnsLeft > 0) {
      p.swordsTurnsLeft--;
      if (p.swordsTurnsLeft === 0) {
        const sIdx = opp.spellTraps.findIndex(
          (st) => st && (st.cardId === 'swords_of_revealing_light' || getCard(st.cardId)?.effectId === 'swords_light')
        );
        if (sIdx >= 0) {
          const dead = opp.spellTraps[sIdx];
          opp.spellTraps[sIdx] = null;
          opp.graveyard.push({ uid: dead.uid, cardId: dead.cardId });
        }
        addLog(state, 'Thanh Kiếm Ánh Sáng đã hết hiệu lực!');
      }
    }

    // Chuyển lượt
    state.activePlayer = oppWho;
    state.turnCount++;
    opp.normalSummonedThisTurn = false;
    state.phase = 'MAIN1';
    drawCard(state, oppWho);
  }

  function findTriggerableAttackTrap(state, attackerWho, attackerSlot) {
    if (isTrapNegated(state)) return null;
    const oppWho = opponentOf(attackerWho);
    const def = state.players[oppWho];
    const atkMon = state.players[attackerWho].monsters[attackerSlot];
    if (!atkMon) return null;
    const atkCard = atkMon.isToken ? null : getCard(atkMon.cardId);
    const trapPriority = ['negate_attack', 'mirror_force', 'magic_cylinder', 'draining_shield', 'sakuretsu', 'skull_dice', 'kunai_chain', 'waboku'];
    for (const effKey of trapPriority) {
      const idx = def.spellTraps.findIndex((st) => {
        if (!st || st.faceUp || st.skipThisAction || st.setTurn >= state.turnCount) return false;
        const c = getCard(st.cardId);
        return c?.effectId === effKey || st.cardId === effKey || (effKey === 'sakuretsu' && st.cardId === 'sakuretsu_armor') || (effKey === 'kunai_chain' && st.cardId === 'kunai_with_chain');
      });
      if (idx < 0) continue;
      if (atkCard?.isGod && (effKey === 'sakuretsu' || effKey === 'kunai_chain' || effKey === 'mirror_force')) continue;
      return { slotIdx: idx, st: def.spellTraps[idx], card: getCard(def.spellTraps[idx].cardId) };
    }
    return null;
  }

  function findTriggerableSummonTrap(state, summonerWho, monsterCard, isNormal) {
    if (isTrapNegated(state) || !monsterCard || monsterCard.isGod) return null;
    const oppWho = opponentOf(summonerWho);
    const opp = state.players[oppWho];
    const atk = monsterCard.atk || 0;
    const check = (effId, legacyId) =>
      opp.spellTraps.findIndex(
        (st) => st && !st.faceUp && !st.skipThisAction && st.setTurn < state.turnCount && (st.cardId === legacyId || getCard(st.cardId)?.effectId === effId)
      );
    let idx = -1;
    if (atk >= 1500) idx = check('bottomless', 'bottomless_trap_hole');
    if (idx < 0 && isNormal && atk >= 1000) idx = check('trap_hole', 'trap_hole');
    if (idx < 0) idx = check('torrential', 'torrential_tribute');
    if (idx < 0) return null;
    return { slotIdx: idx, st: opp.spellTraps[idx], card: getCard(opp.spellTraps[idx].cardId) };
  }

  return {
    createDuel,
    getCard,
    isMonster,
    getTributeCount,
    getMonsterAtk,
    getMonsterDef,
    summonMonster,
    activateGodObelisk,
    changePosition,
    activateTimeWizard,
    setSpellTrap,
    activateSpell,
    activateTrapFromField,
    declareAttack,
    nextPhase,
    endTurn,
    checkExodia,
    findTriggerableAttackTrap,
    findTriggerableSummonTrap,
    addLog,
    opponentOf,
    isTrapNegated,
    findEmptyMonsterSlot
  };
})();
