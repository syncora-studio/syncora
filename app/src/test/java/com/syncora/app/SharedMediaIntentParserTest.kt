package com.syncora.app

import android.content.Intent
import com.syncora.app.data.SharedMediaIntentParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class SharedMediaIntentParserTest {

    @Test
    fun `parses YouTube share text with surrounding title and tracking params`() {
        val result = SharedMediaIntentParser.parseRaw(
            action = Intent.ACTION_SEND,
            extraText = "Great documentary\nhttps://youtu.be/fO9e9jnhYK8?si=tracking123.",
            extraSubject = "Pyramids Inside Look",
            dataUriString = null,
            mimeType = "text/plain"
        )
        assertNotNull(result)
        assertEquals("https://www.youtube.com/watch?v=fO9e9jnhYK8", result?.url)
        assertEquals("Pyramids Inside Look", result?.title)
        assertNull(result?.errorMessage)
    }

    @Test
    fun `parses external player ACTION_VIEW HLS stream from anime or video app`() {
        val result = SharedMediaIntentParser.parseRaw(
            action = Intent.ACTION_VIEW,
            extraText = null,
            extraSubject = "Episode 1",
            dataUriString = "https://cdn.example.com/anime/ep1/master.m3u8?utm_source=app",
            mimeType = "application/vnd.apple.mpegurl"
        )
        assertNotNull(result)
        assertEquals("https://cdn.example.com/anime/ep1/master.m3u8", result?.url)
        assertEquals("Episode 1", result?.title)
        assertNull(result?.errorMessage)
    }

    @Test
    fun `blocks ad host shared via ACTION_SEND`() {
        val result = SharedMediaIntentParser.parseRaw(
            action = Intent.ACTION_SEND,
            extraText = "https://ads.doubleclick.net/video.mp4",
            extraSubject = null,
            dataUriString = null,
            mimeType = "text/plain"
        )
        assertNotNull(result)
        assertEquals("", result?.url)
        assertNotNull(result?.errorMessage)
    }

    @Test
    fun `allows local content URI for solo playback with LOCAL badge`() {
        val result = SharedMediaIntentParser.parseRaw(
            action = Intent.ACTION_VIEW,
            extraText = null,
            extraSubject = "movie.mp4",
            dataUriString = "content://media/external/video/media/42",
            mimeType = "video/mp4"
        )
        assertNotNull(result)
        assertTrue(result?.isLocalContentOnly == true)
        assertEquals("content://media/external/video/media/42", result?.url)
        assertEquals("LOCAL", result?.formatBadge)
        assertNull(result?.errorMessage)
    }

    @Test
    fun `parses MX Player and Anime Slayer style headers array and text`() {
        val fromArray = SharedMediaIntentParser.parseHeadersArray(
            arrayOf("referer", "https://anime.example.com/", "http-user-agent", "CustomUA/1.0", "cookie", "sid=abc")
        )
        assertEquals("https://anime.example.com/", fromArray["Referer"])
        assertEquals("CustomUA/1.0", fromArray["User-Agent"])
        assertEquals("sid=abc", fromArray["Cookie"])

        val fromText = SharedMediaIntentParser.parseHeadersText(
            "Referer: https://forja.ma/\nOrigin: https://forja.ma"
        )
        assertEquals("https://forja.ma/", fromText["Referer"])
        assertEquals("https://forja.ma", fromText["Origin"])
    }

    @Test
    fun `extracts intent headers, subtitles, title, and position from ACTION_VIEW`() {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(
                android.net.Uri.parse("https://vod.example.com/ep12/master.m3u8?token=xyz"),
                "application/x-mpegURL"
            )
            putExtra("title", "Episode 12")
            putExtra("headers", arrayOf("Referer", "https://anime.example.com/", "Cookie", "cf=123"))
            putExtra("subs", arrayOf("https://subs.example.com/ep12-ar.vtt"))
            putExtra("position", 95_000L)
        }
        val parsed = SharedMediaIntentParser.parse(intent)
        assertNotNull(parsed)
        assertEquals("Episode 12", parsed?.title)
        assertEquals("HLS", parsed?.formatBadge)
        assertEquals("https://anime.example.com/", parsed?.headers?.get("Referer"))
        assertEquals("cf=123", parsed?.headers?.get("Cookie"))
        assertEquals(listOf("https://subs.example.com/ep12-ar.vtt"), parsed?.subtitleUrls)
        assertEquals(95_000L, parsed?.startPositionMs)
        assertEquals("https://anime.example.com/", parsed?.sourcePageUrl)
    }

    @Test
    fun `ignores unrelated launcher intent`() {
        assertNull(
            SharedMediaIntentParser.parseRaw(
                action = Intent.ACTION_MAIN,
                extraText = null,
                extraSubject = null,
                dataUriString = null,
                mimeType = null
            )
        )
    }
}
