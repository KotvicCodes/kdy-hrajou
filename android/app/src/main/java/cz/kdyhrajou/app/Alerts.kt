package cz.kdyhrajou.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val CHANNEL = "new_shows"
private const val MAX_BYTES = 5_000_000
private const val SEPARATE_LIMIT = 4

val feedConnected: Boolean get() = BuildConfig.FEED_URL.isNotEmpty()

/** Downloads the shared list and announces new concerts of followed bands. */
suspend fun checkForShows(context: Context, address: String = BuildConfig.FEED_URL) = withContext(Dispatchers.IO) {
    val text = download(address)
    val feed = parseFeed(text)
    val store = Store(context)
    store.saveFeed(text)
    // With alerts off nothing is marked as announced, so turning them on catches up.
    if (alertsAllowed(context)) announce(context, store.takeNew(feed))
}

private fun download(address: String): String {
    val connection = URL(address).openConnection() as HttpURLConnection
    try {
        connection.connectTimeout = 15_000
        connection.readTimeout = 20_000
        connection.setRequestProperty("User-Agent", "KdyHrajou")
        if (connection.responseCode != 200) throw IOException("HTTP ${connection.responseCode}")
        val bytes = connection.inputStream.use { input ->
            val buffer = java.io.ByteArrayOutputStream()
            val chunk = ByteArray(16_384)
            while (true) {
                val read = input.read(chunk)
                if (read < 0) break
                buffer.write(chunk, 0, read)
                if (buffer.size() > MAX_BYTES) throw IOException("List is too large")
            }
            buffer.toByteArray()
        }
        return bytes.toString(Charsets.UTF_8)
    } finally {
        connection.disconnect()
    }
}

class CheckWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = try {
        checkForShows(applicationContext)
        Result.success()
    } catch (_: IOException) {
        Result.retry()
    } catch (_: org.json.JSONException) {
        Result.failure()
    }
}

fun scheduleChecks(context: Context) {
    if (!feedConnected) return
    val request = PeriodicWorkRequestBuilder<CheckWorker>(8, TimeUnit.HOURS)
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.MINUTES)
        .build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork("check", ExistingPeriodicWorkPolicy.UPDATE, request)
}

fun createChannel(context: Context) {
    val channel = NotificationChannel(CHANNEL, context.getString(R.string.channel_name), NotificationManager.IMPORTANCE_DEFAULT)
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
}

fun alertsAllowed(context: Context): Boolean {
    val granted = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    val channel = NotificationManagerCompat.from(context).getNotificationChannel(CHANNEL)
    return granted && NotificationManagerCompat.from(context).areNotificationsEnabled() &&
        channel?.importance != NotificationManager.IMPORTANCE_NONE
}

@SuppressLint("MissingPermission") // Callers check alertsAllowed first.
private fun announce(context: Context, matches: List<Match>) {
    val manager = NotificationManagerCompat.from(context)
    if (matches.size <= SEPARATE_LIMIT) {
        matches.forEach { match ->
            val place = listOf(formatDay(match.show.date), match.show.venue).filter(String::isNotEmpty).joinToString(", ")
            val title = context.getString(R.string.alert_title, match.bands.joinToString(" + "), match.show.city)
            manager.notify(match.keys.first(), 0, builder(context).setContentTitle(title).setContentText(place).build())
        }
    } else {
        val style = NotificationCompat.InboxStyle()
        matches.take(6).forEach { style.addLine("${it.bands.joinToString(" + ")}, ${it.show.city}, ${formatDay(it.show.date)}") }
        val title = context.resources.getQuantityString(R.plurals.alert_many, matches.size, matches.size)
        val names = matches.flatMap { it.bands }.distinct().joinToString(", ")
        manager.notify("many", 0, builder(context).setContentTitle(title).setContentText(names).setStyle(style).build())
    }
}

private fun builder(context: Context): NotificationCompat.Builder {
    val open = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE,
    )
    return NotificationCompat.Builder(context, CHANNEL)
        .setSmallIcon(R.drawable.ic_ticket).setColor(0xFF2B2A9E.toInt())
        .setAutoCancel(true).setContentIntent(open)
}
