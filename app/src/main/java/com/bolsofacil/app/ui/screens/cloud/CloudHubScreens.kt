package com.bolsofacil.app.ui.screens.cloud

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Mail
import androidx.compose.material.icons.rounded.PersonRemove
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Shield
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
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.bolsofacil.app.ui.components.EmptyStateView
import com.bolsofacil.app.ui.theme.ExpenseRed
import com.bolsofacil.app.ui.theme.IncomeGreen
import com.bolsofacil.app.ui.theme.WarningAmber
import com.bolsofacil.app.util.CurrencyFormatter
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun parseCssColorSafe(hex: String): Color {
    return runCatching {
        Color(android.graphics.Color.parseColor(hex))
    }.getOrDefault(Color(0xFF11C76F))
}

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
                title = { Text("Sincronização Automática & Conta") },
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
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Shield,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                        )
                        Text(
                            text = "Histórico 100% protegido: ao conectar sua conta, todos os lançamentos e recibos já salvos no celular são mantidos e mesclados automaticamente com a nuvem.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }

            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text("Endereço do seu Site Oficial", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "Cole o link https://...onrender.com do seu site (na aba Conta do site há um botão 'Copiar URL').",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        OutlinedTextField(
                            value = serverUrl,
                            onValueChange = {
                                serverUrl = it
                                viewModel.updateServerUrl(it)
                            },
                            label = { Text("URL do Servidor (ex: https://bolsofacil.onrender.com)") },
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
                            verticalArrangement = Arrangement.spacedBy(14.dp),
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
                                Column(modifier = Modifier.weight(1f)) {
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

                            HorizontalDivider()

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Sincronização Automática",
                                        style = MaterialTheme.typography.titleMedium,
                                    )
                                    Text(
                                        text = "Sincroniza sozinho ao abrir, lançar gastos ou reconectar na internet",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                Switch(
                                    checked = state.session.autoSyncEnabled,
                                    onCheckedChange = viewModel::setAutoSyncEnabled,
                                )
                            }

                            if (state.isAutoSyncing) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    CircularProgressIndicator(modifier = Modifier.size(15.dp), strokeWidth = 2.dp)
                                    Text(
                                        text = "Sincronizando automaticamente em segundo plano...",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.primary,
                                    )
                                }
                            } else if (state.session.lastSyncMillis > 0L) {
                                val fmt = remember {
                                    SimpleDateFormat("dd/MM/yyyy 'às' HH:mm:ss", Locale("pt", "BR"))
                                }
                                Text(
                                    text = "Última sincronização: ${fmt.format(Date(state.session.lastSyncMillis))}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = IncomeGreen,
                                )
                            }

                            Button(
                                onClick = { viewModel.syncNow(silent = false) },
                                enabled = !state.isBusy && !state.isAutoSyncing,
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
                                    Text("Forçar Sincronização Agora")
                                }
                            }

                            OutlinedButton(
                                onClick = viewModel::logout,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("Desconectar conta (mantém histórico no celular)")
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
                                Text(if (isRegister) "Criar conta e ativar auto-sync" else "Entrar e ativar auto-sync")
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
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    var selectedFamilyId by remember { mutableStateOf<Long?>(null) }
    var kindFilter by remember { mutableStateOf("ALL") }
    var memberFilterId by remember { mutableStateOf<Long?>(null) }

    var showCreateGroup by remember { mutableStateOf(false) }
    var groupName by remember { mutableStateOf("") }
    var groupPixKey by remember { mutableStateOf("") }

    var showJoinDialog by remember { mutableStateOf(false) }
    var joinCode by remember { mutableStateOf("") }

    var editingPixFamily by remember { mutableStateOf<Pair<Long, String>?>(null) }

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

    val activeFam = remember(state.families, selectedFamilyId) {
        state.families.firstOrNull { it.id == selectedFamilyId } ?: state.families.firstOrNull()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Família") },
                actions = {
                    if (state.session.isLoggedIn) {
                        TextButton(onClick = { showJoinDialog = true }) {
                            Text("Código")
                        }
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
                    text = { Text("Novo grupo") },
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
                    subtitle = "Divida contas fixas, a pizza da noite entre quem comeu, compras parceladas e cobre por e-mail.",
                    actionLabel = "Conectar Conta BolsoFácil",
                    onActionClick = onOpenCloudSync,
                )
            }
        } else if (activeFam == null) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                verticalArrangement = Arrangement.Center,
            ) {
                EmptyStateView(
                    icon = Icons.Rounded.Groups,
                    title = "Seu espaço de Família & Casa",
                    subtitle = "Crie um grupo para sua família ou entre com um código de convite.",
                    actionLabel = "Criar meu grupo",
                    onActionClick = { showCreateGroup = true },
                )
            }
        } else {
            val filteredBills = remember(activeFam, kindFilter, memberFilterId) {
                activeFam.bills.filter { b ->
                    val kindOk = kindFilter == "ALL" || b.expenseKind == kindFilter
                    val memOk = memberFilterId == null || b.shares.any { it.userId == memberFilterId }
                    kindOk && memOk
                }
            }

            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                // Group Switcher Row
                if (state.families.size > 1) {
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(state.families, key = { it.id }) { f ->
                                FilterChip(
                                    selected = f.id == activeFam.id,
                                    onClick = {
                                        selectedFamilyId = f.id
                                        memberFilterId = null
                                    },
                                    label = { Text(f.name, fontWeight = FontWeight.Bold) },
                                )
                            }
                        }
                    }
                }

                // 1. FACEBOOK-INSPIRED GROUP COVER CARD
                item {
                    Card(
                        shape = RoundedCornerShape(22.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        Column {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(
                                        Brush.linearGradient(
                                            listOf(
                                                Color(0xFF073B30),
                                                Color(0xFF0D6859),
                                                Color(0xFF11C76F),
                                            )
                                        )
                                    )
                                    .padding(18.dp),
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = Color.White.copy(alpha = 0.2f),
                                            modifier = Modifier.clickable {
                                                clipboard.setText(AnnotatedString(activeFam.inviteCode))
                                                scope.launch {
                                                    snackbarHostState.showSnackbar("Código ${activeFam.inviteCode} copiado!")
                                                }
                                            },
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.ContentCopy,
                                                    contentDescription = null,
                                                    tint = Color.White,
                                                    modifier = Modifier.size(13.dp),
                                                )
                                                Text(
                                                    text = "Convite: ${activeFam.inviteCode}",
                                                    color = Color.White,
                                                    style = MaterialTheme.typography.labelMedium,
                                                )
                                            }
                                        }

                                        if (activeFam.isCurrentUserAuthor) {
                                            IconButton(
                                                onClick = { viewModel.deleteFamily(activeFam.id) },
                                                modifier = Modifier.size(30.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.DeleteOutline,
                                                    contentDescription = "Apagar família",
                                                    tint = Color.White.copy(alpha = 0.85f),
                                                    modifier = Modifier.size(18.dp),
                                                )
                                            }
                                        }
                                    }

                                    Text(
                                        text = activeFam.name,
                                        color = Color.White,
                                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                                    )
                                    if (activeFam.description.isNotBlank()) {
                                        Text(
                                            text = activeFam.description,
                                            color = Color.White.copy(alpha = 0.88f),
                                            style = MaterialTheme.typography.bodySmall,
                                        )
                                    }
                                }
                            }

                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = "${activeFam.memberCount} pessoas • Pago ${CurrencyFormatter.formatCents(activeFam.confirmedMonthCents)}",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = IncomeGreen,
                                    )

                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        modifier = Modifier.clickable {
                                            if (activeFam.pixKey.isNotBlank()) {
                                                clipboard.setText(AnnotatedString(activeFam.pixKey))
                                                scope.launch {
                                                    snackbarHostState.showSnackbar("Chave PIX copiada!")
                                                }
                                            } else {
                                                editingPixFamily = activeFam.id to ""
                                            }
                                        },
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Key,
                                                contentDescription = null,
                                                modifier = Modifier.size(13.dp),
                                                tint = MaterialTheme.colorScheme.primary,
                                            )
                                            Text(
                                                text = if (activeFam.pixKey.isNotBlank()) "PIX: ${activeFam.pixKey}" else "Definir PIX",
                                                style = MaterialTheme.typography.labelSmall,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                        }
                                    }
                                }

                                // Filter Tabs
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf(
                                        "ALL" to "Mural (${activeFam.bills.size})",
                                        "MONTHLY_ESSENTIAL" to "Fixas",
                                        "MONTHLY_VARIABLE" to "Variáveis",
                                        "FOOD_SPLIT" to "Comida à Noite",
                                        "LONG_TERM" to "Parcelados",
                                    ).forEach { (key, label) ->
                                        item {
                                            FilterChip(
                                                selected = kindFilter == key,
                                                onClick = { kindFilter = key },
                                                label = { Text(label) },
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. STORIES-STYLE INTERACTIVE MEMBER CARDS
                if (activeFam.memberBalances.isNotEmpty()) {
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            items(activeFam.memberBalances, key = { it.userId }) { mb ->
                                val isMe = mb.userId == state.session.userId
                                val isSelected = memberFilterId == mb.userId
                                val ringColor = when {
                                    mb.openCents > 0L -> ExpenseRed
                                    mb.waitingCents > 0L -> WarningAmber
                                    else -> IncomeGreen
                                }
                                val firstName = mb.name.trim().substringBefore(" ")

                                Card(
                                    shape = RoundedCornerShape(18.dp),
                                    border = BorderStroke(
                                        width = if (isSelected) 2.dp else 1.dp,
                                        color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                    ),
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                    modifier = Modifier
                                        .width(126.dp)
                                        .clickable {
                                            memberFilterId = if (isSelected) null else mb.userId
                                        },
                                ) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(11.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(46.dp)
                                                .border(2.5.dp, ringColor, CircleShape)
                                                .padding(4.dp)
                                                .clip(CircleShape)
                                                .background(parseCssColorSafe(mb.avatarColor)),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Text(
                                                text = mb.name.take(1).uppercase(),
                                                color = Color.White,
                                                fontWeight = FontWeight.ExtraBold,
                                            )
                                        }

                                        Text(
                                            text = if (isMe) "$firstName (Você)" else firstName,
                                            style = MaterialTheme.typography.labelLarge,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )

                                        Text(
                                            text = when {
                                                mb.openCents > 0L -> "Falta ${CurrencyFormatter.formatCents(mb.openCents)}"
                                                mb.waitingCents > 0L -> "Confirmar"
                                                else -> "Em dia ✓"
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = ringColor,
                                            textAlign = TextAlign.Center,
                                            maxLines = 1,
                                        )

                                        if (!isMe && mb.openCents > 0L) {
                                            Surface(
                                                shape = RoundedCornerShape(8.dp),
                                                color = MaterialTheme.colorScheme.primaryContainer,
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clickable {
                                                        viewModel.sendCharge(activeFam.id, mb.userId, null)
                                                    },
                                            ) {
                                                Text(
                                                    text = "Cobrar",
                                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                                    textAlign = TextAlign.Center,
                                                    modifier = Modifier.padding(vertical = 4.dp),
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 3. FACEBOOK-STYLE QUICK COMPOSER CARD
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        billExpenseKind = "FOOD_SPLIT"
                                        billTitle = ""
                                        billAmount = ""
                                        billInstallments = 4
                                        selectedParticipantIds = activeFam.members.map { it.userId }.toSet()
                                        markPayerPaid = true
                                        addingBillFamilyId = activeFam.id
                                    },
                            ) {
                                Text(
                                    text = "O que vocês vão dividir hoje? (Pizza, Luz, Micro-ondas...)",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 11.dp),
                                )
                            }

                            FlowRow(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                listOf(
                                    "MONTHLY_ESSENTIAL" to "+ Fixa",
                                    "MONTHLY_VARIABLE" to "+ Variável",
                                    "FOOD_SPLIT" to "+ Comida",
                                    "LONG_TERM" to "+ Parcelado",
                                ).forEach { (kind, label) ->
                                    TextButton(
                                        onClick = {
                                            billExpenseKind = kind
                                            billTitle = ""
                                            billAmount = ""
                                            billInstallments = 4
                                            selectedParticipantIds = activeFam.members.map { it.userId }.toSet()
                                            markPayerPaid = (kind == "FOOD_SPLIT")
                                            addingBillFamilyId = activeFam.id
                                        },
                                    ) {
                                        Text(label, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }

                // 4. MURAL CARDS
                if (filteredBills.isEmpty()) {
                    item {
                        Card(
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        ) {
                            Text(
                                text = "Nenhuma divisão nesta aba ainda. Toque na barra acima para lançar!",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.Center,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(24.dp),
                            )
                        }
                    }
                } else {
                    items(filteredBills, key = { it.id }) { bill ->
                        val kindLabel = when (bill.expenseKind) {
                            "FOOD_SPLIT" -> "Comida à Noite"
                            "LONG_TERM" -> "Parcelado"
                            "MONTHLY_VARIABLE" -> "Variável"
                            else -> "Conta Fixa"
                        }
                        val progress = if (bill.totalAmountCents > 0L) {
                            (bill.confirmedCents.toFloat() / bill.totalAmountCents.toFloat()).coerceIn(0f, 1f)
                        } else 0f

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
                                    verticalAlignment = Alignment.Top,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = bill.title,
                                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                                        )
                                        Text(
                                            text = "$kindLabel • ${bill.shares.size} na divisão" +
                                                if (bill.paidByName.isNotBlank()) " • Pago por ${bill.paidByName}" else "",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Text(
                                        text = CurrencyFormatter.formatCents(bill.totalAmountCents),
                                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                                    )
                                }

                                LinearProgressIndicator(
                                    progress = { progress },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(7.dp)
                                        .clip(RoundedCornerShape(999.dp)),
                                    color = IncomeGreen,
                                )

                                bill.shares.forEach { s ->
                                    val isMe = s.userId == state.session.userId
                                    val canManage = activeFam.isCurrentUserAuthor || bill.canCurrentUserManage
                                    Surface(
                                        shape = RoundedCornerShape(12.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(10.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp),
                                        ) {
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
                                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
                                                    )
                                                    if (s.paidAmountCents > 0 && s.status != "CONFIRMED") {
                                                        Text(
                                                            text = "Pagou ${CurrencyFormatter.formatCents(s.paidAmountCents)} • falta ${CurrencyFormatter.formatCents(s.remainingCents)}",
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
                                                                        viewModel.confirmShare(activeFam.id, bill.id, s.userId)
                                                                    },
                                                                ) { Text("Confirmar") }
                                                            } else {
                                                                Text(
                                                                    text = "Confirmando",
                                                                    style = MaterialTheme.typography.labelMedium,
                                                                    color = WarningAmber,
                                                                )
                                                            }
                                                        }
                                                        else -> {
                                                            if (!isMe) {
                                                                IconButton(
                                                                    onClick = {
                                                                        viewModel.sendCharge(activeFam.id, s.userId, bill.id)
                                                                    },
                                                                ) {
                                                                    Icon(
                                                                        imageVector = Icons.Rounded.Mail,
                                                                        contentDescription = "Cobrar por aviso e e-mail",
                                                                        tint = WarningAmber,
                                                                        modifier = Modifier.size(19.dp),
                                                                    )
                                                                }
                                                            }
                                                            if (isMe || canManage) {
                                                                TextButton(
                                                                    onClick = {
                                                                        viewModel.payShare(activeFam.id, bill.id, s.userId)
                                                                    },
                                                                ) {
                                                                    Text(
                                                                        if (bill.expenseKind == "LONG_TERM" && s.installmentsTotal > 1) {
                                                                            "Pagar 1x"
                                                                        } else {
                                                                            "Já paguei"
                                                                        }
                                                                    )
                                                                }
                                                            }
                                                        }
                                                    }

                                                    if (canManage && bill.shares.size > 1) {
                                                        IconButton(
                                                            onClick = {
                                                                viewModel.excludeMemberFromBill(activeFam.id, bill.id, s.userId)
                                                            },
                                                        ) {
                                                            Icon(
                                                                imageVector = Icons.Rounded.PersonRemove,
                                                                contentDescription = "Tirar da divisão",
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
                                                                    viewModel.updateInstallments(activeFam.id, bill.id, s.userId, n)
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

    if (showJoinDialog) {
        AlertDialog(
            onDismissRequest = { showJoinDialog = false },
            title = { Text("Entrar com código") },
            text = {
                OutlinedTextField(
                    value = joinCode,
                    onValueChange = { joinCode = it },
                    label = { Text("Código do grupo (ex: BF-9X2K1)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (joinCode.isNotBlank()) {
                            viewModel.joinFamily(joinCode)
                            joinCode = ""
                            showJoinDialog = false
                        }
                    },
                ) { Text("Entrar") }
            },
            dismissButton = {
                TextButton(onClick = { showJoinDialog = false }) { Text("Cancelar") }
            },
        )
    }

    editingPixFamily?.let { (famId, currentPix) ->
        var draft by remember(famId) { mutableStateOf(currentPix) }
        AlertDialog(
            onDismissRequest = { editingPixFamily = null },
            title = { Text("Chave PIX do grupo") },
            text = {
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it },
                    label = { Text("CPF, celular, e-mail ou chave") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.updateFamilyPixKey(famId, draft)
                        editingPixFamily = null
                    },
                ) { Text("Salvar") }
            },
            dismissButton = {
                TextButton(onClick = { editingPixFamily = null }) { Text("Cancelar") }
            },
        )
    }

    if (showCreateGroup) {
        AlertDialog(
            onDismissRequest = { showCreateGroup = false },
            title = { Text("Novo Grupo da Família") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = groupName,
                        onValueChange = { groupName = it },
                        label = { Text("Nome do grupo") },
                        placeholder = { Text("Ex: Família Silva ou Nossa Casa") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = groupPixKey,
                        onValueChange = { groupPixKey = it },
                        label = { Text("Chave PIX padrão (opcional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (groupName.isNotBlank()) {
                            viewModel.createFamily(groupName.trim(), "FAMILY", groupPixKey.trim())
                            groupName = ""
                            groupPixKey = ""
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
        val famForBill = state.families.find { it.id == famId }
        AlertDialog(
            onDismissRequest = { addingBillFamilyId = null },
            title = { Text("Nova Divisão no Grupo") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "MONTHLY_ESSENTIAL" to "Fixa",
                            "MONTHLY_VARIABLE" to "Variável",
                            "FOOD_SPLIT" to "Comida à Noite",
                            "LONG_TERM" to "Parcelado",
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
                                    "FOOD_SPLIT" -> "O que pediram? (ex: Pizza)"
                                    "LONG_TERM" -> "Qual compra? (ex: Micro-ondas)"
                                    "MONTHLY_VARIABLE" -> "Gasto variável (ex: Limpeza)"
                                    else -> "Conta fixa (ex: Luz, Água)"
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
                        Text("Meses sugeridos (cada um pode mudar o seu):", style = MaterialTheme.typography.labelMedium)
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

                    if (famForBill != null && famForBill.members.isNotEmpty()) {
                        Text(
                            text = if (billExpenseKind == "FOOD_SPLIT") "Quem comeu?" else "Quem entra na divisão?",
                            style = MaterialTheme.typography.labelMedium,
                        )
                        famForBill.members.forEach { m ->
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
                ) { Text("Publicar") }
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
