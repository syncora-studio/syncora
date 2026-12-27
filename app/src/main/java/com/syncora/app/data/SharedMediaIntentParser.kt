package com.syncora.app.data

import android.content.Intent

data class IncomingMediaIntent(
    val url: String,
    val title: String,
    val sourceLabel: String,
    val isLocalContentOnly: Boolean = false,
    val errorMessage: String? = null,
    val tvPairCode: String = "",
    val roomCode: String = "",
    val headers: Map<String, String> = emptyMap(),
    val subtitleUrls: List<String> = emptyList(),
    val startPositionMs: Long = 0L,
    val sourcePageUrl: String = "",
    val formatBadge: String = ""
)

sealed interface QrScanTarget {
    data class TvPair(val pairCode: String) : QrScanTarget
    data class RoomInvite(val roomCode: String) : QrScanTarget
    data class FriendCode(val friendCode: String) : QrScanTarget
    data class Unknown(val raw: String) : QrScanTarget
}

/**
 * Parses incoming Android Share (ACTION_SEND) and Open-With / External Player (ACTION_VIEW)
 * intents — including MX Player / VLC / Anime Slayer style headers, subtitles, and resume
 * positions — into validated media items suitable for Syncora solo playback or watch rooms.
 */
object SharedMediaIntentParser {

    const val EXTRA_OPEN_BROWSER = "com.syncora.app.EXTRA_OPEN_BROWSER"
    const val EXTRA_FROM_FLOATING_PILL = "com.syncora.app.EXTRA_FROM_FLOATING_PILL"

    private val urlInTextRegex = Regex("""https?://[^\s<>"']+""", RegexOption.IGNORE_CASE)
    private val pairCodeRegex = Regex("""^[A-Z0-9]{8}$""")

    fun parseQrPayload(raw: String): QrScanTarget {
        val text = raw.trim()
        if (text.isEmpty()) return QrScanTarget.Unknown(raw)

        if (text.startsWith("syncora:friend:", ignoreCase = true)) {
            val fCode = text.substringAfterLast(':').uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }
            if (fCode.length in 6..8) return QrScanTarget.FriendCode(fCode)
        }

        val friendParam = extractQueryParam(text, "friend")
            ?.uppercase()
            ?.filter { it in 'A'..'Z' || it in '0'..'9' }
            .orEmpty()
        if (friendParam.length in 6..8) {
            return QrScanTarget.FriendCode(friendParam)
        }

        val tvPair = extractQueryParam(text, "tv_pair")
            ?.uppercase()
            ?.filter { it in 'A'..'Z' || it in '0'..'9' }
            .orEmpty()
        if (pairCodeRegex.matches(tvPair)) {
            return QrScanTarget.TvPair(tvPair)
        }

        val room = parseRoomInvite(text)
        if (room.length == 6) {
            return QrScanTarget.RoomInvite(room)
        }

