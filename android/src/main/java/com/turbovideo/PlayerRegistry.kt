package com.turbovideo

import android.view.View
import java.lang.ref.WeakReference

object PlayerRegistry {
    private val views = mutableMapOf<Int, WeakReference<TurboVideoView>>()
    var active: TurboVideoView? = null
        private set

    fun register(view: TurboVideoView) {
        if (view.id == View.NO_ID) {
            return
        }
        views[view.id] = WeakReference(view)
    }

    fun unregister(view: TurboVideoView) {
        val id = view.id
        if (views[id]?.get() === view) {
            views.remove(id)
        }
        if (active === view) {
            active = null
        }
    }

    fun get(id: Int): TurboVideoView? = views[id]?.get()

    fun setActive(view: TurboVideoView) {
        active = view
    }

    fun pauseAll() {
        views.values.mapNotNull { it.get() }.forEach { it.setPaused(true) }
    }
}
