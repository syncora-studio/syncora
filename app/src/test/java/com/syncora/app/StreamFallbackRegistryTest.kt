package com.syncora.app

import com.syncora.app.data.StreamFallbackRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class StreamFallbackRegistryTest {

    @Before
    fun setUp() {
        StreamFallbackRegistry.clearAll()
    }

    @Test
    fun `upgrades tokenless duplicate and prioritizes tokenized streams in fallback chain`() {
        val page = "https://forja.ma/content/ras-lmhayn"
        val barePlaylist = "https://vod.prod.forja.ma/vod/SNRT/80636/playlist.m3u8"
        val signedPlaylist = "https://vod.prod.forja.ma/vod/SNRT/80636/playlist.m3u8?token=abc&expires=1798320834"
        val backup720 = "https://vod.forja.ma/vod/SNRT/80636/1280x720/chunks.m3u8?token=def&expires=1798320834"
        val unSignedOther = "https://cdn.example.com/fallback/low.m3u8"

        StreamFallbackRegistry.recordCandidate(page, barePlaylist, score = 70)
        StreamFallbackRegistry.recordCandidate(page, signedPlaylist, score = 80)
        StreamFallbackRegistry.recordCandidate(page, unSignedOther, score = 95)
        StreamFallbackRegistry.recordCandidate(page, backup720, score = 65)

        val chainFromSigned = StreamFallbackRegistry.getFallbackChain(signedPlaylist, page)
        assertFalse(signedPlaylist in chainFromSigned)
        assertFalse(barePlaylist in chainFromSigned)
        // Tokenized backup MUST rank before higher-score unsigned candidate
        assertEquals(listOf(backup720, unSignedOther), chainFromSigned)
    }

    @Test
    fun `infers Forja referer and origin when headers missing`() {
        val headers = StreamFallbackRegistry.getHeadersFor(
            "https://vod.forja.ma/vod/SNRT/171605/1920x1080/chunks.m3u8?token=beGQ"
        )
        assertEquals("https://forja.ma/", headers["Referer"])
        assertEquals("https://forja.ma", headers["Origin"])
    }

    @Test
    fun `preserves explicit headers, subtitles, and start position`() {
        val url = "https://stream.example.com/ep5/index.m3u8?token=123"
        StreamFallbackRegistry.recordContext(
            streamUrl = url,
            sourcePageUrl = "https://anime.example.com/ep/5",
            headers = mapOf("Cookie" to "session=xyz", "User-Agent" to "TestUA/2"),
            subtitleUrls = listOf("https://subs.example.com/5.vtt"),
            startPositionMs = 42_000L
        )
        val headers = StreamFallbackRegistry.getHeadersFor(url)
        assertEquals("session=xyz", headers["Cookie"])
        assertEquals("TestUA/2", headers["User-Agent"])
        assertEquals("https://anime.example.com/ep/5", headers["Referer"])
        assertTrue(StreamFallbackRegistry.getSubtitlesFor(url).contains("https://subs.example.com/5.vtt"))
        assertEquals(42_000L, StreamFallbackRegistry.getStartPositionFor(url))
    }
}
