// Trình vẽ thẻ bài chuẩn Power of Chaos với hình ảnh thật + Việt hóa
window.CardRenderer = (() => {
  const ATTR_LABELS = {
    DARK: { text: 'ÁM', bg: '#4a1b6d', fg: '#f3d1ff' },
    LIGHT: { text: 'SÁNG', bg: '#b8941f', fg: '#fffbe0' },
    EARTH: { text: 'ĐẤT', bg: '#6e4c24', fg: '#ffe2b8' },
    WATER: { text: 'NƯỚC', bg: '#155d8f', fg: '#ccefff' },
    FIRE: { text: 'LỬA', bg: '#9e2616', fg: '#ffd4c7' },
    WIND: { text: 'GIÓ', bg: '#1e6e48', fg: '#c9ffe3' },
    DIVINE: { text: 'THẦN', bg: '#92400e', fg: '#fef08a' },
    SPELL: { text: 'PHÉP', bg: '#146b53', fg: '#c9ffef' },
    TRAP: { text: 'BẪY', bg: '#7d1b5c', fg: '#ffd1ef' }
  };

  function getArtImg(card) {
    const src = `./assets/cards/${card.id}.jpg`;
    return `<img class="card-art-img" src="${src}" alt="${card.nameVi}" loading="lazy" onerror="this.style.display='none'" />`;
  }

  function renderMiniCard(card, opts = {}) {
    const attr = ATTR_LABELS[card.attribute] || ATTR_LABELS.DARK;
    const isMonster = card.cardType === 'normal' || card.cardType === 'effect' || card.cardType === 'fusion';
    const stars = isMonster ? '★'.repeat(Math.min(card.level, 10)) : card.subType;
    const atkVal = opts.currentAtk !== undefined ? opts.currentAtk : (card.displayAtk ?? card.atk);
    const defVal = opts.currentDef !== undefined ? opts.currentDef : (card.displayDef ?? card.def);
    const godCls = card.isGod ? 'card-god' : '';

    return `
      <div class="ygo-card frame-${card.cardType} ${godCls} ${opts.extraClass || ''}" data-card-id="${card.id}">
        <div class="ygo-card-header">
          <span class="ygo-card-name">${card.nameVi}</span>
          <span class="ygo-attr" style="background:${attr.bg};color:${attr.fg}">${attr.text}</span>
        </div>
        <div class="ygo-stars ${isMonster ? 'is-stars' : 'is-subtype'}">${stars}</div>
        <div class="ygo-art-box">${getArtImg(card)}</div>
        ${
          isMonster
            ? `<div class="ygo-stats"><span>ATK/${atkVal}</span><span>DEF/${defVal}</span></div>`
            : `<div class="ygo-stats spell-trap-tag">${card.cardType === 'spell' ? 'BÀI PHÉP' : 'BÀI BẪY'}</div>`
        }
      </div>
    `;
  }

  function renderFullCard(card, opts = {}) {
    const attr = ATTR_LABELS[card.attribute] || ATTR_LABELS.DARK;
    const isMonster = card.cardType === 'normal' || card.cardType === 'effect' || card.cardType === 'fusion';
    const stars = isMonster ? '★'.repeat(Math.min(card.level, 10)) : `[${card.subType}]`;
    const atkVal = opts.currentAtk !== undefined ? opts.currentAtk : (card.displayAtk ?? card.atk);
    const defVal = opts.currentDef !== undefined ? opts.currentDef : (card.displayDef ?? card.def);
    const godCls = card.isGod ? 'card-god' : '';

    return `
      <div class="ygo-full-card frame-${card.cardType} ${godCls}">
        <div class="ygo-full-header">
          <span class="ygo-full-name">${card.nameVi}</span>
          <span class="ygo-full-attr" style="background:${attr.bg};color:${attr.fg}">${attr.text}</span>
        </div>
        <div class="ygo-full-stars ${isMonster ? 'is-stars' : 'is-subtype'}">${stars}</div>
        <div class="ygo-full-art">${getArtImg(card)}</div>
        <div class="ygo-full-lore">
          <div class="ygo-full-type">[${card.subType}]</div>
          <div class="ygo-full-desc">${card.descVi}</div>
          ${
            isMonster
              ? `<div class="ygo-full-stats">ATK/${atkVal} &nbsp; DEF/${defVal}</div>`
              : `<div class="ygo-full-stats">${card.cardType === 'spell' ? 'BÀI PHÉP' : 'BÀI BẪY'}</div>`
          }
        </div>
      </div>
    `;
  }

  function renderCardBack(extraClass = '') {
    return `
      <div class="ygo-card-back ${extraClass}">
        <div class="card-back-swirl"></div>
      </div>
    `;
  }

  return { renderMiniCard, renderFullCard, renderCardBack, ATTR_LABELS };
})();
