package com.syncora.app.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * Smart cover (poster) resolver shared by the Android app.
 *  - Finds an anime cover by the video title (AniList GraphQL, no key).
 *  - Falls back to a frame captured from the video (when the caller provides one).
 *  - Compresses the image to a small JPEG data URL so it fits inside Firestore.
 */
object SmartPoster {
    private const val COVER_DATA_URL_MAX = 45_000
    private const val POSTER_DATA_URL_MAX = 140_000
    private const val ANILIST_URL = "https://graphql.anilist.co"
    private const val ANILIST_QUERY =
        "query (\$search: String) { Page(perPage: 6) { media(search: \$search, type: ANIME) { id title { romaji english } synonyms coverImage { extraLarge large medium } } } }"
    private const val MIN_MATCH_SCORE = 0.66
    private const val MAX_IMAGE_BYTES = 6 * 1024 * 1024

    private val dataUrlRegex = Regex("^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$")
    private val cache = ConcurrentHashMap<String, String>()
    private val client: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(5, TimeUnit.SECONDS)
            .writeTimeout(5, TimeUnit.SECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .build()
    }

    fun isDataImageUrl(raw: String): Boolean {
        val s = raw.trim()
        return s.length in 20..POSTER_DATA_URL_MAX && dataUrlRegex.matches(s)
    }

