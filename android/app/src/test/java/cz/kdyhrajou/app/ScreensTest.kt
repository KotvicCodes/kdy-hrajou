package cz.kdyhrajou.app

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.lifecycle.ViewModelProvider
import java.io.File
import org.junit.After
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Uses the list shipped with the app. Pictures land in app/build/screens. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "cs-w411dp-h891dp-420dpi")
class ScreensTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    /** Models keep the first test's Application, so followed bands would leak into the next test. */
    @After fun unfollowAll() = rule.runOnUiThread {
        val model = ViewModelProvider(rule.activity)[MainModel::class.java]
        model.follows.forEach(model::unfollow)
    }

    private fun picture(name: String) {
        rule.waitForIdle()
        val view = rule.activity.window.decorView
        val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        rule.runOnUiThread { view.draw(Canvas(bitmap)) }
        File("build/screens").apply { mkdirs() }.resolve("$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun followTyped(name: String) {
        rule.onNodeWithText("Název kapely").performTextInput(name)
        rule.onAllNodesWithText("Sledovat").onFirst().performClick()
    }

    @Test fun `choosing bands fills the concert list`() {
        picture("1-empty")
        rule.onNodeWithText("Vybrat kapely").performClick()
        picture("2-bands")
        followTyped("Visací zámek")
        followTyped("Dark Gamballe")
        followTyped("Prago Union")
        rule.onAllNodesWithText("Nesledovat").onFirst().assertIsDisplayed()
        picture("3-following")
        rule.onNodeWithText("Koncerty").performClick()
        rule.onAllNodesWithText("Prago Union").onFirst().assertIsDisplayed()
        picture("4-concerts")
    }

    @Test @Config(qualifiers = "cs-w360dp-h740dp-night-420dpi", fontScale = 1.3f)
    fun `dark theme with large text`() {
        rule.onNodeWithText("Vybrat kapely").performClick()
        followTyped("Dark Gamballe")
        followTyped("Hentai Corporation")
        picture("5-dark-bands")
        rule.onNodeWithText("Koncerty").performClick()
        rule.onAllNodesWithText("Dark Gamballe").onFirst().assertIsDisplayed()
        picture("6-dark-concerts")
    }
}
