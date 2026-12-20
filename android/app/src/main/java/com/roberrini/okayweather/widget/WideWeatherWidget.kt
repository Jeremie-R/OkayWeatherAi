package com.roberrini.okayweather.widget

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.GlanceTheme
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.action.actionStartActivity
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.SizeMode
import androidx.glance.background
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.appwidget.updateAll
import androidx.glance.currentState
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxHeight
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import com.roberrini.okayweather.MainActivity
import com.roberrini.okayweather.R
import com.roberrini.okayweather.weather.DayForecast
import com.roberrini.okayweather.weather.IconPack
import com.roberrini.okayweather.weather.WeatherSnapshot
import com.roberrini.okayweather.weather.WeatherStore
import com.roberrini.okayweather.weather.WidgetSettings
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

/**
 * The wide (4x2) home-screen widget.
 *
 * Where [WeatherWidget] answers "what is it doing right now", this one answers
 * "what is the week doing": the place and current reading across the top, a
 * dashed rule, then a capsule per day with the wet ones filled.
 *
 * It shares [WeatherWidget]'s state keys rather than keeping its own, so one
 * fetch feeds both and a pack change lands on both at once.
 */
class WideWeatherWidget : GlanceAppWidget() {

    override val sizeMode: SizeMode = SizeMode.Exact

    override val stateDefinition = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        WeatherStore.load(context)?.let { cached ->
            updateAppWidgetState(context, id) { prefs ->
                if (prefs[WeatherWidget.SNAPSHOT_KEY] == null) {
                    prefs[WeatherWidget.SNAPSHOT_KEY] = cached.toJson()
                }
            }
        }
        // Read through state, never into a local: updateAll() recomposes but
        // does not re-run provideGlance, so a value captured here would stick
        // for the life of the session.
        updateAppWidgetState(context, id) { prefs ->
            prefs[WeatherWidget.PACK_KEY] = WidgetSettings.iconPack(context).id
        }
        provideContent {
            GlanceTheme { WideContent() }
        }
    }

    companion object {
        /** Push a preference or data change into every placed wide widget. */
        suspend fun write(context: Context, block: (MutablePreferences) -> Unit) {
            val manager = GlanceAppWidgetManager(context)
            manager.getGlanceIds(WideWeatherWidget::class.java).forEach { id ->
                updateAppWidgetState(context, id, block)
            }
            WideWeatherWidget().updateAll(context)
        }
    }
}

private val CARD_PADDING = 14.dp
private val CARD_RADIUS = 28.dp

