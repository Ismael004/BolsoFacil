package com.bolsofacil.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bolsofacil.app.domain.model.CategoryBreakdown
import com.bolsofacil.app.util.CurrencyFormatter
import kotlin.math.atan2
import kotlin.math.hypot

@Composable
fun DonutChart(
    breakdowns: List<CategoryBreakdown>,
    totalExpenseCents: Long,
    selectedIndex: Int?,
    onSelectIndex: (Int?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val surfaceColor = MaterialTheme.colorScheme.surfaceVariant
    val total = breakdowns.sumOf { it.totalCents }.coerceAtLeast(1L)

    Box(
        modifier = modifier.size(210.dp),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(
            modifier = Modifier
                .matchParentSize()
                .pointerInput(breakdowns, selectedIndex) {
                    detectTapGestures { offset ->
                        if (breakdowns.isEmpty()) return@detectTapGestures
                        val center = Offset(size.width / 2f, size.height / 2f)
                        val dx = offset.x - center.x
                        val dy = offset.y - center.y
                        val radius = hypot(dx, dy)
                        val outerR = minOf(size.width, size.height) / 2f
                        val innerR = outerR * 0.45f
                        if (radius !in innerR..outerR) {
                            onSelectIndex(null)
                            return@detectTapGestures
                        }

                        var angle = Math.toDegrees(atan2(dy.toDouble(), dx.toDouble())).toFloat()
                        angle = (angle + 90f + 360f) % 360f

                        var currentStart = 0f
                        var tappedIndex: Int? = null
                        breakdowns.forEachIndexed { index, item ->
                            val sweep = (item.totalCents.toFloat() / total.toFloat()) * 360f
                            if (angle in currentStart..(currentStart + sweep)) {
                                tappedIndex = index
                            }
                            currentStart += sweep
                        }
                        onSelectIndex(if (tappedIndex == selectedIndex) null else tappedIndex)
                    }
                },
        ) {
            val baseStroke = 28.dp.toPx()
            val selectedStroke = 34.dp.toPx()
            val padding = selectedStroke / 2f + 4.dp.toPx()
            val arcSize = Size(size.width - padding * 2f, size.height - padding * 2f)
            val topLeft = Offset(padding, padding)

            if (breakdowns.isEmpty()) {
                drawArc(
                    color = surfaceColor,
                    startAngle = 0f,
                    sweepAngle = 360f,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = baseStroke),
                )
                return@Canvas
            }

            val gapDegrees = if (breakdowns.size > 1) 2.5f else 0f
            var startAngle = -90f
            breakdowns.forEachIndexed { index, item ->
                val rawSweep = (item.totalCents.toFloat() / total.toFloat()) * 360f
                val sweep = (rawSweep - gapDegrees).coerceAtLeast(1f)
                val isSelected = selectedIndex == index
                val strokeWidth = if (isSelected) selectedStroke else baseStroke
                val alpha = if (selectedIndex == null || isSelected) 1f else 0.45f

                drawArc(
                    color = Color(item.colorHex).copy(alpha = alpha),
                    startAngle = startAngle,
                    sweepAngle = sweep,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokeWidth, cap = StrokeCap.Butt),
                )
                startAngle += rawSweep
            }
        }

        val selected = selectedIndex?.let { breakdowns.getOrNull(it) }
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Text(
                text = selected?.categoryName ?: "Total gasto",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center,
            )
            Text(
                text = CurrencyFormatter.formatCents(selected?.totalCents ?: totalExpenseCents),
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                textAlign = TextAlign.Center,
            )
            if (selected != null) {
                Text(
                    text = String.format(java.util.Locale("pt", "BR"), "%.1f%%", selected.percentage),
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(selected.colorHex),
                )
            }
        }
    }
}
