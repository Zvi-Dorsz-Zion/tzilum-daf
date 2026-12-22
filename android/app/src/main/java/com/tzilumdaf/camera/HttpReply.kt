package com.tzilumdaf.camera

/** פענוח שורת הבקשה והחלטה מה לענות. בלי תלות באנדרואיד, כדי שאפשר יהיה לבדוק. */
object HttpReply {
    enum class Kind { HELLO, PHOTO, WAIT, DENIED, UNKNOWN }

    /**
     * [nonce] הוא הקוד החד-פעמי שהתוסף שלח בפתיחת הצילום. null: הצילום התחיל מהאפליקציה עצמה.
     * [ready] התמונה מוכנה למסירה.
     */
    fun decide(requestLine: String, nonce: String?, ready: Boolean): Kind {
        val p = requestLine.split(' ')
        if (p.size < 2 || p[0] != "GET") return Kind.UNKNOWN
        val path = p[1].substringBefore('?')
        if (path == "/hello") return Kind.HELLO
        if (path != "/photo.jpg") return Kind.UNKNOWN
        if (nonce != null && query(p[1], "n") != nonce) return Kind.DENIED
        return if (ready) Kind.PHOTO else Kind.WAIT
    }

    fun query(url: String, key: String): String? =
        url.substringAfter('?', "").split('&').firstOrNull { it.startsWith("$key=") }?.substringAfter('=')

    /** רק קוד קצר ופשוט מתקבל, כי הוא מגיע מכתובת חיצונית. */
    fun cleanNonce(s: String?): String? = s?.takeIf { it.length in 8..64 && it.all { c -> c.isLetterOrDigit() } }
}
