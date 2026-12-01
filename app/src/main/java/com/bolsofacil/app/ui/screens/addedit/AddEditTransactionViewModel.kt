package com.bolsofacil.app.ui.screens.addedit

import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.data.storage.ReceiptStorageManager
import com.bolsofacil.app.domain.model.PaymentMethod
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.util.CurrencyFormatter
import com.bolsofacil.app.util.DateUtils
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File

data class AddEditFormState(
    val transactionId: Long? = null,
    val clientUid: String = java.util.UUID.randomUUID().toString(),
    val isLoaded: Boolean = false,
    val type: TransactionType = TransactionType.EXPENSE,
    val amountText: String = "",
    val title: String = "",
    val selectedCategoryId: Long? = null,
    val dateEpochDay: Long = DateUtils.todayEpochDay(),
    val paymentMethod: PaymentMethod = PaymentMethod.PIX,
    val notes: String = "",
    val receiptFileName: String? = null,
    val originalReceiptFileName: String? = null,
    val pendingNewReceiptFileName: String? = null,
    val amountError: String? = null,
    val titleError: String? = null,
    val categoryError: String? = null,
    val imageError: String? = null,
    val isProcessingImage: Boolean = false,
    val isSaving: Boolean = false,
    val createdAtMillis: Long = System.currentTimeMillis(),
)

data class AddEditUiState(
    val form: AddEditFormState = AddEditFormState(),
    val availableCategories: List<CategoryEntity> = emptyList(),
)

