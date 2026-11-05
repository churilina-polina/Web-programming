"use strict";

const Game2048 = (() => {
  const SIZE = 4;
  const DIRECTIONS = ["up", "down", "left", "right"];

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function randomTileValue() {
    return Math.random() < 0.9 ? 2 : 4;
  }

  // Клетки линии в порядке от края, к которому едут плитки
  function lineCoords(direction, index) {
    const coords = [];

    for (let step = 0; step < SIZE; step++) {
      if (direction === "left") coords.push({ row: index, col: step });
      else if (direction === "right") coords.push({ row: index, col: SIZE - 1 - step });
      else if (direction === "up") coords.push({ row: step, col: index });
      else coords.push({ row: SIZE - 1 - step, col: index });
    }

    return coords;
  }

  // Плитки одной линии сдвигаются к краю и сливаются, пока в ряду остаются равные соседи:
  // [4, 4, 4, 4] -> [16] (+8 +8 +16), [16, 16, 2, 2] -> [32, 4] (+32 +4)
  function move(tiles, direction, nextId) {
    const byPosition = new Map(tiles.map((tile) => [tile.row * SIZE + tile.col, tile]));
    const resultTiles = [];
    const removed = [];
    const mergedIds = new Set();
    let gained = 0;
    let moved = false;

    for (let index = 0; index < SIZE; index++) {
      const coords = lineCoords(direction, index);
      const stack = [];

      for (const { row, col } of coords) {
        const tile = byPosition.get(row * SIZE + col);
        if (!tile) continue;

        stack.push({ value: tile.value, sources: [tile] });

        while (stack.length >= 2 && stack[stack.length - 1].value === stack[stack.length - 2].value) {
          const second = stack.pop();
          const first = stack.pop();
          const value = first.value + second.value;
          gained += value;
          stack.push({ value, sources: [...first.sources, ...second.sources] });
        }
      }

      stack.forEach((group, position) => {
        const { row, col } = coords[position];

        if (group.sources.length === 1) {
          const tile = group.sources[0];
          if (tile.row !== row || tile.col !== col) moved = true;
          resultTiles.push({ id: tile.id, value: tile.value, row, col });
          return;
        }

        moved = true;
        const id = nextId();
        mergedIds.add(id);
        resultTiles.push({ id, value: group.value, row, col });
        group.sources.forEach((source) => removed.push({ id: source.id, row, col }));
      });
    }

    return { tiles: resultTiles, removed, mergedIds, gained, moved };
  }

  function canMove(tiles) {
    if (tiles.length < SIZE * SIZE) return true;
    return DIRECTIONS.some((direction) => move(tiles, direction, () => 0).moved);
  }

  function freeCells(tiles) {
    const taken = new Set(tiles.map((tile) => tile.row * SIZE + tile.col));
    const cells = [];

    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        if (!taken.has(row * SIZE + col)) cells.push({ row, col });
      }
    }

    return cells;
  }

  function spawnTiles(tiles, count, nextId) {
    const free = freeCells(tiles);
    const spawned = [];

    for (let i = 0; i < count && free.length > 0; i++) {
      const [cell] = free.splice(randomInt(0, free.length - 1), 1);
      spawned.push({ id: nextId(), value: randomTileValue(), row: cell.row, col: cell.col });
    }

    return spawned;
  }

  function createInitialTiles(nextId) {
    return spawnTiles([], randomInt(1, 3), nextId);
  }

  return { SIZE, move, canMove, spawnTiles, createInitialTiles, randomInt };
})();