    /** Returns a Firestore-safe poster value: http(s) URL (<=1000), compressed data URL, or "". */
    fun sanitize(rawPoster: String, parsed: ParsedMedia? = null): String {
        val trimmed = rawPoster.trim()
        if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) return trimmed.take(1000)
        if (isDataImageUrl(trimmed)) return trimmed
        val youtubeId = parsed?.youtubeId.orEmpty()
        return if (parsed?.type == MediaSourceType.YOUTUBE && youtubeId.isNotBlank()) {
            MediaUrlParser.youtubeThumbnailUrl(youtubeId).orEmpty().take(1000)
        } else {
            ""
        }
    }

    fun clearCache() = cache.clear()

    private val ordinalWords = mapOf(
        "first" to "1", "second" to "2", "third" to "3", "fourth" to "4", "fifth" to "5",
        "sixth" to "6", "seventh" to "7", "eighth" to "8", "ninth" to "9", "tenth" to "10"
    )

    private val ordinalRegex = Regex("\\b(\\d+)(?:st|nd|rd|th)\\b")
    private val seasonShortRegex = Regex("\\bs(\\d{1,2})\\b")
    private val suffixRegex = Regex("\\s+[-–—]\\s+(?:watch|stream|online|free|full|episode|series)\\b.*$")
    private val bracketsRegex = Regex("\\[[^\\]]*\\]|\\([^)]*\\)")
    private val extensionRegex = Regex("\\.(?:mp4|mkv|webm|m3u8|mpd|mov|avi)\\b")
    private val noiseRegex = Regex(
        "\\b(?:watch|stream|streaming|online|free|full|episodes?|ep|subbed|dubbed|subs?|dubs?|eng|english|arabic|hindi|1080p|720p|480p|360p|hd|fhd|4k|series|anime|movie)\\b"
    )

    fun normalizeTitleTokens(raw: String): List<String> {
        var s = raw.lowercase(Locale.ROOT)
        s = s.substringBefore("|")
        s = suffixRegex.replace(s, " ")
        s = bracketsRegex.replace(s, " ")
        s = extensionRegex.replace(s, " ")
        s = ordinalRegex.replace(s) { it.groupValues[1] }
        for ((word, digit) in ordinalWords) {
            s = s.replace(Regex("\\b$word\\b"), digit)
        }
        s = seasonShortRegex.replace(s, "season $1")
        s = noiseRegex.replace(s, " ")
        val tokens = s.lowercase(Locale.ROOT).split(Regex("[^a-z0-9]+")).filter { it.isNotEmpty() }.toMutableList()
        var i = 0
        while (i < tokens.size - 1) {
            if (tokens[i] == "season" && tokens[i + 1].matches(Regex("\\d{1,2}"))) {
                val n = tokens[i + 1]
                tokens[i] = n
                tokens[i + 1] = "season"
                i++
            }
            i++
        }
        return tokens
    }

    private fun seasonOf(tokens: List<String>): Int {
        val idx = tokens.indexOf("season")
        if (idx < 0) return 0
        tokens.getOrNull(idx + 1)?.toIntOrNull()?.let { if (it in 1..99) return it }
        tokens.getOrNull(idx - 1)?.toIntOrNull()?.let { if (it in 1..99) return it }
        return 0
    }

    fun titleSimilarity(query: String, candidate: String): Double {
        val a = normalizeTitleTokens(query)
        val b = normalizeTitleTokens(candidate)
        if (a.isEmpty() || b.isEmpty()) return 0.0
        if (a.joinToString(" ") == b.joinToString(" ")) return 1.0
        val counts = HashMap<String, Int>()
        for (t in a) counts[t] = (counts[t] ?: 0) + 1
        var common = 0
        for (t in b) {
            val n = counts[t] ?: 0
            if (n > 0) {
                common++
                counts[t] = n - 1
            }
        }
        var dice = (2.0 * common) / (a.size + b.size)
        val sa = seasonOf(a)
        val sb = seasonOf(b)
        if (sa > 0 && sb > 0 && sa != sb) return 0.0
        if ((sa > 0) != (sb > 0)) dice *= 0.72
        return dice
    }

    /** Finds the best matching anime cover URL for a title. Returns "" when unsure. */
    suspend fun findAnimeCover(title: String): String = withContext(Dispatchers.IO) {
        val clean = title.trim()
        if (clean.length < 2) return@withContext ""
        val key = "anime:" + normalizeTitleTokens(clean).joinToString(" ")
        if (key == "anime:") return@withContext ""
        cache[key]?.let { return@withContext it }
        var result = ""
        runCatching {
            val payload = JSONObject()
                .put("query", ANILIST_QUERY)
                .put("variables", JSONObject().put("search", clean))
                .toString()
            val request = Request.Builder()
                .url(ANILIST_URL)
                .post(payload.toRequestBody("application/json".toMediaType()))
                .header("Accept", "application/json")
                .build()
            client.newCall(request).execute().use { resp ->
                if (!resp.isSuccessful) return@use
                val body = resp.body?.string().orEmpty()
                if (body.isBlank()) return@use
                val media = JSONObject(body)
                    .optJSONObject("data")?.optJSONObject("Page")?.optJSONArray("media")
                var bestCover = ""
                var bestScore = 0.0
                if (media != null) {
                    for (i in 0 until media.length()) {
                        val item = media.optJSONObject(i) ?: continue
                        val itemTitle = item.optJSONObject("title")
                        val names = mutableListOf<String>()
                        itemTitle?.optString("romaji").orEmpty().takeIf { it.isNotBlank() }?.let { names.add(it) }
                        itemTitle?.optString("english").orEmpty().takeIf { it.isNotBlank() }?.let { names.add(it) }
                        val synonyms = item.optJSONArray("synonyms")
                        if (synonyms != null) {
                            for (j in 0 until synonyms.length()) {
                                synonyms.optString(j).takeIf { it.isNotBlank() }?.let { names.add(it) }
                            }
                        }
                        for (name in names) {
                            val score = titleSimilarity(clean, name)
                            if (score > bestScore) {
                                bestScore = score
                                val cover = item.optJSONObject("coverImage")
                                bestCover = cover?.optString("extraLarge").orEmpty()
                                    .ifBlank { cover?.optString("large").orEmpty() }
                                    .ifBlank { cover?.optString("medium").orEmpty() }
                            }
                        }
                    }
                }
                if (bestScore >= MIN_MATCH_SCORE && bestCover.startsWith("http", ignoreCase = true)) {
                    result = bestCover.take(1000)
                }
            }
        }.onFailure { result = "" }
        cache[key] = result
        result
    }

    /** Downloads an image and compresses it into a small JPEG data URL. Returns "" on failure. */
    suspend fun compressImageToDataUrl(imageUrl: String): String = withContext(Dispatchers.IO) {
        val clean = imageUrl.trim()
        if (!clean.startsWith("http://", ignoreCase = true) && !clean.startsWith("https://", ignoreCase = true)) {
            return@withContext ""
        }
        val cacheKey = "img:" + clean
        cache[cacheKey]?.let { return@withContext it }
        val bytes = runCatching {
            val request = Request.Builder().url(clean).header("Accept", "image/*").build()
            client.newCall(request).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val stream = resp.body?.byteStream() ?: return@runCatching null
                val out = ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                while (out.size() < MAX_IMAGE_BYTES) {
                    val read = stream.read(buf)
                    if (read <= 0) break
                    out.write(buf, 0, read)
                }
                out.toByteArray()
            }
        }.getOrNull() ?: return@withContext ""
        val dataUrl = if (bytes.isNotEmpty()) compressBytesToDataUrl(bytes) else ""
        cache[cacheKey] = dataUrl
        dataUrl
    }

    private suspend fun compressBytesToDataUrl(bytes: ByteArray): String = withContext(Dispatchers.Default) {
        runCatching {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            val srcW = bounds.outWidth
            val srcH = bounds.outHeight
            if (srcW <= 0 || srcH <= 0) return@runCatching ""
            val maxWidth = 400
            val sample = generateSequence(1) { it * 2 }
                .takeWhile { srcW / (it * 2) >= maxWidth }
                .lastOrNull() ?: 1
            val decoded = BitmapFactory.decodeByteArray(
                bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample }
            ) ?: return@runCatching ""
            try {
                val scales = listOf(1.0, 0.8, 0.62, 0.48)
                val qualities = listOf(70, 60, 50, 42)
                for (scale in scales) {
                    val w = maxOf(2, minOf(maxWidth, (decoded.width * scale).toInt()).coerceAtLeast(2))
                    val h = maxOf(2, (w.toDouble() * decoded.height / decoded.width).toInt())
                    val scaled = Bitmap.createScaledBitmap(decoded, w, h, true)
                    try {
                        for (q in qualities) {
                            val out = ByteArrayOutputStream()
                            scaled.compress(Bitmap.CompressFormat.JPEG, q, out)
                            val encoded = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                            val dataUrl = "data:image/jpeg;base64,$encoded"
                            if (dataUrl.length <= COVER_DATA_URL_MAX) return@runCatching dataUrl
                        }
                    } finally {
                        if (scaled !== decoded) scaled.recycle()
                    }
                }
                ""
            } finally {
                decoded.recycle()
            }
        }.getOrDefault("")
    }

    /**
     * Resolves the best cover for a media link:
     * existing poster -> YouTube thumbnail -> anime cover by title -> captured frame.
     */
    suspend fun resolve(
        title: String,
        mediaUrl: String,
        posterUrl: String = "",
        frameProvider: (suspend () -> String?)? = null
    ): String {
        val parsed = MediaUrlParser.parse(mediaUrl, title).getOrNull()
        sanitize(posterUrl, parsed).takeIf { it.isNotBlank() }?.let { return it }
        val youtubeId = parsed?.youtubeId.orEmpty().ifBlank { MediaUrlParser.extractYoutubeId(mediaUrl).orEmpty() }
        if (youtubeId.isNotBlank()) return MediaUrlParser.youtubeThumbnailUrl(youtubeId).orEmpty()

        val cleanTitle = title.trim()
        val cacheKey = "poster:" + normalizeTitleTokens(cleanTitle).joinToString(" ") + "|" + mediaUrl.trim().hashCode()
        cache[cacheKey]?.let { return it }

        var result = ""
        val coverUrl = findAnimeCover(cleanTitle)
        if (coverUrl.isNotBlank()) {
            result = compressImageToDataUrl(coverUrl).ifBlank { coverUrl }
        }
        if (result.isBlank() && frameProvider != null) {
            val frame = runCatching { frameProvider() }.getOrNull().orEmpty().trim()
            if (frame.length in 20..COVER_DATA_URL_MAX && isDataImageUrl(frame)) result = frame
        }
        val clean = sanitize(result, parsed)
        cache[cacheKey] = clean
        return clean
    }
}
