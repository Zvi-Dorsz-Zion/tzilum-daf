package com.tzilumdaf.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HttpReplyTest {
    private fun d(line: String, nonce: String? = "abcd1234", ready: Boolean = true) = HttpReply.decide(line, nonce, ready)

    @Test fun photoOnlyWithTheRightCode() {
        assertEquals(HttpReply.Kind.PHOTO, d("GET /photo.jpg?n=abcd1234 HTTP/1.1"))
        assertEquals(HttpReply.Kind.DENIED, d("GET /photo.jpg?n=other HTTP/1.1"))
        assertEquals(HttpReply.Kind.DENIED, d("GET /photo.jpg HTTP/1.1"))
    }

    @Test fun waitsWhileShrinking() = assertEquals(HttpReply.Kind.WAIT, d("GET /photo.jpg?n=abcd1234 HTTP/1.1", ready = false))

    @Test fun startedFromTheAppNeedsNoCode() = assertEquals(HttpReply.Kind.PHOTO, d("GET /photo.jpg HTTP/1.1", nonce = null))

    @Test fun otherRequests() {
        assertEquals(HttpReply.Kind.HELLO, d("GET /hello HTTP/1.1"))
        assertEquals(HttpReply.Kind.UNKNOWN, d("POST /photo.jpg?n=abcd1234 HTTP/1.1"))
        assertEquals(HttpReply.Kind.UNKNOWN, d("GET /../x HTTP/1.1"))
        assertEquals(HttpReply.Kind.UNKNOWN, d(""))
    }

    @Test fun codeIsShortAndPlain() {
        assertEquals("abcd1234", HttpReply.cleanNonce("abcd1234"))
        assertNull(HttpReply.cleanNonce("a b/../c1234"))
        assertNull(HttpReply.cleanNonce("short"))
        assertNull(HttpReply.cleanNonce(null))
    }
}
