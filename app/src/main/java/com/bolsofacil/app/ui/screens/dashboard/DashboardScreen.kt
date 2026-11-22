package com.bolsofacil.app.ui.screens.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.OfflinePin
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material.icons.rounded.Wallet
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.domain.model.MonthlySummary
import com.bolsofacil.app.ui.components.BudgetInputDialog
import com.bolsofacil.app.ui.components.EmptyStateView
import com.bolsofacil.app.ui.components.MonthSelectorBar
import com.bolsofacil.app.ui.components.TransactionDetailSheet
import com.bolsofacil.app.ui.components.TransactionRow
import com.bolsofacil.app.ui.theme.EssentialBlue
import com.bolsofacil.app.ui.theme.ExpenseRed
import com.bolsofacil.app.ui.theme.IncomeGreen
import com.bolsofacil.app.ui.theme.PrimaryEmerald
import com.bolsofacil.app.ui.theme.PrimaryEmeraldDark
import com.bolsofacil.app.ui.theme.WarningAmber
import com.bolsofacil.app.util.CurrencyFormatter
import java.io.File
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    viewModel: DashboardViewModel,
    getReceiptFile: (String) -> File,
    onAddTransaction: () -> Unit,
    onEditTransaction: (Long) -> Unit,
    onViewAllTransactions: () -> Unit,
    onOpenReceipt: (fileName: String, title: String, subtitle: String) -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var selectedItem by remember { mutableStateOf<TransactionWithCategory?>(null) }
    var showBudgetDialog by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = "BolsoFácil",
                            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                        )
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.primaryContainer,
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.OfflinePin,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.size(13.dp),
                                )
                                Text(
                                    text = "Offline",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                            }
                        }
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::toggleHideValues) {
                        Icon(
                            imageVector = if (state.hideValues) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                            contentDescription = if (state.hideValues) "Mostrar valores" else "Ocultar valores",
                        )
                    }
                },
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onAddTransaction,
                icon = { Icon(Icons.Rounded.Add, contentDescription = null) },
                text = { Text("Novo gasto") },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
            )
        },
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item {
                MonthSelectorBar(
                    yearMonth = state.yearMonth,
                    onPreviousMonth = viewModel::previousMonth,
                    onNextMonth = viewModel::nextMonth,
                    onResetToCurrentMonth = viewModel::resetToCurrentMonth,
                )
            }

            item {
                BalanceGradientCard(
                    summary = state.summary,
                    hideValues = state.hideValues,
                )
            }

            item {
                MonthlyBudgetCard(
                    expenseCents = state.summary.totalExpenseCents,
                    budgetCents = state.budgetCents,
                    progress = state.budgetProgress,
                    hideValues = state.hideValues,
                    onEditBudget = { showBudgetDialog = true },
                )
            }

            item {
                EssentialVsNonEssentialCard(
                    summary = state.summary,
                    hideValues = state.hideValues,
                )
            }

            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = "Últimos lançamentos",
                        style = MaterialTheme.typography.titleMedium,
                    )
                    TextButton(onClick = onViewAllTransactions) {
                        Text("Ver extrato")
                    }
                }
            }

            if (state.recentTransactions.isEmpty()) {
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        EmptyStateView(
                            icon = Icons.Rounded.Wallet,
                            title = "Nenhum lançamento neste mês",
                            subtitle = "Registre seus gastos essenciais, receitas e guarde fotos dos comprovantes.",
                            actionLabel = "Registrar primeiro gasto",
                            onActionClick = onAddTransaction,
                        )
                    }
                }
            } else {
                items(
                    items = state.recentTransactions,
                    key = { it.transaction.id },
                ) { item ->
                    TransactionRow(
                        item = item,
                        hideValues = state.hideValues,
                        showDate = true,
                        onClick = { selectedItem = item },
                    )
                }
            }
        }
    }

    selectedItem?.let { item ->
        val receiptFile = item.transaction.receiptFileName?.let(getReceiptFile)
        TransactionDetailSheet(
            item = item,
            receiptFile = receiptFile,
            onDismiss = { selectedItem = null },
            onEdit = {
                selectedItem = null
                onEditTransaction(item.transaction.id)
            },
            onDelete = {
                selectedItem = null
                viewModel.deleteTransaction(item.transaction)
            },
            onOpenReceipt = { fileName, title, subtitle ->
                selectedItem = null
                onOpenReceipt(fileName, title, subtitle)
            },
        )
    }

    if (showBudgetDialog) {
        BudgetInputDialog(
            currentBudgetCents = state.budgetCents,
            onDismiss = { showBudgetDialog = false },
            onConfirm = { cents ->
                viewModel.updateMonthlyBudget(cents)
                showBudgetDialog = false
            },
        )
    }
}

