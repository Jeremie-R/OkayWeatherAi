package com.roberrini.okayweather.weather

import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** OpenWeatherMap One Call 3.0 — the same endpoint src/lib/owm.ts uses. */
object WeatherApi {
    /** Today plus six — exactly what the 4x2 widget's capsule row shows. */
    private const val MAX_DAYS = 7

    // Same public key as src/lib/owm.ts (it ships in the web bundle anyway).
    // If it gets rotated on openweathermap.org, update both places.
    private const val API_KEY = "1b749d41f9cb4c407684cc74a9c35dcc"
    private const val BASE = "https://api.openweathermap.org"

    /**
     * Blocking; call off the main thread.
     *
     * [placeName] labels the wide widget. Pass the name pinned in Settings
     * when there is one; otherwise it falls back to the response's own zone.
     */
    @Throws(IOException::class, JSONException::class)
    fun fetchCurrent(lat: Double, lon: Double, placeName: String? = null): WeatherSnapshot {
        // `daily` joined `current` and `minutely` for the 4x2 widget's outlook
        // row. Still one call, so the free tier's budget is unchanged.
        val url = URL(
            "$BASE/data/3.0/onecall?lat=$lat&lon=$lon&units=metric" +
                "&exclude=hourly,alerts&appid=$API_KEY",
        )
        val conn = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 10_000
            readTimeout = 15_000
        }
        try {
            if (conn.responseCode != HttpURLConnection.HTTP_OK) {
                throw IOException("OpenWeatherMap responded HTTP ${conn.responseCode}")
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            return parse(body, lat, lon, placeName)
        } finally {
            conn.disconnect()
        }
    }

    @Throws(JSONException::class)
    internal fun parse(
        body: String,
        lat: Double,
        lon: Double,
        placeName: String? = null,
    ): WeatherSnapshot {
        val json = JSONObject(body)
        val current = json.getJSONObject("current")
        val weather = current.getJSONArray("weather").getJSONObject(0)
        val minutely = json.optJSONArray("minutely")?.let { arr ->
            List(arr.length()) { i ->
                val m = arr.getJSONObject(i)
                MinutelyPrecip(m.getLong("dt"), m.optDouble("precipitation", 0.0))
            }
        } ?: emptyList()
        val daily = json.optJSONArray("daily")?.let { arr ->
            List(minOf(arr.length(), MAX_DAYS)) { i ->
                val d = arr.getJSONObject(i)
                val temp = d.getJSONObject("temp")
                DayForecast(
                    dt = d.getLong("dt"),
                    icon = d.getJSONArray("weather").getJSONObject(0).getString("icon"),
                    minC = temp.getDouble("min"),
                    maxC = temp.getDouble("max"),
                    pop = d.optDouble("pop", 0.0),
                )
            }
        } ?: emptyList()
        return WeatherSnapshot(
            tempC = current.getDouble("temp"),
            icon = weather.getString("icon"),
            condition = weather.getString("main"),
            dt = current.getLong("dt"),
            fetchedAt = System.currentTimeMillis(),
            lat = lat,
            lon = lon,
            minutely = minutely,
            place = placeName?.takeIf { it.isNotBlank() }
                ?: json.optString("timezone").substringAfterLast('/').replace('_', ' '),
            daily = daily,
        )
    }
}
