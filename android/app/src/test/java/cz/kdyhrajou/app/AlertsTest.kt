package cz.kdyhrajou.app

import android.Manifest
import android.app.Application
import android.app.NotificationManager
import androidx.test.core.app.ApplicationProvider
import androidx.work.WorkInfo
import androidx.work.WorkManager
import com.sun.net.httpserver.HttpServer
import java.io.IOException
import java.net.InetSocketAddress
import java.time.Instant
import java.time.LocalDate
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** The whole path from download to notification, against a local web server. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "en")
class AlertsTest {
    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val store = Store(app)
    private var body = ""
    private var status = 200
    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    private val soon = LocalDate.now().plusDays(30)

    @Before fun start() {
        server.createContext("/") { it.sendResponseHeaders(status, 0); it.responseBody.use { out -> out.write(body.toByteArray()) } }
        server.start()
        createChannel(app)
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
    }

    @After fun stop() = server.stop(0)

    private fun publish(vararg shows: Pair<String, LocalDate>) {
        val list = shows.joinToString(",") { (title, date) ->
            """{"date":"$date","title":"$title","city":"Brno","venue":"Kabinet","url":"https://k.cz","sources":["k"]}"""
        }
        body = """{"version":1,"generatedAt":"${Instant.now().plusSeconds(60)}","sources":[],"bands":[],"shows":[$list]}"""
    }

    private fun check() = runBlocking { checkForShows(app, "http://127.0.0.1:${server.address.port}/feed.json") }

    private fun titles(): List<String> {
        val manager = app.getSystemService(NotificationManager::class.java)
        return shadowOf(manager).allNotifications.map { it.extras.getString("android.title")!! }.also { manager.cancelAll() }
    }

    @Test fun `a new concert of a followed band alerts exactly once`() {
        publish("Carcass" to soon)
        check()
        store.follow("Carcass", store.feed())
        check()
        assertEquals("already listed when followed", emptyList<String>(), titles())

        publish("Carcass" to soon, "Carcass + Bat" to soon.plusDays(1), "Somebody else" to soon)
        check()
        assertEquals(listOf("Carcass in Brno"), titles())
        check()
        assertEquals(emptyList<String>(), titles())
    }

    @Test fun `turning alerts on later catches up`() {
        publish()
        check()
        store.follow("Carcass", store.feed())
        shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS)
        publish("Carcass" to soon)
        check()
        assertEquals(emptyList<String>(), titles())
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        check()
        assertEquals(listOf("Carcass in Brno"), titles())
    }

    @Test fun `a whole tour is one alert`() {
        publish()
        check()
        store.follow("Carcass", store.feed())
        publish(*Array(9) { "Carcass" to soon.plusDays(it.toLong()) })
        check()
        assertEquals(listOf("9 new concerts"), titles())
    }

    @Test fun `unfollowed bands stay quiet`() {
        publish()
        check()
        store.follow("Carcass", store.feed())
        store.unfollow("CARCASS")
        publish("Carcass" to soon)
        check()
        assertEquals(emptyList<String>(), titles())
    }

    /** Runs with -PfeedUrl only: without an address there is nothing to check. */
    @Test fun `checks are scheduled when the app starts`() {
        assumeTrue(feedConnected)
        val work = WorkManager.getInstance(app).getWorkInfosForUniqueWork("check").get()
        assertEquals(listOf(WorkInfo.State.ENQUEUED), work.map { it.state })
        assertEquals(TimeUnit.HOURS.toMillis(8), work.single().periodicityInfo?.repeatIntervalMillis)
    }

    @Test fun `names without letters and repeats are not followed`() {
        publish()
        check()
        listOf("", " ! ", "Carcass", "CARCASS").forEach { store.follow(it, store.feed()) }
        assertEquals(setOf("Carcass"), store.follows)
    }

    @Test fun `a new download is used right away`() {
        publish("Carcass" to soon)
        check()
        assertEquals(listOf("Carcass"), store.feed().shows.map { it.title })
        publish("Bat" to soon)
        check()
        assertEquals(listOf("Bat"), store.feed().shows.map { it.title })
    }

    @Test fun `a broken or missing list never replaces the good one`() {
        publish("Carcass" to soon)
        check()
        val good = store.feed()
        body = "<html>not found</html>"
        assertThrows(org.json.JSONException::class.java) { check() }
        status = 500
        assertThrows(IOException::class.java) { check() }
        assertEquals(good, store.feed())
        assertTrue(titles().isEmpty())
    }
}
