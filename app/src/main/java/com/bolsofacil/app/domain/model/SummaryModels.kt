package com.bolsofacil.app.domain.model

import java.time.YearMonth

data class MonthlySummary(
    val totalIncomeCents: Long = 0L,
    val totalExpenseCents: Long = 0L,
    val balanceCents: Long = 0L,
    val essentialExpenseCents: Long = 0L,
    val nonEssentialExpenseCents: Long = 0L,
    val transactionCount: Int = 0,
    val receiptCount: Int = 0,
) {
    val essentialRatio: Float
        get() = if (totalExpenseCents <= 0L) {
            0f
        } else {
            (essentialExpenseCents.toFloat() / totalExpenseCents.toFloat()).coerceIn(0f, 1f)
        }
}

data class CategoryBreakdown(
    val categoryId: Long,
    val categoryName: String,
    val iconKey: String,
    val colorHex: Long,
    val isEssential: Boolean,
    val totalCents: Long,
    val percentage: Float,
    val transactionCount: Int,
)

data class MonthlyComparison(
    val yearMonth: YearMonth,
    val shortLabel: String,
    val incomeCents: Long,
    val expenseCents: Long,
)
