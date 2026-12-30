package cz.kdyhrajou.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.compose.LifecycleResumeEffect
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

private fun formatDate(date: LocalDate): String = date.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM))

fun formatDay(date: LocalDate): String =
    "${formatWeekday(date)} ${formatDate(date)}"

private fun formatWeekday(date: LocalDate): String = date.format(DateTimeFormatter.ofPattern("EEE", Locale.getDefault()))

private fun formatMonth(month: YearMonth): String =
    month.format(DateTimeFormatter.ofPattern("LLLL yyyy", Locale.getDefault())).replaceFirstChar { it.titlecase(Locale.getDefault()) }

@Composable
fun AppScreen(model: MainModel) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    Scaffold(bottomBar = {
        NavigationBar {
            NavigationBarItem(tab == 0, { tab = 0 }, { Icon(painterResource(R.drawable.ic_ticket), null) }, label = { Text(stringResource(R.string.tab_shows)) })
            NavigationBarItem(tab == 1, { tab = 1 }, { Icon(painterResource(R.drawable.ic_bands), null) }, label = { Text(stringResource(R.string.tab_bands)) })
        }
    }) { padding ->
        if (tab == 0) ShowsScreen(model, padding) { tab = 1 } else BandsScreen(model, padding)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ShowsScreen(model: MainModel, padding: PaddingValues, chooseBands: () -> Unit) {
    val matches = remember(model.feed, model.follows) { model.feed.showsFor(model.follows, LocalDate.now()) }
    LazyColumn(Modifier.fillMaxSize().padding(padding)) {
        item { Title(stringResource(R.string.app_name)) }
        item { CheckedRow(model) }
        if (model.follows.isEmpty()) {
            item { Empty(stringResource(R.string.empty_no_bands), stringResource(R.string.choose_bands), chooseBands) }
        } else {
            item { AlertSetup() }
            if (matches.isEmpty()) item { Empty(stringResource(R.string.empty_no_shows), stringResource(R.string.choose_bands), chooseBands) }
            matches.groupBy { YearMonth.from(it.show.date) }.forEach { (month, shows) ->
                stickyHeader(key = month.toString()) { MonthHeader(month) }
                items(shows, key = { it.keys.joinToString() }) { ShowRow(it) }
            }
        }
    }
}

@Composable
private fun Title(text: String) = Text(
    text, Modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp).semantics { heading() }, style = MaterialTheme.typography.headlineLarge,
)

@Composable
private fun CheckedRow(model: MainModel) {
    val day = model.feed.generatedAt.atZone(ZoneId.systemDefault()).toLocalDate()
    val text = when {
        !feedConnected -> stringResource(R.string.not_connected, formatDate(day))
        model.checking -> stringResource(R.string.checking)
        model.failed -> stringResource(R.string.check_failed, formatDate(day))
        else -> stringResource(R.string.updated, formatDate(day))
    }
    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, bottom = 8.dp).heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(text, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (feedConnected) TextButton({ model.check() }, enabled = !model.checking) { Text(stringResource(R.string.check_now)) }
    }
}

@Composable
private fun MonthHeader(month: YearMonth) {
    Text(
        formatMonth(month), Modifier.fillMaxWidth().background(paper(month.month)).padding(horizontal = 16.dp, vertical = 6.dp).semantics { heading() },
        color = Ink, style = MaterialTheme.typography.titleLarge,
    )
}

@Composable
private fun ShowRow(match: Match) {
    val context = LocalContext.current
    val show = match.show
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).clickable { openLink(context, show.url) }, verticalAlignment = Alignment.CenterVertically) {
        Column(
            Modifier.width(76.dp).fillMaxHeight().background(paper(show.date.month)).padding(vertical = 8.dp),
            Arrangement.Center, Alignment.CenterHorizontally,
        ) {
            Text(show.date.dayOfMonth.toString(), color = Ink, style = DayStyle)
            Text(formatWeekday(show.date), color = Ink, style = MaterialTheme.typography.bodyMedium)
        }
        Column(Modifier.weight(1f).padding(horizontal = 14.dp, vertical = 12.dp)) {
            Text(match.bands.joinToString(" + "), style = MaterialTheme.typography.titleLarge)
            Text(listOfNotNull(show.city, show.time).joinToString(", "), style = MaterialTheme.typography.bodyLarge)
            Text(show.venue, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (show.tickets != null) {
            OutlinedButton({ openLink(context, show.tickets) }, Modifier.padding(end = 12.dp)) { Text(stringResource(R.string.tickets)) }
        }
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
private fun Empty(text: String, action: String, onClick: () -> Unit) = Column(Modifier.padding(16.dp), Arrangement.spacedBy(16.dp)) {
    Text(text, style = MaterialTheme.typography.bodyLarge)
    Button(onClick) { Text(action) }
}

/** Walks through the two phone settings alerts depend on, one at a time, and disappears when both are done. */
@SuppressLint("BatteryLife") // Without it Android can stop daily checks for an app that is rarely opened.
@Composable
private fun AlertSetup() {
    if (!feedConnected) return
    val context = LocalContext.current
    var allowed by remember { mutableStateOf(alertsAllowed(context)) }
    var unrestricted by remember { mutableStateOf(checksUnrestricted(context)) }
    LifecycleResumeEffect(Unit) {
        allowed = alertsAllowed(context)
        unrestricted = checksUnrestricted(context)
        onPauseOrDispose { }
    }
    val request = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        allowed = alertsAllowed(context)
        if (!granted) context.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
    }
    when {
        !allowed -> SetupCard(stringResource(R.string.alerts_off), stringResource(R.string.turn_on_alerts)) {
            if (Build.VERSION.SDK_INT >= 33) request.launch(Manifest.permission.POST_NOTIFICATIONS)
            else context.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
        }
        !unrestricted -> SetupCard(stringResource(R.string.battery_text), stringResource(R.string.battery_allow)) {
            context.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", context.packageName, null)))
        }
    }
}

private fun checksUnrestricted(context: Context): Boolean =
    context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)

@Composable
private fun SetupCard(text: String, action: String, onClick: () -> Unit) = Column(
    Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainer).padding(16.dp), Arrangement.spacedBy(8.dp),
) {
    Text(text, style = MaterialTheme.typography.bodyMedium)
    Button(onClick) { Text(action) }
}

