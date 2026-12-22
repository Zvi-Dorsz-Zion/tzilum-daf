package com.tzilumdaf.camera

import android.app.Activity
import android.content.Intent
import android.content.pm.verify.domain.DomainVerificationManager
import android.content.pm.verify.domain.DomainVerificationUserState
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** מסך אחד: צילום, והסבר על ההגדרה החד-פעמית. נגלל, ולכן מתאים גם למסך קטן מאוד. */
class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var fix: Button

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            setPadding(dp(16), dp(16), dp(16), dp(24))
        }
        col.addView(text("מצלמת דף", 22f, bold = true))
        col.addView(text("מצלמים את ראש הדף, ואוצריא נפתחת במקום.", 15f))
        col.addView(button("צילום דף", true) { startActivity(Intent(this, ScanActivity::class.java)) })
        status = text("", 15f)
        col.addView(status)
        fix = button("פתיחת ההגדרה", false) { openLinkSettings() }
        col.addView(fix)
        col.addView(text("האפליקציה אינה מתחברת לאינטרנט. התמונה עוברת רק לתוסף באוצריא שבטלפון הזה, ונמחקת מיד אחרי כן.", 13f))
        setContentView(ScrollView(this).apply { fitsSystemWindows = true; setBackgroundColor(Color.WHITE); addView(col) })
    }

    override fun onResume() {
        super.onResume()
        val on = linkEnabled()
        fix.visibility = if (on == false) View.VISIBLE else View.GONE
        status.text = when (on) {
            true -> "מוכן: הכפתור \"צילום\" בתוסף פותח את המצלמה ישירות."
            false -> "כדי שהכפתור \"צילום\" בתוסף יפתח את המצלמה, צריך הגדרה חד-פעמית:\n" +
                "1. לוחצים על \"פתיחת ההגדרה\".\n" +
                "2. בוחרים לפתוח קישורים באפליקציה (אם זה עוד לא מסומן).\n" +
                "3. לוחצים \"הוספת קישור\", מסמנים 127.0.0.1 ולוחצים \"הוספה\"."
            null -> "בלחיצה הראשונה על \"צילום\" בתוסף, הטלפון ישאל במה לפתוח: בוחרים \"מצלמת דף\" ואז \"תמיד\"."
        }
    }

    /** מאנדרואיד 12 המשתמש צריך לאשר לאפליקציה לפתוח את הכתובת. null: גרסה ישנה, המערכת שואלת לבד. */
    private fun linkEnabled(): Boolean? {
        if (Build.VERSION.SDK_INT < 31) return null
        val st = getSystemService(DomainVerificationManager::class.java)?.getDomainVerificationUserState(packageName) ?: return false
        val host = st.hostToStateMap["127.0.0.1"]
        return st.isLinkHandlingAllowed && host != null && host != DomainVerificationUserState.DOMAIN_STATE_NONE
    }

    private fun openLinkSettings() {
        val pkg = Uri.parse("package:$packageName")
        val tries = listOf(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
        for (a in tries) if (runCatching { startActivity(Intent(a, pkg)) }.isSuccess) return
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun text(s: String, size: Float, bold: Boolean = false) = TextView(this).apply {
        text = s
        textSize = size
        setTextColor(Color.rgb(40, 32, 26))
        if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
        textDirection = View.TEXT_DIRECTION_RTL
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = dp(12) }
    }

    private fun button(s: String, main: Boolean, click: () -> Unit) = Button(this).apply {
        text = s
        textSize = if (main) 18f else 16f
        isAllCaps = false
        gravity = Gravity.CENTER
        minHeight = dp(if (main) 60 else 50)
        val brown = Color.rgb(91, 70, 54)
        setTextColor(if (main) Color.WHITE else brown)
        background = GradientDrawable().apply {
            cornerRadius = dp(8).toFloat()
            setColor(if (main) brown else Color.WHITE)
            setStroke(dp(1), brown)
        }
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = dp(16) }
        setOnClickListener { click() }
    }
}
