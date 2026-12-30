package cz.kdyhrajou.app

import java.text.Normalizer
import java.time.Instant
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

data class Show(
    val date: LocalDate,
    val time: String?,
    val title: String,
    val city: String,
    val venue: String,
    val url: String,
    val tickets: String?,
    val bandId: String?,
)

data class Band(val id: String, val name: String, val site: String)

data class Source(val name: String, val bandId: String?, val ok: Boolean, val lastOk: Instant?)

data class Feed(
    val generatedAt: Instant,
    val bands: List<Band>,
    val sources: List<Source>,
    val shows: List<Show>,
)

/** A concert together with the followed bands playing it. */
data class Match(val bands: List<String>, val show: Show) {
    /** Identifies the concert per band, whichever source reported it. */
    val keys: List<String> get() = bands.map { "${show.date}|${normalize(it)}|${cityKey(show.city)}" }
}

private val marks = Regex("\\p{M}+")
private val separators = Regex("[^\\p{L}\\p{N}]+")
private val coverAct = Regex("^ (revival|tribute|cover)\\b")
private val cityEnd = Regex(",| - ")

/** Same rules as `normalize` in collector/src/text.ts. */
fun normalize(text: String): String =
    separators.replace(marks.replace(Normalizer.normalize(text, Normalizer.Form.NFD), "").lowercase(), " ").trim()

fun mentions(title: String, name: String): Boolean {
    val needle = normalize(name)
    if (needle.isEmpty()) return false
    val haystack = " ${normalize(title)} "
    var at = haystack.indexOf(" $needle ")
    while (at >= 0) {
        if (!coverAct.containsMatchIn(haystack.substring(at + needle.length + 1))) return true
        at = haystack.indexOf(" $needle ", at + 1)
    }
    return false
}

fun cityKey(city: String): String = normalize(city.split(cityEnd).first())

/** Everything below runs on the phone, so the list of followed bands never leaves it. */
fun Feed.showsFor(follows: Collection<String>, today: LocalDate): List<Match> {
    val names = bands.associate { it.id to normalize(it.name) }
    return shows.filter { it.date >= today }.mapNotNull { show ->
        val playing = follows.filter { names[show.bandId] == normalize(it) || mentions(show.title, it) }
        if (playing.isEmpty()) null else Match(playing.sortedBy(::normalize), show)
    }.distinctBy { it.keys }.sortedBy { it.show.date }
}

/** Concerts not known before. One already known for any of its bands is not news. */
fun newMatches(matches: List<Match>, seen: Set<String>): List<Match> = matches.filter { m -> m.keys.none { it in seen } }

fun forgetPast(seen: Set<String>, today: LocalDate): Set<String> =
    seen.filterTo(mutableSetOf()) { it.substringBefore('|') >= today.toString() }

fun parseFeed(text: String): Feed {
    val root = JSONObject(text)
    require(root.getInt("version") == 1) { "Unsupported feed version" }
    return Feed(
        generatedAt = Instant.parse(root.getString("generatedAt")),
        bands = root.getJSONArray("bands").objects().map { Band(it.getString("id"), it.getString("name"), it.web("site") ?: "") },
        sources = root.getJSONArray("sources").objects().map {
            Source(it.getString("name"), it.text("bandId"), it.getBoolean("ok"), it.text("lastOk")?.let(Instant::parse))
        },
        shows = root.getJSONArray("shows").objects().mapNotNull {
            Show(
                date = LocalDate.parse(it.getString("date")),
                time = it.text("time"),
                title = it.getString("title"),
                city = it.getString("city"),
                venue = it.getString("venue"),
                url = it.web("url") ?: return@mapNotNull null,
                tickets = it.web("tickets"),
                bandId = it.text("bandId"),
            )
        },
    )
}

private fun JSONArray.objects(): List<JSONObject> = List(length(), ::getJSONObject)

private fun JSONObject.text(key: String): String? = if (isNull(key)) null else getString(key).ifEmpty { null }

/** Only web links are ever opened. */
private fun JSONObject.web(key: String): String? =
    text(key)?.takeIf { it.startsWith("https://") || it.startsWith("http://") }
