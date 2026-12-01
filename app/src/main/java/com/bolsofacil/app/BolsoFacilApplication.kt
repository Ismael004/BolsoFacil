package com.bolsofacil.app

import android.app.Application
import android.content.Context
import com.bolsofacil.app.data.local.BolsoFacilDatabase
import com.bolsofacil.app.data.local.PreferencesManager
import com.bolsofacil.app.data.remote.BolsoFacilApiClient
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.data.storage.ReceiptStorageManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class AppContainer(context: Context) {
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

    val repository: ExpenseRepository by lazy {
        ExpenseRepository(
            transactionDao = database.transactionDao(),
            categoryDao = database.categoryDao(),
            receiptStorageManager = receiptStorageManager,
            preferencesManager = preferencesManager,
        )
    }
}

class BolsoFacilApplication : Application() {
    lateinit var container: AppContainer
        private set

    private val applicationScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        applicationScope.launch {
            container.repository.ensureDefaultCategories()
        }
    }
}
