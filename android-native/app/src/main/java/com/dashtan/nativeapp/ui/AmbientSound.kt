package com.dashtan.nativeapp.ui

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaPlayer
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.dashtan.nativeapp.R
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * The Listen page's engine (src/games/AmbientPlayer.jsx useAmbientSound). Owned by the Rest screen, not
 * the Listen page, so sound keeps playing while she opens another activity and stops when she leaves
 * the tab. Rain, waves and piano are the PWA's public-domain recordings (res/raw, copied by
 * scripts/native-games.mjs); noise is synthesized from the ported softNoise generator, as in the PWA.
 * One track at a time.
 */
class AmbientSound(private val context: Context) {
    var playing by mutableStateOf(false)
        private set
    private var player: MediaPlayer? = null
    private var noise: AudioTrack? = null
    private var volume = 0.6f

    fun play(id: String) {
        stop()
        if (id == "noise") playNoise() else playRecording(id)
        playing = true
    }

    private fun playRecording(id: String) {
        val res = when (id) { "rain" -> R.raw.ambient_rain; "waves" -> R.raw.ambient_waves; else -> R.raw.ambient_piano }
        player = MediaPlayer.create(context, res)?.apply { isLooping = true; setVolume(volume, volume); start() }
    }

    private fun playNoise() {
        val loop = BreastCheckTwinAndImporters.generateSoftNoiseChannel(NOISE_RATE * NOISE_SECONDS, NOISE_RATE / 2)
        noise = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_FLOAT).setSampleRate(NOISE_RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(loop.size * 4).build()
            .apply {
                write(loop, 0, loop.size, AudioTrack.WRITE_BLOCKING)
                setLoopPoints(0, loop.size, -1)
                setVolume(volume)
                play()
            }
    }

    fun setVolume(v: Double) {
        volume = v.toFloat()
        player?.setVolume(volume, volume)
        noise?.setVolume(volume)
    }

    fun stop() {
        player?.run { runCatching { stop() }; release() }
        player = null
        noise?.run { runCatching { stop() }; release() }
        noise = null
        playing = false
    }

    private companion object {
        const val NOISE_RATE = 22_050
        const val NOISE_SECONDS = 12
    }
}

/** Simon's pad tones (SimonGame.jsx PAD_FREQS): a 0.35 s sine with a fast attack and an exponential fade. */
object PadTone {
    private val FREQS = doubleArrayOf(261.63, 329.63, 392.0, 523.25)
    private const val RATE = 22_050
    private const val SECONDS = 0.35

    fun play(pad: Int) {
        runCatching {
            val n = (RATE * SECONDS).toInt()
            val samples = FloatArray(n) { i ->
                val t = i.toDouble() / RATE
                val env = if (t < 0.02) t / 0.02 else exp(-(t - 0.02) * 12)
                (0.25 * env * sin(2 * PI * FREQS[pad] * t)).toFloat()
            }
            val track = AudioTrack.Builder()
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_FLOAT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(n * 4).build()
            track.write(samples, 0, n, AudioTrack.WRITE_BLOCKING)
            track.setNotificationMarkerPosition(n - 1)
            track.setPlaybackPositionUpdateListener(object : AudioTrack.OnPlaybackPositionUpdateListener {
                override fun onMarkerReached(t: AudioTrack) { t.release() }
                override fun onPeriodicNotification(t: AudioTrack) {}
            })
            track.play()
        } // audio unavailable — the pads still light, as in the PWA
    }
}
