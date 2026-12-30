package cz.kdyhrajou.app

import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        createChannel(this)
        scheduleChecks(this)
    }
}

class MainModel(private val app: Application) : AndroidViewModel(app) {
    private val store = Store(app)
    var feed by mutableStateOf(store.feed())
        private set
    var follows by mutableStateOf(store.follows)
        private set
    var checking by mutableStateOf(false)
        private set
    var failed by mutableStateOf(false)
        private set

    fun follow(name: String) {
        store.follow(name.trim(), feed)
        follows = store.follows
    }

    fun unfollow(name: String) {
        store.unfollow(name)
        follows = store.follows
    }

    /** Picks up whatever a background check saved, then checks again when that is a day old. */
    fun resume() {
        feed = store.feed()
        if (Duration.between(feed.generatedAt, Instant.now()) > Duration.ofHours(24)) check()
    }

    fun check() {
        if (checking || !feedConnected) return
        checking = true
        viewModelScope.launch {
            failed = try {
                checkForShows(app)
                false
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                true
            }
            feed = store.feed()
            checking = false
        }
    }
}

class MainActivity : ComponentActivity() {
    private val model: MainModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent { AppTheme { AppScreen(model) } }
    }

    override fun onResume() {
        super.onResume()
        model.resume()
    }
}
