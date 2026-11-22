package com.bolsofacil.app.ui.screens.analytics

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.data.storage.CsvExporter
import com.bolsofacil.app.domain.FinanceCalculator
import com.bolsofacil.app.domain.model.CategoryBreakdown
import com.bolsofacil.app.domain.model.MonthlyComparison
import com.bolsofacil.app.domain.model.MonthlySummary
import com.bolsofacil.app.util.DateUtils
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.withContext
import java.time.YearMonth

data class AnalyticsUiState(
    val yearMonth: YearMonth = DateUtils.currentYearMonth(),
    val summary: MonthlySummary = MonthlySummary(),
    val breakdowns: List<CategoryBreakdown> = emptyList(),
    val monthlyComparisons: List<MonthlyComparison> = emptyList(),
)

class AnalyticsViewModel(
    private val repository: ExpenseRepository,
) : ViewModel() {

    private val selectedMonth = MutableStateFlow(DateUtils.currentYearMonth())

    val uiState: StateFlow<AnalyticsUiState> = combine(
        selectedMonth,
        repository.observeAllTransactions(),
    ) { month, items ->
        val (startDay, endDay) = DateUtils.monthBounds(month)
        val monthItems = items.filter { it.transaction.dateEpochDay in startDay..endDay }
        AnalyticsUiState(
            yearMonth = month,
            summary = FinanceCalculator.computeMonthlySummary(monthItems),
            breakdowns = FinanceCalculator.computeExpenseBreakdown(monthItems),
            monthlyComparisons = FinanceCalculator.computeMonthlyComparisons(items, month, 6),
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = AnalyticsUiState(),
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

    suspend fun exportCurrentMonthCsv(context: Context): Uri = withContext(Dispatchers.IO) {
        val month = selectedMonth.value
        val items = repository.observeTransactionsByMonth(month).first()
        val fileName = "BolsoFacil_${month.year}_${month.monthValue.toString().padStart(2, '0')}"
        CsvExporter.exportToFile(context, fileName, items)
    }

    class Factory(
        private val repository: ExpenseRepository,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            AnalyticsViewModel(repository) as T
    }
}
