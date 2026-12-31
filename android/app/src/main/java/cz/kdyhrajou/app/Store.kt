package cz.kdyhrajou.app

import android.content.Context
import androidx.core.content.edit
import java.io.File
import java.io.IOException
import java.time.LocalDate

/** Everything the app remembers. It stays on this phone and is excluded from backups. */
class Store(private val context: Context) {
    private val prefs = context.getSharedPreferences("app", Context.MODE_PRIVATE)
    private val file = File(context.filesDir, "feed.json")

    val follows: Set<String> get() = prefs.getStringSet("follows", emptySet())!!.toSet()

    /** The last downloaded list, or the one shipped with the app when that is newer or the only one. */
    fun feed(): Feed = synchronized(lock) {
        val version = Triple(file.path, file.lastModified(), file.length())
        parsed?.takeIf { it.first == version }?.let { return it.second }
        val shipped = parseFeed(context.assets.open("feed.json").bufferedReader().use { it.readText() })
        val saved = runCatching { parseFeed(file.readText()) }.getOrNull()
        val feed = if (saved != null && saved.generatedAt >= shipped.generatedAt) saved else shipped
        parsed = version to feed
        feed
    }

    /** A check in the background and one in the open app can finish together. */
    fun saveFeed(text: String) = synchronized(lock) {
        val next = File(context.filesDir, "feed.json.tmp")
        next.writeText(text)
        if (!next.renameTo(file)) throw IOException("Could not save the list")
        parsed = null
    }

    /** Concerts already listed when a band is followed are shown, but do not trigger alerts. */
    fun follow(name: String, feed: Feed): Unit = synchronized(lock) {
        val plain = normalize(name)
        if (plain.isEmpty() || follows.any { normalize(it) == plain }) return
        val known = feed.showsFor(listOf(name), LocalDate.now()).flatMap { it.keys }
        prefs.edit {
            putStringSet("follows", follows + name)
            putStringSet("seen", seen() + known)
        }
    }

    fun unfollow(name: String) = synchronized(lock) {
        prefs.edit { putStringSet("follows", follows.filterNotTo(mutableSetOf()) { normalize(it) == normalize(name) }) }
    }

    /** Returns concerts to announce and remembers them, so each is announced once. */
    fun takeNew(feed: Feed): List<Match> = synchronized(lock) {
        val today = LocalDate.now()
        val matches = feed.showsFor(follows, today)
        val fresh = newMatches(matches, seen())
        prefs.edit { putStringSet("seen", forgetPast(seen() + matches.flatMap { it.keys }, today)) }
        fresh
    }

    private fun seen(): Set<String> = prefs.getStringSet("seen", emptySet())!!.toSet()

    private companion object {
        val lock = Any()

        /** Reading the list takes a moment, so it is kept for as long as the file stays the same. */
        var parsed: Pair<Triple<String, Long, Long>, Feed>? = null
    }
}
