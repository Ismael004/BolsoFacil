package com.bolsofacil.app.ui.screens.receipts

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.data.storage.ReceiptStorageManager
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import java.io.File

class ReceiptGalleryViewModel(
    repository: ExpenseRepository,
    private val receiptStorageManager: ReceiptStorageManager,
) : ViewModel() {

    val items: StateFlow<List<TransactionWithCategory>> = repository.observeTransactionsWithReceipts()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = emptyList(),
        )

    fun getReceiptFile(fileName: String): File =
        receiptStorageManager.getReceiptFile(fileName)

    class Factory(
        private val repository: ExpenseRepository,
        private val receiptStorageManager: ReceiptStorageManager,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            ReceiptGalleryViewModel(repository, receiptStorageManager) as T
    }
}
