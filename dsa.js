(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TollMasterDSA = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Explicit FIFO Queue data structure for waiting vehicles at the toll plaza.
   */
  class Queue {
    constructor(items = []) {
      this._items = items.map((item) => cloneVehicle(item));
    }

    enqueue(item) {
      this._items.push(cloneVehicle(item));
      return this;
    }

    dequeue() {
      if (this.isEmpty()) return null;
      return this._items.shift();
    }

    /**
     * Removes a specific vehicle by ID (used in Free Selection levels 1 & 2).
     */
    removeById(id) {
      const idx = this._items.findIndex((v) => v.id === id);
      if (idx === -1) return null;
      const [removed] = this._items.splice(idx, 1);
      return removed;
    }

    peek() {
      return this._items.length > 0 ? this._items[0] : null;
    }

    peekAt(index) {
      return index >= 0 && index < this._items.length ? this._items[index] : null;
    }

    indexOfId(id) {
      return this._items.findIndex((v) => v.id === id);
    }

    size() {
      return this._items.length;
    }

    isEmpty() {
      return this._items.length === 0;
    }

    toArray() {
      return this._items.map((item) => cloneVehicle(item));
    }

    clone() {
      return new Queue(this._items);
    }
  }

  /**
   * Explicit LIFO Stack data structure for the Undo history.
   */
  class Stack {
    constructor(items = []) {
      this._items = items.map((item) => cloneSnapshot(item));
    }

    push(item) {
      this._items.push(cloneSnapshot(item));
      return this;
    }

    pop() {
      if (this.isEmpty()) return null;
      return this._items.pop();
    }

    peek() {
      return this._items.length > 0 ? this._items[this._items.length - 1] : null;
    }

    size() {
      return this._items.length;
    }

    isEmpty() {
      return this._items.length === 0;
    }

    toArray() {
      return this._items.map((item) => cloneSnapshot(item));
    }

    clone() {
      return new Stack(this._items);
    }
  }

  const CAR_PALETTE = [
    { body: '#3b82f6', accent: '#1d4ed8', name: 'Blue' },
    { body: '#8b5cf6', accent: '#6d28d9', name: 'Purple' },
    { body: '#ec4899', accent: '#be185d', name: 'Pink' },
    { body: '#ef4444', accent: '#b91c1c', name: 'Red' },
    { body: '#10b981', accent: '#047857', name: 'Emerald' },
    { body: '#06b6d4', accent: '#0e7490', name: 'Cyan' }
  ];

  const LONG_PALETTE = [
    { body: '#f59e0b', accent: '#b45309', name: 'Amber Bus' },
    { body: '#f97316', accent: '#c2410c', name: 'Orange Coach' },
    { body: '#eab308', accent: '#a16207', name: 'Gold Shuttle' }
  ];

  function createVehicle(type, num, colorIndex) {
    const isLong = type === 'long';
    const palette = isLong
      ? LONG_PALETTE[(colorIndex ?? num) % LONG_PALETTE.length]
      : CAR_PALETTE[(colorIndex ?? num) % CAR_PALETTE.length];

    const totalPasses = isLong ? 2 : 1;
    return {
      id: `${isLong ? 'L' : 'S'}#${num}`,
      num,
      type,
      units: isLong ? 2 : 1,
      totalPasses,
      remainingPasses: totalPasses,
      // Array tracking each pass state ('pending' | 'done')
      passes: Array.from({ length: totalPasses }, () => 'pending'),
      color: palette.body,
      accent: palette.accent,
      location: 'queue'
    };
  }

  function cloneVehicle(v) {
    return {
      ...v,
      passes: [...v.passes]
    };
  }

  function cloneSnapshot(snap) {
    return {
      round: snap.round,
      label: snap.label,
      summary: snap.summary,
      vehiclesMoved: [...snap.vehiclesMoved],
      queue: snap.queue.map(cloneVehicle),
      waiting: snap.waiting.map(cloneVehicle),
      exited: snap.exited.map(cloneVehicle),
      movesLog: [...snap.movesLog]
    };
  }

  const GATE_CAPACITY = 2;

  const LEVELS = [
    {
      id: 'level-1',
      number: 1,
      name: 'Level 1: Basic Plaza',
      shortName: 'Basic',
      mode: 'free',
      waitingLimit: Infinity,
      description:
        'Learn the toll gate! Select any waiting vehicle(s) up to 2 units. Long vehicles stop in the Waiting Area after Pass 1.',
      badge: 'Free Selection · Unlimited Bay',
      vehicles: [
        createVehicle('small', 1, 0),
        createVehicle('small', 2, 1),
        createVehicle('long', 3, 0),
        createVehicle('small', 4, 2),
        createVehicle('long', 5, 1)
      ]
    },
    {
      id: 'level-2',
      number: 2,
      name: 'Level 2: Smart Strategy',
      shortName: 'Strategy',
      mode: 'free',
      waitingLimit: Infinity,
      description:
        'Use a Greedy strategy: pair two small cars together whenever possible to hit the theoretical minimum ceil(S/2) + 2L rounds!',
      badge: 'Free Selection · Greedy Optimal',
      // Exact verified example from problem statement: S#1, L#2, S#3, L#4, S#5, S#6 (S=4, L=2 -> Best 6)
      vehicles: [
        createVehicle('small', 1, 0),
        createVehicle('long', 2, 0),
        createVehicle('small', 3, 1),
        createVehicle('long', 4, 1),
        createVehicle('small', 5, 3),
        createVehicle('small', 6, 4)
      ]
    },
    {
      id: 'level-3',
      number: 3,
      name: 'Level 3: Strict FIFO',
      shortName: 'Strict FIFO',
      mode: 'fifo',
      waitingLimit: 2,
      description:
        'Strict FIFO rules! Only the front vehicle(s) in the queue can pass, two small cars pair only if adjacent, and the Waiting Area holds at most 2 long vehicles.',
      badge: 'Strict FIFO · Max 2 Waiting',
      // Exact verified example from problem statement: S#1, L#2, S#3, L#4, S#5, S#6 -> Best 7 under strict FIFO
      vehicles: [
        createVehicle('small', 1, 0),
        createVehicle('long', 2, 0),
        createVehicle('small', 3, 1),
        createVehicle('long', 4, 1),
        createVehicle('small', 5, 3),
        createVehicle('small', 6, 4)
      ]
    },
    {
      id: 'level-4',
      number: 4,
      name: 'Level 4: Rush Hour Bay',
      shortName: 'Rush Hour',
      mode: 'fifo',
      waitingLimit: 1,
      description:
        'Tight bottleneck! Strict FIFO plus a 1-slot Waiting Area: you must clear a waiting long vehicle before another long vehicle can enter!',
      badge: 'Strict FIFO · Max 1 Waiting',
      vehicles: [
        createVehicle('long', 1, 0),
        createVehicle('small', 2, 0),
        createVehicle('small', 3, 2),
        createVehicle('long', 4, 1),
        createVehicle('small', 5, 1),
        createVehicle('long', 6, 2),
        createVehicle('small', 7, 3)
      ]
    }
  ];

  function generateCustomVehicles(smallCount, longCount, seedPattern = 'interleaved') {
    const smalls = Math.max(0, Math.min(12, Number(smallCount) || 0));
    const longs = Math.max(0, Math.min(8, Number(longCount) || 0));
    const types = [];

    if (seedPattern === 'random') {
      for (let i = 0; i < smalls; i++) types.push('small');
      for (let i = 0; i < longs; i++) types.push('long');
      for (let i = types.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [types[i], types[j]] = [types[j], types[i]];
      }
    } else {
      let sLeft = smalls;
      let lLeft = longs;
      while (sLeft > 0 || lLeft > 0) {
        if (sLeft > 0) {
          types.push('small');
          sLeft--;
        }
        if (lLeft > 0) {
          types.push('long');
          lLeft--;
        }
      }
    }

    return types.map((t, idx) => createVehicle(t, idx + 1, idx));
  }

  /**
   * Computes exact minimum rounds from any current game state.
   * - Free mode: Greedy ceil(S / 2) + total remaining long passes.
   * - Strict FIFO mode: Exact memoized DP over (queueIndex, waitingCount).
   */
  function computeOptimalRounds(queueItems, waitingItems, mode = 'free', waitingLimit = Infinity) {
    if (mode !== 'fifo') {
      const smallCount = queueItems.filter((v) => v.type === 'small').length;
      const longPassesInQueue = queueItems
        .filter((v) => v.type === 'long')
        .reduce((sum, v) => sum + v.remainingPasses, 0);
      const longPassesWaiting = waitingItems.reduce((sum, v) => sum + v.remainingPasses, 0);
      return Math.ceil(smallCount / 2) + longPassesInQueue + longPassesWaiting;
    }

    const n = queueItems.length;
    const cap = Number.isFinite(waitingLimit) ? waitingLimit : n + waitingItems.length;
    const initialW = waitingItems.length;
    const memo = new Map();

    function dp(idx, w) {
      if (idx === n && w === 0) return 0;
      const key = `${idx}:${w}`;
      if (memo.has(key)) return memo.get(key);

      let best = Infinity;

      // Option A: Give a waiting long vehicle its 2nd pass
      if (w > 0) {
        best = Math.min(best, 1 + dp(idx, w - 1));
      }

      // Option B: Process from the front of the queue
      if (idx < n) {
        const front = queueItems[idx];
        if (front.type === 'small') {
          // 1 small vehicle
          best = Math.min(best, 1 + dp(idx + 1, w));
          // 2 adjacent small vehicles
          if (idx + 1 < n && queueItems[idx + 1].type === 'small') {
            best = Math.min(best, 1 + dp(idx + 2, w));
          }
        } else if (w < cap) {
          // 1st pass of front long vehicle -> moves to waiting area
          best = Math.min(best, 1 + dp(idx + 1, w + 1));
        }
      }

      memo.set(key, best);
      return best;
    }

    return dp(0, initialW);
  }

  /**
   * Core game state & rules controller for Toll Master.
   */
  class TollGameEngine {
    constructor(levelConfig) {
      this.loadLevel(levelConfig || LEVELS[0]);
    }

    loadLevel(levelConfig) {
      this.level = {
        ...levelConfig,
        vehicles: levelConfig.vehicles.map(cloneVehicle)
      };
      this.queue = new Queue(this.level.vehicles);
      this.waiting = [];
      this.exited = [];
      this.undoStack = new Stack();
      this.round = 1;
      this.selectedIds = [];
      this.movesLog = [];
      this.undoCount = 0;
      this.bestRounds = computeOptimalRounds(
        this.queue.toArray(),
        this.waiting,
        this.level.mode,
        this.level.waitingLimit
      );
    }

    getState() {
      const queueArr = this.queue.toArray();
      const waitingArr = this.waiting.map(cloneVehicle);
      const exitedArr = this.exited.map(cloneVehicle);
      const totalVehicles = queueArr.length + waitingArr.length + exitedArr.length;
      const isWon = queueArr.length === 0 && waitingArr.length === 0 && totalVehicles > 0;
      const roundsUsed = isWon ? this.round - 1 : this.round - 1;
      const selectedVehicles = this.getSelectedVehicles();
      const validation = this.validateSelection(this.selectedIds);

      return {
        level: this.level,
        round: this.round,
        roundsUsed,
        bestRounds: this.bestRounds,
        optimalRemaining: computeOptimalRounds(
          queueArr,
          waitingArr,
          this.level.mode,
          this.level.waitingLimit
        ),
        queue: queueArr,
        waiting: waitingArr,
        exited: exitedArr,
        undoStack: this.undoStack.toArray(),
        selectedIds: [...this.selectedIds],
        selectedVehicles,
        selectedUnits: selectedVehicles.reduce((sum, v) => sum + v.units, 0),
        gateCapacity: GATE_CAPACITY,
        validation,
        isWon,
        undoCount: this.undoCount,
        movesLog: [...this.movesLog]
      };
    }

    findVehicle(id) {
      const qv = this.queue.toArray().find((v) => v.id === id);
      if (qv) return { vehicle: qv, source: 'queue', queueIndex: this.queue.indexOfId(id) };
      const wIdx = this.waiting.findIndex((v) => v.id === id);
      if (wIdx !== -1) return { vehicle: cloneVehicle(this.waiting[wIdx]), source: 'waiting', waitingIndex: wIdx };
      return null;
    }

    getSelectedVehicles() {
      return this.selectedIds
        .map((id) => this.findVehicle(id))
        .filter(Boolean)
        .map((entry) => ({ ...entry.vehicle, source: entry.source, queueIndex: entry.queueIndex }));
    }

    /**
     * Toggles selection of a vehicle with rule-aware feedback.
     * Returns { ok, reason, selectedIds }.
     */
    toggleSelect(id) {
      const idx = this.selectedIds.indexOf(id);
      if (idx !== -1) {
        this.selectedIds.splice(idx, 1);
        return { ok: true, reason: '', selectedIds: [...this.selectedIds] };
      }

      const candidate = [...this.selectedIds, id];
      const check = this.validateSelection(candidate, { allowEmpty: false });
      if (!check.valid) {
        return { ok: false, reason: check.reason, selectedIds: [...this.selectedIds] };
      }

      this.selectedIds = candidate;
      return { ok: true, reason: check.summary, selectedIds: [...this.selectedIds] };
    }

    clearSelection() {
      this.selectedIds = [];
    }

    /**
     * Checks whether a given array of vehicle IDs forms a legal Toll Gate round.
     */
    validateSelection(ids = this.selectedIds, opts = {}) {
      if (!ids || ids.length === 0) {
        return {
          valid: Boolean(opts.allowEmpty),
          canGo: false,
          units: 0,
          reason: 'Select 1–2 small cars or 1 long vehicle to pass the gate.',
          summary: 'Waiting for selection'
        };
      }

      const entries = ids.map((id) => this.findVehicle(id));
      if (entries.some((e) => !e)) {
        return { valid: false, canGo: false, units: 0, reason: 'Vehicle no longer available.' };
      }

      const totalUnits = entries.reduce((sum, e) => sum + e.vehicle.units, 0);
      if (totalUnits > GATE_CAPACITY) {
        const hasLong = entries.some((e) => e.vehicle.type === 'long');
        const reason = hasLong
          ? entries.length === 2 && entries.every((e) => e.vehicle.type === 'long')
            ? 'Invalid: 2 long vehicles = 4 units (Gate max is 2 units).'
            : 'Invalid: 1 small + 1 long = 3 units (Gate max is 2 units).'
          : `Invalid: ${entries.length} small cars = ${totalUnits} units (Gate max is 2 units).`;
        return { valid: false, canGo: false, units: totalUnits, reason };
      }

      // Check waiting area capacity for long vehicles on Pass 1
      const enteringWaiting = entries.filter(
        (e) => e.source === 'queue' && e.vehicle.type === 'long'
      ).length;
      if (
        enteringWaiting > 0 &&
        Number.isFinite(this.level.waitingLimit) &&
        this.waiting.length + enteringWaiting > this.level.waitingLimit
      ) {
        return {
          valid: false,
          canGo: false,
          units: totalUnits,
          reason: `Waiting Area is full (${this.waiting.length}/${this.level.waitingLimit})! Clear a waiting long vehicle first.`
        };
      }

      // Check strict FIFO constraints in Level 3 / FIFO mode
      if (this.level.mode === 'fifo') {
        const queueEntries = entries.filter((e) => e.source === 'queue');
        const waitingEntries = entries.filter((e) => e.source === 'waiting');

        if (queueEntries.length > 0 && waitingEntries.length > 0) {
          return {
            valid: false,
            canGo: false,
            units: totalUnits,
            reason: 'Gate capacity exceeded or mixed sources.'
          };
        }

        if (queueEntries.length === 1) {
          if (queueEntries[0].queueIndex !== 0) {
            return {
              valid: false,
              canGo: false,
              units: totalUnits,
              reason: `Strict FIFO: Only the front vehicle (${this.queue.peek().id}) can leave the queue first.`
            };
          }
        } else if (queueEntries.length === 2) {
          const sortedIndices = queueEntries.map((e) => e.queueIndex).sort((a, b) => a - b);
          if (sortedIndices[0] !== 0 || sortedIndices[1] !== 1) {
            return {
              valid: false,
              canGo: false,
              units: totalUnits,
              reason:
                'Strict FIFO: Two small cars can pass together only if they are both at the front and next to each other.'
            };
          }
        }
      }

      // Build friendly summary
      let summary = '';
      if (entries.length === 2 && entries.every((e) => e.vehicle.type === 'small')) {
        summary = `Pass 2 small cars (${entries.map((e) => e.vehicle.id).join(' + ')})`;
      } else {
        const e = entries[0];
        if (e.vehicle.type === 'small') {
          summary = `Pass 1 small car (${e.vehicle.id})`;
        } else if (e.source === 'queue') {
          summary = `${e.vehicle.id}: Pass 1/2 -> Waiting Area`;
        } else {
          summary = `${e.vehicle.id}: Pass 2/2 -> Exit!`;
        }
      }

      return {
        valid: true,
        canGo: true,
        units: totalUnits,
        reason: '',
        summary
      };
    }

    /**
     * Executes the selected round, pushes pre-move snapshot onto the Undo Stack,
     * updates Queue / Waiting Area / Exited lists, and returns animation info.
     */
    executeRound() {
      const check = this.validateSelection(this.selectedIds);
      if (!check.valid || !check.canGo) {
        return { ok: false, reason: check.reason };
      }

      // Snapshot current state BEFORE applying move (for Stack Undo)
      const preSnapshot = {
        round: this.round,
        label: `R${this.round}`,
        summary: check.summary,
        vehiclesMoved: [...this.selectedIds],
        queue: this.queue.toArray(),
        waiting: this.waiting.map(cloneVehicle),
        exited: this.exited.map(cloneVehicle),
        movesLog: [...this.movesLog]
      };
      this.undoStack.push(preSnapshot);

      const movedEvents = [];
      const idsToProcess = [...this.selectedIds];

      // Process queue removals in front-to-back order if FIFO, or by ID in free mode
      for (const id of idsToProcess) {
        const qIdx = this.queue.indexOfId(id);
        if (qIdx !== -1) {
          const vehicle =
            this.level.mode === 'fifo' && qIdx === 0
              ? this.queue.dequeue()
              : this.queue.removeById(id);

          const passIndex = vehicle.totalPasses - vehicle.remainingPasses;
          if (passIndex >= 0 && passIndex < vehicle.passes.length) {
            vehicle.passes[passIndex] = 'done';
          }
          vehicle.remainingPasses -= 1;

          if (vehicle.remainingPasses > 0) {
            vehicle.location = 'waiting';
            this.waiting.push(vehicle);
            movedEvents.push({ vehicle: cloneVehicle(vehicle), from: 'queue', to: 'waiting' });
          } else {
            vehicle.location = 'exited';
            this.exited.push(vehicle);
            movedEvents.push({ vehicle: cloneVehicle(vehicle), from: 'queue', to: 'exited' });
          }
          continue;
        }

        const wIdx = this.waiting.findIndex((v) => v.id === id);
        if (wIdx !== -1) {
          const [vehicle] = this.waiting.splice(wIdx, 1);
          const passIndex = vehicle.totalPasses - vehicle.remainingPasses;
          if (passIndex >= 0 && passIndex < vehicle.passes.length) {
            vehicle.passes[passIndex] = 'done';
          }
          vehicle.remainingPasses -= 1;
          vehicle.location = 'exited';
          this.exited.push(vehicle);
          movedEvents.push({ vehicle: cloneVehicle(vehicle), from: 'waiting', to: 'exited' });
        }
      }

      this.movesLog.push({
        round: this.round,
        summary: check.summary,
        vehicleIds: [...idsToProcess],
        units: check.units
      });

      this.round += 1;
      this.selectedIds = [];

      return {
        ok: true,
        summary: check.summary,
        movedEvents,
        state: this.getState()
      };
    }

    /**
     * Pops the most recent round snapshot from the Undo Stack (LIFO) and restores state.
     */
    undo() {
      if (this.undoStack.isEmpty()) {
        return { ok: false, reason: 'Undo stack is empty!' };
      }

      const prev = this.undoStack.pop();
      this.round = prev.round;
      this.queue = new Queue(prev.queue);
      this.waiting = prev.waiting.map(cloneVehicle);
      this.exited = prev.exited.map(cloneVehicle);
      this.movesLog = [...prev.movesLog];
      this.selectedIds = [];
      this.undoCount += 1;

      return {
        ok: true,
        restoredLabel: prev.label,
        restoredSummary: prev.summary,
        state: this.getState()
      };
    }

    /**
     * Returns an optimal next move (ids + explanation) from the current state.
     */
    getGreedyHint() {
      const q = this.queue.toArray();
      const w = this.waiting;
      if (q.length === 0 && w.length === 0) return null;

      if (this.level.mode !== 'fifo') {
        const smalls = q.filter((v) => v.type === 'small');
        if (smalls.length >= 2) {
          return {
            ids: [smalls[0].id, smalls[1].id],
            explanation: `Greedy move: pair 2 small cars (${smalls[0].id} + ${smalls[1].id}) to use all 2 gate units in 1 round.`
          };
        }
        if (w.length > 0) {
          return {
            ids: [w[0].id],
            explanation: `Clear waiting long vehicle ${w[0].id} (Pass 2/2).`
          };
        }
        if (q.length > 0) {
          return {
            ids: [q[0].id],
            explanation:
              q[0].type === 'long'
                ? `Send long vehicle ${q[0].id} through Pass 1/2 into the Waiting Area.`
                : `Send the last small car ${q[0].id} through the gate.`
          };
        }
      }

      // Strict FIFO hint: pick an action that preserves optimal DP score
      const currentOpt = computeOptimalRounds(q, w, 'fifo', this.level.waitingLimit);
      const candidates = [];

      if (q.length >= 2 && q[0].type === 'small' && q[1].type === 'small') {
        candidates.push({
          ids: [q[0].id, q[1].id],
          nextOpt: computeOptimalRounds(q.slice(2), w, 'fifo', this.level.waitingLimit),
          explanation: `Pair adjacent front small cars ${q[0].id} + ${q[1].id} in 1 round!`
        });
      }
      if (q.length >= 1) {
        if (q[0].type === 'small') {
          candidates.push({
            ids: [q[0].id],
            nextOpt: computeOptimalRounds(q.slice(1), w, 'fifo', this.level.waitingLimit),
            explanation: `Front car ${q[0].id} cannot pair right now — send it through.`
          });
        } else if (
          !Number.isFinite(this.level.waitingLimit) ||
          w.length < this.level.waitingLimit
        ) {
          candidates.push({
            ids: [q[0].id],
            nextOpt: computeOptimalRounds(q.slice(1), [...w, q[0]], 'fifo', this.level.waitingLimit),
            explanation: `Send front long vehicle ${q[0].id} (Pass 1/2) into the Waiting Area.`
          });
        }
      }
      if (w.length > 0) {
        candidates.push({
          ids: [w[0].id],
          nextOpt: computeOptimalRounds(q, w.slice(1), 'fifo', this.level.waitingLimit),
          explanation: `Give waiting vehicle ${w[0].id} its 2nd pass to free Waiting Area space.`
        });
      }

      const bestMove = candidates.find((c) => 1 + c.nextOpt === currentOpt) || candidates[0];
      return bestMove ? { ids: bestMove.ids, explanation: bestMove.explanation } : null;
    }
  }

  return {
    Queue,
    Stack,
    LEVELS,
    GATE_CAPACITY,
    createVehicle,
    generateCustomVehicles,
    computeOptimalRounds,
    TollGameEngine
  };
});
