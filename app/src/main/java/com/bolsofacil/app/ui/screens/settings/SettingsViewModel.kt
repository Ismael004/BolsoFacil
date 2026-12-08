package com.bolsofacil.app.ui.screens.settings

import android.content.Context
import android.net.Uri
import androidx.core.content.FileProvider
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.local.PreferencesManager
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.data.storage.CsvExporter
import com.bolsofacil.app.domain.model.AppThemeMode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class SettingsUiState(
    val monthlyBudgetCents: Long = 0L,
    val themeMode: AppThemeMode = AppThemeMode.SYSTEM,
    val receiptsCount: Int = 0,
    val totalTransactionsCount: Int = 0,
    val allTransactions: List<TransactionWithCategory> = emptyList(),
)

class SettingsViewModel(
    private val repository: ExpenseRepository,
    private val preferencesManager: PreferencesManager,
    private val onBudgetChangedSync: () -> Unit = {},
) : ViewModel() {

    val uiState: StateFlow<SettingsUiState> = combine(
        preferencesManager.monthlyBudgetCents,
        preferencesManager.themeMode,
        repository.observeTransactionsWithReceipts(),
        repository.observeAllTransactions(),
    ) { budgetCents, themeMode, receiptItems, allItems ->
        SettingsUiState(
            monthlyBudgetCents = budgetCents,
            themeMode = themeMode,
            receiptsCount = receiptItems.size,
            totalTransactionsCount = allItems.size,
            allTransactions = allItems,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = SettingsUiState(),
    )

    fun updateMonthlyBudget(cents: Long) {
        viewModelScope.launch {
            preferencesManager.setMonthlyBudgetCents(cents)
            onBudgetChangedSync()
        }
    }

    fun updateThemeMode(mode: AppThemeMode) {
        viewModelScope.launch {
            preferencesManager.setThemeMode(mode)
        }
    }

    suspend fun exportAllTransactionsCsv(context: Context): Uri = withContext(Dispatchers.IO) {
        val items = uiState.value.allTransactions
        CsvExporter.exportToFile(context, "BolsoFacil_Extrato_Completo", items)
    }

    suspend fun exportBackupVaultJson(context: Context): Uri = withContext(Dispatchers.IO) {
        val jsonText = repository.exportLocalBackupVaultJson()
        val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val stamp = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val outFile = File(exportDir, "bolsofacil-backup-$stamp.json")
        outFile.writeText(jsonText, Charsets.UTF_8)
        FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            outFile,
        )
    }

    suspend fun importBackupVaultJson(context: Context, uri: Uri): Int = withContext(Dispatchers.IO) {
        val rawText = context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use {
            it.readText()
        } ?: error("Não foi possível ler o arquivo selecionado.")
        repository.importLocalBackupVaultJson(rawText)
    }

    class Factory(
        private val repository: ExpenseRepository,
        private val preferencesManager: PreferencesManager,
        private val onBudgetChangedSync: () -> Unit = {},
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            SettingsViewModel(repository, preferencesManager, onBudgetChangedSync) as T
    }
}
