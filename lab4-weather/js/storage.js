"use strict";

// Сохраняется только то, что ввёл пользователь; прогноз всегда запрашивается заново
const WeatherStore = (() => {
  const KEY = "weather:state";

  function isPlace(place) {
    return (
      place !== null &&
      typeof place === "object" &&
      typeof place.id === "string" &&
      typeof place.name === "string" &&
      Number.isFinite(place.lat) &&
      Number.isFinite(place.lon)
    );
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (!saved || !isPlace(saved.primary)) return null;

      const cities = Array.isArray(saved.cities) ? saved.cities.filter(isPlace) : [];
      return { primary: saved.primary, cities, activeId: saved.activeId };
    } catch {
      return null;
    }
  }

  function save({ primary, cities, activeId }) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ primary, cities, activeId }));
    } catch {
      // хранилище недоступно: приложение работает без сохранения
    }
  }

  return { load, save };
})();
