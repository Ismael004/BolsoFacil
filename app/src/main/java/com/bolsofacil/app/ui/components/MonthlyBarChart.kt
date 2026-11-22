package com.bolsofacil.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.bolsofacil.app.domain.model.MonthlyComparison
import com.bolsofacil.app.ui.theme.ExpenseRed
import com.bolsofacil.app.ui.theme.IncomeGreen

@Composable
fun MonthlyBarChart(
    comparisons: List<MonthlyComparison>,
    modifier: Modifier = Modifier,
) {
    val gridColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
    val maxCents = comparisons
        .maxOfOrNull { maxOf(it.incomeCents, it.expenseCents) }
        ?.coerceAtLeast(1L) ?: 1L

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            LegendDot(color = IncomeGreen, label = "Receitas")
            LegendDot(color = ExpenseRed, label = "Despesas")
        }

        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(150.dp),
        ) {
            if (comparisons.isEmpty()) return@Canvas

            // Baseline and midpoint guideline
            drawLine(
                color = gridColor,
                start = Offset(0f, size.height),
                end = Offset(size.width, size.height),
                strokeWidth = 1.dp.toPx(),
            )
            drawLine(
                color = gridColor,
                start = Offset(0f, size.height / 2f),
                end = Offset(size.width, size.height / 2f),
                strokeWidth = 1.dp.toPx(),
            )

            val slotWidth = size.width / comparisons.size.toFloat()
            val barWidth = (slotWidth * 0.28f).coerceAtMost(18.dp.toPx())
            val gapBetweenBars = 4.dp.toPx()
            val corner = CornerRadius(4.dp.toPx(), 4.dp.toPx())

            comparisons.forEachIndexed { index, month ->
                val centerX = slotWidth * index + slotWidth / 2f
                val incomeHeight = (month.incomeCents.toFloat() / maxCents.toFloat()) * (size.height - 6.dp.toPx())
                val expenseHeight = (month.expenseCents.toFloat() / maxCents.toFloat()) * (size.height - 6.dp.toPx())

                if (month.incomeCents > 0L) {
                    val h = incomeHeight.coerceAtLeast(4.dp.toPx())
                    drawRoundRect(
                        color = IncomeGreen,
                        topLeft = Offset(centerX - barWidth - gapBetweenBars / 2f, size.height - h),
                        size = Size(barWidth, h),
                        cornerRadius = corner,
                    )
                }

                if (month.expenseCents > 0L) {
                    val h = expenseHeight.coerceAtLeast(4.dp.toPx())
                    drawRoundRect(
                        color = ExpenseRed,
                        topLeft = Offset(centerX + gapBetweenBars / 2f, size.height - h),
                        size = Size(barWidth, h),
                        cornerRadius = corner,
                    )
                }
            }
        }

        Row(modifier = Modifier.fillMaxWidth()) {
            comparisons.forEach { month ->
                Text(
                    text = month.shortLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            modifier = Modifier
                .size(10.dp)
                .clip(CircleShape)
                .background(color),
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
