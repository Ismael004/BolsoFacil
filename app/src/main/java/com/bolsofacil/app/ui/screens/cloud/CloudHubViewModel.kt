package com.bolsofacil.app.ui.screens.cloud

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.bolsofacil.app.data.local.CloudSessionInfo
import com.bolsofacil.app.data.local.PreferencesManager
import com.bolsofacil.app.data.remote.BolsoFacilApiClient
import com.bolsofacil.app.data.remote.RemoteFamilyGroup
import com.bolsofacil.app.data.remote.RemoteFeedPost
import com.bolsofacil.app.data.repository.ExpenseRepository
import com.bolsofacil.app.util.CurrencyFormatter
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class CloudHubUiState(
    val session: CloudSessionInfo = CloudSessionInfo(),
    val isBusy: Boolean = false,
    val families: List<RemoteFamilyGroup> = emptyList(),
    val feedPosts: List<RemoteFeedPost> = emptyList(),
)

class CloudHubViewModel(
    private val repository: ExpenseRepository,
    private val preferencesManager: PreferencesManager,
    private val apiClient: BolsoFacilApiClient,
) : ViewModel() {

    private val isBusy = MutableStateFlow(false)
    private val families = MutableStateFlow<List<RemoteFamilyGroup>>(emptyList())
    private val feedPosts = MutableStateFlow<List<RemoteFeedPost>>(emptyList())

    private val _messages = MutableSharedFlow<String>()
    val messages: SharedFlow<String> = _messages.asSharedFlow()

    val uiState: StateFlow<CloudHubUiState> = combine(
        preferencesManager.cloudSession,
        isBusy,
        families,
        feedPosts,
    ) { session, busy, fams, posts ->
        CloudHubUiState(
            session = session,
            isBusy = busy,
            families = fams,
            feedPosts = posts,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = CloudHubUiState(),
    )

    fun updateServerUrl(url: String) {
        viewModelScope.launch {
            preferencesManager.setServerUrl(url)
        }
    }

    fun login(serverUrl: String, identifier: String, password: String) {
        viewModelScope.launch {
            isBusy.value = true
            runCatching {
                val res = apiClient.login(serverUrl, identifier, password)
                preferencesManager.saveCloudAuth(
                    serverUrl = serverUrl,
                    token = res.token,
                    userId = res.userId,
                    name = res.name,
                    username = res.username,
                    email = res.email,
                )
            }.onSuccess {
                _messages.emit("Conectado com sucesso! Sincronizando dados...")
                isBusy.value = false
                syncNow()
                refreshFamiliesAndFeed()
            }.onFailure { err ->
                isBusy.value = false
                _messages.emit(err.message ?: "Erro ao conectar na conta.")
            }
        }
    }

    fun register(serverUrl: String, name: String, username: String, email: String, password: String) {
        viewModelScope.launch {
            isBusy.value = true
            runCatching {
                val res = apiClient.register(serverUrl, name, username, email, password)
                preferencesManager.saveCloudAuth(
                    serverUrl = serverUrl,
                    token = res.token,
                    userId = res.userId,
                    name = res.name,
                    username = res.username,
                    email = res.email,
                )
            }.onSuccess {
                _messages.emit("Conta criada! Sincronizando seus lançamentos...")
                isBusy.value = false
                syncNow()
                refreshFamiliesAndFeed()
            }.onFailure { err ->
                isBusy.value = false
                _messages.emit(err.message ?: "Erro ao criar conta.")
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            preferencesManager.clearCloudAuth()
            families.value = emptyList()
            feedPosts.value = emptyList()
            _messages.emit("Sessão desconectada. Seus dados locais continuam salvos.")
        }
    }

    fun syncNow() {
        viewModelScope.launch {
            isBusy.value = true
            repository.syncBidirectional(apiClient)
                .onSuccess { res ->
                    _messages.emit(
                        "Sincronização concluída! ${res.syncedTransactionsCount} lançamento(s) atualizado(s)."
                    )
                }
                .onFailure { err ->
                    _messages.emit(err.message ?: "Falha ao sincronizar com o site.")
                }
            isBusy.value = false
        }
    }

    fun refreshFamiliesAndFeed() {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            isBusy.value = true
            runCatching {
                val fams = apiClient.fetchFamilies(s.serverUrl, s.authToken)
                val posts = apiClient.fetchFeed(s.serverUrl, s.authToken)
                families.value = fams
                feedPosts.value = posts
            }.onFailure { err ->
                _messages.emit(err.message ?: "Não foi possível carregar dados do servidor.")
            }
            isBusy.value = false
        }
    }

    fun createFamily(name: String, groupType: String) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            isBusy.value = true
            runCatching {
                apiClient.createFamily(s.serverUrl, s.authToken, name, groupType)
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Família ou grupo criado com sucesso!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao criar grupo.")
            }
            isBusy.value = false
        }
    }

    fun joinFamily(inviteCode: String) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            isBusy.value = true
            runCatching {
                apiClient.joinFamily(s.serverUrl, s.authToken, inviteCode)
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Você entrou no grupo com sucesso!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Código inválido.")
            }
            isBusy.value = false
        }
    }

    fun deleteFamily(familyId: Long) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            isBusy.value = true
            runCatching {
                apiClient.deleteFamily(s.serverUrl, s.authToken, familyId)
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Família apagada com sucesso.")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao apagar família.")
            }
            isBusy.value = false
        }
    }

    fun createFamilyBill(
        familyId: Long,
        title: String,
        expenseKind: String,
        amountText: String,
        participantIds: List<Long>,
        suggestedInstallments: Int,
        markPayerSharePaid: Boolean,
    ) {
        val cents = CurrencyFormatter.parseInputToCents(amountText)
        if (cents == null) {
            viewModelScope.launch { _messages.emit("Informe um valor válido maior que zero.") }
            return
        }
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            isBusy.value = true
            runCatching {
                apiClient.createFamilyBill(
                    serverUrl = s.serverUrl,
                    token = s.authToken,
                    familyId = familyId,
                    title = title,
                    expenseKind = expenseKind,
                    totalAmountCents = cents,
                    participantIds = participantIds,
                    suggestedInstallments = suggestedInstallments,
                    markPayerSharePaid = markPayerSharePaid,
                )
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Gasto compartilhado salvo na família!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao salvar gasto compartilhado.")
            }
            isBusy.value = false
        }
    }

    fun updateInstallments(familyId: Long, billId: Long, memberUserId: Long, installmentsTotal: Int) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            runCatching {
                apiClient.updateShareInstallments(
                    s.serverUrl,
                    s.authToken,
                    familyId,
                    billId,
                    memberUserId,
                    installmentsTotal,
                )
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Parcelamento atualizado para ${installmentsTotal}x!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao atualizar parcelas.")
            }
        }
    }

    fun excludeMemberFromBill(familyId: Long, billId: Long, memberUserId: Long) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            runCatching {
                apiClient.excludeMemberFromBill(s.serverUrl, s.authToken, familyId, billId, memberUserId)
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Integrante removido da compra e valores recalculados!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao excluir integrante.")
            }
        }
    }

    fun sendCharge(familyId: Long, targetUserId: Long, billId: Long?) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            runCatching {
                apiClient.sendFamilyCharge(s.serverUrl, s.authToken, familyId, targetUserId, billId)
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Cobrança amigável enviada no BolsoFácil!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao enviar cobrança.")
            }
        }
    }

    fun payShare(familyId: Long, billId: Long, memberUserId: Long, settleFull: Boolean = false) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            runCatching {
                apiClient.payFamilyShare(s.serverUrl, s.authToken, familyId, billId, memberUserId, settleFull)
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Pagamento registrado!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao informar pagamento.")
            }
        }
    }

    fun confirmShare(familyId: Long, billId: Long, memberUserId: Long) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            runCatching {
                apiClient.confirmFamilyShare(s.serverUrl, s.authToken, familyId, billId, memberUserId)
                families.value = apiClient.fetchFamilies(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Pagamento confirmado pelo Autor!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao confirmar pagamento.")
            }
        }
    }

    fun publishPost(
        title: String,
        caption: String,
        categoryName: String,
        showAmount: Boolean,
        amountText: String,
    ) {
        val cents = if (showAmount) CurrencyFormatter.parseInputToCents(amountText) else null
        if (showAmount && cents == null) {
            viewModelScope.launch { _messages.emit("Informe o valor ou desative a exibição de valor.") }
            return
        }
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            isBusy.value = true
            runCatching {
                apiClient.publishFeedPost(
                    serverUrl = s.serverUrl,
                    token = s.authToken,
                    title = title,
                    caption = caption,
                    categoryName = categoryName,
                    showAmount = showAmount,
                    amountCents = cents,
                )
                feedPosts.value = apiClient.fetchFeed(s.serverUrl, s.authToken)
            }.onSuccess {
                _messages.emit("Publicado no Feed!")
            }.onFailure { err ->
                _messages.emit(err.message ?: "Erro ao publicar.")
            }
            isBusy.value = false
        }
    }

    fun toggleLike(postId: Long) {
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            runCatching {
                val updated = apiClient.toggleLike(s.serverUrl, s.authToken, postId)
                feedPosts.update { list -> list.map { if (it.id == postId) updated else it } }
            }
        }
    }

    fun addComment(postId: Long, text: String) {
        if (text.isBlank()) return
        viewModelScope.launch {
            val s = preferencesManager.cloudSession.first()
            if (!s.isLoggedIn) return@launch
            runCatching {
                val updated = apiClient.addComment(s.serverUrl, s.authToken, postId, text)
                feedPosts.update { list -> list.map { if (it.id == postId) updated else it } }
            }
        }
    }

    class Factory(
        private val repository: ExpenseRepository,
        private val preferencesManager: PreferencesManager,
        private val apiClient: BolsoFacilApiClient,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            CloudHubViewModel(repository, preferencesManager, apiClient) as T
    }
}
