package com.bolsofacil.app.ui.screens.cloud

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.PersonRemove
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.bolsofacil.app.ui.components.EmptyStateView
import com.bolsofacil.app.ui.theme.ExpenseRed
import com.bolsofacil.app.ui.theme.IncomeGreen
import com.bolsofacil.app.ui.theme.WarningAmber
import com.bolsofacil.app.util.CurrencyFormatter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CloudSyncScreen(
    viewModel: CloudHubViewModel,
    onNavigateBack: () -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    var serverUrl by remember(state.session.serverUrl) { mutableStateOf(state.session.serverUrl) }
    var isRegister by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var identifierOrEmail by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        viewModel.messages.collect { snackbarHostState.showSnackbar(it) }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Sincronização Web & Conta") },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Voltar")
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text("Endereço do Servidor Web", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "Emulador Android: http://10.0.2.2:3333 • Celular no Wi-Fi: use o IP mostrado no terminal do servidor.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        OutlinedTextField(
                            value = serverUrl,
                            onValueChange = {
                                serverUrl = it
                                viewModel.updateServerUrl(it)
                            },
                            label = { Text("URL do Servidor") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            if (state.session.isLoggedIn) {
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.CloudDone,
                                    contentDescription = null,
                                    tint = IncomeGreen,
                                    modifier = Modifier.size(28.dp),
                                )
                                Column {
                                    Text(
                                        text = "${state.session.userName} (@${state.session.username})",
                                        style = MaterialTheme.typography.titleMedium,
                                    )
                                    Text(
                                        text = state.session.email,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }

                            if (state.session.lastSyncMillis > 0L) {
                                val fmt = remember {
                                    SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("pt", "BR"))
                                }
                                Text(
                                    text = "Última sincronização: ${fmt.format(Date(state.session.lastSyncMillis))}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }

                            Button(
                                onClick = viewModel::syncNow,
                                enabled = !state.isBusy,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                if (state.isBusy) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = MaterialTheme.colorScheme.onPrimary,
                                    )
                                } else {
                                    Icon(Icons.Rounded.CloudSync, contentDescription = null)
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text("Sincronizar Agora com o Site")
                                }
                            }

                            OutlinedButton(
                                onClick = viewModel::logout,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("Desconectar conta")
                            }
                        }
                    }
                }
            } else {
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                                SegmentedButton(
                                    selected = !isRegister,
                                    onClick = { isRegister = false },
                                    shape = SegmentedButtonDefaults.itemShape(0, 2),
                                ) { Text("Entrar") }
                                SegmentedButton(
                                    selected = isRegister,
                                    onClick = { isRegister = true },
                                    shape = SegmentedButtonDefaults.itemShape(1, 2),
                                ) { Text("Criar Conta") }
                            }

                            if (isRegister) {
                                OutlinedTextField(
                                    value = name,
                                    onValueChange = { name = it },
                                    label = { Text("Nome completo") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                OutlinedTextField(
                                    value = username,
                                    onValueChange = { username = it },
                                    label = { Text("@usuário") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }

                            OutlinedTextField(
                                value = identifierOrEmail,
                                onValueChange = { identifierOrEmail = it },
                                label = { Text(if (isRegister) "E-mail" else "E-mail ou @usuário") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )

                            OutlinedTextField(
                                value = password,
                                onValueChange = { password = it },
                                label = { Text("Senha") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )

                            Button(
                                onClick = {
                                    if (isRegister) {
                                        viewModel.register(serverUrl, name, username, identifierOrEmail, password)
                                    } else {
                                        viewModel.login(serverUrl, identifierOrEmail, password)
                                    }
                                },
                                enabled = !state.isBusy,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(if (isRegister) "Criar conta e sincronizar" else "Entrar e sincronizar")
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun FamilyMobileScreen(
    viewModel: CloudHubViewModel,
    onOpenCloudSync: () -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    var showCreateGroup by remember { mutableStateOf(false) }
    var groupName by remember { mutableStateOf("") }
    var joinCode by remember { mutableStateOf("") }

    var addingBillFamilyId by remember { mutableStateOf<Long?>(null) }
    var billExpenseKind by remember { mutableStateOf("MONTHLY_ESSENTIAL") }
    var billTitle by remember { mutableStateOf("") }
    var billAmount by remember { mutableStateOf("") }
    var billInstallments by remember { mutableStateOf(4) }
    var selectedParticipantIds by remember { mutableStateOf<Set<Long>>(emptySet()) }
    var markPayerPaid by remember { mutableStateOf(false) }

    LaunchedEffect(state.session.isLoggedIn) {
        if (state.session.isLoggedIn) {
            viewModel.refreshFamiliesAndFeed()
        }
    }

    LaunchedEffect(Unit) {
        viewModel.messages.collect { snackbarHostState.showSnackbar(it) }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Família & Divisão") },
                actions = {
                    if (state.session.isLoggedIn) {
                        IconButton(onClick = viewModel::refreshFamiliesAndFeed) {
                            Icon(Icons.Rounded.Refresh, contentDescription = "Atualizar")
                        }
                    }
                },
            )
        },
        floatingActionButton = {
            if (state.session.isLoggedIn) {
                ExtendedFloatingActionButton(
                    onClick = { showCreateGroup = true },
                    icon = { Icon(Icons.Rounded.Add, contentDescription = null) },
                    text = { Text("Nova família") },
                )
            }
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { innerPadding ->
        if (!state.session.isLoggedIn) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                verticalArrangement = Arrangement.Center,
            ) {
                EmptyStateView(
                    icon = Icons.Rounded.Groups,
                    title = "Conecte sua conta para usar Família",
                    subtitle = "Divida gastos mensais, comida da noite entre quem comeu, compras longas parceladas e envie cobranças.",
                    actionLabel = "Conectar Conta BolsoFácil",
                    onActionClick = onOpenCloudSync,
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                item {
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            OutlinedTextField(
                                value = joinCode,
                                onValueChange = { joinCode = it },
                                label = { Text("Código convite (BF-XXXXX)") },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                            )
                            Button(
                                onClick = {
                                    if (joinCode.isNotBlank()) {
                                        viewModel.joinFamily(joinCode)
                                        joinCode = ""
                                    }
                                },
                            ) {
                                Text("Entrar")
                            }
                        }
                    }
                }

                if (state.families.isEmpty()) {
                    item {
                        EmptyStateView(
                            icon = Icons.Rounded.Groups,
                            title = "Nenhuma família ainda",
                            subtitle = "Crie sua família permanente ou entre usando o código de convite.",
                            actionLabel = "Criar Família / Grupo",
                            onActionClick = { showCreateGroup = true },
                        )
                    }
                } else {
                    items(state.families, key = { it.id }) { fam ->
                        Card(
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(fam.name, style = MaterialTheme.typography.titleLarge)
                                        Text(
                                            text = "Convite: ${fam.inviteCode} • ${fam.memberCount} integrante(s)",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    ) {
                                        OutlinedButton(
                                            onClick = {
                                                billExpenseKind = "MONTHLY_ESSENTIAL"
                                                billTitle = ""
                                                billAmount = ""
                                                billInstallments = 4
                                                selectedParticipantIds = fam.members.map { it.userId }.toSet()
                                                markPayerPaid = false
                                                addingBillFamilyId = fam.id
                                            },
                                        ) {
                                            Text("+ Gasto")
                                        }
                                        if (fam.isCurrentUserAuthor) {
                                            IconButton(
                                                onClick = { viewModel.deleteFamily(fam.id) },
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.DeleteOutline,
                                                    contentDescription = "Apagar família",
                                                    tint = ExpenseRed,
                                                )
                                            }
                                        }
                                    }
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = "Total: ${CurrencyFormatter.formatCents(fam.totalMonthCents)}",
                                        style = MaterialTheme.typography.labelLarge,
                                    )
                                    Text(
                                        text = "Pago: ${CurrencyFormatter.formatCents(fam.confirmedMonthCents)}",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = IncomeGreen,
                                    )
                                }

                                fam.bills.forEach { bill ->
                                    val kindLabel = when (bill.expenseKind) {
                                        "FOOD_SPLIT" -> "Comida / Noite"
                                        "LONG_TERM" -> "Compra Longa"
                                        "MONTHLY_VARIABLE" -> "Mensal Variável"
                                        else -> "Mensal Obrigatório"
                                    }
                                    HorizontalDivider()
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = bill.title,
                                                    style = MaterialTheme.typography.titleMedium,
                                                )
                                                Text(
                                                    text = "$kindLabel • Pago ${CurrencyFormatter.formatCents(bill.confirmedCents)}",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                            Text(
                                                text = CurrencyFormatter.formatCents(bill.totalAmountCents),
                                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                            )
                                        }

                                        bill.shares.forEach { s ->
                                            val isMe = s.userId == state.session.userId
                                            val canManage = fam.isCurrentUserAuthor || bill.canCurrentUserManage
                                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically,
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        val instInfo = if (bill.expenseKind == "LONG_TERM" && s.installmentsTotal > 1) {
                                                            " (${s.paidInstallments}/${s.installmentsTotal}x)"
                                                        } else ""
                                                        Text(
                                                            text = "${s.userName}: ${CurrencyFormatter.formatCents(s.amountCents)}$instInfo",
                                                            style = MaterialTheme.typography.bodyMedium,
                                                        )
                                                        if (s.paidAmountCents > 0 && s.status != "CONFIRMED") {
                                                            Text(
                                                                text = "Já pagou ${CurrencyFormatter.formatCents(s.paidAmountCents)} • falta ${CurrencyFormatter.formatCents(s.remainingCents)}",
                                                                style = MaterialTheme.typography.labelSmall,
                                                                color = IncomeGreen,
                                                            )
                                                        }
                                                    }

                                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                                        when (s.status) {
                                                            "CONFIRMED" -> Text(
                                                                text = "Pago ✓",
                                                                style = MaterialTheme.typography.labelMedium,
                                                                color = IncomeGreen,
                                                            )
                                                            "WAITING_AUTHOR" -> {
                                                                if (canManage) {
                                                                    TextButton(
                                                                        onClick = {
                                                                            viewModel.confirmShare(fam.id, bill.id, s.userId)
                                                                        },
                                                                    ) { Text("Confirmar") }
                                                                } else {
                                                                    Text(
                                                                        text = "Aguardando",
                                                                        style = MaterialTheme.typography.labelMedium,
                                                                        color = WarningAmber,
                                                                    )
                                                                }
                                                            }
                                                            else -> {
                                                                if (!isMe) {
                                                                    IconButton(
                                                                        onClick = {
                                                                            viewModel.sendCharge(fam.id, s.userId, bill.id)
                                                                        },
                                                                    ) {
                                                                        Icon(
                                                                            imageVector = Icons.Rounded.NotificationsActive,
                                                                            contentDescription = "Cobrar",
                                                                            tint = WarningAmber,
                                                                            modifier = Modifier.size(18.dp),
                                                                        )
                                                                    }
                                                                }
                                                                if (isMe || canManage) {
                                                                    TextButton(
                                                                        onClick = {
                                                                            viewModel.payShare(fam.id, bill.id, s.userId)
                                                                        },
                                                                    ) {
                                                                        Text(
                                                                            if (bill.expenseKind == "LONG_TERM" && s.installmentsTotal > 1) {
                                                                                "Pagar 1x"
                                                                            } else {
                                                                                "Paguei"
                                                                            }
                                                                        )
                                                                    }
                                                                }
                                                            }
                                                        }

                                                        if (canManage && bill.shares.size > 1) {
                                                            IconButton(
                                                                onClick = {
                                                                    viewModel.excludeMemberFromBill(fam.id, bill.id, s.userId)
                                                                },
                                                            ) {
                                                                Icon(
                                                                    imageVector = Icons.Rounded.PersonRemove,
                                                                    contentDescription = "Excluir da compra",
                                                                    tint = ExpenseRed,
                                                                    modifier = Modifier.size(18.dp),
                                                                )
                                                            }
                                                        }
                                                    }
                                                }

                                                if (bill.expenseKind == "LONG_TERM" && s.status != "CONFIRMED" && (isMe || canManage)) {
                                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        listOf(1, 2, 3, 4, 6, 10, 12).forEach { n ->
                                                            if (n >= s.paidInstallments + 1) {
                                                                FilterChip(
                                                                    selected = s.installmentsTotal == n,
                                                                    onClick = {
                                                                        viewModel.updateInstallments(fam.id, bill.id, s.userId, n)
                                                                    },
                                                                    label = { Text(if (n == 1) "À vista" else "${n}x") },
                                                                )
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateGroup) {
        AlertDialog(
            onDismissRequest = { showCreateGroup = false },
            title = { Text("Criar Família ou Grupo") },
            text = {
                OutlinedTextField(
                    value = groupName,
                    onValueChange = { groupName = it },
                    label = { Text("Nome da família") },
                    placeholder = { Text("Ex: Família Silva ou Nossa Casa") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (groupName.isNotBlank()) {
                            viewModel.createFamily(groupName.trim(), "FAMILY")
                            groupName = ""
                            showCreateGroup = false
                        }
                    },
                ) { Text("Criar") }
            },
            dismissButton = {
                TextButton(onClick = { showCreateGroup = false }) { Text("Cancelar") }
            },
        )
    }

    addingBillFamilyId?.let { famId ->
        val activeFam = state.families.find { it.id == famId }
        AlertDialog(
            onDismissRequest = { addingBillFamilyId = null },
            title = { Text("Novo Gasto na Família") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "MONTHLY_ESSENTIAL" to "Obrigatório",
                            "MONTHLY_VARIABLE" to "Variável",
                            "FOOD_SPLIT" to "Comida / Noite",
                            "LONG_TERM" to "Compra Longa",
                        ).forEach { (key, label) ->
                            FilterChip(
                                selected = billExpenseKind == key,
                                onClick = {
                                    billExpenseKind = key
                                    markPayerPaid = (key == "FOOD_SPLIT")
                                },
                                label = { Text(label) },
                            )
                        }
                    }

                    OutlinedTextField(
                        value = billTitle,
                        onValueChange = { billTitle = it },
                        label = {
                            Text(
                                when (billExpenseKind) {
                                    "FOOD_SPLIT" -> "Comida (ex: Pizza, Hambúrguer)"
                                    "LONG_TERM" -> "Compra (ex: Micro-ondas)"
                                    "MONTHLY_VARIABLE" -> "Gasto variável (ex: Limpeza)"
                                    else -> "Gasto obrigatório (ex: Luz, Água)"
                                }
                            )
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = billAmount,
                        onValueChange = { billAmount = it },
                        label = { Text("Valor total (R$)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    if (billExpenseKind == "LONG_TERM") {
                        Text("Meses sugeridos (cada um pode alterar o seu):", style = MaterialTheme.typography.labelMedium)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf(1, 3, 4, 6, 10, 12).forEach { n ->
                                FilterChip(
                                    selected = billInstallments == n,
                                    onClick = { billInstallments = n },
                                    label = { Text(if (n == 1) "À vista" else "${n}x") },
                                )
                            }
                        }
                    }

                    if (activeFam != null && activeFam.members.isNotEmpty()) {
                        Text(
                            text = if (billExpenseKind == "FOOD_SPLIT") "Quem comeu?" else "Quem participa?",
                            style = MaterialTheme.typography.labelMedium,
                        )
                        activeFam.members.forEach { m ->
                            val checked = selectedParticipantIds.contains(m.userId)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(
                                    checked = checked,
                                    onCheckedChange = { isChecked ->
                                        selectedParticipantIds = if (isChecked) {
                                            selectedParticipantIds + m.userId
                                        } else {
                                            selectedParticipantIds - m.userId
                                        }
                                    },
                                )
                                Text(m.name, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = markPayerPaid,
                            onCheckedChange = { markPayerPaid = it },
                        )
                        Text("Já descontar minha própria parte como paga", style = MaterialTheme.typography.bodySmall)
                    }
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.createFamilyBill(
                            familyId = famId,
                            title = billTitle,
                            expenseKind = billExpenseKind,
                            amountText = billAmount,
                            participantIds = selectedParticipantIds.toList(),
                            suggestedInstallments = if (billExpenseKind == "LONG_TERM") billInstallments else 1,
                            markPayerSharePaid = markPayerPaid,
                        )
                        addingBillFamilyId = null
                    },
                ) { Text("Salvar") }
            },
            dismissButton = {
                TextButton(onClick = { addingBillFamilyId = null }) { Text("Cancelar") }
            },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FeedMobileScreen(
    viewModel: CloudHubViewModel,
    onOpenCloudSync: () -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    var showCompose by remember { mutableStateOf(false) }
    var postTitle by remember { mutableStateOf("") }
    var postCaption by remember { mutableStateOf("") }
    var postCategory by remember { mutableStateOf("Compras") }
    var showAmount by remember { mutableStateOf(false) }
    var postAmount by remember { mutableStateOf("") }

    LaunchedEffect(state.session.isLoggedIn) {
        if (state.session.isLoggedIn) {
            viewModel.refreshFamiliesAndFeed()
        }
    }

    LaunchedEffect(Unit) {
        viewModel.messages.collect { snackbarHostState.showSnackbar(it) }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Feed Financeiro") },
                actions = {
                    if (state.session.isLoggedIn) {
                        IconButton(onClick = viewModel::refreshFamiliesAndFeed) {
                            Icon(Icons.Rounded.Refresh, contentDescription = "Atualizar")
                        }
                    }
                },
            )
        },
        floatingActionButton = {
            if (state.session.isLoggedIn) {
                ExtendedFloatingActionButton(
                    onClick = { showCompose = true },
                    icon = { Icon(Icons.Rounded.Add, contentDescription = null) },
                    text = { Text("Postar") },
                )
            }
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { innerPadding ->
        if (!state.session.isLoggedIn) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                verticalArrangement = Arrangement.Center,
            ) {
                EmptyStateView(
                    icon = Icons.Rounded.CheckCircle,
                    title = "Conecte sua conta para ver o Feed",
                    subtitle = "Compartilhe o que comprou ou conquistou estilo Instagram, sem obrigação de revelar o valor gasto.",
                    actionLabel = "Conectar Conta BolsoFácil",
                    onActionClick = onOpenCloudSync,
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (state.feedPosts.isEmpty()) {
                    item {
                        EmptyStateView(
                            icon = Icons.Rounded.FavoriteBorder,
                            title = "Nenhuma publicação no Feed",
                            subtitle = "Seja o primeiro a publicar uma compra ou meta atingida!",
                            actionLabel = "Publicar agora",
                            onActionClick = { showCompose = true },
                        )
                    }
                } else {
                    items(state.feedPosts, key = { it.id }) { post ->
                        var commentDraft by remember(post.id) { mutableStateOf("") }
                        Card(
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column {
                                        Text(post.authorName, style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            text = "@${post.authorUsername} • ${post.categoryName}",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }

                                    if (post.showAmount && post.amountCents != null) {
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = MaterialTheme.colorScheme.primaryContainer,
                                        ) {
                                            Text(
                                                text = CurrencyFormatter.formatCents(post.amountCents),
                                                style = MaterialTheme.typography.labelLarge,
                                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                            )
                                        }
                                    } else {
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant,
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.Lock,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(12.dp),
                                                )
                                                Text("Valor oculto", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                    }
                                }

                                if (!post.imageUrl.isNullOrBlank()) {
                                    AsyncImage(
                                        model = post.imageUrl,
                                        contentDescription = post.title,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(190.dp),
                                    )
                                }

                                Text(
                                    text = post.title,
                                    style = MaterialTheme.typography.titleLarge,
                                )
                                if (post.caption.isNotBlank()) {
                                    Text(
                                        text = post.caption,
                                        style = MaterialTheme.typography.bodyMedium,
                                    )
                                }

                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    IconButton(onClick = { viewModel.toggleLike(post.id) }) {
                                        Icon(
                                            imageVector = if (post.likedByMe) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                                            contentDescription = "Curtir",
                                            tint = if (post.likedByMe) ExpenseRed else MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Text("${post.likeCount} curtida(s)", style = MaterialTheme.typography.labelLarge)
                                }

                                post.comments.forEach { c ->
                                    Text(
                                        text = "@${c.username}: ${c.text}",
                                        style = MaterialTheme.typography.bodyMedium,
                                    )
                                }

                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    OutlinedTextField(
                                        value = commentDraft,
                                        onValueChange = { commentDraft = it },
                                        placeholder = { Text("Comentar...") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                    )
                                    IconButton(
                                        onClick = {
                                            if (commentDraft.isNotBlank()) {
                                                viewModel.addComment(post.id, commentDraft)
                                                commentDraft = ""
                                            }
                                        },
                                    ) {
                                        Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Enviar")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCompose) {
        AlertDialog(
            onDismissRequest = { showCompose = false },
            title = { Text("Publicar no Feed") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = postTitle,
                        onValueChange = { postTitle = it },
                        label = { Text("O que você comprou ou pagou?") },
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = postCaption,
                        onValueChange = { postCaption = it },
                        label = { Text("Legenda (opcional)") },
                    )
                    OutlinedTextField(
                        value = postCategory,
                        onValueChange = { postCategory = it },
                        label = { Text("Categoria") },
                        singleLine = true,
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Mostrar quanto gastei?")
                        Switch(checked = showAmount, onCheckedChange = { showAmount = it })
                    }
                    if (showAmount) {
                        OutlinedTextField(
                            value = postAmount,
                            onValueChange = { postAmount = it },
                            label = { Text("Valor (R$)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (postTitle.isNotBlank()) {
                            viewModel.publishPost(
                                title = postTitle,
                                caption = postCaption,
                                categoryName = postCategory,
                                showAmount = showAmount,
                                amountText = postAmount,
                            )
                            postTitle = ""
                            postCaption = ""
                            showAmount = false
                            postAmount = ""
                            showCompose = false
                        }
                    },
                ) { Text("Publicar") }
            },
            dismissButton = {
                TextButton(onClick = { showCompose = false }) { Text("Cancelar") }
            },
        )
    }
}