@Composable
private fun BandsScreen(model: MainModel, padding: PaddingValues) {
    var query by rememberSaveable { mutableStateOf("") }
    val feed = model.feed
    val wanted = normalize(query)
    val followed = remember(model.follows) { model.follows.sortedBy(::normalize) }
    val suggested = remember(feed, model.follows) {
        val taken = model.follows.map(::normalize).toSet()
        feed.bands.map { it.name }.filter { normalize(it) !in taken }.sortedBy(::normalize)
    }
    fun matching(names: List<String>) = names.filter { wanted.isEmpty() || normalize(it).contains(wanted) }

    LazyColumn(Modifier.fillMaxSize().padding(padding).imePadding()) {
        item { Title(stringResource(R.string.tab_bands)) }
        item {
            OutlinedTextField(
                query, { query = it.take(80) }, Modifier.fillMaxWidth().padding(16.dp), singleLine = true,
                label = { Text(stringResource(R.string.band_name)) },
                keyboardOptions = KeyboardOptions(KeyboardCapitalization.Words, autoCorrectEnabled = false, imeAction = ImeAction.Done),
            )
        }
        if (wanted.isNotEmpty() && (followed + suggested).none { normalize(it) == wanted }) {
            item(key = "typed") {
                BandRow(feed, query.trim(), false) {
                    model.follow(query)
                    query = ""
                }
            }
        }
        bandList(feed, matching(followed), true) { model.unfollow(it) }
        bandList(feed, matching(suggested), false) { model.follow(it); query = "" }
        item { Coverage(feed) }
    }
}

private fun LazyListScope.bandList(feed: Feed, names: List<String>, followed: Boolean, onClick: (String) -> Unit) =
    items(names, key = { normalize(it) }) { name -> BandRow(feed, name, followed) { onClick(name) } }

@Composable
private fun BandRow(feed: Feed, name: String, followed: Boolean, onClick: () -> Unit) {
    val context = LocalContext.current
    val band = feed.bands.find { normalize(it.name) == normalize(name) }
    val ownSite = feed.sources.find { it.bandId != null && it.bandId == band?.id }
    val count = remember(feed, name) { feed.showsFor(listOf(name), LocalDate.now()).size }
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(name, style = MaterialTheme.typography.titleLarge)
            Text(
                when {
                    count > 0 -> pluralStringResource(R.plurals.shows, count, count)
                    ownSite == null -> stringResource(R.string.no_shows_clubs)
                    else -> stringResource(R.string.no_shows)
                },
                style = MaterialTheme.typography.bodyMedium,
            )
            if (ownSite == null) {
                Text(stringResource(R.string.limited), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (band != null && band.site.isNotEmpty()) TextButton({ openLink(context, band.site) }, contentPadding = PaddingValues(0.dp)) {
                    Text(stringResource(R.string.open_site))
                }
            }
        }
        if (followed) OutlinedButton(onClick) { Text(stringResource(R.string.unfollow)) } else Button(onClick) { Text(stringResource(R.string.follow)) }
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
private fun Coverage(feed: Feed) = Column(Modifier.padding(16.dp), Arrangement.spacedBy(4.dp)) {
    Text(stringResource(R.string.coverage), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
    feed.sources.forEach { source ->
        val since = source.lastOk?.let { formatDate(it.atZone(ZoneId.systemDefault()).toLocalDate()) }
        Text(
            if (source.ok || since == null) source.name else stringResource(R.string.source_stale, source.name, since),
            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    Text(stringResource(R.string.privacy), Modifier.padding(top = 12.dp), style = MaterialTheme.typography.bodyMedium)
}

private fun openLink(context: Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri())) }
}
