"use strict";

const Store2048 = (() => {
  const STATE_KEY = "game2048:state";
  const LEADERBOARD_KEY = "game2048:leaderboard";
  const BEST_KEY = "game2048:best";
  const LEADERBOARD_LIMIT = 10;
  const SIZE = 4;

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // хранилище недоступно: игра продолжает работать, просто без сохранения
    }
  }

  function isValidTile(tile) {
    return (
      tile !== null &&
      typeof tile === "object" &&
      Number.isInteger(tile.id) &&
      tile.id > 0 &&
      Number.isInteger(tile.value) &&
      tile.value >= 2 &&
      (tile.value & (tile.value - 1)) === 0 &&
      Number.isInteger(tile.row) &&
      tile.row >= 0 &&
      tile.row < SIZE &&
      Number.isInteger(tile.col) &&
      tile.col >= 0 &&
      tile.col < SIZE
    );
  }

  function isValidTileList(tiles) {
    if (!Array.isArray(tiles) || tiles.length > SIZE * SIZE || !tiles.every(isValidTile)) return false;

    const positions = new Set(tiles.map((tile) => tile.row * SIZE + tile.col));
    const ids = new Set(tiles.map((tile) => tile.id));
    return positions.size === tiles.length && ids.size === tiles.length;
  }

  function isValidScore(score) {
    return Number.isInteger(score) && score >= 0;
  }

  function loadState() {
    const saved = read(STATE_KEY);
    if (!saved || !isValidTileList(saved.tiles) || !isValidScore(saved.score)) return null;

    const previous =
      saved.previous && isValidTileList(saved.previous.tiles) && isValidScore(saved.previous.score)
        ? { tiles: saved.previous.tiles, score: saved.previous.score }
        : null;

    const maxId = Math.max(0, ...saved.tiles.map((tile) => tile.id), ...(previous ? previous.tiles.map((tile) => tile.id) : []));

    return {
      tiles: saved.tiles.map(({ id, value, row, col }) => ({ id, value, row, col })),
      score: saved.score,
      over: saved.over === true,
      recordSaved: saved.recordSaved === true,
      previous,
      nextId: Number.isInteger(saved.nextId) && saved.nextId > maxId ? saved.nextId : maxId + 1,
    };
  }

  function saveState(state) {
    write(STATE_KEY, {
      tiles: state.tiles,
      score: state.score,
      over: state.over,
      recordSaved: state.recordSaved,
      previous: state.previous,
      nextId: state.nextId,
    });
  }

  function loadBest() {
    const best = read(BEST_KEY);
    return isValidScore(best) ? best : 0;
  }

  function saveBest(best) {
    write(BEST_KEY, best);
  }

  function isValidRecord(record) {
    return (
      record !== null &&
      typeof record === "object" &&
      typeof record.name === "string" &&
      isValidScore(record.score) &&
      typeof record.date === "string" &&
      !Number.isNaN(Date.parse(record.date))
    );
  }

  function sortRecords(records) {
    return records.sort((a, b) => b.score - a.score || Date.parse(a.date) - Date.parse(b.date));
  }

  function loadLeaderboard() {
    const saved = read(LEADERBOARD_KEY);
    if (!Array.isArray(saved)) return [];
    return sortRecords(saved.filter(isValidRecord)).slice(0, LEADERBOARD_LIMIT);
  }

  function addRecord(record) {
    const records = sortRecords([...loadLeaderboard(), record]).slice(0, LEADERBOARD_LIMIT);
    write(LEADERBOARD_KEY, records);
    return records;
  }

  return { loadState, saveState, loadBest, saveBest, loadLeaderboard, addRecord, LEADERBOARD_LIMIT };
})();
