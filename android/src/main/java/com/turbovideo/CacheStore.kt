package com.turbovideo

import android.content.Context
import android.net.Uri
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import org.json.JSONObject
import java.io.File

@UnstableApi
object CacheStore {
    private const val DIR = "turbo-video"
    private var cache: SimpleCache? = null
    private var database: StandaloneDatabaseProvider? = null
    @Volatile var maxBytes: Long = 512L * 1024L * 1024L

    @Synchronized
    fun get(context: Context): SimpleCache {
        cache?.let { return it }
        val folder = File(context.applicationContext.cacheDir, DIR)
        if (!folder.exists()) {
            folder.mkdirs()
        }
        val db = database ?: StandaloneDatabaseProvider(context.applicationContext).also {
            database = it
        }
        val created = SimpleCache(folder, LeastRecentlyUsedCacheEvictor(maxBytes), db)
        cache = created
        return created
    }

    fun setLimitMb(limitMb: Double) {
        if (limitMb <= 0) {
            return
        }
        maxBytes = (limitMb * 1024.0 * 1024.0).toLong().coerceAtLeast(32L * 1024L * 1024L)
    }

    @Synchronized
    fun clear(context: Context) {
        val folder = File(context.applicationContext.cacheDir, DIR)
        try {
            cache?.release()
        } catch (_: Exception) {
        }
        cache = null
        val db = database ?: StandaloneDatabaseProvider(context.applicationContext).also {
            database = it
        }
        try {
            SimpleCache.delete(folder, db)
        } catch (_: Exception) {
            folder.deleteRecursively()
        }
    }

    @Synchronized
    fun stats(context: Context): Triple<Long, Long, Int> {
        val active = cache
        if (active != null) {
            return try {
                Triple(active.cacheSpace, maxBytes, active.keys.size)
            } catch (_: Exception) {
                Triple(0L, maxBytes, 0)
            }
        }
        val folder = File(context.applicationContext.cacheDir, DIR)
        val files = folder.walkTopDown().filter { it.isFile }.toList()
        val used = files.sumOf { it.length() }
        return Triple(used, maxBytes, files.size)
    }

    fun sourceFactory(
        context: Context,
        headers: Map<String, String>,
        useCache: Boolean,
    ): DataSource.Factory {
        val http = DefaultHttpDataSource.Factory()
            .setUserAgent("TurboVideo/1.0")
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15_000)
            .setReadTimeoutMs(20_000)
            .setDefaultRequestProperties(headers)
        val upstream = DefaultDataSource.Factory(context.applicationContext, http)
        if (!useCache) {
            return upstream
        }
        return CacheDataSource.Factory()
            .setCache(get(context))
            .setUpstreamDataSourceFactory(upstream)
            .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)
    }

    fun mimeFor(uri: String, type: String): String? {
        return when (type.lowercase()) {
            "hls" -> MimeTypes.APPLICATION_M3U8
            "dash" -> MimeTypes.APPLICATION_MPD
            "mp4" -> MimeTypes.VIDEO_MP4
            else -> {
                val path = Uri.parse(uri).path?.lowercase() ?: uri.lowercase()
                when {
                    path.contains(".m3u8") -> MimeTypes.APPLICATION_M3U8
                    path.contains(".mpd") -> MimeTypes.APPLICATION_MPD
                    else -> null
                }
            }
        }
    }

    fun parseHeaders(json: String?): Map<String, String> {
        if (json.isNullOrBlank()) {
            return emptyMap()
        }
        return try {
            val obj = JSONObject(json)
            val map = linkedMapOf<String, String>()
            val keys = obj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                map[key] = obj.optString(key)
            }
            map
        } catch (_: Exception) {
            emptyMap()
        }
    }
}
