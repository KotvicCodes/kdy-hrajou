package cz.kdyhrajou.app

import java.io.File
import java.time.Instant
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ConcertsTest {
    private val today = LocalDate.parse("2026-12-30")
    private val visaci = Band("visaci", "Visací zámek", "https://v.cz")

    private fun show(title: String, date: String = "2027-09-24", city: String = "Ostrava", bandId: String? = null) =
        Show(LocalDate.parse(date), null, title, city, "Barrák", "https://b.cz", null, bandId)

    private fun feed(vararg shows: Show) = Feed(Instant.EPOCH, listOf(visaci), emptyList(), shows.toList())

    @Test fun `names match whole words without diacritics, but not cover acts`() {
        assertTrue(mentions("VISACI ZAMEK + host", "Visací zámek"))
        assertTrue(mentions("CARCASS, ROTTEN SOUND, BAT", "bat"))
        assertFalse(mentions("Batushka", "Bat"))
        assertFalse(mentions("Faith No More revival", "Faith No More"))
        assertTrue(mentions("Kabát revival + Kabát", "Kabát"))
        assertFalse(mentions("Anything", " ! "))
    }

    @Test fun `a followed band is found by its id even when the title does not name it`() {
        val found = feed(show("Punk night", bandId = "visaci"), show("Someone else")).showsFor(listOf("visaci zamek"), today)
        assertEquals(listOf("Punk night"), found.map { it.show.title })
    }

    @Test fun `two followed bands on one night make one entry`() {
        val found = feed(show("Prago Union + Carcass")).showsFor(listOf("Prago Union", "Carcass"), today)
        assertEquals(listOf(listOf("Carcass", "Prago Union")), found.map { it.bands })
    }

    @Test fun `past concerts are hidden, today's is not`() {
        val found = feed(show("Carcass", "2026-12-29"), show("Carcass", "2026-12-30")).showsFor(listOf("Carcass"), today)
        assertEquals(listOf(today), found.map { it.show.date })
    }

    @Test fun `only unknown concerts are news, and a changed source is not`() {
        val before = feed(show("Carcass", city = "Ostrava")).showsFor(listOf("Carcass"), today)
        val seen = before.flatMap { it.keys }.toSet()
        val after = feed(show("CARCASS (UK)", city = "Ostrava, Přívoz"), show("Carcass", "2027-10-01")).showsFor(listOf("Carcass"), today)
        assertEquals(listOf(LocalDate.parse("2027-10-01")), newMatches(after, seen).map { it.show.date })
    }

    @Test fun `remembered concerts are dropped once past`() {
        assertEquals(setOf("2026-12-30|a|b"), forgetPast(setOf("2026-12-29|a|b", "2026-12-30|a|b"), today))
    }

    @Test fun `the collected list can be read, and unsafe links are refused`() {
        val real = parseFeed(File("../../public/data/feed.json").readText())
        assertTrue(real.shows.isNotEmpty() && real.bands.isNotEmpty() && real.sources.isNotEmpty())
        val unsafe = """{"version":1,"generatedAt":"2026-12-30T00:00:00Z","bands":[],"sources":[],
            "shows":[{"date":"2027-01-01","title":"x","city":"","venue":"","url":"javascript:alert(1)"}]}"""
        assertTrue(parseFeed(unsafe).shows.isEmpty())
    }
}
