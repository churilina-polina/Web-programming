"use strict";

const CityForm = (() => {
  const DEBOUNCE_MS = 300;
  const MIN_QUERY_LENGTH = 2;
  let formCounter = 0;

  const normalize = (text) => text.trim().toLowerCase().replaceAll("ё", "е");

  // onPick возвращает текст ошибки, если город добавить нельзя
  function create({ submitLabel, onPick }) {
    const form = document.getElementById("cityFormTemplate").content.firstElementChild.cloneNode(true);
    const label = form.querySelector(".city-form__label");
    const input = form.querySelector(".city-form__input");
    const submit = form.querySelector(".city-form__submit");
    const error = form.querySelector(".city-form__error");
    const status = form.querySelector(".city-form__status");
    const list = form.querySelector(".city-form__list");

    formCounter += 1;
    input.id = `cityInput${formCounter}`;
    list.id = `cityList${formCounter}`;
    label.htmlFor = input.id;
    input.setAttribute("aria-controls", list.id);
    submit.textContent = submitLabel;

    let options = [];
    let highlighted = -1;
    let timer = null;
    let request = null;
    let lastQuery = "";

    function showMessage(node, text) {
      node.textContent = text;
      node.hidden = !text;
    }

    function showError(text) {
      showMessage(error, text);
      input.setAttribute("aria-invalid", String(Boolean(text)));
    }

    function closeList() {
      options = [];
      highlighted = -1;
      list.replaceChildren();
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }

    function cancelSearch() {
      clearTimeout(timer);
      if (request) request.abort();
      request = null;
    }

    function reset() {
      cancelSearch();
      closeList();
      input.value = "";
      lastQuery = "";
      showError("");
      showMessage(status, "");
      submit.disabled = false;
    }

    function pick(city) {
      cancelSearch();
      const problem = onPick(city);

      if (problem) {
        closeList();
        showMessage(status, "");
        showError(problem);
        return;
      }

      reset();
    }

    function highlight(index) {
      highlighted = index;

      [...list.children].forEach((item, position) => {
        const active = position === index;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-selected", String(active));
        if (active) input.setAttribute("aria-activedescendant", item.id);
      });
    }

    function showOptions(cities) {
      closeList();
      options = cities;

      const items = cities.map((city, index) => {
        const name = document.createElement("span");
        name.className = "city-option__name";
        name.textContent = city.name;

        const place = document.createElement("span");
        place.className = "city-option__place";
        place.textContent = [city.region, city.country].filter(Boolean).join(", ");

        const item = document.createElement("li");
        item.className = "city-option";
        item.id = `${list.id}-${index}`;
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", "false");
        item.append(name, place);
        item.addEventListener("click", () => pick(city));
        return item;
      });

      list.replaceChildren(...items);
      list.hidden = items.length === 0;
      input.setAttribute("aria-expanded", String(items.length > 0));
    }

    async function search(query) {
      cancelSearch();
      const controller = new AbortController();
      request = controller;
      showMessage(status, "Ищем города…");

      try {
        const cities = await WeatherApi.searchCities(query, controller.signal);
        if (request !== controller) return;

        showOptions(cities);
        showMessage(status, cities.length ? "" : "Ничего не нашлось");
      } catch {
        if (request !== controller) return;

        closeList();
        showMessage(status, "Не удалось загрузить подсказки. Проверьте интернет.");
      }
    }

    input.addEventListener("input", () => {
      const query = input.value.trim();
      // автозамена может прислать событие без изменения текста: список не должен пропадать
      if (query === lastQuery) return;
      lastQuery = query;

      cancelSearch();
      showError("");
      closeList();
      showMessage(status, "");

      if (query.length >= MIN_QUERY_LENGTH) timer = setTimeout(() => search(query), DEBOUNCE_MS);
    });

    // поле не теряет фокус при нажатии на подсказку, иначе список успевает измениться до клика
    list.addEventListener("mousedown", (event) => event.preventDefault());

    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !list.hidden) {
        event.stopPropagation();
        closeList();
        return;
      }

      if (!options.length || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;

      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = highlighted === -1 && step === -1 ? options.length - 1 : (highlighted + step + options.length) % options.length;
      highlight(next);
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (highlighted >= 0) {
        pick(options[highlighted]);
        return;
      }

      const query = input.value.trim();

      if (!query) {
        showError("Введите название города");
        input.focus();
        return;
      }

      cancelSearch();
      const controller = new AbortController();
      request = controller;
      submit.disabled = true;
      showError("");
      showMessage(status, "Проверяем город…");

      try {
        const cities = await WeatherApi.searchCities(query, controller.signal);
        if (request !== controller) return;

        const exact = cities.find((city) => normalize(city.name) === normalize(query));

        if (exact) {
          pick(exact);
          return;
        }

        showOptions(cities);
        showMessage(status, "");
        showError(
          cities.length
            ? `Города «${query}» нет. Выберите вариант из списка.`
            : `Город «${query}» не найден. Проверьте название.`
        );
      } catch {
        if (request !== controller) return;

        showMessage(status, "");
        showError("Не получилось проверить город: нет связи с сервером.");
      } finally {
        submit.disabled = false;
      }
    });

    return { element: form, reset, focus: () => input.focus() };
  }

  return { create };
})();
