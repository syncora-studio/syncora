package com.syncora.app.ui.components

import android.graphics.BitmapFactory
import android.util.Base64
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import coil.compose.AsyncImage
import com.syncora.app.data.SmartPoster

private object PosterBitmapCache {
    private val cache = object : LruCache<String, ImageBitmap>(32) {}

    fun getOrDecode(dataUrl: String): ImageBitmap? {
        val key = dataUrl.hashCode().toString() + ":" + dataUrl.length
        cache.get(key)?.let { return it }
        return runCatching {
            val b64 = dataUrl.substringAfter("base64,", "")
            if (b64.isEmpty()) return null
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        }.getOrNull()?.also { cache.put(key, it) }
    }
}

/**
 * Shows a poster/cover from either an http(s) URL or a compressed data URL.
 * Data URLs are decoded once and cached in memory.
 */
@Composable
fun PosterImage(
    model: String,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Crop
) {
    if (SmartPoster.isDataImageUrl(model)) {
        val bitmap = remember(model) { PosterBitmapCache.getOrDecode(model) }
        if (bitmap != null) {
            Image(
                bitmap = bitmap,
                contentDescription = contentDescription,
                contentScale = contentScale,
                modifier = modifier
            )
            return
        }
    }
    AsyncImage(
        model = model,
        contentDescription = contentDescription,
        contentScale = contentScale,
        modifier = modifier
    )
}
