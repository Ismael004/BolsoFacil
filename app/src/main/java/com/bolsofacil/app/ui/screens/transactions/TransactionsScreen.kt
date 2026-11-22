package com.bolsofacil.app.ui.screens.transactions

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.SearchOff
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.ui.components.EmptyStateView
import com.bolsofacil.app.ui.components.MonthSelectorBar
import com.bolsofacil.app.ui.components.TransactionDetailSheet
import com.bolsofacil.app.ui.components.TransactionRow
import com.bolsofacil.app.ui.theme.ExpenseRed
import com.bolsofacil.app.ui.theme.IncomeGreen
import com.bolsofacil.app.util.CurrencyFormatter
import com.bolsofacil.app.util.DateUtils
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TransactionsScreen(
    viewModel: TransactionsViewModel,
    getReceiptFile: (String) -> File,
    onAddTransaction: () -> Unit,
    onEditTransaction: (Long) -> Unit,
    onOpenReceipt: (fileName: String, title: String, subtitle: String) -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val filter = state.filter
    var selectedItem by remember { mutableStateOf<TransactionWithCategory?>(null) }
    var showCategoryMenu by remember { mutableStateOf(false) }

    val selectedCategoryName = state.categories
        .firstOrNull { it.id == filter.selectedCategoryId }
        ?.name

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Extrato de Lançamentos") },
                actions = {
                    FilterChip(
                        selected = filter.allPeriods,
                        onClick = viewModel::toggleAllPeriods,
                        label = { Text("Todos os meses") },
                        modifier = Modifier.padding(end = 12.dp),
                    )
                },
            )
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = onAddTransaction,
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Novo lançamento")
            }
        },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!filter.allPeriods) {
                    MonthSelectorBar(
                        yearMonth = filter.yearMonth,
                        onPreviousMonth = viewModel::previousMonth,
                        onNextMonth = viewModel::nextMonth,
                        onResetToCurrentMonth = viewModel::resetToCurrentMonth,
                    )
                }

                OutlinedTextField(
                    value = filter.searchQuery,
                    onValueChange = viewModel::updateSearchQuery,
                    placeholder = { Text("Buscar por descrição, categoria ou nota...") },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                    trailingIcon = {
                        if (filter.searchQuery.isNotEmpty()) {
                            IconButton(onClick = { viewModel.updateSearchQuery("") }) {
                                Icon(Icons.Rounded.Close, contentDescription = "Limpar busca")
                            }
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FilterChip(
                        selected = filter.typeFilter == null && !filter.onlyEssential && !filter.onlyWithReceipt && filter.selectedCategoryId == null,
                        onClick = viewModel::clearFilters,
                        label = { Text("Todos") },
                    )
                    FilterChip(
                        selected = filter.typeFilter == TransactionType.EXPENSE && !filter.onlyEssential,
                        onClick = {
                            viewModel.selectTypeFilter(
                                if (filter.typeFilter == TransactionType.EXPENSE) null else TransactionType.EXPENSE,
                            )
                        },
                        label = { Text("Despesas") },
                    )
                    FilterChip(
                        selected = filter.typeFilter == TransactionType.INCOME,
                        onClick = {
                            viewModel.selectTypeFilter(
                                if (filter.typeFilter == TransactionType.INCOME) null else TransactionType.INCOME,
                            )
                        },
                        label = { Text("Receitas") },
                    )
                    FilterChip(
                        selected = filter.onlyEssential,
                        onClick = viewModel::toggleOnlyEssential,
                        label = { Text("Essenciais") },
                    )
                    FilterChip(
                        selected = filter.onlyWithReceipt,
                        onClick = viewModel::toggleOnlyWithReceipt,
                        leadingIcon = {
                            Icon(Icons.Rounded.ReceiptLong, contentDescription = null)
                        },
                        label = { Text("Com comprovante") },
                    )

                    Box {
                        FilterChip(
                            selected = filter.selectedCategoryId != null,
                            onClick = { showCategoryMenu = true },
                            label = { Text(selectedCategoryName ?: "Categoria") },
                            trailingIcon = {
                                Icon(Icons.Rounded.ExpandMore, contentDescription = null)
                            },
                        )
                        DropdownMenu(
                            expanded = showCategoryMenu,
                            onDismissRequest = { showCategoryMenu = false },
                        ) {
                            DropdownMenuItem(
                                text = { Text("Todas as categorias") },
                                onClick = {
                                    viewModel.selectCategory(null)
                                    showCategoryMenu = false
                                },
                            )
                            state.categories.forEach { cat ->
                                DropdownMenuItem(
                                    text = { Text("${cat.name} (${cat.type.label})") },
                                    onClick = {
                                        viewModel.selectCategory(cat.id)
                                        showCategoryMenu = false
                                    },
                                )
                            }
                        }
                    }
                }

                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "${state.filteredCount} lançamento(s)",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        val netColor = if (state.filteredNetCents >= 0L) IncomeGreen else ExpenseRed
                        Text(
                            text = if (state.hideValues) "R$ •••••" else CurrencyFormatter.formatCents(state.filteredNetCents, showPlusSign = true),
                            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                            color = netColor,
                        )
                    }
                }
            }

            if (state.groups.isEmpty()) {
                val hasActiveFilters = filter.searchQuery.isNotBlank() ||
                    filter.typeFilter != null ||
                    filter.onlyEssential ||
                    filter.onlyWithReceipt ||
                    filter.selectedCategoryId != null

                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    EmptyStateView(
                        icon = Icons.Rounded.SearchOff,
                        title = "Nenhum lançamento encontrado",
                        subtitle = if (hasActiveFilters) {
                            "Tente limpar os filtros ou alterar os termos da busca."
                        } else {
                            "Ainda não há registros neste período."
                        },
                        actionLabel = if (hasActiveFilters) "Limpar filtros" else "Adicionar gasto",
                        onActionClick = {
                            if (hasActiveFilters) viewModel.clearFilters() else onAddTransaction()
                        },
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    state.groups.forEach { group ->
                        item(key = "header_${group.epochDay}") {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 8.dp, bottom = 2.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = DateUtils.formatRelativeDayHeader(group.epochDay),
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Text(
                                    text = if (state.hideValues) "•••" else CurrencyFormatter.formatCents(group.dayNetCents, showPlusSign = true),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (group.dayNetCents >= 0L) IncomeGreen else ExpenseRed,
                                )
                            }
                        }

                        items(
                            items = group.items,
                            key = { it.transaction.id },
                        ) { item ->
                            TransactionRow(
                                item = item,
                                hideValues = state.hideValues,
                                onClick = { selectedItem = item },
                            )
                        }
                    }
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
}
