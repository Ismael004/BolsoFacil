package com.bolsofacil.app.domain

import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.domain.model.CategoryBreakdown
import com.bolsofacil.app.domain.model.MonthlyComparison
import com.bolsofacil.app.domain.model.MonthlySummary
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.util.DateUtils
import java.time.YearMonth

object FinanceCalculator {

    fun computeMonthlySummary(items: List<TransactionWithCategory>): MonthlySummary {
        var totalIncome = 0L
        var totalExpense = 0L
        var essentialExpense = 0L
        var nonEssentialExpense = 0L
        var receiptCount = 0

        for (item in items) {
            val tx = item.transaction
            if (!tx.receiptFileName.isNullOrBlank()) {
                receiptCount++
            }
            when (tx.type) {
                TransactionType.INCOME -> totalIncome += tx.amountCents
                TransactionType.EXPENSE -> {
                    totalExpense += tx.amountCents
                    if (item.category.isEssential) {
                        essentialExpense += tx.amountCents
                    } else {
                        nonEssentialExpense += tx.amountCents
                    }
                }
            }
        }

        return MonthlySummary(
            totalIncomeCents = totalIncome,
            totalExpenseCents = totalExpense,
            balanceCents = totalIncome - totalExpense,
            essentialExpenseCents = essentialExpense,
            nonEssentialExpenseCents = nonEssentialExpense,
            transactionCount = items.size,
            receiptCount = receiptCount,
        )
    }

    fun computeExpenseBreakdown(items: List<TransactionWithCategory>): List<CategoryBreakdown> {
        val expenses = items.filter { it.transaction.type == TransactionType.EXPENSE }
        val totalExpense = expenses.sumOf { it.transaction.amountCents }
        if (totalExpense <= 0L) return emptyList()

        return expenses
            .groupBy { it.category.id }
            .values
            .map { group ->
                val category = group.first().category
                val sum = group.sumOf { it.transaction.amountCents }
                CategoryBreakdown(
                    categoryId = category.id,
                    categoryName = category.name,
                    iconKey = category.iconKey,
                    colorHex = category.colorHex,
                    isEssential = category.isEssential,
                    totalCents = sum,
                    percentage = (sum.toFloat() / totalExpense.toFloat()) * 100f,
                    transactionCount = group.size,
                )
            }
            .sortedByDescending { it.totalCents }
    }

    fun computeMonthlyComparisons(
        allItems: List<TransactionWithCategory>,
        anchorMonth: YearMonth,
        monthsCount: Int = 6,
    ): List<MonthlyComparison> {
        val months = DateUtils.lastNMonths(anchorMonth, monthsCount)
        return months.map { month ->
            val (startDay, endDay) = DateUtils.monthBounds(month)
            var income = 0L
            var expense = 0L
            for (item in allItems) {
                val day = item.transaction.dateEpochDay
                if (day in startDay..endDay) {
                    when (item.transaction.type) {
                        TransactionType.INCOME -> income += item.transaction.amountCents
                        TransactionType.EXPENSE -> expense += item.transaction.amountCents
                    }
                }
            }
            MonthlyComparison(
                yearMonth = month,
                shortLabel = DateUtils.formatShortMonth(month),
                incomeCents = income,
                expenseCents = expense,
            )
        }
    }

    fun computeBudgetProgress(expenseCents: Long, budgetCents: Long): Float {
        if (budgetCents <= 0L) return 0f
        return (expenseCents.toFloat() / budgetCents.toFloat()).coerceAtLeast(0f)
    }
}