class AddEditTransactionViewModel(
    private val transactionId: Long?,
    private val repository: ExpenseRepository,
    private val receiptStorageManager: ReceiptStorageManager,
) : ViewModel() {

    private val formState = MutableStateFlow(AddEditFormState(transactionId = transactionId))
    private var savedSuccessfully = false

    val uiState: StateFlow<AddEditUiState> = combine(
        formState,
        repository.observeAllCategories(),
    ) { form, allCategories ->
        val filteredCategories = allCategories.filter { it.type == form.type }
        val resolvedSelectedId = if (filteredCategories.any { it.id == form.selectedCategoryId }) {
            form.selectedCategoryId
        } else {
            filteredCategories.firstOrNull()?.id
        }
        AddEditUiState(
            form = form.copy(selectedCategoryId = resolvedSelectedId),
            availableCategories = filteredCategories,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = AddEditUiState(),
    )

    init {
        if (transactionId != null) {
            loadExistingTransaction(transactionId)
        } else {
            formState.update { it.copy(isLoaded = true) }
        }
    }

    private fun loadExistingTransaction(id: Long) {
        viewModelScope.launch {
            val existing = repository.getTransactionById(id)
            if (existing != null) {
                val tx = existing.transaction
                formState.update {
                    it.copy(
                        transactionId = tx.id,
                        clientUid = tx.clientUid.ifBlank { java.util.UUID.randomUUID().toString() },
                        isLoaded = true,
                        type = tx.type,
                        amountText = CurrencyFormatter.centsToInputText(tx.amountCents),
                        title = tx.title,
                        selectedCategoryId = tx.categoryId,
                        dateEpochDay = tx.dateEpochDay,
                        paymentMethod = tx.paymentMethod,
                        notes = tx.notes,
                        receiptFileName = tx.receiptFileName,
                        originalReceiptFileName = tx.receiptFileName,
                        createdAtMillis = tx.createdAtMillis,
                    )
                }
            } else {
                formState.update { it.copy(isLoaded = true) }
            }
        }
    }

    fun onTypeChange(newType: TransactionType) {
        formState.update {
            if (it.type == newType) it
            else it.copy(type = newType, selectedCategoryId = null, categoryError = null)
        }
    }

    fun onAmountChange(value: String) {
        formState.update { it.copy(amountText = value, amountError = null) }
    }

    fun onTitleChange(value: String) {
        formState.update { it.copy(title = value, titleError = null) }
    }

    fun onCategorySelect(categoryId: Long) {
        formState.update { it.copy(selectedCategoryId = categoryId, categoryError = null) }
    }

    fun onDateSelected(epochDay: Long) {
        formState.update { it.copy(dateEpochDay = epochDay) }
    }

    fun onPaymentMethodSelect(method: PaymentMethod) {
        formState.update { it.copy(paymentMethod = method) }
    }

    fun onNotesChange(value: String) {
        formState.update { it.copy(notes = value) }
    }

    fun getReceiptFile(fileName: String): File =
        receiptStorageManager.getReceiptFile(fileName)

    fun createTempCameraFileAndUri(): Pair<File, Uri> =
        receiptStorageManager.createTempCameraFileAndUri()

    fun onGalleryUriPicked(uri: Uri) {
        viewModelScope.launch {
            formState.update { it.copy(isProcessingImage = true, imageError = null) }
            receiptStorageManager.saveReceiptFromUri(uri)
                .onSuccess { newFileName ->
                    applyNewReceiptFile(newFileName)
                }
                .onFailure { error ->
                    formState.update {
                        it.copy(
                            isProcessingImage = false,
                            imageError = error.message ?: "Erro ao salvar imagem do comprovante.",
                        )
                    }
                }
        }
    }

    fun onPdfUriPicked(uri: Uri) {
        viewModelScope.launch {
            formState.update { it.copy(isProcessingImage = true, imageError = null) }
            receiptStorageManager.saveReceiptFromPdfUri(uri)
                .onSuccess { newFileName ->
                    applyNewReceiptFile(newFileName)
                }
                .onFailure { error ->
                    formState.update {
                        it.copy(
                            isProcessingImage = false,
                            imageError = error.message ?: "Erro ao anexar comprovante em PDF.",
                        )
                    }
                }
        }
    }

    fun onCameraPhotoCaptured(tempFile: File) {
        viewModelScope.launch {
            formState.update { it.copy(isProcessingImage = true, imageError = null) }
            receiptStorageManager.saveReceiptFromFile(tempFile)
                .onSuccess { newFileName ->
                    applyNewReceiptFile(newFileName)
                }
                .onFailure { error ->
                    tempFile.delete()
                    formState.update {
                        it.copy(
                            isProcessingImage = false,
                            imageError = error.message ?: "Erro ao processar foto do comprovante.",
                        )
                    }
                }
        }
    }

    private fun applyNewReceiptFile(newFileName: String) {
        val previousPending = formState.value.pendingNewReceiptFileName
        if (!previousPending.isNullOrBlank() && previousPending != newFileName) {
            receiptStorageManager.deleteReceipt(previousPending)
        }
        formState.update {
            it.copy(
                receiptFileName = newFileName,
                pendingNewReceiptFileName = newFileName,
                isProcessingImage = false,
                imageError = null,
            )
        }
    }

    fun onRemoveReceipt() {
        val pending = formState.value.pendingNewReceiptFileName
        if (!pending.isNullOrBlank()) {
            receiptStorageManager.deleteReceipt(pending)
        }
        formState.update {
            it.copy(
                receiptFileName = null,
                pendingNewReceiptFileName = null,
                imageError = null,
            )
        }
    }

    fun createCategoryInline(category: CategoryEntity) {
        viewModelScope.launch {
            val newId = repository.saveCategory(category)
            formState.update {
                it.copy(
                    type = category.type,
                    selectedCategoryId = newId,
                    categoryError = null,
                )
            }
        }
    }

    fun saveTransaction(onSaved: () -> Unit) {
        val currentState = uiState.value
        val currentForm = currentState.form
        val amountCents = CurrencyFormatter.parseInputToCents(currentForm.amountText)
        val trimmedTitle = currentForm.title.trim()
        val categoryId = currentForm.selectedCategoryId

        var hasErrors = false
        var amountError: String? = null
        var titleError: String? = null
        var categoryError: String? = null

        if (amountCents == null) {
            amountError = "Informe um valor válido maior que zero."
            hasErrors = true
        }
        if (trimmedTitle.isEmpty()) {
            titleError = "Descreva o que foi gasto ou recebido."
            hasErrors = true
        }
        if (categoryId == null) {
            categoryError = "Selecione uma categoria."
            hasErrors = true
        }

        if (hasErrors) {
            formState.update {
                it.copy(
                    amountError = amountError,
                    titleError = titleError,
                    categoryError = categoryError,
                )
            }
            return
        }

        viewModelScope.launch {
            formState.update { it.copy(isSaving = true) }
            val entity = TransactionEntity(
                id = currentForm.transactionId ?: 0L,
                clientUid = currentForm.clientUid,
                title = trimmedTitle,
                amountCents = amountCents!!,
                type = currentForm.type,
                categoryId = categoryId!!,
                dateEpochDay = currentForm.dateEpochDay,
                paymentMethod = currentForm.paymentMethod,
                notes = currentForm.notes.trim(),
                receiptFileName = currentForm.receiptFileName,
                createdAtMillis = currentForm.createdAtMillis,
            )
            repository.saveTransaction(
                entity = entity,
                oldReceiptToDelete = currentForm.originalReceiptFileName,
            )
            savedSuccessfully = true
            formState.update {
                it.copy(
                    isSaving = false,
                    pendingNewReceiptFileName = null,
                )
            }
            onSaved()
        }
    }

    fun discardUnsavedReceipt() {
        if (savedSuccessfully) return
        val pending = formState.value.pendingNewReceiptFileName
        if (!pending.isNullOrBlank()) {
            receiptStorageManager.deleteReceipt(pending)
            formState.update { it.copy(pendingNewReceiptFileName = null) }
        }
    }

    override fun onCleared() {
        super.onCleared()
        discardUnsavedReceipt()
    }

    class Factory(
        private val transactionId: Long?,
        private val repository: ExpenseRepository,
        private val receiptStorageManager: ReceiptStorageManager,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            AddEditTransactionViewModel(transactionId, repository, receiptStorageManager) as T
    }
}
