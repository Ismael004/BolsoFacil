package com.bolsofacil.app.domain

import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.domain.model.TransactionType
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class FinanceCalculatorTest {

    private val essentialFood = CategoryEntity(
        id = 1L,
        name = "Alimentação",
        type = TransactionType.EXPENSE,
        iconKey = "RESTAURANT",
        colorHex = 0xFFF97316,
        isEssential = true,
    )

    private val leisure = CategoryEntity(
        id = 2L,
        name = "Lazer",
        type = TransactionType.EXPENSE,
        iconKey = "SPORTS_ESPORTS",
        colorHex = 0xFFEC4899,
        isEssential = false,
    )

    private val salary = CategoryEntity(
        id = 3L,
        name = "Salário",
        type = TransactionType.INCOME,
        iconKey = "PAYMENTS",
        colorHex = 0xFF10B981,
        isEssential = false,
    )

    private fun tx(
        id: Long,
        amountCents: Long,
        category: CategoryEntity,
        date: LocalDate = LocalDate.of(2026, 11, 22),
        receipt: String? = null,
    ): TransactionWithCategory = TransactionWithCategory(
        transaction = TransactionEntity(
            id = id,
            title = "Item $id",
            amountCents = amountCents,
            type = category.type,
            categoryId = category.id,
            dateEpochDay = date.toEpochDay(),
            receiptFileName = receipt,
        ),
        category = category,
    )

    @Test
    fun computeMonthlySummary_totalsIncomeExpenseEssentialAndReceipts() {
        val items = listOf(
            tx(1L, 500000L, salary),
            tx(2L, 120000L, essentialFood, receipt = "receipt_1.jpg"),
            tx(3L, 80000L, leisure, receipt = null),
            tx(4L, 30000L, essentialFood, receipt = "receipt_2.jpg"),
        )

        val summary = FinanceCalculator.computeMonthlySummary(items)

        assertEquals(500000L, summary.totalIncomeCents)
        assertEquals(230000L, summary.totalExpenseCents)
        assertEquals(270000L, summary.balanceCents)
        assertEquals(150000L, summary.essentialExpenseCents)
        assertEquals(80000L, summary.nonEssentialExpenseCents)
        assertEquals(4, summary.transactionCount)
        assertEquals(2, summary.receiptCount)
    }

    @Test
    fun computeExpenseBreakdown_sortsDescendingByAmount() {
        val items = listOf(
            tx(1L, 500000L, salary),
            tx(2L, 40000L, leisure),
            tx(3L, 160000L, essentialFood),
        )

        val breakdown = FinanceCalculator.computeExpenseBreakdown(items)

        assertEquals(2, breakdown.size)
        assertEquals("Alimentação", breakdown[0].categoryName)
        assertEquals(160000L, breakdown[0].totalCents)
        assertEquals(80f, breakdown[0].percentage, 0.01f)
        assertEquals("Lazer", breakdown[1].categoryName)
        assertEquals(20f, breakdown[1].percentage, 0.01f)
    }

    @Test
    fun computeMonthlyComparisons_aggregatesEachMonth() {
        val items = listOf(
            tx(1L, 300000L, salary, date = LocalDate.of(2026, 10, 5)),
            tx(2L, 100000L, essentialFood, date = LocalDate.of(2026, 10, 12)),
            tx(3L, 50000L, leisure, date = LocalDate.of(2026, 11, 20)),
        )

        val comparisons = FinanceCalculator.computeMonthlyComparisons(
            allItems = items,
            anchorMonth = YearMonth.of(2026, 11),
            monthsCount = 2,
        )

        assertEquals(2, comparisons.size)
        assertEquals(YearMonth.of(2026, 10), comparisons[0].yearMonth)
        assertEquals(300000L, comparisons[0].incomeCents)
        assertEquals(100000L, comparisons[0].expenseCents)
        assertEquals(YearMonth.of(2026, 11), comparisons[1].yearMonth)
        assertEquals(0L, comparisons[1].incomeCents)
        assertEquals(50000L, comparisons[1].expenseCents)
    }

    @Test
    fun computeBudgetProgress_handlesZeroAndExceededBudgets() {
        assertEquals(0f, FinanceCalculator.computeBudgetProgress(50000L, 0L), 0.001f)
        assertEquals(0.5f, FinanceCalculator.computeBudgetProgress(50000L, 100000L), 0.001f)
        assertEquals(1.25f, FinanceCalculator.computeBudgetProgress(125000L, 100000L), 0.001f)
    }
}
