"use strict";

(() => {
  const { SIZE, move, canMove, spawnTiles, createInitialTiles, randomInt } = Game2048;

  const SLIDE_MS = 140;
  const GAME_OVER_DELAY_MS = 450;
  const SWIPE_MIN_DISTANCE = 24;
  const MAX_NAME_LENGTH = 20;
  const INTERFACE_SCALE_BY_WIDTH = 0.015;
  const INTERFACE_SCALE_BY_HEIGHT = 1 / 46;

  const KEY_TO_DIRECTION = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
  };

  const state = {
    tiles: [],
    score: 0,
    best: 0,
    over: false,
    recordSaved: false,
    previous: null,
    nextId: 1,
  };

  const dom = {
    app: document.getElementById("app"),
    score: document.getElementById("score"),
    scoreGain: document.getElementById("scoreGain"),
    best: document.getElementById("best"),
    undoBtn: document.getElementById("undoBtn"),
    restartBtn: document.getElementById("restartBtn"),
    recordsBtn: document.getElementById("recordsBtn"),
    board: document.getElementById("board"),
    cells: document.getElementById("cells"),
    tiles: document.getElementById("tiles"),
    gameOverPanel: document.getElementById("gameOverPanel"),
    overMessage: document.getElementById("overMessage"),
    recordForm: document.getElementById("recordForm"),
    playerName: document.getElementById("playerName"),
    overRestartBtn: document.getElementById("overRestartBtn"),
    dpad: document.getElementById("dpad"),
    leaderboard: document.getElementById("leaderboard"),
    closeLeaderboardBtn: document.getElementById("closeLeaderboardBtn"),
    leaderboardEmpty: document.getElementById("leaderboardEmpty"),
    recordsTable: document.getElementById("recordsTable"),
    recordsBody: document.getElementById("recordsBody"),
  };

  const tileElements = new Map();
  let leaderboardOpen = false;
  let focusBeforeModal = null;
  let gameOverTimer = null;

  const nextId = () => state.nextId++;
  const cloneTiles = (tiles) => tiles.map(({ id, value, row, col }) => ({ id, value, row, col }));

  // ---------- Масштаб интерфейса ----------

  function scaleInterface() {
    const { clientWidth, clientHeight } = document.documentElement;
    const size = Math.min(clientWidth * INTERFACE_SCALE_BY_WIDTH, clientHeight * INTERFACE_SCALE_BY_HEIGHT);
    document.documentElement.style.fontSize = `${Math.max(16, size)}px`;
  }

  // ---------- Построение поля ----------

  function setPosition(element, { row, col }) {
    element.style.setProperty("--row", row);
    element.style.setProperty("--col", col);
  }

  function buildCells() {
    const cells = [];

    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const cell = document.createElement("div");
        cell.className = "board__cell";
        setPosition(cell, { row, col });
        cells.push(cell);
      }
    }

    dom.cells.replaceChildren(...cells);
  }

  function createTileElement(tile, kind, delayMs) {
    const inner = document.createElement("div");
    inner.className = "tile__inner";
    inner.textContent = tile.value;

    const element = document.createElement("div");
    element.className = "tile";
    element.dataset.value = tile.value;
    element.dataset.length = Math.min(String(tile.value).length, 8);
    element.append(inner);
    setPosition(element, tile);

    if (kind) element.classList.add(`tile--${kind}`);
    if (delayMs !== undefined) element.style.setProperty("--anim-delay", `${delayMs}ms`);

    return element;
  }

  function renderAllTiles(animate) {
    tileElements.clear();

    const elements = state.tiles.map((tile) => {
      const element = createTileElement(tile, animate ? "spawned" : null, 0);
      tileElements.set(tile.id, element);
      return element;
    });

    dom.tiles.replaceChildren(...elements);
  }

  function applyMove(result, spawnedTiles) {
    for (const gone of result.removed) {
      const element = tileElements.get(gone.id);
      if (!element) continue;

      setPosition(element, gone);
      element.classList.add("tile--leaving");
      tileElements.delete(gone.id);
      setTimeout(() => element.remove(), SLIDE_MS + 60);
    }

    const spawnedIds = new Set(spawnedTiles.map((tile) => tile.id));

    for (const tile of state.tiles) {
      const existing = tileElements.get(tile.id);

      if (existing) {
        setPosition(existing, tile);
        continue;
      }

      const kind = spawnedIds.has(tile.id) ? "spawned" : result.mergedIds.has(tile.id) ? "merged" : null;
      const element = createTileElement(tile, kind);
      tileElements.set(tile.id, element);
      dom.tiles.append(element);
    }
  }

  // ---------- Счёт и кнопки ----------

  function showScoreGain(gained) {
    if (gained <= 0) return;

    dom.scoreGain.textContent = `+${gained.toLocaleString("ru-RU")}`;
    dom.scoreGain.classList.remove("is-active");
    void dom.scoreGain.offsetWidth;
    dom.scoreGain.classList.add("is-active");
  }

  function updateScores() {
    dom.score.textContent = state.score.toLocaleString("ru-RU");
    dom.best.textContent = state.best.toLocaleString("ru-RU");
  }

  function updateControls() {
    dom.undoBtn.disabled = !state.previous || state.over;
    dom.app.classList.toggle("is-over", state.over);
    dom.app.classList.toggle("is-paused", state.over || leaderboardOpen);
  }

  function persist() {
    Store2048.saveState(state);
    Store2048.saveBest(state.best);
  }

  // ---------- Конец игры и сохранение рекорда ----------

  function renderGameOverPanel() {
    dom.gameOverPanel.hidden = !state.over;
    if (!state.over) return;

    if (state.recordSaved) {
      dom.overMessage.textContent = "Ваш рекорд сохранен";
      dom.recordForm.hidden = true;
      return;
    }

    dom.overMessage.textContent = `Ваш счёт: ${state.score.toLocaleString("ru-RU")}`;
    dom.recordForm.hidden = false;
    dom.playerName.value = "";
  }

  function showGameOver() {
    renderGameOverPanel();
    if (!state.recordSaved) dom.playerName.focus({ preventScroll: true });
  }

  function handleRecordSubmit(event) {
    event.preventDefault();
    if (!state.over || state.recordSaved) return;

    const name = dom.playerName.value.trim();

    if (!name) {
      dom.playerName.setCustomValidity("Введите имя");
      dom.playerName.reportValidity();
      return;
    }

    Store2048.addRecord({ name: name.slice(0, MAX_NAME_LENGTH), score: state.score, date: new Date().toISOString() });
    state.recordSaved = true;
    persist();
    renderGameOverPanel();
    dom.overRestartBtn.focus({ preventScroll: true });
  }

  // ---------- Таблица рекордов ----------

  function formatRecordDate(iso) {
    return new Date(iso).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function createRecordRow(record, index) {
    const row = document.createElement("tr");
    const cells = [index + 1, record.name, record.score.toLocaleString("ru-RU"), formatRecordDate(record.date)];

    cells.forEach((value, column) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (column === 0) cell.className = "records__rank";
      if (column === 2) cell.className = "records__score";
      row.append(cell);
    });

    return row;
  }

  function renderLeaderboard() {
    const records = Store2048.loadLeaderboard();
    dom.recordsBody.replaceChildren(...records.map(createRecordRow));
    dom.recordsTable.hidden = records.length === 0;
    dom.leaderboardEmpty.hidden = records.length > 0;
  }

  function openLeaderboard() {
    if (leaderboardOpen) return;

    focusBeforeModal = document.activeElement;
    leaderboardOpen = true;
    renderLeaderboard();
    dom.leaderboard.hidden = false;
    updateControls();
    dom.closeLeaderboardBtn.focus();
  }

  function closeLeaderboard() {
    if (!leaderboardOpen) return;

    leaderboardOpen = false;
    dom.leaderboard.hidden = true;
    updateControls();
    if (focusBeforeModal && document.contains(focusBeforeModal)) focusBeforeModal.focus({ preventScroll: true });
  }

  // ---------- Игровой процесс ----------

  function handleMove(direction) {
    if (state.over || leaderboardOpen) return;

    const result = move(state.tiles, direction, nextId);
    if (!result.moved) return;

    const spawned = spawnTiles(result.tiles, randomInt(1, 2), nextId);

    state.previous = { tiles: cloneTiles(state.tiles), score: state.score };
    state.tiles = [...result.tiles, ...spawned];
    state.score += result.gained;
    state.best = Math.max(state.best, state.score);
    state.over = !canMove(state.tiles);

    applyMove(result, spawned);
    showScoreGain(result.gained);
    updateScores();
    updateControls();
    persist();

    if (state.over) {
      clearTimeout(gameOverTimer);
      gameOverTimer = setTimeout(showGameOver, GAME_OVER_DELAY_MS);
    }
  }

  function undo() {
    if (!state.previous || state.over || leaderboardOpen) return;

    state.tiles = cloneTiles(state.previous.tiles);
    state.score = state.previous.score;
    state.previous = null;

    renderAllTiles(false);
    updateScores();
    updateControls();
    persist();
  }

  function startNewGame() {
    clearTimeout(gameOverTimer);

    state.tiles = createInitialTiles(nextId);
    state.score = 0;
    state.over = false;
    state.recordSaved = false;
    state.previous = null;

    renderAllTiles(true);
    renderGameOverPanel();
    updateScores();
    updateControls();
    persist();
  }

  function restoreGame() {
    const saved = Store2048.loadState();
    state.best = Store2048.loadBest();

    if (!saved) {
      startNewGame();
      return;
    }

    Object.assign(state, saved);
    state.best = Math.max(state.best, state.score);

    renderAllTiles(false);
    renderGameOverPanel();
    updateScores();
    updateControls();
  }

  // ---------- Управление ----------

  function setupKeyboard() {
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeLeaderboard();
        return;
      }

      const direction = KEY_TO_DIRECTION[event.key];
      if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.matches("input, textarea, select")) return;
      if (leaderboardOpen) return;

      event.preventDefault();
      handleMove(direction);
    });
  }

  function setupSwipes() {
    let start = null;

    dom.board.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".board__overlay")) return;
      start = { x: event.clientX, y: event.clientY };
    });

    dom.board.addEventListener("pointerup", (event) => {
      if (!start) return;

      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;

      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_DISTANCE) return;

      if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? "right" : "left");
      else handleMove(dy > 0 ? "down" : "up");
    });

    dom.board.addEventListener("pointercancel", () => {
      start = null;
    });
  }

  function setupButtons() {
    dom.undoBtn.addEventListener("click", undo);
    dom.restartBtn.addEventListener("click", startNewGame);
    dom.overRestartBtn.addEventListener("click", startNewGame);
    dom.recordsBtn.addEventListener("click", openLeaderboard);
    dom.recordForm.addEventListener("submit", handleRecordSubmit);
    dom.playerName.addEventListener("input", () => dom.playerName.setCustomValidity(""));

    dom.dpad.addEventListener("click", (event) => {
      const button = event.target.closest("[data-direction]");
      if (button) handleMove(button.dataset.direction);
    });

    dom.leaderboard.addEventListener("click", (event) => {
      if (event.target.closest("[data-close-modal]")) closeLeaderboard();
    });
  }

  // ---------- Запуск ----------

  window.addEventListener("resize", scaleInterface);
  scaleInterface();

  buildCells();
  setupKeyboard();
  setupSwipes();
  setupButtons();
  restoreGame();
})();
