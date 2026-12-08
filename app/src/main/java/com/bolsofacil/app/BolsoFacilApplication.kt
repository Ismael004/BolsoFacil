package com.bolsofacil.app

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import com.bolsofacil.app.data.local.BolsoFacilDatabase
import com.bolsofacil.app.data.local.PreferencesManager
import com.bolsofacil.app.data.remote.BolsoFacilApiClient
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.data.storage.ReceiptStorageManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class AppContainer(
    context: Context,
    private val appScope: CoroutineScope,
) {
    private val appContext = context.applicationContext

    val database: BolsoFacilDatabase by lazy {
        BolsoFacilDatabase.getInstance(appContext)
    }

    val receiptStorageManager: ReceiptStorageManager by lazy {
        ReceiptStorageManager(appContext)
    }

    val preferencesManager: PreferencesManager by lazy {
        PreferencesManager(appContext)
    }

    val apiClient: BolsoFacilApiClient by lazy {
        BolsoFacilApiClient()
    }

    private val _isAutoSyncing = MutableStateFlow(false)
    val isAutoSyncing: StateFlow<Boolean> = _isAutoSyncing.asStateFlow()

    private var debounceSyncJob: Job? = null
    @Volatile
    private var pendingOfflineMutation: Boolean = false

    val repository: ExpenseRepository by lazy {
        ExpenseRepository(
            transactionDao = database.transactionDao(),
            categoryDao = database.categoryDao(),
            receiptStorageManager = receiptStorageManager,
            preferencesManager = preferencesManager,
        ).also { repo ->
            repo.onLocalMutationListener = {
                pendingOfflineMutation = true
                requestAutoSync(debounceMs = 1_200L, force = true)
            }
        }
    }

    fun requestAutoSync(debounceMs: Long = 0L, force: Boolean = false) {
        debounceSyncJob?.cancel()
        debounceSyncJob = appScope.launch {
            if (debounceMs > 0L) {
                delay(debounceMs)
            }
            val session = preferencesManager.cloudSession.first()
            if (!session.isLoggedIn || !session.autoSyncEnabled) return@launch

            val elapsedSinceLast = System.currentTimeMillis() - session.lastSyncMillis
            if (!force && !pendingOfflineMutation && elapsedSinceLast in 0L..12_000L) {
                return@launch
            }

            _isAutoSyncing.value = true
            repository.syncBidirectional(apiClient)
                .onSuccess {
                    pendingOfflineMutation = false
                }
            _isAutoSyncing.value = false
        }
    }
}

class BolsoFacilApplication : Application() {
    lateinit var container: AppContainer
        private set

    private val applicationScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this, applicationScope)

        applicationScope.launch {
            container.repository.ensureDefaultCategories()
            container.requestAutoSync(debounceMs = 800L, force = false)
        }

        // Sincroniza automaticamente assim que o Wi-Fi ou 4G/5G reconectar
        runCatching {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            cm?.registerDefaultNetworkCallback(
                object : ConnectivityManager.NetworkCallback() {
                    override fun onAvailable(network: Network) {
                        container.requestAutoSync(debounceMs = 1_500L, force = false)
                    }
                }
            )
        }
    }
}
