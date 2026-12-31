package cz.kdyhrajou.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.compose.LocalActivity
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
import androidx.compose.foundation.layout.consumeWindowInsets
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
            NavigationBarItem(tab == 2, { tab = 2 }, { Icon(painterResource(R.drawable.ic_info), null) }, label = { Text(stringResource(R.string.tab_info)) })
        }
    }) { padding ->
        when (tab) {
            0 -> ShowsScreen(model, padding) { tab = 1 }
            1 -> BandsScreen(model, padding)
            else -> InfoScreen(model.feed, padding)
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ShowsScreen(model: MainModel, padding: PaddingValues, chooseBands: () -> Unit) {
    val matches = remember(model.feed, model.follows, model.today) { model.feed.showsFor(model.follows, model.today) }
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
    val activity = LocalActivity.current
    var allowed by remember { mutableStateOf(alertsAllowed(context)) }
    var unrestricted by remember { mutableStateOf(checksUnrestricted(context)) }
    LifecycleResumeEffect(Unit) {
        allowed = alertsAllowed(context)
        unrestricted = checksUnrestricted(context)
        onPauseOrDispose { }
    }
    val request = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        allowed = alertsAllowed(context)
        // Android stops asking after a second refusal. Only the settings help then.
        val canAskAgain = Build.VERSION.SDK_INT >= 33 && activity?.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) == true
        if (!granted && !canAskAgain) openAlertSettings(context)
    }
    when {
        !allowed -> SetupCard(stringResource(R.string.alerts_off), stringResource(R.string.turn_on_alerts)) {
            if (Build.VERSION.SDK_INT >= 33) request.launch(Manifest.permission.POST_NOTIFICATIONS)
            else openAlertSettings(context)
        }
        !unrestricted -> SetupCard(stringResource(R.string.battery_text), stringResource(R.string.battery_allow)) {
            open(context, Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", context.packageName, null)))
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

/** A band in the list. `site` is set when its own site is not read and people may want to look there. */
private data class BandEntry(val name: String, val count: Int, val limited: Boolean, val site: String?)

@Composable
private fun BandsScreen(model: MainModel, padding: PaddingValues) {
    var query by rememberSaveable { mutableStateOf("") }
    val feed = model.feed
    val today = model.today
    val wanted = normalize(query)
    val read = remember(feed) { feed.sources.mapNotNull { it.bandId }.toSet() }
    val catalogue = remember(feed, today) {
        val counts = feed.counts(today)
        feed.bands.sortedBy { normalize(it.name) }.associate { band ->
            val limited = band.id !in read
            normalize(band.name) to BandEntry(band.name, counts[band.id] ?: 0, limited, band.site.takeIf { limited && it.isNotEmpty() })
        }
    }
    fun entry(name: String) = catalogue[normalize(name)]?.copy(name = name)
        ?: BandEntry(name, feed.showsFor(listOf(name), today).size, limited = true, site = null)
    val followed = remember(catalogue, model.follows) { model.follows.sortedBy(::normalize).map(::entry) }
    val (playing, quiet) = remember(catalogue, model.follows) {
        val taken = model.follows.map(::normalize).toSet()
        catalogue.filterKeys { it !in taken }.values.partition { it.count > 0 }
    }
    val typed = remember(feed, wanted, model.follows) {
        if (wanted.isEmpty() || wanted in catalogue || model.follows.any { normalize(it) == wanted }) null else entry(query.trim())
    }
    fun matching(bands: List<BandEntry>) = bands.filter { wanted.isEmpty() || normalize(it.name).contains(wanted) }
    fun follow(name: String) {
        model.follow(name)
        query = ""
    }

    LazyColumn(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding()) {
        item { Title(stringResource(R.string.tab_bands)) }
        item {
            OutlinedTextField(
                query, { query = it.take(80) }, Modifier.fillMaxWidth().padding(16.dp), singleLine = true,
                label = { Text(stringResource(R.string.band_name)) },
                keyboardOptions = KeyboardOptions(KeyboardCapitalization.Words, autoCorrectEnabled = false, imeAction = ImeAction.Done),
            )
        }
        if (typed != null) item(key = "typed") { BandRow(typed, followed = false, details = true) { follow(typed.name) } }
        bandList("followed", R.string.followed, matching(followed), true) { model.unfollow(it) }
        bandList("playing", R.string.playing, matching(playing), false, ::follow)
        bandList("quiet", R.string.quiet, matching(quiet), false, ::follow)
    }
}

private fun LazyListScope.bandList(section: String, title: Int, bands: List<BandEntry>, followed: Boolean, onClick: (String) -> Unit) {
    if (bands.isEmpty()) return
    item(key = section) {
        Text(
            stringResource(title), Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 4.dp).semantics { heading() },
            style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    items(bands, key = { "$section|${normalize(it.name)}" }) { band -> BandRow(band, followed, details = followed) { onClick(band.name) } }
}

@Composable
private fun BandRow(band: BandEntry, followed: Boolean, details: Boolean, onClick: () -> Unit) {
    val context = LocalContext.current
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(band.name, style = MaterialTheme.typography.titleLarge)
            if (band.count > 0 || details) {
                Text(
                    when {
                        band.count > 0 -> pluralStringResource(R.plurals.shows, band.count, band.count)
                        band.limited -> stringResource(R.string.no_shows_clubs)
                        else -> stringResource(R.string.no_shows)
                    },
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (details && band.limited) {
                Text(stringResource(R.string.limited), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (band.site != null) TextButton({ openLink(context, band.site) }, contentPadding = PaddingValues(0.dp)) {
                    Text(stringResource(R.string.open_site))
                }
            }
        }
        if (followed) OutlinedButton(onClick) { Text(stringResource(R.string.unfollow)) } else Button(onClick) { Text(stringResource(R.string.follow)) }
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
private fun InfoScreen(feed: Feed, padding: PaddingValues) {
    val context = LocalContext.current
    LazyColumn(Modifier.fillMaxSize().padding(padding), contentPadding = PaddingValues(bottom = 16.dp)) {
        item { Title(stringResource(R.string.tab_info)) }
        item { InfoText(R.string.privacy_title, R.string.privacy) }
        item {
            InfoText(R.string.contact_title, R.string.contact)
            TextButton({ openLink(context, "$PROJECT/issues") }, Modifier.padding(horizontal = 4.dp)) { Text(stringResource(R.string.contact_us)) }
        }
        item {
            InfoText(R.string.version_title, R.string.version, BuildConfig.VERSION_NAME)
            TextButton({ openLink(context, "$PROJECT/releases") }, Modifier.padding(horizontal = 4.dp)) { Text(stringResource(R.string.new_versions)) }
        }
        item { InfoText(R.string.coverage, R.string.coverage_text) }
        items(feed.sources) { source ->
            val since = source.lastOk?.let { formatDate(it.atZone(ZoneId.systemDefault()).toLocalDate()) }
            Text(
                if (source.ok || since == null) source.name else stringResource(R.string.source_stale, source.name, since),
                Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun InfoText(title: Int, text: Int, vararg values: Any) =
    Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp), Arrangement.spacedBy(4.dp)) {
        Text(stringResource(title), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        Text(stringResource(text, *values), style = MaterialTheme.typography.bodyMedium)
    }

private const val PROJECT = "https://github.com/KotvicCodes/kdy-hrajou"

private fun openLink(context: Context, url: String) = open(context, Intent(Intent.ACTION_VIEW, url.toUri()))

private fun openAlertSettings(context: Context) =
    open(context, Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))

/** Some phones have no browser or lack a settings page. Then nothing happens. */
private fun open(context: Context, intent: Intent) {
    runCatching { context.startActivity(intent) }
}