@Composable
private fun WideContent() {
    val context = LocalContext.current
    val state = currentState<Preferences>()
    val snapshot = state[WeatherWidget.SNAPSHOT_KEY]?.let(WeatherSnapshot::fromJson)
    val pack = IconPack.from(state[WeatherWidget.PACK_KEY])
    val onSurface = GlanceTheme.colors.onSurface
    val muted = GlanceTheme.colors.onSurfaceVariant
    val openApp: Action = actionStartActivity<MainActivity>()

    Box(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(GlanceTheme.colors.surface)
            .cornerRadius(CARD_RADIUS)
            .clickable(openApp)
            // Roomier at the foot than the head: the capsules run to the
            // full height of their row and would otherwise sit inside the
            // card's bottom curve.
            .padding(start = CARD_PADDING, end = CARD_PADDING, top = CARD_PADDING, bottom = 18.dp),
    ) {
        Column(modifier = GlanceModifier.fillMaxSize()) {
            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Image(
                    provider = ImageProvider(WeatherIcons.drawableFor(pack, snapshot?.icon)),
                    contentDescription = snapshot?.condition
                        ?: context.getString(R.string.widget_no_data),
                    modifier = GlanceModifier.size(44.dp),
                )
                Spacer(modifier = GlanceModifier.width(10.dp))
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text(
                        text = snapshot?.place?.takeIf { it.isNotBlank() }
                            ?: context.getString(R.string.widget_label),
                        style = TextStyle(
                            color = onSurface,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold,
                        ),
                        maxLines = 1,
                    )
                    Text(
                        text = snapshot?.condition?.uppercase(Locale.getDefault()) ?: "—",
                        style = TextStyle(color = muted, fontSize = 11.sp),
                        maxLines = 1,
                    )
                }
                Text(
                    text = snapshot?.let { "${it.tempC.roundToInt()}°" }
                        ?: context.getString(R.string.widget_temp_placeholder),
                    style = TextStyle(
                        color = onSurface,
                        fontSize = 34.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                    maxLines = 1,
                )
                val today = snapshot?.daily?.firstOrNull()
                if (today != null) {
                    Spacer(modifier = GlanceModifier.width(8.dp))
                    Column {
                        Text(
                            text = "${today.maxC.roundToInt()}°",
                            style = TextStyle(color = muted, fontSize = 12.sp),
                            maxLines = 1,
                        )
                        Text(
                            text = "${today.minC.roundToInt()}°",
                            style = TextStyle(color = muted, fontSize = 12.sp),
                            maxLines = 1,
                        )
                    }
                }
            }

            Spacer(modifier = GlanceModifier.height(7.dp))
            // A Box, not an Image: an Image of a 1dp drawable reserves its
            // intrinsic height and leaves a band of dead space above the row.
            Box(
                modifier = GlanceModifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(ImageProvider(R.drawable.widget_dashed_rule)),
            ) {}
            Spacer(modifier = GlanceModifier.height(7.dp))

            // Today is already in the header, so the row looks ahead.
            val days = snapshot?.daily?.drop(1)?.take(DAY_COLUMNS) ?: emptyList()
            Row(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                if (days.isEmpty()) {
                    Box(
                        modifier = GlanceModifier.fillMaxSize(),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = context.getString(R.string.widget_no_outlook),
                            style = TextStyle(color = muted, fontSize = 11.sp),
                            maxLines = 1,
                        )
                    }
                } else {
                    days.forEachIndexed { i, day ->
                        if (i > 0) Spacer(modifier = GlanceModifier.width(4.dp))
                        // fillMaxHeight as well as the weight: defaultWeight
                        // only divides the width, so without it the capsules
                        // wrap their content and float in the row.
                        Box(modifier = GlanceModifier.defaultWeight().fillMaxHeight()) {
                            DayCapsule(day, pack)
                        }
                    }
                }
            }
        }
    }
}

/**
 * How many days fit across a 4-cell widget. Six is what the inspiration
 * shows, but at 250dp the sixth capsule falls off the right edge — the row
 * has no scroll and Glance will not shrink it.
 */
private const val DAY_COLUMNS = 5

/** Enough chance of rain to be worth filling the capsule for. */
private const val WET_POP = 0.3

@Composable
private fun DayCapsule(day: DayForecast, pack: IconPack) {
    val wet = day.pop >= WET_POP
    val background =
        if (wet) R.drawable.widget_day_capsule_rain else R.drawable.widget_day_capsule
    Box(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(ImageProvider(background))
            .padding(vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = GlanceModifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = shortDayName(day.dt),
                modifier = GlanceModifier.fillMaxWidth(),
                style = TextStyle(
                    color = GlanceTheme.colors.onSurfaceVariant,
                    fontSize = 9.sp,
                    textAlign = TextAlign.Center,
                ),
                maxLines = 1,
            )
            // Weighted spacers, not fixed ones: the capsule is as tall as the
            // row allows, and centring three short lines in it leaves a band
            // of dead space above and below them.
            Spacer(modifier = GlanceModifier.defaultWeight())
            Image(
                provider = ImageProvider(WeatherIcons.drawableFor(pack, day.icon)),
                contentDescription = null,
                modifier = GlanceModifier.size(20.dp),
            )
            Spacer(modifier = GlanceModifier.defaultWeight())
            Text(
                text = "${day.maxC.roundToInt()}°",
                modifier = GlanceModifier.fillMaxWidth(),
                style = TextStyle(
                    color = GlanceTheme.colors.onSurface,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    textAlign = TextAlign.Center,
                ),
                maxLines = 1,
            )
        }
    }
}

/** "Mon", in the device's own locale and zone. */
private fun shortDayName(unixSeconds: Long): String {
    val cal = Calendar.getInstance(TimeZone.getDefault())
    cal.timeInMillis = unixSeconds * 1000L
    return cal.getDisplayName(
        Calendar.DAY_OF_WEEK,
        Calendar.SHORT,
        Locale.getDefault(),
    ) ?: ""
}