        val compact = text.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }
        if (pairCodeRegex.matches(compact)) {
            return QrScanTarget.TvPair(compact)
        }

        return QrScanTarget.Unknown(text)
    }

    private fun extractQueryParam(rawUrl: String, paramName: String): String? {
        if (!rawUrl.startsWith("http://", ignoreCase = true) &&
            !rawUrl.startsWith("https://", ignoreCase = true)
        ) {
            return null
        }
        val queryStart = rawUrl.indexOf('?')
        if (queryStart < 0) return null
        val fragmentStart = rawUrl.indexOf('#', startIndex = queryStart)
        val query = if (fragmentStart >= 0) {
            rawUrl.substring(queryStart + 1, fragmentStart)
        } else {
            rawUrl.substring(queryStart + 1)
        }
        return query.split('&')
            .map { it.split('=', limit = 2) }
            .firstOrNull { it.size == 2 && it[0].equals(paramName, ignoreCase = true) }
            ?.get(1)
    }

    fun parse(intent: Intent?): IncomingMediaIntent? {
        if (intent == null) return null
        val extras = intent.extras
        val headers = extractHeadersFromIntent(intent)
        val subtitles = extractSubtitlesFromIntent(intent)
        val positionMs = extractPositionMsFromIntent(intent)
        val preferredTitle = listOf(
            intent.getStringExtra("title"),
            intent.getStringExtra("name"),
            intent.getStringExtra(Intent.EXTRA_SUBJECT)
        ).firstOrNull { !it.isNullOrBlank() }?.trim()
        val fromPill = intent.getBooleanExtra(EXTRA_FROM_FLOATING_PILL, false)

        val base = parseRaw(
            action = intent.action,
            extraText = intent.getStringExtra(Intent.EXTRA_TEXT),
            extraSubject = preferredTitle,
            dataUriString = intent.dataString,
            mimeType = intent.type,
            headers = headers,
            subtitleUrls = subtitles,
            startPositionMs = positionMs
        ) ?: return null

        // If the external app passed a Referer header, preserve it as source page hint for fallback
        val refPage = headers.entries
            .firstOrNull { it.key.equals("Referer", ignoreCase = true) }
            ?.value
            ?.takeIf { it.startsWith("http", ignoreCase = true) }
            .orEmpty()

        val hasAnyMeta = extras != null && (headers.isNotEmpty() || subtitles.isNotEmpty() || positionMs > 0L)
        return base.copy(
            sourceLabel = if (fromPill) "Clipboard link" else base.sourceLabel,
            headers = if (headers.isNotEmpty()) headers else base.headers,
            subtitleUrls = if (subtitles.isNotEmpty()) subtitles else base.subtitleUrls,
            startPositionMs = if (positionMs > 0L) positionMs else base.startPositionMs,
            sourcePageUrl = refPage.ifBlank { base.sourcePageUrl },
            formatBadge = base.formatBadge.ifBlank {
                inferFormatBadge(base.url, intent.type, base.isLocalContentOnly)
            }
        ).also {
            if (hasAnyMeta && it.url.isNotBlank()) {
                StreamFallbackRegistry.recordContext(
                    streamUrl = it.url,
                    sourcePageUrl = it.sourcePageUrl,
                    headers = it.headers,
                    subtitleUrls = it.subtitleUrls,
                    startPositionMs = it.startPositionMs
                )
            }
        }
    }

    /**
     * Parses header maps encoded by MX Player / Anime Slayer / VLC style intents:
     * - String[] alternating key/value pairs under "headers"
     * - Raw newline-separated "Key: Value" String under "headers"
     * - Individual extras: referer, referrer, http-referer, user_agent, http-user-agent, cookie, origin
     */
    fun parseHeadersArray(rawHeaders: Array<String>?): Map<String, String> {
        if (rawHeaders == null || rawHeaders.isEmpty()) return emptyMap()
        val map = LinkedHashMap<String, String>()
        var i = 0
        while (i + 1 < rawHeaders.size) {
            val k = rawHeaders[i].trim()
            val v = rawHeaders[i + 1].trim()
            if (k.isNotEmpty() && v.isNotEmpty()) map[canonicalHeaderName(k)] = v
            i += 2
        }
        return map
    }

    fun parseHeadersText(rawText: String?): Map<String, String> {
        if (rawText.isNullOrBlank()) return emptyMap()
        val map = LinkedHashMap<String, String>()
        rawText.lineSequence().forEach { line ->
            val idx = line.indexOf(':')
            if (idx > 0) {
                val k = line.substring(0, idx).trim()
                val v = line.substring(idx + 1).trim()
                if (k.isNotEmpty() && v.isNotEmpty()) map[canonicalHeaderName(k)] = v
            }
        }
        return map
    }

    private fun canonicalHeaderName(raw: String): String = when (raw.lowercase()) {
        "referer", "referrer", "http-referer" -> "Referer"
        "origin", "http-origin" -> "Origin"
        "user-agent", "user_agent", "http-user-agent" -> "User-Agent"
        "cookie", "cookies", "http-cookie" -> "Cookie"
        "authorization" -> "Authorization"
        else -> raw
    }

    private fun extractHeadersFromIntent(intent: Intent): Map<String, String> {
        val result = LinkedHashMap<String, String>()
        runCatching {
            intent.getStringArrayExtra("headers")?.let { result.putAll(parseHeadersArray(it)) }
            if (result.isEmpty()) {
                intent.getStringExtra("headers")?.let { result.putAll(parseHeadersText(it)) }
            }
            intent.getBundleExtra("headers")?.let { bundle ->
                bundle.keySet().forEach { key ->
                    val value = bundle.getString(key)?.trim().orEmpty()
                    if (value.isNotEmpty()) result[canonicalHeaderName(key)] = value
                }
            }
        }
        val singleExtras = listOf(
            "referer" to "Referer",
            "referrer" to "Referer",
            "http-referer" to "Referer",
            "origin" to "Origin",
            "http-origin" to "Origin",
            "user_agent" to "User-Agent",
            "http-user-agent" to "User-Agent",
            "cookie" to "Cookie",
            "cookies" to "Cookie",
            "http-cookie" to "Cookie"
        )
        singleExtras.forEach { (extraKey, headerName) ->
            val value = runCatching { intent.getStringExtra(extraKey) }.getOrNull()?.trim().orEmpty()
            if (value.isNotEmpty() && result.keys.none { it.equals(headerName, ignoreCase = true) }) {
                result[headerName] = value
            }
        }
        return result
    }

    private fun extractSubtitlesFromIntent(intent: Intent): List<String> {
        val subs = mutableListOf<String>()
        runCatching {
            @Suppress("DEPRECATION")
            val parcelables = intent.getParcelableArrayExtra("subs")
            parcelables?.forEach { p ->
                val uriStr = p?.toString()?.trim().orEmpty()
                if (uriStr.isNotEmpty()) subs.add(uriStr)
            }
        }
        runCatching {
            intent.getStringArrayExtra("subs")?.forEach { s ->
                val clean = s.trim()
                if (clean.isNotEmpty()) subs.add(clean)
            }
        }
        listOf("subtitles_location", "subtitle", "sub_url").forEach { key ->
            val single = runCatching { intent.getStringExtra(key) }.getOrNull()?.trim().orEmpty()
            if (single.isNotEmpty()) subs.add(single)
        }
        return subs.distinct()
    }

    private fun extractPositionMsFromIntent(intent: Intent): Long {
        val longKeys = listOf("position", "start_pos", "resume_position", "extra_position")
        longKeys.forEach { key ->
            val l = runCatching { intent.getLongExtra(key, -1L) }.getOrDefault(-1L)
            if (l > 0L) return l
            val i = runCatching { intent.getIntExtra(key, -1) }.getOrDefault(-1)
            if (i > 0) return i.toLong()
        }
        return 0L
    }

    internal fun inferFormatBadge(url: String, mimeType: String?, isLocal: Boolean): String {
        if (isLocal) return "LOCAL"
        val lower = url.lowercase()
        val mime = mimeType?.lowercase().orEmpty()
        return when {
            lower.contains("youtube.com") || lower.contains("youtu.be") -> "YT"
            lower.contains(".m3u8") || mime.contains("mpegurl") -> "HLS"
            lower.contains(".mpd") || mime.contains("dash") -> "DASH"
            lower.contains(".mp4") || lower.contains(".mkv") || lower.contains(".webm") ||
                lower.contains(".mov") || lower.contains(".flv") || mime.startsWith("video/") -> "VIDEO"
            else -> "WEB"
        }
    }

    fun parseRaw(
        action: String?,
        extraText: String?,
        extraSubject: String?,
        dataUriString: String?,
        mimeType: String?,
        headers: Map<String, String> = emptyMap(),
        subtitleUrls: List<String> = emptyList(),
        startPositionMs: Long = 0L
    ): IncomingMediaIntent? {
        return when (action) {
            Intent.ACTION_SEND -> {
                val rawText = extraText?.trim().orEmpty()
                if (rawText.isEmpty()) return null
                val extractedUrl = extractFirstHttpUrl(rawText)
                    ?: return IncomingMediaIntent(
                        url = "",
                        title = "Shared link",
                        sourceLabel = "Shared to Syncora",
                        errorMessage = "No valid video URL found in the shared text."
                    )
                parseSyncoraDeepLink(extractedUrl)?.let { return it }
                val cleanTitle = cleanSubjectOrTextTitle(extraSubject, rawText, extractedUrl)
                buildFromCandidate(
                    candidateUrl = extractedUrl,
                    preferredTitle = cleanTitle,
                    sourceLabel = "Shared to Syncora",
                    mimeType = mimeType,
                    headers = headers,
                    subtitleUrls = subtitleUrls,
                    startPositionMs = startPositionMs
                )
            }

            Intent.ACTION_VIEW -> {
                val rawUri = dataUriString?.trim().orEmpty()
                if (rawUri.isEmpty()) return null
                parseSyncoraDeepLink(rawUri)?.let { return it }
                if (rawUri.startsWith("content://", ignoreCase = true) ||
                    rawUri.startsWith("file://", ignoreCase = true)
                ) {
                    return IncomingMediaIntent(
                        url = rawUri,
                        title = extraSubject?.trim().ifNullOrBlank("Local video"),
                        sourceLabel = "Opened in Syncora",
                        isLocalContentOnly = true,
                        errorMessage = null,
                        headers = headers,
                        subtitleUrls = subtitleUrls,
                        startPositionMs = startPositionMs,
                        formatBadge = "LOCAL"
                    )
                }
                buildFromCandidate(
                    candidateUrl = rawUri,
                    preferredTitle = extraSubject?.trim().orEmpty(),
                    sourceLabel = if (mimeType?.startsWith("video/", ignoreCase = true) == true) {
                        "External video player"
                    } else {
                        "Opened in Syncora"
                    },
                    mimeType = mimeType,
                    headers = headers,
                    subtitleUrls = subtitleUrls,
                    startPositionMs = startPositionMs
                )
            }

            else -> null
        }
    }

    private fun parseSyncoraDeepLink(rawUrl: String): IncomingMediaIntent? {
        val tvPair = extractQueryParam(rawUrl, "tv_pair")
            ?.uppercase()
            ?.filter { it in 'A'..'Z' || it in '0'..'9' }
            .orEmpty()
        if (pairCodeRegex.matches(tvPair)) {
            return IncomingMediaIntent(
                url = "",
                title = "Pair TV",
                sourceLabel = "QR",
                tvPairCode = tvPair
            )
        }
        if (rawUrl.contains("syncora-studio.github.io/syncora", ignoreCase = true) ||
            rawUrl.contains("?room=", ignoreCase = true) ||
            rawUrl.contains("&room=", ignoreCase = true)
        ) {
            val room = parseRoomInvite(rawUrl)
            if (room.length == 6) {
                return IncomingMediaIntent(
                    url = "",
                    title = room,
                    sourceLabel = "QR",
                    roomCode = room
                )
            }
        }
        return null
    }

    internal fun extractFirstHttpUrl(text: String): String? {
        val match = urlInTextRegex.find(text) ?: return null
        return match.value.trimEnd('.', ',', ';', ')', ']', '}')
    }

    private fun cleanSubjectOrTextTitle(subject: String?, fullText: String, url: String): String {
        val trimmedSubject = subject?.trim().orEmpty()
        if (trimmedSubject.isNotEmpty() && !trimmedSubject.startsWith("http", ignoreCase = true)) {
            return trimmedSubject.take(100)
        }
        val withoutUrl = fullText.replace(url, "").trim().trim('-', '|', ':', '—')
        return withoutUrl.lineSequence().firstOrNull()?.trim().orEmpty().take(100)
    }

    private fun buildFromCandidate(
        candidateUrl: String,
        preferredTitle: String,
        sourceLabel: String,
        mimeType: String? = null,
        headers: Map<String, String> = emptyMap(),
        subtitleUrls: List<String> = emptyList(),
        startPositionMs: Long = 0L
    ): IncomingMediaIntent {
        val parsed = MediaUrlParser.parse(candidateUrl, preferredTitle)
        return parsed.fold(
            onSuccess = { media ->
                val refPage = headers.entries
                    .firstOrNull { it.key.equals("Referer", ignoreCase = true) }
                    ?.value
                    ?.takeIf { it.startsWith("http", ignoreCase = true) }
                    .orEmpty()
                IncomingMediaIntent(
                    url = media.normalizedUrl,
                    title = media.suggestedTitle.ifBlank { "Shared video" },
                    sourceLabel = sourceLabel,
                    headers = headers,
                    subtitleUrls = subtitleUrls,
                    startPositionMs = startPositionMs,
                    sourcePageUrl = refPage,
                    formatBadge = inferFormatBadge(media.normalizedUrl, mimeType, isLocal = false)
                )
            },
            onFailure = { err ->
                IncomingMediaIntent(
                    url = "",
                    title = preferredTitle.ifBlank { "Blocked link" },
                    sourceLabel = sourceLabel,
                    errorMessage = err.message ?: "Unsupported or blocked video link."
                )
            }
        )
    }

    private fun String?.ifNullOrBlank(fallback: String): String =
        if (this.isNullOrBlank()) fallback else this
}
