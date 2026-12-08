"use strict";

const WeatherApi = (() => {
  const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
  const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
  const REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
  const TIMEOUT_MS = 10000;
  const FORECAST_DAYS = 7;
  const SUGGESTIONS_LIMIT = 6;

  async function getJson(url, signal) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const abort = () => controller.abort();
    if (signal) signal.addEventListener("abort", abort, { once: true });

    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", abort);
    }
  }

  async function fetchForecast({ lat, lon }) {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lon,
      current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset",
      wind_speed_unit: "ms",
      timezone: "auto",
      forecast_days: FORECAST_DAYS,
    });

    const data = await getJson(`${FORECAST_URL}?${params}`);
    const { current, daily } = data;
    if (!current || !daily || !Array.isArray(daily.time)) throw new Error("Некорректный ответ сервера");

    return {
      current: {
        temperature: current.temperature_2m,
        humidity: current.relative_humidity_2m,
        code: current.weather_code,
        wind: current.wind_speed_10m,
        isDay: current.is_day === 1,
      },
      days: daily.time.map((date, index) => ({
        date,
        code: daily.weather_code[index],
        max: daily.temperature_2m_max[index],
        min: daily.temperature_2m_min[index],
        precipitation: daily.precipitation_sum[index],
        probability: daily.precipitation_probability_max[index],
        sunrise: daily.sunrise[index],
        sunset: daily.sunset[index],
      })),
    };
  }

  async function searchCities(query, signal) {
    const params = new URLSearchParams({ name: query, count: 20, language: "ru", format: "json" });
    const data = await getJson(`${GEOCODING_URL}?${params}`, signal);
    const seen = new Set();

    return (data.results || [])
      .filter((item) => item.country && String(item.feature_code).startsWith("PPL"))
      .map((item) => ({
        id: `city-${item.id}`,
        name: item.name,
        region: item.admin1 && item.admin1 !== item.name ? item.admin1 : "",
        country: item.country,
        lat: item.latitude,
        lon: item.longitude,
      }))
      .filter((city) => {
        const key = `${city.name}|${city.region}|${city.country}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, SUGGESTIONS_LIMIT);
  }

  async function findCityName({ lat, lon }) {
    const params = new URLSearchParams({ format: "jsonv2", lat, lon, zoom: 10, "accept-language": "ru" });
    const { address = {} } = await getJson(`${REVERSE_URL}?${params}`);
    return address.city || address.town || address.village || address.municipality || address.state || "";
  }

  return { fetchForecast, searchCities, findCityName };
})();
