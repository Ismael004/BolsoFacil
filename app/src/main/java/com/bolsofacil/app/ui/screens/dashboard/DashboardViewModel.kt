package com.bolsofacil.app.ui.screens.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.local.PreferencesManager
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.domain.FinanceCalculator
import com.bolsofacil.app.domain.model.MonthlySummary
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

data class DashboardUiState(
    val yearMonth: YearMonth = DateUtils.currentYearMonth(),
    val summary: MonthlySummary = MonthlySummary(),
    val recentTransactions: List<TransactionWithCategory> = emptyList(),
    val budgetCents: Long = 0L,
    val budgetProgress: Float = 0f,
    val hideValues: Boolean = false,
)

@OptIn(ExperimentalCoroutinesApi::class)
class DashboardViewModel(
    private val repository: ExpenseRepository,
    private val preferencesManager: PreferencesManager,
) : ViewModel() {

    private val selectedMonth = MutableStateFlow(DateUtils.currentYearMonth())

    val uiState: StateFlow<DashboardUiState> = selectedMonth
        .flatMapLatest { month ->
            combine(
                repository.observeTransactionsByMonth(month),
                preferencesManager.monthlyBudgetCents,
                preferencesManager.hideValues,
            ) { transactions, budgetCents, hideValues ->
                val summary = FinanceCalculator.computeMonthlySummary(transactions)
                DashboardUiState(
                    yearMonth = month,
                    summary = summary,
                    recentTransactions = transactions.take(5),
                    budgetCents = budgetCents,
                    budgetProgress = FinanceCalculator.computeBudgetProgress(
                        expenseCents = summary.totalExpenseCents,
                        budgetCents = budgetCents,
                    ),
                    hideValues = hideValues,
                )
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = DashboardUiState(),
        )

    fun previousMonth() {
        selectedMonth.value = selectedMonth.value.minusMonths(1)
    }

    fun nextMonth() {
        selectedMonth.value = selectedMonth.value.plusMonths(1)
    }

    fun resetToCurrentMonth() {
        selectedMonth.value = DateUtils.currentYearMonth()
    }

    fun toggleHideValues() {
        viewModelScope.launch {
            preferencesManager.toggleHideValues()
        }
    }

    fun updateMonthlyBudget(cents: Long) {
        viewModelScope.launch {
            preferencesManager.setMonthlyBudgetCents(cents)
        }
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
            DashboardViewModel(repository, preferencesManager) as T
    }
}
