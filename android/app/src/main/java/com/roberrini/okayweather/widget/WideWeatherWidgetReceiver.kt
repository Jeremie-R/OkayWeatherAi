package com.roberrini.okayweather.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import com.roberrini.okayweather.weather.WeatherAlarm
import com.roberrini.okayweather.weather.WeatherRefresh

/**
 * AppWidgetProvider for the 4x2 widget. Same refresh ownership as
 * [WeatherWidgetReceiver] — either widget being on screen is reason enough to
 * keep the cycle running, and both read the one stored snapshot.
 */
class WideWeatherWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = WideWeatherWidget()

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WeatherRefresh.schedule(context)
        WeatherAlarm.arm(context)
        WeatherRefresh.refreshNow(context)
    }

    /**
     * Only stop polling when nothing is left to draw. The other widget may
     * still be placed, and it is the same data behind both.
     */
    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        if (!hasOtherWidgets(context)) WeatherRefresh.cancel(context)
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        WeatherRefresh.schedule(context)
        WeatherAlarm.arm(context)
        WeatherRefresh.refreshNow(context)
    }

    private fun hasOtherWidgets(context: Context): Boolean =
        AppWidgetManager.getInstance(context)
            .getAppWidgetIds(
                android.content.ComponentName(context, WeatherWidgetReceiver::class.java),
            )
            .isNotEmpty()
}
