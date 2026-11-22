package com.bolsofacil.app.ui.screens.categories

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.repository.DeleteCategoryResult
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.domain.model.TransactionType
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class CategoriesUiState(
    val essentialExpenses: List<CategoryEntity> = emptyList(),
    val nonEssentialExpenses: List<CategoryEntity> = emptyList(),
    val incomes: List<CategoryEntity> = emptyList(),
)

class CategoriesViewModel(
    private val repository: ExpenseRepository,
) : ViewModel() {

    val uiState: StateFlow<CategoriesUiState> = repository.observeAllCategories()
        .map { all ->
            val expenses = all.filter { it.type == TransactionType.EXPENSE }
            CategoriesUiState(
                essentialExpenses = expenses.filter { it.isEssential },
                nonEssentialExpenses = expenses.filter { !it.isEssential },
                incomes = all.filter { it.type == TransactionType.INCOME },
            )
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = CategoriesUiState(),
        )

    private val _messages = MutableSharedFlow<String>()
    val messages: SharedFlow<String> = _messages.asSharedFlow()

    fun saveCategory(category: CategoryEntity) {
        viewModelScope.launch {
            repository.saveCategory(category)
            _messages.emit(
                if (category.id == 0L) "Categoria \"${category.name}\" criada."
                else "Categoria \"${category.name}\" atualizada.",
            )
        }
    }

    fun deleteCategory(category: CategoryEntity) {
        viewModelScope.launch {
            when (val result = repository.deleteCategory(category)) {
                DeleteCategoryResult.Success -> {
                    _messages.emit("Categoria \"${category.name}\" removida.")
                }
                is DeleteCategoryResult.HasTransactions -> {
                    _messages.emit(
                        "Não é possível remover: existem ${result.count} lançamento(s) usando \"${category.name}\".",
                    )
                }
                DeleteCategoryResult.LastCategoryOfType -> {
                    _messages.emit("Mantenha pelo menos uma categoria para este tipo de lançamento.")
                }
            }
        }
    }

    class Factory(
        private val repository: ExpenseRepository,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            CategoriesViewModel(repository) as T
    }
}
