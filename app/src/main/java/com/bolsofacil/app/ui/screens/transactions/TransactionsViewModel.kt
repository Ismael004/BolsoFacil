package com.bolsofacil.app.ui.screens.transactions

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.local.PreferencesManager
import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.util.DateUtils
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.YearMonth

data class DayTransactionGroup(
    val epochDay: Long,
    val dayNetCents: Long,
    val items: List<TransactionWithCategory>,
)

data class TransactionsFilterState(
    val yearMonth: YearMonth = DateUtils.currentYearMonth(),
    val allPeriods: Boolean = false,
    val searchQuery: String = "",
    val typeFilter: TransactionType? = null,
    val onlyEssential: Boolean = false,
    val onlyWithReceipt: Boolean = false,
    val selectedCategoryId: Long? = null,
)

data class TransactionsUiState(
    val filter: TransactionsFilterState = TransactionsFilterState(),
    val categories: List<CategoryEntity> = emptyList(),
    val groups: List<DayTransactionGroup> = emptyList(),
    val filteredCount: Int = 0,
    val filteredNetCents: Long = 0L,
    val hideValues: Boolean = false,
)

@OptIn(ExperimentalCoroutinesApi::class)
class TransactionsViewModel(
    private val repository: ExpenseRepository,
    private val preferencesManager: PreferencesManager,
) : ViewModel() {

    private val filterState = MutableStateFlow(TransactionsFilterState())

    private val baseTransactions = filterState
        .flatMapLatest { filter ->
            if (filter.allPeriods) {
                repository.observeAllTransactions()
            } else {
                repository.observeTransactionsByMonth(filter.yearMonth)
            }
        }

    val uiState: StateFlow<TransactionsUiState> = combine(
        filterState,
        baseTransactions,
        repository.observeAllCategories(),
        preferencesManager.hideValues,
    ) { filter, items, categories, hideValues ->
        val query = filter.searchQuery.trim()
        val filtered = items.filter { item ->
            val tx = item.transaction
            val cat = item.category
            val matchesQuery = query.isEmpty() ||
                tx.title.contains(query, ignoreCase = true) ||
                tx.notes.contains(query, ignoreCase = true) ||
                cat.name.contains(query, ignoreCase = true)
            val matchesType = filter.typeFilter == null || tx.type == filter.typeFilter
            val matchesEssential = !filter.onlyEssential ||
                (tx.type == TransactionType.EXPENSE && cat.isEssential)
            val matchesReceipt = !filter.onlyWithReceipt || !tx.receiptFileName.isNullOrBlank()
            val matchesCategory = filter.selectedCategoryId == null || cat.id == filter.selectedCategoryId

            matchesQuery && matchesType && matchesEssential && matchesReceipt && matchesCategory
        }

        val groups = filtered
            .groupBy { it.transaction.dateEpochDay }
            .entries
            .sortedByDescending { it.key }
            .map { (day, dayItems) ->
                val net = dayItems.sumOf {
                    if (it.transaction.type == TransactionType.INCOME) it.transaction.amountCents
                    else -it.transaction.amountCents
                }
                DayTransactionGroup(
                    epochDay = day,
                    dayNetCents = net,
                    items = dayItems,
                )
            }

        val totalNet = filtered.sumOf {
            if (it.transaction.type == TransactionType.INCOME) it.transaction.amountCents
            else -it.transaction.amountCents
        }

        TransactionsUiState(
            filter = filter,
            categories = categories,
            groups = groups,
            filteredCount = filtered.size,
            filteredNetCents = totalNet,
            hideValues = hideValues,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = TransactionsUiState(),
    )

    fun previousMonth() {
        filterState.value = filterState.value.copy(
            yearMonth = filterState.value.yearMonth.minusMonths(1),
            allPeriods = false,
        )
    }

    fun nextMonth() {
        filterState.value = filterState.value.copy(
            yearMonth = filterState.value.yearMonth.plusMonths(1),
            allPeriods = false,
        )
    }

    fun resetToCurrentMonth() {
        filterState.value = filterState.value.copy(
            yearMonth = DateUtils.currentYearMonth(),
            allPeriods = false,
        )
    }

    fun toggleAllPeriods() {
        filterState.value = filterState.value.copy(allPeriods = !filterState.value.allPeriods)
    }

    fun updateSearchQuery(query: String) {
        filterState.value = filterState.value.copy(searchQuery = query)
    }

    fun selectTypeFilter(type: TransactionType?) {
        filterState.value = filterState.value.copy(
            typeFilter = type,
            onlyEssential = if (type == TransactionType.INCOME) false else filterState.value.onlyEssential,
        )
    }

    fun toggleOnlyEssential() {
        val next = !filterState.value.onlyEssential
        filterState.value = filterState.value.copy(
            onlyEssential = next,
            typeFilter = if (next) TransactionType.EXPENSE else filterState.value.typeFilter,
        )
    }

    fun toggleOnlyWithReceipt() {
        filterState.value = filterState.value.copy(onlyWithReceipt = !filterState.value.onlyWithReceipt)
    }

    fun selectCategory(categoryId: Long?) {
        filterState.value = filterState.value.copy(selectedCategoryId = categoryId)
    }

    fun clearFilters() {
        filterState.value = TransactionsFilterState(yearMonth = filterState.value.yearMonth)
    }

    fun deleteTransaction(transaction: TransactionEntity) {
        viewModelScope.launch {
            repository.deleteTransaction(transaction)
        }
    }

    class Factory(
        private val repository: ExpenseRepository,
        private val preferencesManager: PreferencesManager,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            TransactionsViewModel(repository, preferencesManager) as T
    }
}
