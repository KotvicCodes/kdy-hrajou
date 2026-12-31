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
) {
    /** The title ready for matching, prepared once because every typed name is compared with every concert. */
    val words: String = " ${normalize(title)} "
}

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
private val coverAct = Regex("^ (revival|tribute|cover|coverband)\\b")
private val homage = Regex("\\b(tribute to|pocta) $")
private val cityEnd = Regex(",| - ")

/** Same rules as `normalize` in collector/src/text.ts. */
fun normalize(text: String): String =
    separators.replace(marks.replace(Normalizer.normalize(text, Normalizer.Form.NFD), "").lowercase(), " ").trim()

fun mentions(title: String, name: String): Boolean = found(" ${normalize(title)} ", normalize(name))

private fun found(haystack: String, needle: String): Boolean {
    if (needle.isEmpty()) return false
    var at = haystack.indexOf(" $needle ")
    while (at >= 0) {
        val cover = coverAct.containsMatchIn(haystack.substring(at + needle.length + 1)) || homage.containsMatchIn(haystack.substring(0, at + 1))
        if (!cover) return true
        at = haystack.indexOf(" $needle ", at + 1)
    }
    return false
}

fun cityKey(city: String): String = normalize(city.split(cityEnd).first())

/**
 * Runs on the phone, so the list of followed bands never leaves it. Bands from the catalogue were recognised by the
 * collector, which knows that "Lucie Bílá" is not Lucie. Only names typed by hand are looked up in titles.
 */
fun Feed.showsFor(follows: Collection<String>, today: LocalDate): List<Match> {
    val ids = bands.associate { normalize(it.name) to it.id }
    val wanted = follows.map { Triple(it, normalize(it), ids[normalize(it)]) }
    return shows.filter { it.date >= today }.mapNotNull { show ->
        val playing = wanted.filter { (_, plain, id) -> if (id != null) show.bandId == id else found(show.words, plain) }
        if (playing.isEmpty()) null else show to playing.map { it.first }
    }.groupBy({ (show, _) -> Triple(show.date, cityKey(show.city), show.words) }, { it }).values.map { same ->
        // The list repeats a concert for every catalogue band on the bill.
        Match(same.flatMap { it.second }.distinct().sortedBy(::normalize), same.first().first)
    }.distinctBy { it.keys }.sortedBy { it.show.date }
}

/** Number of coming concerts by catalogue band. */
fun Feed.counts(today: LocalDate): Map<String, Int> =
    shows.filter { it.bandId != null && it.date >= today }.groupingBy { it.bandId!! }.eachCount()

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
