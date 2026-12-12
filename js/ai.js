// Trí tuệ nhân tạo Joey Wheeler (Power of Chaos: Joey the Passion)
window.JoeyAI = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function clearTrapSkips(state) {
    state.players.player.spellTraps.forEach((st) => {
      if (st) delete st.skipThisAction;
    });
  }

  async function askPlayerTrapChain(state, finderFn, reasonText) {
    if (typeof window.askPlayerTrap !== 'function') return;
    for (let guard = 0; guard < 5; guard++) {
      const cand = finderFn();
      if (!cand) break;
      const useIt = await window.askPlayerTrap(cand.card, reasonText);
      if (useIt) break;
      cand.st.skipThisAction = true;
    }
  }

  function getMaxOppAtk(state) {
    let max = 0;
    state.players.player.monsters.forEach((m, i) => {
      if (m && m.faceUp && m.pos === 'ATK') {
        max = Math.max(max, window.DuelEngine.getMonsterAtk(state, 'player', i));
      }
    });
    return max;
  }

  async function runTurn(state, onUpdate) {
    const E = window.DuelEngine;
    const ai = state.players.ai;
    const player = state.players.player;

    if (state.winner || state.activePlayer !== 'ai') return;

    state.joeySpeech = 'Đến lượt của ta rồi! Rút bài!';
    onUpdate();
    await sleep(550);
    if (state.winner) return;

    // 1. Kích hoạt Bài Phép trên tay
    let playedSpell = true;
    while (playedSpell && !state.winner) {
      playedSpell = false;
      for (let i = 0; i < ai.hand.length; i++) {
        const card = E.getCard(ai.hand[i].cardId);
        if (card.cardType !== 'spell') continue;

        const oppCount = player.monsters.filter(Boolean).length;
        const myCount = ai.monsters.filter(Boolean).length;

        if (card.id === 'pot_of_greed' || card.id === 'graceful_charity') {
          E.activateSpell(state, 'ai', i, { autoDiscard: true });
          playedSpell = true;
        } else if (card.id === 'raigeki' && oppCount >= 1) {
          state.joeySpeech = 'Ăn đòn Sét Đánh Raigeki của ta đi!';
          E.activateSpell(state, 'ai', i);
          playedSpell = true;
        } else if (card.id === 'dark_hole' && oppCount > myCount && oppCount >= 2) {
          E.activateSpell(state, 'ai', i);
          playedSpell = true;
        } else if (card.id === 'harpies_feather_duster' && player.spellTraps.some(Boolean)) {
          E.activateSpell(state, 'ai', i);
          playedSpell = true;
        } else if (card.id === 'mst' && player.spellTraps.some(Boolean)) {
          E.activateSpell(state, 'ai', i);
          playedSpell = true;
        } else if ((card.id === 'fissure' || card.id === 'smashing_ground') && player.monsters.some((m) => m && m.faceUp)) {
          E.activateSpell(state, 'ai', i);
          playedSpell = true;
        } else if (card.id === 'monster_reborn' || card.id === 'premature_burial') {
          const res = E.activateSpell(state, 'ai', i);
          if (res.ok) playedSpell = true;
        } else if (card.id === 'change_of_heart' && oppCount >= 1 && E.findEmptyMonsterSlot(ai) >= 0) {
          // Chọn quái mạnh nhất của người chơi
          let best = -1;
          let bestAtk = -1;
          player.monsters.forEach((m, idx) => {
            if (m) {
              const a = m.faceUp ? E.getMonsterAtk(state, 'player', idx) : 1000;
              if (a > bestAtk) {
                bestAtk = a;
                best = idx;
              }
            }
          });
          if (best >= 0) {
            E.activateSpell(state, 'ai', i, { monsterSlot: best });
            playedSpell = true;
          }
        } else if (card.id === 'swords_of_revealing_light' && oppCount >= 1 && ai.swordsTurnsLeft === 0) {
          E.activateSpell(state, 'ai', i);
          playedSpell = true;
        } else if (card.id === 'polymerization') {
          const res = E.activateSpell(state, 'ai', i);
          if (res.ok) {
            // Chỉ thực sự hữu ích nếu tạo được quái, hàm activateSpell đã xử lý
            playedSpell = true;
          }
        }

        if (playedSpell) {
          onUpdate();
          await sleep(500);
          break;
        }
      }
    }

    if (state.winner) return;

    // 2. Lật hoặc đổi thế quái trên sân
    for (let i = 0; i < 5; i++) {
      const m = ai.monsters[i];
      if (!m || m.summonedTurn === state.turnCount || m.changedPosTurn === state.turnCount) continue;
      const c = E.getCard(m.cardId);
      if (!m.faceUp && (c.effectId?.startsWith('flip_') || c.atk >= getMaxOppAtk(state))) {
        E.changePosition(state, 'ai', i);
        onUpdate();
        await sleep(420);
      } else if (m.faceUp && m.pos === 'DEF' && E.getMonsterAtk(state, 'ai', i) > getMaxOppAtk(state) && m.lockPosUntilTurn < state.turnCount) {
        E.changePosition(state, 'ai', i);
        onUpdate();
        await sleep(380);
      }
    }

    // 3. Triệu hồi quái thú
    if (!ai.normalSummonedThisTurn) {
      const maxOppAtk = getMaxOppAtk(state);
      const myFieldMonsters = ai.monsters
        .map((m, idx) => (m ? { idx, atk: E.getMonsterAtk(state, 'ai', idx), card: E.getCard(m.cardId) } : null))
        .filter(Boolean)
        .sort((a, b) => a.atk - b.atk);

      // Kiểm tra Triệu hồi Hiến tế (5-8 sao)
      let summoned = false;
      const tributesAvailable = myFieldMonsters.length;
      const highMonsters = ai.hand
        .map((h, idx) => ({ idx, card: E.getCard(h.cardId) }))
        .filter((x) => E.isMonster(x.card) && x.card.level >= 5)
        .sort((a, b) => b.card.atk - a.card.atk);

      for (const hm of highMonsters) {
        const req = E.getTributeCount(hm.card);
        if (tributesAvailable >= req) {
          const toTrib = myFieldMonsters.slice(0, req);
          if (hm.card.atk > toTrib[toTrib.length - 1].atk || hm.card.id === 'jinzo' || hm.card.id === 'red_eyes' || hm.card.isGod) {
            await askPlayerTrapChain(state, () => E.findTriggerableSummonTrap(state, 'ai', hm.card, true), `Joey sắp Triệu hồi "${hm.card.nameVi}" (ATK ${hm.card.atk})!`);
            E.summonMonster(state, 'ai', hm.idx, 'ATK', toTrib.map((x) => x.idx));
            clearTrapSkips(state);
            summoned = true;
            onUpdate();
            await sleep(550);
            break;
          }
        }
      }

      // Nếu chưa triệu hồi, triệu hồi quái <= 4 sao
      if (!summoned && E.findEmptyMonsterSlot(ai) >= 0) {
        const lowMonsters = ai.hand
          .map((h, idx) => ({ idx, card: E.getCard(h.cardId) }))
          .filter((x) => E.isMonster(x.card) && x.card.level <= 4);

        if (lowMonsters.length > 0) {
          // Ưu tiên quái ATK cao nhất nếu đánh thắng hoặc sân trống
          lowMonsters.sort((a, b) => b.card.atk - a.card.atk);
          const bestAtk = lowMonsters[0];
          const bestFlipOrDef = [...lowMonsters].sort((a, b) => {
            const aScore = (a.card.effectId?.startsWith('flip_') ? 1500 : 0) + a.card.def;
            const bScore = (b.card.effectId?.startsWith('flip_') ? 1500 : 0) + b.card.def;
            return bScore - aScore;
          })[0];

          if (bestAtk.card.atk >= maxOppAtk && bestAtk.card.atk >= 1200) {
            await askPlayerTrapChain(state, () => E.findTriggerableSummonTrap(state, 'ai', bestAtk.card, true), `Joey sắp Triệu hồi "${bestAtk.card.nameVi}" (ATK ${bestAtk.card.atk})!`);
            E.summonMonster(state, 'ai', bestAtk.idx, 'ATK', []);
            clearTrapSkips(state);
          } else {
            E.summonMonster(state, 'ai', bestFlipOrDef.idx, 'DEF', []);
          }
          onUpdate();
          await sleep(500);
        }
      }
    }

    // 4. Kích hoạt Pháp Sư Thời Gian nếu có lợi
    for (let i = 0; i < 5; i++) {
      const m = ai.monsters[i];
      if (m && m.faceUp && m.cardId === 'time_wizard' && m.usedEffectTurn !== state.turnCount) {
        const oppHasStrong = player.monsters.some((om) => om);
        const hasBaby = ai.monsters.some((bm) => bm && bm.faceUp && bm.cardId === 'baby_dragon');
        if (oppHasStrong || hasBaby) {
          E.activateTimeWizard(state, 'ai', i);
          onUpdate();
          await sleep(600);
          break;
        }
      }
    }

    // 5. Trang bị Axe of Despair / United We Stand / Graceful Dice nếu có quái ngửa
    for (let i = ai.hand.length - 1; i >= 0; i--) {
      const card = E.getCard(ai.hand[i].cardId);
      if ((card.id === 'axe_of_despair' || card.id === 'united_we_stand') && ai.monsters.some((m) => m && m.faceUp && m.cardId !== 'gearfried')) {
        const bestSlot = ai.monsters.findIndex((m) => m && m.faceUp && m.cardId !== 'gearfried');
        if (bestSlot >= 0) {
          E.activateSpell(state, 'ai', i, { monsterSlot: bestSlot });
          onUpdate();
          await sleep(450);
        }
      } else if (card.id === 'graceful_dice' && ai.monsters.some((m) => m && m.faceUp) && player.monsters.some(Boolean)) {
        E.activateSpell(state, 'ai', i);
        onUpdate();
        await sleep(450);
      }
    }

    // 6. Úp Bài Bẫy và Phép Nhanh
    for (let i = ai.hand.length - 1; i >= 0; i--) {
      const card = E.getCard(ai.hand[i].cardId);
      if (card.cardType === 'trap' || card.id === 'scapegoat') {
        const res = E.setSpellTrap(state, 'ai', i);
        if (res.ok) {
          onUpdate();
          await sleep(320);
        } else break;
      }
    }

    if (state.winner) return;

    // 7. Battle Phase
    if (state.turnCount > 1 && ai.swordsTurnsLeft === 0) {
      state.phase = 'BATTLE';
      onUpdate();
      await sleep(400);

      for (let i = 0; i < 5; i++) {
        if (state.winner) break;
        const m = ai.monsters[i];
        if (!m || !m.faceUp || m.pos !== 'ATK') continue;
        const card = E.getCard(m.cardId);
        const maxAtkCount = card.effectId === 'double_attack' ? 2 : 1;

        while (m.attacksUsed < maxAtkCount && !state.winner && ai.monsters[i]) {
          // Kiểm tra Panther Warrior có quái hiến tế không
          if (card.effectId === 'panther_cost' && ai.monsters.filter((x, idx) => x && idx !== i).length === 0) break;

          const myAtk = E.getMonsterAtk(state, 'ai', i);
          const oppMonsters = player.monsters
            .map((om, idx) => {
              if (!om) return null;
              const estPower = !om.faceUp ? 1200 : om.pos === 'ATK' ? E.getMonsterAtk(state, 'player', idx) : E.getMonsterDef(state, 'player', idx);
              return { idx, om, estPower };
            })
            .filter(Boolean);

          if (oppMonsters.length === 0) {
            await askPlayerTrapChain(state, () => E.findTriggerableAttackTrap(state, 'ai', i), `"${card.nameVi}" (ATK ${myAtk}) của Joey tấn công trực tiếp!`);
            state.joeySpeech = 'Sân trống rồi! Tấn công trực tiếp!';
            E.declareAttack(state, 'ai', i, null);
            clearTrapSkips(state);
            onUpdate();
            await sleep(550);
          } else {
            // Tìm mục tiêu đánh thắng được
            const beatable = oppMonsters
              .filter((t) => myAtk > t.estPower || (myAtk === t.estPower && card.id === 'rocket_warrior'))
              .sort((a, b) => b.estPower - a.estPower);
            if (beatable.length > 0) {
              const targetSlot = beatable[0].idx;
              const targetMon = player.monsters[targetSlot];
              const targetName = targetMon?.faceUp ? E.getCard(targetMon.cardId)?.nameVi : 'quái úp của bạn';
              await askPlayerTrapChain(state, () => E.findTriggerableAttackTrap(state, 'ai', i), `"${card.nameVi}" (ATK ${myAtk}) của Joey tấn công ${targetName}!`);
              E.declareAttack(state, 'ai', i, targetSlot);
              clearTrapSkips(state);
              onUpdate();
              await sleep(550);
            } else {
              break;
            }
          }
        }
      }
    }

    if (!state.winner) {
      await sleep(400);
      E.endTurn(state);
      state.joeySpeech = 'Xong lượt của ta rồi. Đến lượt cậu đấy!';
      onUpdate();
    }
  }

  return { runTurn };
})();
