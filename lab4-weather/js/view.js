"use strict";

const WeatherView = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const CONDITIONS = {
    0: ["clear", "Ясно"],
    1: ["clear", "Преимущественно ясно"],
    2: ["partly", "Переменная облачность"],
    3: ["cloudy", "Пасмурно"],
    45: ["fog", "Туман"],
    48: ["fog", "Изморозь и туман"],
    51: ["drizzle", "Лёгкая морось"],
    53: ["drizzle", "Морось"],
    55: ["drizzle", "Сильная морось"],
    56: ["drizzle", "Ледяная морось"],
    57: ["drizzle", "Сильная ледяная морось"],
    61: ["rain", "Небольшой дождь"],
    63: ["rain", "Дождь"],
    65: ["rain", "Сильный дождь"],
    66: ["rain", "Ледяной дождь"],
    67: ["rain", "Сильный ледяной дождь"],
    71: ["snow", "Небольшой снег"],
    73: ["snow", "Снег"],
    75: ["snow", "Сильный снег"],
    77: ["snow", "Снежная крупа"],
    80: ["rain", "Небольшой ливень"],
    81: ["rain", "Ливень"],
    82: ["rain", "Сильный ливень"],
    85: ["snow", "Снегопад"],
    86: ["snow", "Сильный снегопад"],
    95: ["thunder", "Гроза"],
    96: ["thunder", "Гроза с градом"],
    99: ["thunder", "Сильная гроза с градом"],
  };

  function describe(code) {
    const [kind, label] = CONDITIONS[code] || ["cloudy", "Облачно"];
    return { kind, label };
  }

  // ---------- Помощники ----------

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
  }

  function icon(id, className) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", `#${id}`);
    svg.append(use);
    return svg;
  }

  function weatherIcon(code, isDay, className) {
    const { kind, label } = describe(code);
    const suffix = kind === "clear" || kind === "partly" ? `-${isDay ? "day" : "night"}` : "";
    const svg = icon(`w-${kind}${suffix}`, className);
    svg.removeAttribute("aria-hidden");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
    return svg;
  }

  function formatTemperature(value) {
    const rounded = Math.round(value);
    if (rounded > 0) return `+${rounded}°`;
    if (rounded < 0) return `−${Math.abs(rounded)}°`;
    return "0°";
  }

  function parseDate(iso) {
    const [year, month, day] = iso.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function formatDayName(iso, index) {
    if (index === 0) return "Сегодня";
    if (index === 1) return "Завтра";
    return parseDate(iso).toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "short" });
  }

  // ---------- Котик ----------

  function createCat({ kind = "partly", isDay = true, temperature = 15 } = {}) {
    const cat = document.getElementById("catTemplate").content.firstElementChild.cloneNode(true);
    const wet = kind === "drizzle" || kind === "rain" || kind === "thunder";
    const cold = kind === "snow" || temperature <= 5;
    const asleep = !isDay && !wet;
    const sunny = isDay && (kind === "clear" || kind === "partly") && temperature >= 18;

    cat.classList.toggle("cat--umbrella", wet);
    cat.classList.toggle("cat--winter", cold);
    cat.classList.toggle("cat--asleep", asleep);
    cat.classList.toggle("cat--glasses", sunny);

    const look = [wet && "с зонтиком", cold && "в шапке и шарфе", asleep && "спит", sunny && "в солнечных очках"]
      .filter(Boolean)
      .join(", ");
    cat.setAttribute("aria-label", look ? `Белый котик ${look}` : "Белый котик");
    return cat;
  }

  // ---------- Фон «живое небо» ----------

  function skyName(kind, isDay) {
    if (kind === "thunder") return "storm";
    if (!isDay) return kind === "clear" || kind === "partly" ? "night" : "night-cloudy";
    if (kind === "clear" || kind === "partly") return "sunny";
    if (kind === "rain" || kind === "drizzle") return "rainy";
    if (kind === "snow") return "snowy";
    return "cloudy";
  }

  function particles(className, count, setup) {
    return Array.from({ length: count }, () => {
      const node = el("span", className);
      setup(node.style, Math.random);
      return node;
    });
  }

  function falling(style, random, minSeconds, extraSeconds) {
    style.left = `${random() * 100}%`;
    style.animationDuration = `${minSeconds + random() * extraSeconds}s`;
    style.animationDelay = `${-random() * (minSeconds + extraSeconds)}s`;
  }

  function createClouds(count) {
    return particles("sky__cloud", count, (style, random) => {
      style.top = `${4 + random() * 55}%`;
      style.opacity = String(0.25 + random() * 0.35);
      style.scale = String(0.6 + random() * 0.8);
      style.animationDuration = `${70 + random() * 60}s`;
      style.animationDelay = `${-random() * 130}s`;
    });
  }

  let currentSky = "";

  function applySky(kind, isDay) {
    const name = kind ? skyName(kind, isDay) : "dawn";
    const key = `${name}:${kind || ""}`;
    if (key === currentSky) return;
    currentSky = key;

    document.body.dataset.sky = name;
    const layers = [];

    if (name === "sunny") layers.push(el("span", "sky__sun"));
    if (name === "night") {
      layers.push(
        ...particles("sky__star", 70, (style, random) => {
          style.left = `${random() * 100}%`;
          style.top = `${random() * 75}%`;
          style.animationDelay = `${-random() * 4}s`;
        })
      );
    }
    if (kind && kind !== "clear") layers.push(...createClouds(kind === "partly" ? 3 : 6));
    if (kind === "rain" || kind === "thunder" || kind === "drizzle") {
      const count = kind === "drizzle" ? 40 : 90;
      layers.push(...particles("sky__drop", count, (style, random) => falling(style, random, 0.7, 0.6)));
    }
    if (kind === "snow") {
      layers.push(
        ...particles("sky__flake", 60, (style, random) => {
          falling(style, random, 7, 8);
          style.scale = String(0.4 + random() * 0.9);
        })
      );
    }
    if (kind === "thunder") layers.push(el("span", "sky__flash"));

    document.getElementById("sky").replaceChildren(...layers);
  }

  // ---------- Состояния ----------

  function renderLoading(placeName) {
    return el(
      "div",
      "state card",
      el("div", "spinner"),
      el("p", "state__title", "Загружаем погоду…"),
      el("p", "state__text", placeName)
    );
  }

  function renderError(placeName, message, onRetry) {
    const retry = el("button", "btn btn--solid", "Повторить");
    retry.type = "button";
    retry.addEventListener("click", onRetry);

    const card = el(
      "div",
      "state card state--error",
      createCat({ kind: "rain", temperature: 15 }),
      el("p", "state__title", "Не получилось загрузить погоду"),
      el("p", "state__text", `${placeName}. ${message}`),
      retry
    );
    card.setAttribute("role", "alert");
    return card;
  }

  // ---------- Прогноз ----------

  function renderHero(place, forecast) {
    const { current, days } = forecast;
    const { kind, label } = describe(current.code);
    const today = parseDate(days[0].date).toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });

    const info = el(
      "div",
      "hero__info",
      place.city ? el("p", "hero__caption", place.name) : null,
      el("h2", "hero__place", place.city || place.name),
      el("p", "hero__date", today),
      el("p", "hero__temperature", formatTemperature(current.temperature)),
      el("p", "hero__label", label),
      el("p", "hero__range", `Днём до ${formatTemperature(days[0].max)}, ночью до ${formatTemperature(days[0].min)}`)
    );

    return el(
      "article",
      "hero card",
      info,
      weatherIcon(current.code, current.isDay, "hero__icon"),
      createCat({ kind, isDay: current.isDay, temperature: current.temperature })
    );
  }

  function renderDetail(iconId, title, value, note) {
    return el(
      "li",
      "detail card",
      el("p", "detail__title", icon(iconId, "detail__icon"), el("span", "", title)),
      el("p", "detail__value", value),
      note ? el("p", "detail__note", note) : null
    );
  }

  function renderDetails(forecast) {
    const { current, days } = forecast;
    const today = days[0];
    const probability = Number.isFinite(today.probability) ? `вероятность ${today.probability}%` : "";

    return el(
      "ul",
      "details",
      renderDetail("i-wind", "Ветер", `${Math.round(current.wind)} м/с`),
      renderDetail("i-humidity", "Влажность", `${current.humidity}%`),
      renderDetail("i-umbrella", "Осадки", `${today.precipitation} мм`, probability),
      renderDetail("i-sunrise", "Восход", today.sunrise ? today.sunrise.slice(11, 16) : "—"),
      renderDetail("i-sunset", "Закат", today.sunset ? today.sunset.slice(11, 16) : "—")
    );
  }

  function renderWeek(forecast) {
    const { days, current } = forecast;
    const lowest = Math.min(current.temperature, ...days.map((day) => day.min));
    const highest = Math.max(current.temperature, ...days.map((day) => day.max));
    const span = highest - lowest || 1;
    const percent = (value) => ((value - lowest) / span) * 100;

    const rows = days.map((day, index) => {
      const bar = el("span", "day__bar-fill");
      bar.style.left = `${percent(day.min)}%`;
      bar.style.width = `${Math.max(percent(day.max) - percent(day.min), 4)}%`;

      const track = el("span", "day__bar", bar);
      if (index === 0) {
        const now = el("span", "day__now");
        now.style.left = `${percent(current.temperature)}%`;
        track.append(now);
      }

      const rainy = Number.isFinite(day.probability) && day.probability >= 20;

      return el(
        "li",
        "day",
        el("span", "day__name", formatDayName(day.date, index)),
        el(
          "span",
          "day__sky",
          weatherIcon(day.code, true, "day__icon"),
          rainy ? el("span", "day__probability", `${day.probability}%`) : null
        ),
        el("span", "day__min", formatTemperature(day.min)),
        track,
        el("span", "day__max", formatTemperature(day.max))
      );
    });

    return el("section", "week card", el("h3", "week__title", "Прогноз на 7 дней"), el("ul", "week__list", ...rows));
  }

  function renderForecast(place, forecast) {
    return [renderHero(place, forecast), renderDetails(forecast), renderWeek(forecast)];
  }

  return { describe, icon, createCat, applySky, renderLoading, renderError, renderForecast };
})();