@Composable
private fun BalanceGradientCard(
    summary: MonthlySummary,
    hideValues: Boolean,
) {
    fun maskOrFormat(cents: Long): String =
        if (hideValues) "R$ •••••" else CurrencyFormatter.formatCents(cents)

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(
                brush = Brush.linearGradient(
                    colors = listOf(PrimaryEmeraldDark, PrimaryEmerald),
                ),
            )
            .padding(20.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Saldo do mês",
                        style = MaterialTheme.typography.labelLarge,
                        color = Color.White.copy(alpha = 0.85f),
                    )
                    Text(
                        text = maskOrFormat(summary.balanceCents),
                        style = MaterialTheme.typography.headlineLarge,
                        color = Color.White,
                    )
                }
                if (summary.receiptCount > 0) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = Color.White.copy(alpha = 0.16f),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ReceiptLong,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(14.dp),
                            )
                            Text(
                                text = "${summary.receiptCount} recibo(s)",
                                style = MaterialTheme.typography.labelSmall,
                                color = Color.White,
                            )
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                SummaryStatPill(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.ArrowUpward,
                    iconTint = Color(0xFF6EE7B7),
                    label = "Receitas",
                    value = maskOrFormat(summary.totalIncomeCents),
                )
                SummaryStatPill(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.ArrowDownward,
                    iconTint = Color(0xFFFDA4AF),
                    label = "Despesas",
                    value = maskOrFormat(summary.totalExpenseCents),
                )
            }
        }
    }
}

@Composable
private fun SummaryStatPill(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    iconTint: Color,
    label: String,
    value: String,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(14.dp),
        color = Color.White.copy(alpha = 0.14f),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = iconTint,
                    modifier = Modifier.size(16.dp),
                )
            }
            Column {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.8f),
                )
                Text(
                    text = value,
                    style = MaterialTheme.typography.labelLarge,
                    color = Color.White,
                )
            }
        }
    }
}

@Composable
private fun MonthlyBudgetCard(
    expenseCents: Long,
    budgetCents: Long,
    progress: Float,
    hideValues: Boolean,
    onEditBudget: () -> Unit,
) {
    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        if (budgetCents <= 0L) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(onClick = onEditBudget)
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Definir limite mensal de gastos",
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Text(
                        text = "Acompanhe o quanto falta para atingir sua meta do mês.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(modifier = Modifier.width(12.dp))
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primaryContainer,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Edit,
                        contentDescription = "Definir limite",
                        tint = MaterialTheme.colorScheme.onPrimaryContainer,
                        modifier = Modifier.padding(10.dp).size(18.dp),
                    )
                }
            }
        } else {
            val statusColor = when {
                progress >= 1f -> ExpenseRed
                progress >= 0.75f -> WarningAmber
                else -> IncomeGreen
            }
            val remaining = budgetCents - expenseCents
            val pct = (progress * 100f).roundToInt()

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Orçamento mensal ($pct%)",
                        style = MaterialTheme.typography.titleMedium,
                    )
                    TextButton(onClick = onEditBudget) {
                        Text("Ajustar")
                    }
                }

                LinearProgressIndicator(
                    progress = { progress.coerceIn(0f, 1f) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(999.dp)),
                    color = statusColor,
                    trackColor = MaterialTheme.colorScheme.surfaceVariant,
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    val spentText = if (hideValues) "R$ •••" else CurrencyFormatter.formatCents(expenseCents)
                    val limitText = if (hideValues) "R$ •••" else CurrencyFormatter.formatCents(budgetCents)
                    Text(
                        text = "$spentText de $limitText",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = if (hideValues) {
                            "•••"
                        } else if (remaining >= 0L) {
                            "Resta ${CurrencyFormatter.formatCents(remaining)}"
                        } else {
                            "Excedido em ${CurrencyFormatter.formatCents(-remaining)}"
                        },
                        style = MaterialTheme.typography.labelLarge,
                        color = statusColor,
                    )
                }
            }
        }
    }
}

@Composable
private fun EssentialVsNonEssentialCard(
    summary: MonthlySummary,
    hideValues: Boolean,
) {
    val essentialPct = (summary.essentialRatio * 100f).roundToInt()
    val nonEssentialPct = if (summary.totalExpenseCents > 0L) 100 - essentialPct else 0

    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = "Gastos Essenciais vs. Não Essenciais",
                style = MaterialTheme.typography.titleMedium,
            )

            if (summary.totalExpenseCents <= 0L) {
                Text(
                    text = "Sem despesas registradas neste mês para comparar.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(12.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                ) {
                    if (summary.essentialExpenseCents > 0L) {
                        Box(
                            modifier = Modifier
                                .weight(summary.essentialExpenseCents.toFloat())
                                .fillMaxSize()
                                .background(EssentialBlue),
                        )
                    }
                    if (summary.nonEssentialExpenseCents > 0L) {
                        Box(
                            modifier = Modifier
                                .weight(summary.nonEssentialExpenseCents.toFloat())
                                .fillMaxSize()
                                .background(WarningAmber),
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column {
                        Text(
                            text = "Essenciais ($essentialPct%)",
                            style = MaterialTheme.typography.labelMedium,
                            color = EssentialBlue,
                        )
                        Text(
                            text = if (hideValues) "R$ •••••" else CurrencyFormatter.formatCents(summary.essentialExpenseCents),
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            text = "Não essenciais ($nonEssentialPct%)",
                            style = MaterialTheme.typography.labelMedium,
                            color = WarningAmber,
                        )
                        Text(
                            text = if (hideValues) "R$ •••••" else CurrencyFormatter.formatCents(summary.nonEssentialExpenseCents),
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                }
            }
        }
    }
}
