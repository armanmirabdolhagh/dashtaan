package com.dashtan.nativeapp.notifications

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.BasalBodyTemperatureRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters as Importers
import java.time.LocalDate
import java.time.ZoneId

/**
 * The Health Connect read behind «همگام‌سازی از Health Connect» (src/healthConnect.js syncBbtFromHealthConnect,
 * DataTab.jsx syncHealthConnect). Reads BasalBodyTemperatureRecord ONLY — never BodyTemperatureRecord,
 * a fever/illness reading with the same shape (healthConnect.js's header says why) — and only reads:
 * the manifest asks for READ_BASAL_BODY_TEMPERATURE and nothing else. Health Connect is an on-device
 * store; nothing here touches the network. The mapping (earliest reading of the day wins, 30–45 °C)
 * is the shared, unit-tested `mapHealthConnectRecordsToDays`; this file only talks to the platform.
 */
object NativeHealthConnect {
    /** DataTab.jsx HEALTH_CONNECT_LOOKBACK_DAYS. */
    const val LOOKBACK_DAYS = 60

    val PERMISSIONS: Set<String> = setOf(HealthPermission.getReadPermission(BasalBodyTemperatureRecord::class))

    sealed interface Outcome {
        data class Read(val result: Importers.HealthConnectImportResult) : Outcome
        data class Failed(val messageKey: String) : Outcome
    }

    /** DataTab.jsx HEALTH_CONNECT_FAILURE_MESSAGE_KEYS for the SDK status: null when Health Connect can be used. */
    fun unavailableKey(context: Context): String? = when (HealthConnectClient.getSdkStatus(context)) {
        HealthConnectClient.SDK_AVAILABLE -> null
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "dataTab.healthConnect.error.notInstalled"
        else -> "dataTab.healthConnect.error.notSupported"
    }

    suspend fun hasPermission(context: Context): Boolean =
        HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions().containsAll(PERMISSIONS)

    /** Every basal reading in [range] (ISO local days, both ends included), all pages, mapped onto `days[iso].bbt`. */
    suspend fun read(context: Context, range: ClosedRange<String>): Outcome {
        unavailableKey(context)?.let { return Outcome.Failed(it) }
        if (!hasPermission(context)) return Outcome.Failed("dataTab.healthConnect.error.permissionDenied")
        val zone = ZoneId.systemDefault()
        val filter = TimeRangeFilter.between(
            LocalDate.parse(range.start).atStartOfDay(zone).toInstant(),
            LocalDate.parse(range.endInclusive).plusDays(1).atStartOfDay(zone).toInstant(),
        )
        val client = HealthConnectClient.getOrCreate(context)
        val records = mutableListOf<Importers.HealthConnectBbtRecord>()
        return try {
            var pageToken: String? = null
            do {
                val page = client.readRecords(ReadRecordsRequest(BasalBodyTemperatureRecord::class, filter, pageToken = pageToken))
                page.records.mapTo(records) { r ->
                    Importers.HealthConnectBbtRecord(
                        isoDate = r.time.atZone(r.zoneOffset ?: zone).toLocalDate().toString(),
                        timeIso = r.time.toString(),
                        celsius = r.temperature.inCelsius,
                        dataOrigin = r.metadata.dataOrigin.packageName,
                    )
                }
                pageToken = page.pageToken
            } while (pageToken != null)
            Outcome.Read(Importers.mapHealthConnectRecordsToDays(records))
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: SecurityException) {
            Outcome.Failed("dataTab.healthConnect.error.permissionDenied")
        } catch (e: Exception) {
            Outcome.Failed("dataTab.healthConnect.error.readError")
        }
    }
}
