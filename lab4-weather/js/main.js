"use strict";

(() => {
  const MAX_EXTRA_CITIES = 8;
  const INTERFACE_SCALE = 0.0125;
  const CURRENT_PLACE_NAME = "Текущее местоположение";

  const state = {
    primary: null,
    cities: [],
    activeId: null,
    // id места -> { status: "loading" | "ready" | "error", forecast, message, updatedAt, request }
    weather: new Map(),
  };

  const dom = {
    updatedAt: document.getElementById("updatedAt"),
    refreshBtn: document.getElementById("refreshBtn"),
    tabsNav: document.getElementById("tabsNav"),
    tabs: document.getElementById("tabs"),
    addCityBtn: document.getElementById("addCityBtn"),
    onboarding: document.getElementById("onboarding"),
    weather: document.getElementById("weather"),
    modal: document.getElementById("addCityModal"),
    addCityHolder: document.getElementById("addCityHolder"),
  };

  let requestCounter = 0;
  let shownView = "";
  let geoRequest = 0;
  let focusBeforeModal = null;

  const places = () => (state.primary ? [state.primary, ...state.cities] : []);
  const activePlace = () => places().find((place) => place.id === state.activeId) || state.primary;
  const persist = () => WeatherStore.save(state);
  const titleOf = (place) => place.city || place.name;

  function button(className, text, onClick) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = className;
    node.textContent = text;
    node.addEventListener("click", onClick);
    return node;
  }

  function paragraph(className, text) {
    const node = document.createElement("p");
    node.className = className;
    node.textContent = text;
    return node;
  }

  function scaleInterface() {
    const size = document.documentElement.clientWidth * INTERFACE_SCALE;
    document.documentElement.style.fontSize = `${Math.max(16, size)}px`;
  }

  // ---------- Загрузка прогноза ----------

  // если город по координатам определить не получилось, остаётся «Текущее местоположение»
  async function resolveCityName(place) {
    try {
      const city = await WeatherApi.findCityName(place);
      if (!city || state.primary !== place) return;

      place.city = city;
      persist();
      shownView = "";
      render();
    } catch {
      // прогноз работает и без названия
    }
  }

  async function loadWeather(place) {
    if (place.id === "geo" && !place.city) resolveCityName(place);
    requestCounter += 1;
    const request = requestCounter;
    state.weather.set(place.id, { status: "loading", request });
    render();

    let entry;
    try {
      const forecast = await WeatherApi.fetchForecast(place);
      entry = { status: "ready", forecast, updatedAt: new Date(), request };
    } catch {
      const message = navigator.onLine ? "Сервер погоды не отвечает." : "Нет подключения к интернету.";
      entry = { status: "error", message, request };
    }

    // ответ на устаревший запрос (город удалён или нажали «Обновить» ещё раз) игнорируется
    if (state.weather.get(place.id)?.request !== request) return;

    state.weather.set(place.id, entry);
    render();
  }

  const loadAll = () => places().forEach(loadWeather);

  // ---------- Отрисовка ----------

  function renderTabs() {
    const focusedId = document.activeElement?.dataset.placeId;

    const items = places().map((place) => {
      const active = place.id === activePlace().id;

      const tab = button("tab", "", () => selectPlace(place.id));
      tab.dataset.placeId = place.id;
      if (place.id === "geo") tab.append(WeatherView.icon("i-pin", "tab__icon"));
      tab.append(document.createTextNode(titleOf(place)));
      if (active) tab.setAttribute("aria-current", "true");

      const item = document.createElement("li");
      item.className = active ? "tabs__item is-active" : "tabs__item";
      item.append(tab);

      if (place.id !== state.primary.id) {
        const remove = button("tabs__remove", "×", () => removeCity(place.id));
        remove.setAttribute("aria-label", `Удалить город ${place.name}`);
        item.append(remove);
      }

      return item;
    });

    dom.tabs.replaceChildren(...items);
    if (focusedId) dom.tabs.querySelector(`[data-place-id="${focusedId}"]`)?.focus();
  }

  function render() {
    const ready = Boolean(state.primary);
    dom.tabsNav.hidden = !ready;
    dom.refreshBtn.hidden = !ready;
    dom.weather.hidden = !ready;
    if (ready) dom.onboarding.hidden = true;

    if (!ready) {
      dom.updatedAt.textContent = "";
      WeatherView.applySky(null);
      return;
    }

    renderTabs();

    const place = activePlace();
    const entry = state.weather.get(place.id);
    const loading = places().some((item) => state.weather.get(item.id)?.status === "loading");

    dom.refreshBtn.disabled = loading;
    dom.refreshBtn.classList.toggle("is-loading", loading);
    dom.updatedAt.textContent =
      entry?.status === "ready"
        ? `Обновлено в ${entry.updatedAt.toLocaleTimeString("ru-RU")}`
        : "";

    const view = `${place.id}:${entry?.request}:${entry?.status}`;
    if (view === shownView) return;
    shownView = view;

    if (!entry || entry.status === "loading") {
      dom.weather.replaceChildren(WeatherView.renderLoading(titleOf(place)));
      return;
    }

    if (entry.status === "error") {
      WeatherView.applySky("cloudy", true);
      dom.weather.replaceChildren(WeatherView.renderError(titleOf(place), entry.message, () => loadWeather(place)));
      return;
    }

    const { current } = entry.forecast;
    WeatherView.applySky(WeatherView.describe(current.code).kind, current.isDay);
    dom.weather.replaceChildren(...WeatherView.renderForecast(place, entry.forecast));
  }

  // ---------- Города ----------

  function selectPlace(id) {
    state.activeId = id;
    persist();
    render();

    const place = activePlace();
    if (!state.weather.has(place.id)) loadWeather(place);
  }

  function setPrimary(place) {
    geoRequest += 1;
    state.primary = place;
    state.activeId = place.id;
    persist();
    loadWeather(place);
    return null;
  }

  function addCity(city) {
    const duplicate = places().some(
      (place) => place.id === city.id || (place.id !== "geo" && place.name === city.name && place.country === city.country && place.region === city.region)
    );
    if (duplicate) return `Город «${city.name}» уже есть в списке`;
    if (state.cities.length >= MAX_EXTRA_CITIES) return `Можно добавить не больше ${MAX_EXTRA_CITIES} городов`;

    state.cities.push(city);
    state.activeId = city.id;
    persist();
    closeModal();
    loadWeather(city);
    return null;
  }

  function removeCity(id) {
    state.cities = state.cities.filter((city) => city.id !== id);
    state.weather.delete(id);
    if (state.activeId === id) state.activeId = state.primary.id;
    persist();
    render();
  }

  // ---------- Модальное окно ----------

  const addForm = CityForm.create({ submitLabel: "Добавить", onPick: addCity });

  function openModal() {
    focusBeforeModal = document.activeElement;
    addForm.reset();
    dom.modal.hidden = false;
    addForm.focus();
  }

  function closeModal() {
    if (dom.modal.hidden) return;

    dom.modal.hidden = true;
    addForm.reset();
    if (focusBeforeModal && document.contains(focusBeforeModal)) focusBeforeModal.focus();
  }

  // ---------- Первый запуск ----------

  function showOnboarding(...children) {
    dom.onboarding.replaceChildren(WeatherView.createCat({ kind: "partly", isDay: true, temperature: 15 }), ...children);
    dom.onboarding.hidden = false;
  }

  function showCityForm(message) {
    geoRequest += 1;

    const form = CityForm.create({ submitLabel: "Показать погоду", onPick: setPrimary });
    showOnboarding(
      paragraph("onboarding__title", "Где вы сейчас?"),
      paragraph("onboarding__text", message),
      form.element,
      button("btn btn--link", "Попробовать определить автоматически", requestLocation)
    );
    form.focus();
  }

  function requestLocation() {
    if (!navigator.geolocation) {
      showCityForm("Браузер не умеет определять местоположение. Введите свой город.");
      return;
    }

    geoRequest += 1;
    const request = geoRequest;

    showOnboarding(
      paragraph("onboarding__title", "Определяем, где вы"),
      paragraph("onboarding__text", "Разрешите браузеру доступ к геопозиции, чтобы увидеть погоду рядом с вами."),
      Object.assign(document.createElement("div"), { className: "spinner" }),
      button("btn btn--link", "Ввести город вручную", () => showCityForm("Введите город, для которого показать погоду."))
    );

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== geoRequest) return;
        setPrimary({ id: "geo", name: CURRENT_PLACE_NAME, lat: coords.latitude, lon: coords.longitude });
      },
      (failure) => {
        if (request !== geoRequest) return;
        showCityForm(
          failure.code === failure.PERMISSION_DENIED
            ? "Доступ к геопозиции отклонён. Введите свой город, чтобы увидеть прогноз."
            : "Не получилось определить местоположение. Введите свой город."
        );
      },
      { timeout: 15000, maximumAge: 600000 }
    );
  }

  // ---------- Запуск ----------

  dom.addCityHolder.append(addForm.element);
  dom.addCityBtn.addEventListener("click", openModal);
  dom.refreshBtn.addEventListener("click", loadAll);
  // окно закрывается, только если нажатие и началось, и закончилось на фоне или крестике
  let pressedOnClose = false;
  dom.modal.addEventListener("pointerdown", (event) => {
    pressedOnClose = Boolean(event.target.closest("[data-close-modal]"));
  });
  dom.modal.addEventListener("click", (event) => {
    // detail === 0 — «клик» с клавиатуры, без нажатия мышью
    if ((pressedOnClose || event.detail === 0) && event.target.closest("[data-close-modal]")) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });
  window.addEventListener("resize", scaleInterface);
  scaleInterface();

  const saved = WeatherStore.load();

  if (saved) {
    Object.assign(state, saved);
    state.activeId = activePlace().id;
    render();
    loadAll();
  } else {
    render();
    requestLocation();
  }
})();
