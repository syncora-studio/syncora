package com.syncora.app.data

import java.util.Locale

/**
 * Metadata carried alongside a playable stream URL so ExoPlayer, EmbedPlayer,
 * and external-player intents (e.g. MX Player / Anime Slayer style extras)
 * forward matching HTTP headers, cookies, subtitles, and resume position.
 */
data class StreamLaunchContext(
    val streamUrl: String,
    val sourcePageUrl: String = "",
    val headers: Map<String, String> = emptyMap(),
    val subtitleUrls: List<String> = emptyList(),
    val startPositionMs: Long = 0L
)

private data class RankedStreamCandidate(
    val url: String,
    val basePathKey: String,
    val hasToken: Boolean,
    val score: Int
)

/**
 * Thread-safe in-memory registry linking every detected or incoming video stream
 * to its HTTP headers, source page URL (for embed fallback), subtitles, and a
 * ranked fallback chain of alternative streams from the same page.
 *
 * Pure JVM Kotlin with no Android framework dependencies so it is unit-testable.
 */
object StreamFallbackRegistry {

    private const val MAX_CONTEXTS = 180
    private const val MAX_PAGES = 40
    private const val MAX_CANDIDATES_PER_PAGE = 16

    private val lock = Any()

    private val contextByUrl = object : LinkedHashMap<String, StreamLaunchContext>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, StreamLaunchContext>?): Boolean =
            size > MAX_CONTEXTS
    }

    private val contextByBasePath = object : LinkedHashMap<String, StreamLaunchContext>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, StreamLaunchContext>?): Boolean =
            size > MAX_CONTEXTS
    }

    private val candidatesByPage = object : LinkedHashMap<String, MutableList<RankedStreamCandidate>>(32, 0.75f, true) {
        override fun removeEldestEntry(
            eldest: MutableMap.MutableEntry<String, MutableList<RankedStreamCandidate>>?
        ): Boolean = size > MAX_PAGES
    }

    fun normalizeBasePath(url: String): String =
        url.trim().substringBefore('?').substringBefore('#').lowercase(Locale.ROOT)

    fun normalizePageKey(pageUrl: String): String =
        pageUrl.trim().substringBefore('#').trim()

    fun originFromHttpUrl(rawUrl: String): String {
        val clean = rawUrl.trim()
        val schemeEnd = clean.indexOf("://")
        if (schemeEnd <= 0) return ""
        val scheme = clean.substring(0, schemeEnd).lowercase(Locale.ROOT)
        if (scheme != "http" && scheme != "https") return ""
        val rest = clean.substring(schemeEnd + 3)
        val hostEnd = rest.indexOfAny(charArrayOf('/', '?', '#'))
        val authority = if (hostEnd >= 0) rest.substring(0, hostEnd) else rest
        if (authority.isBlank()) return ""
        return "$scheme://$authority"
    }

    fun hostFromHttpUrl(rawUrl: String): String {
        val origin = originFromHttpUrl(rawUrl)
        if (origin.isEmpty()) return ""
        return origin.substringAfter("://").substringBefore(':').lowercase(Locale.ROOT)
    }

    fun inferRefererForHost(streamUrl: String): String? {
        val host = hostFromHttpUrl(streamUrl)
        return when {
            host == "forja.ma" || host.endsWith(".forja.ma") -> "https://forja.ma/"
            else -> null
        }
    }

    fun recordContext(
        streamUrl: String,
        sourcePageUrl: String = "",
        headers: Map<String, String> = emptyMap(),
        subtitleUrls: List<String> = emptyList(),
        startPositionMs: Long = 0L
    ) {
        val cleanStream = streamUrl.trim()
        if (cleanStream.isEmpty()) return
        val cleanPage = normalizePageKey(sourcePageUrl)
        val cleanHeaders = LinkedHashMap<String, String>()
        headers.forEach { (k, v) ->
            val key = k.trim()
            val value = v.trim()
            if (key.isNotEmpty() && value.isNotEmpty()) {
                cleanHeaders[key] = value
            }
        }
        val cleanSubs = subtitleUrls.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val baseKey = normalizeBasePath(cleanStream)

        synchronized(lock) {
            val prev = contextByUrl[cleanStream] ?: contextByBasePath[baseKey]
            val mergedHeaders = LinkedHashMap<String, String>()
            prev?.headers?.forEach { (k, v) -> mergedHeaders[k] = v }
            cleanHeaders.forEach { (k, v) -> mergedHeaders[k] = v }

            val merged = StreamLaunchContext(
                streamUrl = cleanStream,
                sourcePageUrl = cleanPage.ifBlank { prev?.sourcePageUrl.orEmpty() },
                headers = mergedHeaders,
                subtitleUrls = if (cleanSubs.isNotEmpty()) cleanSubs else prev?.subtitleUrls.orEmpty(),
                startPositionMs = if (startPositionMs > 0L) startPositionMs else prev?.startPositionMs ?: 0L
            )
            contextByUrl[cleanStream] = merged
            if (baseKey.isNotEmpty()) {
                contextByBasePath[baseKey] = merged
            }
        }
    }

    fun recordCandidate(
        sourcePageUrl: String,
        streamUrl: String,
        score: Int,
        headers: Map<String, String> = emptyMap()
    ) {
        val cleanPage = normalizePageKey(sourcePageUrl)
        val cleanStream = streamUrl.trim()
        if (!cleanStream.startsWith("http", ignoreCase = true)) return

        val effectiveHeaders = LinkedHashMap<String, String>()
        if (cleanPage.startsWith("http", ignoreCase = true)) {
            effectiveHeaders["Referer"] = cleanPage
            val origin = originFromHttpUrl(cleanPage)
            if (origin.isNotBlank()) effectiveHeaders["Origin"] = origin
        }
        headers.forEach { (k, v) ->
            val key = k.trim()
            val value = v.trim()
            if (key.isNotEmpty() && value.isNotEmpty()) effectiveHeaders[key] = value
        }

        recordContext(
            streamUrl = cleanStream,
            sourcePageUrl = cleanPage,
            headers = effectiveHeaders
        )

        if (cleanPage.isEmpty()) return
        val baseKey = normalizeBasePath(cleanStream)
        val hasToken = MediaUrlParser.hasAuthTokenQuery(cleanStream)
        synchronized(lock) {
            val list = candidatesByPage.getOrPut(cleanPage) { mutableListOf() }
            val existingIdx = list.indexOfFirst { it.url == cleanStream || it.basePathKey == baseKey }
            val candidate = RankedStreamCandidate(
                url = cleanStream,
                basePathKey = baseKey,
                hasToken = hasToken,
                score = score
            )
            if (existingIdx < 0) {
                list.add(candidate)
            } else {
                val prev = list[existingIdx]
                val shouldUpgrade = (hasToken && !prev.hasToken) ||
                    (hasToken == prev.hasToken && score >= prev.score)
                if (shouldUpgrade) {
                    list[existingIdx] = candidate
                }
            }
            list.sortWith(
                compareByDescending<RankedStreamCandidate> { it.hasToken }
                    .thenByDescending { it.score }
            )
            while (list.size > MAX_CANDIDATES_PER_PAGE) {
                list.removeAt(list.lastIndex)
            }
        }
    }

    fun getContext(streamUrl: String): StreamLaunchContext? {
        val clean = streamUrl.trim()
        if (clean.isEmpty()) return null
        val baseKey = normalizeBasePath(clean)
        return synchronized(lock) {
            contextByUrl[clean] ?: contextByBasePath[baseKey]
        }
    }

    fun getHeadersFor(streamUrl: String, fallbackPageUrl: String = ""): Map<String, String> {
        val clean = streamUrl.trim()
        val ctx = getContext(clean)
        val pageCtx = fallbackPageUrl.trim().takeIf { it.isNotEmpty() }?.let { getContext(it) }
        val result = LinkedHashMap<String, String>()

        pageCtx?.headers?.forEach { (k, v) -> result[k] = v }
        ctx?.headers?.forEach { (k, v) -> result[k] = v }

        val hasReferer = result.keys.any { it.equals("Referer", ignoreCase = true) }
        if (!hasReferer) {
            val fallbackRef = fallbackPageUrl.trim().takeIf { it.startsWith("http", ignoreCase = true) }
                ?: ctx?.sourcePageUrl?.takeIf { it.startsWith("http", ignoreCase = true) }
                ?: inferRefererForHost(clean)
            if (!fallbackRef.isNullOrBlank()) {
                result["Referer"] = fallbackRef
                val hasOrigin = result.keys.any { it.equals("Origin", ignoreCase = true) }
                if (!hasOrigin) {
                    val origin = originFromHttpUrl(fallbackRef)
                    if (origin.isNotBlank()) result["Origin"] = origin
                }
            }
        }
        return result
    }

    fun getSourcePageFor(streamUrl: String): String {
        return getContext(streamUrl)?.sourcePageUrl.orEmpty()
    }

    fun getSubtitlesFor(streamUrl: String): List<String> {
        return getContext(streamUrl)?.subtitleUrls.orEmpty()
    }

    fun getStartPositionFor(streamUrl: String): Long {
        return getContext(streamUrl)?.startPositionMs ?: 0L
    }

    /**
     * Returns ordered fallback stream URLs from the same source page as [primaryUrl],
     * excluding [primaryUrl] itself, prioritizing tokenized URLs and highest score.
     */
    fun getFallbackChain(primaryUrl: String, explicitSourcePageUrl: String = ""): List<String> {
        val cleanPrimary = primaryUrl.trim()
        val cleanPage = normalizePageKey(explicitSourcePageUrl)
            .ifBlank { getSourcePageFor(cleanPrimary) }
        if (cleanPage.isEmpty()) return emptyList()

        return synchronized(lock) {
            val list = candidatesByPage[cleanPage].orEmpty()
            list.asSequence()
                .map { it.url }
                .filter { it != cleanPrimary && it.startsWith("http", ignoreCase = true) }
                .distinct()
                .toList()
        }
    }

    fun resetPage(sourcePageUrl: String) {
        val cleanPage = normalizePageKey(sourcePageUrl)
        if (cleanPage.isEmpty()) return
        synchronized(lock) {
            candidatesByPage.remove(cleanPage)
        }
    }

    fun clearAll() {
        synchronized(lock) {
            contextByUrl.clear()
            contextByBasePath.clear()
            candidatesByPage.clear()
        }
    }
}
