(function () {
  'use strict';

  const {
    LEVELS,
    generateCustomVehicles,
    computeOptimalRounds,
    TollGameEngine
  } = window.TollMasterDSA;

  const STORAGE_KEY = 'toll_master_records_v1';

  const appState = {
    engine: new TollGameEngine(LEVELS[0]),
    currentLevelIndex: 0,
    isCustomLevel: false,
    customConfig: null,
    soundEnabled: true,
    inspectorOpen: false,
    isAnimating: false,
    records: loadRecords()
  };

  // DOM Elements
  const dom = {
    homeScreen: document.getElementById('home-screen'),
    gameScreen: document.getElementById('game-screen'),
    btnHome: document.getElementById('btn-home'),
    btnSound: document.getElementById('btn-sound'),
    btnRules: document.getElementById('btn-rules'),
    headerLevelBadge: document.getElementById('header-level-badge'),
    levelsGrid: document.getElementById('levels-grid'),

    customSmall: document.getElementById('custom-small'),
    customLong: document.getElementById('custom-long'),
    customMode: document.getElementById('custom-mode'),
    customWaiting: document.getElementById('custom-waiting'),
    customPattern: document.getElementById('custom-pattern'),
    btnPlayCustom: document.getElementById('btn-play-custom'),

    sceneModeTag: document.getElementById('scene-mode-tag'),
    waitingCapBadge: document.getElementById('waiting-cap-badge'),
    waitingArea: document.getElementById('waiting-area'),
    queueCountTag: document.getElementById('queue-count-tag'),
    queueVehicles: document.getElementById('queue-vehicles'),
    gateBarrier: document.getElementById('gate-barrier'),
    gateTransitLayer: document.getElementById('gate-transit-layer'),
    exitedPreview: document.getElementById('exited-preview'),
    exitedCountBadge: document.getElementById('exited-count-badge'),

    feedbackBanner: document.getElementById('feedback-banner'),
    btnHint: document.getElementById('btn-hint'),
    btnInspector: document.getElementById('btn-inspector'),
    btnReset: document.getElementById('btn-reset'),
    dsaInspector: document.getElementById('dsa-inspector'),
    inspQueue: document.getElementById('insp-queue'),
    inspWaiting: document.getElementById('insp-waiting'),
    inspStack: document.getElementById('insp-stack'),
    inspFormula: document.getElementById('insp-formula'),

    roundPill: document.getElementById('round-pill'),
    unitMeterText: document.getElementById('unit-meter-text'),
    unitSlot1: document.getElementById('unit-slot-1'),
    unitSlot2: document.getElementById('unit-slot-2'),
    gatePreviewSlots: document.getElementById('gate-preview-slots'),
    gateActionLabel: document.getElementById('gate-action-label'),
    btnClearSelection: document.getElementById('btn-clear-selection'),

    undoStackList: document.getElementById('undo-stack-list'),
    btnUndo: document.getElementById('btn-undo'),
    btnGo: document.getElementById('btn-go'),
    bestRoundsVal: document.getElementById('best-rounds-val'),
    remainingEst: document.getElementById('remaining-est'),

    winModal: document.getElementById('win-modal'),
    winStars: document.getElementById('win-stars'),
    winTitle: document.getElementById('win-title'),
    winSubtitle: document.getElementById('win-subtitle'),
    winRoundsUsed: document.getElementById('win-rounds-used'),
    winBestRounds: document.getElementById('win-best-rounds'),
    winEfficiency: document.getElementById('win-efficiency'),
    winUndos: document.getElementById('win-undos'),
    winMovesLog: document.getElementById('win-moves-log'),
    btnWinNext: document.getElementById('btn-win-next'),
    btnWinReplay: document.getElementById('btn-win-replay'),
    btnWinHome: document.getElementById('btn-win-home'),

    rulesModal: document.getElementById('rules-modal'),
    btnCloseRules: document.getElementById('btn-close-rules')
  };

  // --- Sound Synthesizer (Web Audio API, no external files) ---
  let audioCtx = null;
  function playTone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    if (!appState.soundEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const start = audioCtx.currentTime + delay;
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + duration);
    } catch (_) {
      // Ignore audio restrictions silently
    }
  }

  function sfxSelect() {
    playTone(540, 0.07, 'triangle', 0.07);
  }

  function sfxError() {
    playTone(190, 0.14, 'sawtooth', 0.06);
  }

  function sfxGo() {
    playTone(440, 0.09, 'triangle', 0.08, 0);
    playTone(660, 0.14, 'triangle', 0.08, 0.08);
  }

  function sfxUndo() {
    playTone(480, 0.08, 'sine', 0.07, 0);
    playTone(340, 0.1, 'sine', 0.07, 0.06);
  }

  function sfxWin() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      playTone(f, 0.18, 'triangle', 0.09, idx * 0.09);
    });
  }

  // --- Persistence ---
  function loadRecords() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (_) {
      return {};
    }
  }

  function saveRecord(levelId, roundsUsed, bestRounds) {
    const prev = appState.records[levelId];
    const stars = computeStars(roundsUsed, bestRounds);
    if (!prev || roundsUsed < prev.bestUsed || stars > prev.stars) {
      appState.records[levelId] = {
        bestUsed: prev ? Math.min(prev.bestUsed, roundsUsed) : roundsUsed,
        stars: prev ? Math.max(prev.stars, stars) : stars
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appState.records));
      } catch (_) {
        // Ignore storage quota errors
      }
    }
  }

  function computeStars(roundsUsed, bestRounds) {
    if (roundsUsed <= bestRounds) return 3;
    if (roundsUsed <= bestRounds + 2) return 2;
    return 1;
  }

  // --- SVG Vehicle Graphics ---
  function renderVehicleSvg(vehicle, compact = false) {
    if (vehicle.type === 'small') {
      const cls = compact ? 'vehicle-svg-small compact' : 'vehicle-svg-small';
      return `
        <svg class="${cls}" viewBox="0 0 80 42" aria-hidden="true">
          <path d="M12 24 L20 11 Q23 8 29 8 L48 8 Q54 8 58 13 L66 22 Q72 23 72 28 L72 31 Q72 34 68 34 L12 34 Q8 34 8 29 L8 26 Q8 24 12 24 Z"
            fill="${vehicle.color}" stroke="#0f172a" stroke-width="2.5" stroke-linejoin="round"/>
          <path d="M23 12 L37 12 L37 20 L17 20 Z" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.8"/>
          <path d="M41 12 L52 12 L59 20 L41 20 Z" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.8"/>
          <circle cx="67" cy="26" r="2.6" fill="#fef08a" stroke="#0f172a" stroke-width="1.2"/>
          <circle cx="22" cy="34" r="6.5" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
          <circle cx="22" cy="34" r="2.5" fill="#cbd5e1"/>
          <circle cx="57" cy="34" r="6.5" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
          <circle cx="57" cy="34" r="2.5" fill="#cbd5e1"/>
        </svg>
      `;
    }

    const cls = compact ? 'vehicle-svg-long compact' : 'vehicle-svg-long';
    return `
      <svg class="${cls}" viewBox="0 0 124 44" aria-hidden="true">
        <rect x="6" y="8" width="110" height="27" rx="7" fill="${vehicle.color}" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="13" y="13" width="16" height="10" rx="2" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.6"/>
        <rect x="33" y="13" width="16" height="10" rx="2" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.6"/>
        <rect x="53" y="13" width="16" height="10" rx="2" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.6"/>
        <rect x="73" y="13" width="16" height="10" rx="2" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.6"/>
        <path d="M94 12 L108 12 Q112 12 112 18 L112 24 L94 24 Z" fill="#bae6fd" stroke="#0f172a" stroke-width="1.6"/>
        <rect x="111" y="27" width="4" height="4" rx="1" fill="#fef08a" stroke="#0f172a" stroke-width="1"/>
        <circle cx="24" cy="36" r="6.5" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
        <circle cx="24" cy="36" r="2.5" fill="#cbd5e1"/>
        <circle cx="60" cy="36" r="6.5" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
        <circle cx="60" cy="36" r="2.5" fill="#cbd5e1"/>
        <circle cx="96" cy="36" r="6.5" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
        <circle cx="96" cy="36" r="2.5" fill="#cbd5e1"/>
      </svg>
    `;
  }

  function renderVehicleCard(vehicle, options = {}) {
    const { isSelected, isFront, isLocked, source } = options;
    const classes = ['vehicle-card'];
    if (isSelected) classes.push('selected');
    if (isFront) classes.push('front-highlight');
    if (isLocked) classes.push('fifo-locked');

    const dotsHtml = vehicle.passes
      .map((p) => `<span class="pass-dot ${p}" title="${p === 'done' ? 'Pass completed' : 'Pass remaining'}"></span>`)
      .join('');

    const titleText =
      source === 'waiting'
        ? `${vehicle.id} (Waiting · ${vehicle.remainingPasses} pass left)`
        : `${vehicle.id} (${vehicle.type}, ${vehicle.units}u, ${vehicle.remainingPasses} pass left)`;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = classes.join(' ');
    el.title = titleText;
    el.setAttribute('data-vehicle-id', vehicle.id);
    el.innerHTML = `
      <span class="vehicle-id-pill">${vehicle.id}</span>
      ${renderVehicleSvg(vehicle)}
      <div class="vehicle-meta-row">
        <span>${vehicle.units}u</span>
        <span class="pass-dots">${dotsHtml}</span>
        <span>${vehicle.remainingPasses}p</span>
      </div>
    `;

    el.addEventListener('click', () => handleVehicleClick(vehicle.id));
    return el;
  }

  // --- Navigation & Screen Rendering ---
  function showHomeScreen() {
    dom.winModal.classList.add('hidden');
    dom.gameScreen.classList.add('hidden');
    dom.homeScreen.classList.remove('hidden');
    dom.headerLevelBadge.classList.add('hidden');
    renderHomeLevels();
  }

  function startLevel(index) {
    appState.currentLevelIndex = index;
    appState.isCustomLevel = false;
    appState.customConfig = null;
    appState.engine.loadLevel(LEVELS[index]);
    enterGameScreen();
  }

  function startCustomLevel() {
    const smalls = Math.max(1, Math.min(12, parseInt(dom.customSmall.value, 10) || 5));
    const longs = Math.max(0, Math.min(6, parseInt(dom.customLong.value, 10) || 2));
    const mode = dom.customMode.value;
    const waitingRaw = dom.customWaiting.value;
    const waitingLimit = waitingRaw === 'Infinity' ? Infinity : parseInt(waitingRaw, 10);
    const pattern = dom.customPattern.value;

    const customLevel = {
      id: 'custom',
      number: '★',
      name: 'Custom Wave',
      shortName: 'Custom',
      mode,
      waitingLimit,
      badge: `${mode === 'fifo' ? 'Strict FIFO' : 'Free Selection'} · ${
        Number.isFinite(waitingLimit) ? `Max ${waitingLimit} Waiting` : 'Unlimited Bay'
      }`,
      description: `Custom wave with ${smalls} small and ${longs} long vehicles.`,
      vehicles: generateCustomVehicles(smalls, longs, pattern)
    };

    appState.isCustomLevel = true;
    appState.customConfig = customLevel;
    appState.engine.loadLevel(customLevel);
    enterGameScreen();
  }

  function enterGameScreen() {
    dom.winModal.classList.add('hidden');
    dom.homeScreen.classList.add('hidden');
    dom.gameScreen.classList.remove('hidden');
    dom.headerLevelBadge.classList.remove('hidden');
    setFeedback('Select vehicle(s) in the Queue or Waiting Area to load the Toll Gate.', 'info');
    renderGame();
  }

  function renderHomeLevels() {
    dom.levelsGrid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const best = computeOptimalRounds(lvl.vehicles, [], lvl.mode, lvl.waitingLimit);
      const rec = appState.records[lvl.id];
      const starsStr = rec ? '⭐'.repeat(rec.stars) : '';
      const bestTag = rec ? `Cleared: ${rec.bestUsed}r` : 'Not played';

      const card = document.createElement('article');
      card.className = 'level-card';
      card.innerHTML = `
        <div class="level-card-top">
          <h3>${lvl.name}</h3>
          <span class="level-badge ${lvl.mode === 'fifo' ? 'fifo' : ''}">${lvl.badge}</span>
        </div>
        <p>${lvl.description}</p>
        <div class="level-card-footer">
          <div class="level-meta">
            <div>${lvl.vehicles.length} vehicles · Best: ${best} rounds</div>
            <div class="level-best-star">${starsStr} ${bestTag}</div>
          </div>
          <button class="go-btn-sm" type="button">Play</button>
        </div>
      `;
      card.querySelector('button').addEventListener('click', () => startLevel(idx));
      dom.levelsGrid.appendChild(card);
    });
  }

  // --- Feedback Helper ---
  function setFeedback(message, kind = 'info') {
    dom.feedbackBanner.textContent = message;
    dom.feedbackBanner.className = `feedback-banner ${kind}`;
  }

  // --- Interactions ---
  function handleVehicleClick(id) {
    if (appState.isAnimating) return;
    const res = appState.engine.toggleSelect(id);
    if (!res.ok) {
      sfxError();
      setFeedback(res.reason, 'error');
      return;
    }

    sfxSelect();
    const state = appState.engine.getState();
    if (state.selectedIds.length === 0) {
      setFeedback('Selection cleared. Pick vehicle(s) for this round.', 'info');
    } else {
      setFeedback(`Ready: ${state.validation.summary}`, 'info');
    }
    renderGame();
  }

  function handleGo() {
    if (appState.isAnimating) return;
    const stateBefore = appState.engine.getState();
    if (!stateBefore.validation.canGo) {
      sfxError();
      setFeedback(stateBefore.validation.reason, 'error');
      return;
    }

    const result = appState.engine.executeRound();
    if (!result.ok) {
      sfxError();
      setFeedback(result.reason, 'error');
      return;
    }

    sfxGo();
    animateGatePassage(result.movedEvents, () => {
      setFeedback(`Round complete: ${result.summary}`, 'success');
      renderGame();

      if (result.state.isWon) {
        handleWin(result.state);
      }
    });
  }

  function animateGatePassage(movedEvents, onDone) {
    appState.isAnimating = true;
    dom.btnGo.disabled = true;
    dom.btnUndo.disabled = true;
    dom.gateBarrier.classList.add('open');
    dom.gateTransitLayer.innerHTML = '';

    movedEvents.forEach((ev, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'transit-vehicle';
      wrap.style.animationDelay = `${idx * 90}ms`;
      wrap.innerHTML = renderVehicleSvg(ev.vehicle, true);
      dom.gateTransitLayer.appendChild(wrap);
    });

    setTimeout(() => {
      dom.gateBarrier.classList.remove('open');
      dom.gateTransitLayer.innerHTML = '';
      appState.isAnimating = false;
      onDone();
    }, 580);
  }

  function handleUndo() {
    if (appState.isAnimating) return;
    const res = appState.engine.undo();
    if (!res.ok) {
      sfxError();
      setFeedback(res.reason, 'error');
      return;
    }
    sfxUndo();
    setFeedback(`Undid ${res.restoredLabel} (${res.restoredSummary}). State restored via LIFO Stack.`, 'info');
    renderGame();
  }

  function handleHint() {
    if (appState.isAnimating) return;
    const hint = appState.engine.getGreedyHint();
    if (!hint) return;
    appState.engine.clearSelection();
    hint.ids.forEach((id) => appState.engine.toggleSelect(id));
    sfxSelect();
    setFeedback(`💡 Hint: ${hint.explanation}`, 'info');
    renderGame();
  }

  function handleReset() {
    if (appState.isAnimating) return;
    if (appState.isCustomLevel && appState.customConfig) {
      appState.engine.loadLevel(appState.customConfig);
    } else {
      appState.engine.loadLevel(LEVELS[appState.currentLevelIndex]);
    }
    setFeedback('Level reset! Queue and Undo Stack cleared.', 'info');
    renderGame();
  }

  function handleWin(state) {
    sfxWin();
    const { roundsUsed, bestRounds, undoCount, movesLog, level } = state;
    if (!appState.isCustomLevel) {
      saveRecord(level.id, roundsUsed, bestRounds);
    }

    const stars = computeStars(roundsUsed, bestRounds);
    const efficiency = Math.min(100, Math.round((bestRounds / Math.max(1, roundsUsed)) * 100));

    dom.winStars.textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
    dom.winTitle.textContent =
      roundsUsed === bestRounds ? 'Optimal Toll Master!' : 'Toll Plaza Cleared!';
    dom.winSubtitle.textContent =
      roundsUsed === bestRounds
        ? `Perfect! You matched the theoretical minimum of ${bestRounds} rounds.`
        : `You cleared ${level.name} in ${roundsUsed} rounds (best possible is ${bestRounds}).`;

    dom.winRoundsUsed.textContent = roundsUsed;
    dom.winBestRounds.textContent = bestRounds;
    dom.winEfficiency.textContent = `${efficiency}%`;
    dom.winUndos.textContent = undoCount;

    dom.winMovesLog.innerHTML = '';
    movesLog.forEach((m) => {
      const li = document.createElement('li');
      li.textContent = `Round ${m.round}: ${m.summary} (${m.units}u)`;
      dom.winMovesLog.appendChild(li);
    });

    const hasNext = !appState.isCustomLevel && appState.currentLevelIndex < LEVELS.length - 1;
    dom.btnWinNext.classList.toggle('hidden', !hasNext);
    dom.winModal.classList.remove('hidden');
  }

  // --- Main Render ---
  function renderGame() {
    const state = appState.engine.getState();
    const { level, queue, waiting, exited, undoStack, selectedIds, selectedVehicles, validation } = state;

    // Header & scene badges
    dom.headerLevelBadge.textContent = `L${level.number} · ${level.shortName}`;
    dom.sceneModeTag.textContent = level.badge;
    dom.roundPill.textContent = `ROUND ${state.round}`;
    dom.bestRoundsVal.textContent = state.bestRounds;
    dom.remainingEst.textContent = `Min left: ${state.optimalRemaining}`;

    // Waiting Area
    const capText = Number.isFinite(level.waitingLimit)
      ? `${waiting.length} / ${level.waitingLimit} MAX`
      : `${waiting.length} / ∞`;
    dom.waitingCapBadge.textContent = capText;
    dom.waitingCapBadge.classList.toggle(
      'full',
      Number.isFinite(level.waitingLimit) && waiting.length >= level.waitingLimit
    );

    dom.waitingArea.innerHTML = '';
    if (waiting.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'waiting-empty-hint';
      hint.textContent = 'Empty — Long vehicles wait here after Pass 1';
      dom.waitingArea.appendChild(hint);
    } else {
      waiting.forEach((v) => {
        dom.waitingArea.appendChild(
          renderVehicleCard(v, {
            isSelected: selectedIds.includes(v.id),
            isFront: false,
            isLocked: false,
            source: 'waiting'
          })
        );
      });
    }

    // Queue (FIFO)
    dom.queueCountTag.textContent = `${queue.length} waiting`;
    dom.queueVehicles.innerHTML = '';
    if (queue.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'queue-empty-msg';
      msg.textContent = waiting.length > 0 ? 'Queue empty! Clear Waiting Area vehicles.' : 'All vehicles cleared!';
      dom.queueVehicles.appendChild(msg);
    } else {
      queue.forEach((v, idx) => {
        let isLocked = false;
        if (level.mode === 'fifo') {
          const canPairSecond =
            idx === 1 && queue[0].type === 'small' && v.type === 'small';
          if (idx > 1 || (idx === 1 && !canPairSecond)) {
            isLocked = true;
          }
        }
        dom.queueVehicles.appendChild(
          renderVehicleCard(v, {
            isSelected: selectedIds.includes(v.id),
            isFront: idx === 0,
            isLocked,
            source: 'queue'
          })
        );
      });
    }

    // Exited preview
    dom.exitedCountBadge.textContent = `Cleared: ${exited.length}`;
    dom.exitedPreview.innerHTML = '';
    exited.slice(-8).forEach((v) => {
      const chip = document.createElement('span');
      chip.className = 'exit-chip';
      chip.textContent = `${v.id} ✓`;
      dom.exitedPreview.appendChild(chip);
    });

    // Right Panel: Gate Units & Preview
    dom.unitMeterText.textContent = `${state.selectedUnits} / ${state.gateCapacity} units`;
    dom.unitSlot1.classList.toggle('filled', state.selectedUnits >= 1);
    dom.unitSlot2.classList.toggle('filled', state.selectedUnits >= 2);

    dom.gatePreviewSlots.innerHTML = '';
    if (selectedVehicles.length === 0) {
      const ph = document.createElement('span');
      ph.className = 'preview-placeholder';
      ph.textContent = 'Select vehicle(s)';
      dom.gatePreviewSlots.appendChild(ph);
      dom.gateActionLabel.textContent = 'Pick 1–2 small or 1 long';
      dom.btnClearSelection.classList.add('hidden');
    } else {
      selectedVehicles.forEach((v) => {
        const b = document.createElement('span');
        b.className = `preview-badge ${v.type === 'long' ? 'long' : ''}`;
        b.textContent = `${v.id} (${v.units}u)`;
        dom.gatePreviewSlots.appendChild(b);
      });
      dom.gateActionLabel.textContent = validation.summary;
      dom.btnClearSelection.classList.remove('hidden');
    }

    // Undo Stack
    dom.undoStackList.innerHTML = '';
    if (undoStack.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'stack-empty';
      empty.textContent = 'EMPTY (LIFO)';
      dom.undoStackList.appendChild(empty);
      dom.btnUndo.disabled = true;
    } else {
      undoStack.forEach((snap, idx) => {
        const chip = document.createElement('span');
        const isTop = idx === undoStack.length - 1;
        chip.className = `stack-chip ${isTop ? 'top' : ''}`;
        chip.textContent = isTop ? `${snap.label} TOP` : snap.label;
        chip.title = `${snap.label}: ${snap.summary}`;
        dom.undoStackList.appendChild(chip);
      });
      dom.btnUndo.disabled = appState.isAnimating;
    }

    // GO Button
    dom.btnGo.disabled = !validation.canGo || appState.isAnimating;

    // Live DSA Inspector
    dom.inspQueue.textContent =
      queue.length === 0
        ? '[]'
        : `[ ${queue.map((v) => `${v.id}(${v.remainingPasses}p)`).join(' , ')} ]`;
    dom.inspWaiting.textContent =
      waiting.length === 0
        ? '[]'
        : `[ ${waiting.map((v) => `${v.id}(${v.remainingPasses}p)`).join(' , ')} ]`;
    dom.inspStack.textContent =
      undoStack.length === 0
        ? '[]'
        : `[ ${undoStack.map((s) => `${s.label}:${s.vehiclesMoved.join('+')}`).join(' | ')} ]`;

    const sRem = queue.filter((v) => v.type === 'small').length;
    const lPasses =
      queue.filter((v) => v.type === 'long').reduce((a, b) => a + b.remainingPasses, 0) +
      waiting.reduce((a, b) => a + b.remainingPasses, 0);
    dom.inspFormula.textContent =
      level.mode === 'fifo'
        ? `Strict FIFO DP (rem=${state.optimalRemaining}, initial Best=${state.bestRounds})`
        : `Greedy: ceil(${sRem}/2) + ${lPasses} = ${state.optimalRemaining} rounds left`;
  }

  // --- Event Listeners ---
  dom.btnHome.addEventListener('click', showHomeScreen);
  dom.btnPlayCustom.addEventListener('click', startCustomLevel);

  dom.btnSound.addEventListener('click', () => {
    appState.soundEnabled = !appState.soundEnabled;
    dom.btnSound.textContent = appState.soundEnabled ? '🔊 Sound On' : '🔇 Muted';
  });

  dom.btnRules.addEventListener('click', () => dom.rulesModal.classList.remove('hidden'));
  dom.btnCloseRules.addEventListener('click', () => dom.rulesModal.classList.add('hidden'));
  dom.rulesModal.addEventListener('click', (e) => {
    if (e.target === dom.rulesModal) dom.rulesModal.classList.add('hidden');
  });

  dom.btnGo.addEventListener('click', handleGo);
  dom.btnUndo.addEventListener('click', handleUndo);
  dom.btnHint.addEventListener('click', handleHint);
  dom.btnReset.addEventListener('click', handleReset);
  dom.btnClearSelection.addEventListener('click', () => {
    appState.engine.clearSelection();
    renderGame();
  });

  dom.btnInspector.addEventListener('click', () => {
    appState.inspectorOpen = !appState.inspectorOpen;
    dom.dsaInspector.classList.toggle('hidden', !appState.inspectorOpen);
    dom.btnInspector.textContent = appState.inspectorOpen ? '🔍 Hide DSA' : '🔍 DSA State';
  });

  dom.btnWinNext.addEventListener('click', () => {
    if (appState.currentLevelIndex < LEVELS.length - 1) {
      startLevel(appState.currentLevelIndex + 1);
    }
  });
  dom.btnWinReplay.addEventListener('click', () => {
    dom.winModal.classList.add('hidden');
    handleReset();
  });
  dom.btnWinHome.addEventListener('click', showHomeScreen);

  // Keyboard shortcuts: Enter = GO, Z / Backspace = Undo
  document.addEventListener('keydown', (e) => {
    if (dom.gameScreen.classList.contains('hidden')) return;
    if (!dom.winModal.classList.contains('hidden') || !dom.rulesModal.classList.contains('hidden')) return;

    if (e.key === 'Enter' && !dom.btnGo.disabled) {
      e.preventDefault();
      handleGo();
    } else if ((e.key === 'u' || e.key === 'U') && !dom.btnUndo.disabled) {
      e.preventDefault();
      handleUndo();
    }
  });

  // Boot to Home Screen
  renderHomeLevels();
})();
