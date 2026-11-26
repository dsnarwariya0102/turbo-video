package com.turbovideo

import android.content.Context
import android.net.Uri
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

object OfflineStore {
    private val executor = Executors.newFixedThreadPool(2)
    private val downloads = ConcurrentHashMap<String, JSONObject>()

    private fun dir(context: Context): File {
        val folder = File(context.applicationContext.filesDir, "turbo-video-offline")
        if (!folder.exists()) folder.mkdirs()
        return folder
    }

    private fun indexFile(context: Context) = File(dir(context), "index.json")

    @Synchronized
    private fun load(context: Context) {
        if (downloads.isNotEmpty()) return
        val file = indexFile(context)
        if (!file.exists()) return
        try {
            val array = JSONArray(file.readText())
            for (i in 0 until array.length()) {
                val item = array.getJSONObject(i)
                downloads[item.getString("id")] = item
            }
        } catch (_: Exception) {
        }
    }

    @Synchronized
    private fun persist(context: Context) {
        val array = JSONArray()
        downloads.values.forEach { array.put(it) }
        indexFile(context).writeText(array.toString())
    }

    fun list(context: Context): JSONArray {
        load(context)
        val array = JSONArray()
        downloads.values.sortedBy { it.optString("title") }.forEach { array.put(it) }
        return array
    }

    fun get(context: Context, id: String): JSONObject? {
        load(context)
        return downloads[id]
    }

    fun remove(context: Context, id: String): Boolean {
        load(context)
        val item = downloads.remove(id) ?: return false
        val local = item.optString("localUri")
        if (local.isNotBlank()) {
            try {
                File(Uri.parse(local).path ?: local).delete()
            } catch (_: Exception) {
            }
        }
        persist(context)
        return true
    }

    fun localUri(context: Context, id: String): String {
        return get(context, id)?.optString("localUri").orEmpty()
    }

    fun enqueue(
        context: Context,
        uri: String,
        headers: Map<String, String>,
        title: String,
        onUpdate: (JSONObject) -> Unit,
    ): JSONObject {
        load(context)
        val existing = downloads.values.firstOrNull { it.optString("uri") == uri && it.optString("state") == "completed" }
        if (existing != null) {
            onUpdate(existing)
            return existing
        }
        val id = UUID.nameUUIDFromBytes(uri.toByteArray()).toString()
        val item = JSONObject()
            .put("id", id)
            .put("uri", uri)
            .put("title", title.ifBlank { "Offline video" })
            .put("state", "queued")
            .put("bytesDownloaded", 0)
            .put("bytesTotal", 0)
            .put("localUri", "")
            .put("progress", 0.0)
        downloads[id] = item
        persist(context)
        onUpdate(item)
        executor.execute {
            download(context, id, uri, headers, onUpdate)
        }
        return item
    }

    private fun download(
        context: Context,
        id: String,
        uri: String,
        headers: Map<String, String>,
        onUpdate: (JSONObject) -> Unit,
    ) {
        val item = downloads[id] ?: return
        item.put("state", "downloading")
        persist(context)
        onUpdate(item)
        try {
            val connection = (URL(uri).openConnection() as HttpURLConnection).apply {
                connectTimeout = 20_000
                readTimeout = 30_000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "TurboVideo/2.0")
                headers.forEach { (key, value) -> setRequestProperty(key, value) }
            }
            connection.connect()
            val total = connection.contentLengthLong.coerceAtLeast(0L)
            val ext = when {
                uri.contains(".m3u8", true) -> "m3u8"
                uri.contains(".mpd", true) -> "mpd"
                else -> uri.substringAfterLast('.', "mp4").substringBefore('?')
            }
            val outFile = File(dir(context), "$id.$ext")
            connection.inputStream.use { input ->
                FileOutputStream(outFile).use { output ->
                    val buffer = ByteArray(64 * 1024)
                    var downloaded = 0L
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        downloaded += read
                        item.put("bytesDownloaded", downloaded)
                        item.put("bytesTotal", if (total > 0) total else downloaded)
                        item.put(
                            "progress",
                            if (total > 0) downloaded.toDouble() / total.toDouble() else 0.0,
                        )
                        if (downloaded % (512 * 1024) < buffer.size) {
                            persist(context)
                            onUpdate(item)
                        }
                    }
                }
            }
            item.put("state", "completed")
            item.put("localUri", Uri.fromFile(outFile).toString())
            item.put("progress", 1.0)
            item.put("bytesTotal", item.optLong("bytesDownloaded"))
            persist(context)
            onUpdate(item)
        } catch (error: Exception) {
            item.put("state", "failed")
            item.put("error", error.message ?: "Download failed")
            persist(context)
            onUpdate(item)
        }
    }

    fun hash(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun saveBitmapBase64(bytes: ByteArray): String {
        return "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
    }
}
