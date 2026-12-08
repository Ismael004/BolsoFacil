package com.bolsofacil.app.data.repository

import com.bolsofacil.app.data.local.DefaultCategories
import com.bolsofacil.app.data.local.PreferencesManager
import com.bolsofacil.app.data.local.dao.CategoryDao
import com.bolsofacil.app.data.local.dao.TransactionDao
import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.data.remote.BolsoFacilApiClient
import com.bolsofacil.app.data.remote.RemoteCategoryDto
import com.bolsofacil.app.data.remote.RemoteSyncResponse
import com.bolsofacil.app.data.remote.RemoteTransactionDto
import com.bolsofacil.app.data.storage.ReceiptStorageManager
import com.bolsofacil.app.domain.model.PaymentMethod
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.util.DateUtils
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.time.YearMonth
import java.util.UUID

sealed interface DeleteCategoryResult {
    data object Success : DeleteCategoryResult
    data class HasTransactions(val count: Int) : DeleteCategoryResult
    data object LastCategoryOfType : DeleteCategoryResult
}

data class SyncResultSummary(
    val syncedTransactionsCount: Int,
    val syncedCategoriesCount: Int,
    val syncedAtMillis: Long,
)

class ExpenseRepository(
    private val transactionDao: TransactionDao,
    private val categoryDao: CategoryDao,
    private val receiptStorageManager: ReceiptStorageManager,
    private val preferencesManager: PreferencesManager? = null,
) {
    private val seedMutex = Mutex()
    private val syncMutex = Mutex()

    @Volatile
    var onLocalMutationListener: (() -> Unit)? = null

    suspend fun ensureDefaultCategories() {
        seedMutex.withLock {
            if (categoryDao.count() == 0) {
                categoryDao.insertAll(DefaultCategories.all)
            }
        }
    }

    fun observeAllCategories(): Flow<List<CategoryEntity>> = categoryDao.observeAll()

    fun observeCategoriesByType(type: TransactionType): Flow<List<CategoryEntity>> =
        categoryDao.observeByType(type)

    fun observeTransactionsByMonth(yearMonth: YearMonth): Flow<List<TransactionWithCategory>> {
        val (startDay, endDay) = DateUtils.monthBounds(yearMonth)
        return transactionDao.observeByDateRange(startDay, endDay)
    }

    fun observeAllTransactions(): Flow<List<TransactionWithCategory>> =
        transactionDao.observeAll()

    fun observeTransactionsWithReceipts(): Flow<List<TransactionWithCategory>> =
        transactionDao.observeWithReceipts()

    suspend fun getTransactionById(id: Long): TransactionWithCategory? =
        transactionDao.getById(id)

    suspend fun saveTransaction(
        entity: TransactionEntity,
        oldReceiptToDelete: String? = null,
    ): Long {
        val normalized = if (entity.clientUid.isBlank()) {
            entity.copy(clientUid = UUID.randomUUID().toString())
        } else {
            entity
        }
        val id = if (normalized.id == 0L) {
            transactionDao.insert(normalized)
        } else {
            transactionDao.update(normalized)
            normalized.id
        }
        if (!oldReceiptToDelete.isNullOrBlank() && oldReceiptToDelete != normalized.receiptFileName) {
            receiptStorageManager.deleteReceipt(oldReceiptToDelete)
            preferencesManager?.unmarkReceiptUploaded(normalized.clientUid)
        }
        onLocalMutationListener?.invoke()
        return id
    }

    suspend fun deleteTransaction(transaction: TransactionEntity) {
        transactionDao.deleteById(transaction.id)
        receiptStorageManager.deleteReceipt(transaction.receiptFileName)
        if (transaction.clientUid.isNotBlank()) {
            preferencesManager?.addDeletedClientUid(transaction.clientUid)
            preferencesManager?.unmarkReceiptUploaded(transaction.clientUid)
        }
        onLocalMutationListener?.invoke()
    }

    suspend fun saveCategory(category: CategoryEntity): Long {
        val trimmed = category.name.trim()
        require(trimmed.isNotEmpty()) { "O nome da categoria não pode estar vazio." }
        val normalized = category.copy(
            name = trimmed,
            isEssential = if (category.type == TransactionType.EXPENSE) category.isEssential else false,
        )
        val savedId = if (normalized.id == 0L) {
            categoryDao.insert(normalized)
        } else {
            categoryDao.update(normalized)
            normalized.id
        }
        onLocalMutationListener?.invoke()
        return savedId
    }

    suspend fun deleteCategory(category: CategoryEntity): DeleteCategoryResult {
        val typeCount = categoryDao.countByType(category.type)
        if (typeCount <= 1) {
            return DeleteCategoryResult.LastCategoryOfType
        }
        val usageCount = transactionDao.countByCategory(category.id)
        if (usageCount > 0) {
            return DeleteCategoryResult.HasTransactions(usageCount)
        }
        categoryDao.deleteById(category.id)
        onLocalMutationListener?.invoke()
        return DeleteCategoryResult.Success
    }

    /**
     * Sincronização bidirecional segura e não-destrutiva:
     * - Preserva 100% do histórico local antigo do aparelho (atribuindo clientUid único a lançamentos legados).
     * - Envia comprovantes novos em lotes de até 3 arquivos / 6 MB por requisição (nunca excede o limite de 16 MB).
     * - Só baixa Base64 de comprovantes remotos quando há um recibo novo na nuvem que ainda não está salvo no celular.
     */
    suspend fun syncBidirectional(apiClient: BolsoFacilApiClient): Result<SyncResultSummary> =
        syncMutex.withLock {
            runCatching {
                val prefs = preferencesManager
                    ?: error("Gerenciador de sessão não inicializado.")
                val session = prefs.cloudSession.first()
                if (!session.isLoggedIn) {
                    error("Entre na sua conta BolsoFácil antes de sincronizar.")
                }

                ensureDefaultCategories()

                // 1. Garante que qualquer lançamento antigo (da v1.0) receba um clientUid único
                val currentTxs = transactionDao.observeAll().first().map { item ->
                    if (item.transaction.clientUid.isBlank()) {
                        val updated = item.transaction.copy(clientUid = UUID.randomUUID().toString())
                        transactionDao.update(updated)
                        item.copy(transaction = updated)
                    } else {
                        item
                    }
                }

                val localCats = categoryDao.observeAll().first()
                val budget = prefs.monthlyBudgetCents.first()
                var deletedUids = prefs.getDeletedClientUids()
                val alreadyUploadedReceipts = prefs.getUploadedReceiptUids().toMutableSet()

                val catDtos = localCats.map { c ->
                    RemoteCategoryDto(
                        name = c.name,
                        type = c.type.name,
                        iconKey = c.iconKey,
                        colorHex = c.colorHex,
                        isEssential = c.isEssential,
                    )
                }

                // Identifica quais lançamentos locais têm comprovante ainda não enviado
                val pendingReceiptUids = currentTxs
                    .filter { !it.transaction.receiptFileName.isNullOrBlank() && it.transaction.clientUid !in alreadyUploadedReceipts }
                    .map { it.transaction.clientUid }
                    .toMutableList()

                var isFirstBatch = true
                var latestRemoteResponse: RemoteSyncResponse? = null

                do {
                    val batchUploadedNow = mutableListOf<String>()
                    var batchBase64Bytes = 0
                    val maxBatchBytes = 6 * 1024 * 1024 // 6 MB safe ceiling

                    val txDtos = currentTxs.map { item ->
                        val tx = item.transaction
                        var b64: String? = null
                        if (
                            tx.clientUid in pendingReceiptUids &&
                            batchUploadedNow.size < 3 &&
                            batchBase64Bytes < maxBatchBytes
                        ) {
                            val candidate = receiptStorageManager.readReceiptAsBase64(tx.receiptFileName)
                            if (!candidate.isNullOrBlank()) {
                                if (batchUploadedNow.isEmpty() || batchBase64Bytes + candidate.length <= maxBatchBytes) {
                                    b64 = candidate
                                    batchBase64Bytes += candidate.length
                                    batchUploadedNow.add(tx.clientUid)
                                }
                            } else {
                                // Arquivo local inexistente: marca para não travar a fila
                                batchUploadedNow.add(tx.clientUid)
                            }
                        }

                        RemoteTransactionDto(
                            clientUid = tx.clientUid,
                            title = tx.title,
                            amountCents = tx.amountCents,
                            type = tx.type.name,
                            categoryName = item.category.name,
                            dateEpochDay = tx.dateEpochDay,
                            paymentMethod = tx.paymentMethod.name,
                            notes = tx.notes,
                            createdAtMillis = tx.createdAtMillis,
                            receiptBase64 = b64,
                        )
                    }

                    val requestFullReceiptsNow = isFirstBatch && session.lastSyncMillis == 0L
                    val response = apiClient.sync(
                        serverUrl = session.serverUrl,
                        token = session.authToken,
                        monthlyBudgetCents = budget,
                        categories = catDtos,
                        transactions = txDtos,
                        deletedClientUids = deletedUids,
                        includeReceiptBase64 = requestFullReceiptsNow,
                    )

                    if (batchUploadedNow.isNotEmpty()) {
                        pendingReceiptUids.removeAll(batchUploadedNow.toSet())
                        alreadyUploadedReceipts.addAll(batchUploadedNow)
                        prefs.markReceiptsUploaded(batchUploadedNow)
                    }

                    if (deletedUids.isNotEmpty()) {
                        prefs.clearDeletedClientUids()
                        deletedUids = emptySet()
                    }

                    latestRemoteResponse = response
                    isFirstBatch = false
                } while (pendingReceiptUids.isNotEmpty())

                var remoteResponse = latestRemoteResponse!!

                // Se algum lançamento remoto tiver comprovante novo que o celular ainda não baixou, busca os binários agora
                val missingRemoteReceipt = remoteResponse.transactions.any { rt ->
                    if (!rt.hasRemoteReceipt || !rt.receiptBase64.isNullOrBlank()) return@any false
                    val localTx = transactionDao.getByClientUid(rt.clientUid)
                    localTx?.receiptFileName.isNullOrBlank()
                }
                if (missingRemoteReceipt) {
                    remoteResponse = apiClient.sync(
                        serverUrl = session.serverUrl,
                        token = session.authToken,
                        monthlyBudgetCents = budget,
                        categories = emptyList(),
                        transactions = emptyList(),
                        deletedClientUids = emptySet(),
                        includeReceiptBase64 = true,
                    )
                }

                // 2. Aplica orçamento remoto se definido
                if (remoteResponse.monthlyBudgetCents > 0L) {
                    prefs.setMonthlyBudgetCents(remoteResponse.monthlyBudgetCents)
                }

                // 3. Mescla categorias vindas do site no Room
                val refreshedLocalCats = categoryDao.observeAll().first().toMutableList()
                for (rc in remoteResponse.categories) {
                    val typeEnum = runCatching { TransactionType.valueOf(rc.type) }
                        .getOrDefault(TransactionType.EXPENSE)
                    val existing = refreshedLocalCats.firstOrNull {
                        it.type == typeEnum && it.name.equals(rc.name.trim(), ignoreCase = true)
                    }
                    if (existing == null) {
                        val inserted = CategoryEntity(
                            name = rc.name.trim(),
                            type = typeEnum,
                            iconKey = rc.iconKey,
                            colorHex = rc.colorHex,
                            isEssential = typeEnum == TransactionType.EXPENSE && rc.isEssential,
                        )
                        val newId = categoryDao.insert(inserted)
                        refreshedLocalCats.add(inserted.copy(id = newId))
                    }
                }

                // 4. Remove apenas itens explicitamente excluídos no site
                for (delUid in remoteResponse.deletedClientUids) {
                    val existingTx = transactionDao.getByClientUid(delUid)
                    if (existingTx != null) {
                        transactionDao.deleteById(existingTx.id)
                        receiptStorageManager.deleteReceipt(existingTx.receiptFileName)
                    }
                }

                // 5. Upsert de todos os lançamentos combinados (histórico antigo + nuvem)
                val latestCats = categoryDao.observeAll().first()
                for (rt in remoteResponse.transactions) {
                    val typeEnum = runCatching { TransactionType.valueOf(rt.type) }
                        .getOrDefault(TransactionType.EXPENSE)
                    val methodEnum = runCatching { PaymentMethod.valueOf(rt.paymentMethod) }
                        .getOrDefault(PaymentMethod.PIX)
                    val category = latestCats.firstOrNull {
                        it.type == typeEnum && it.name.equals(rt.categoryName.trim(), ignoreCase = true)
                    } ?: latestCats.firstOrNull { it.type == typeEnum } ?: latestCats.first()

                    val existingTx = transactionDao.getByClientUid(rt.clientUid)
                    var receiptFileName = existingTx?.receiptFileName
                    if (receiptFileName.isNullOrBlank() && !rt.receiptBase64.isNullOrBlank()) {
                        receiptFileName = receiptStorageManager.saveReceiptFromBase64(rt.receiptBase64)
                        if (!receiptFileName.isNullOrBlank()) {
                            prefs.markReceiptsUploaded(listOf(rt.clientUid))
                        }
                    }

                    if (existingTx == null) {
                        transactionDao.insert(
                            TransactionEntity(
                                clientUid = rt.clientUid,
                                title = rt.title,
                                amountCents = rt.amountCents,
                                type = typeEnum,
                                categoryId = category.id,
                                dateEpochDay = rt.dateEpochDay,
                                paymentMethod = methodEnum,
                                notes = rt.notes,
                                receiptFileName = receiptFileName,
                                createdAtMillis = rt.createdAtMillis,
                            )
                        )
                    } else {
                        transactionDao.update(
                            existingTx.copy(
                                title = rt.title,
                                amountCents = rt.amountCents,
                                type = typeEnum,
                                categoryId = category.id,
                                dateEpochDay = rt.dateEpochDay,
                                paymentMethod = methodEnum,
                                notes = rt.notes,
                                receiptFileName = receiptFileName,
                            )
                        )
                    }
                }

                prefs.updateLastSyncMillis(remoteResponse.syncedAt)

                SyncResultSummary(
                    syncedTransactionsCount = remoteResponse.transactions.size,
                    syncedCategoriesCount = remoteResponse.categories.size,
                    syncedAtMillis = remoteResponse.syncedAt,
                )
            }
        }

    /**
     * Exporta um arquivo JSON de backup completo compatível com o Cofre de Backup do site Web.
     */
    suspend fun exportLocalBackupVaultJson(): String {
        ensureDefaultCategories()
        val cats = categoryDao.observeAll().first()
        val txs = transactionDao.observeAll().first()
        val budget = preferencesManager?.monthlyBudgetCents?.first() ?: 0L

        val catsJson = JSONArray()
        cats.forEach { c ->
            catsJson.put(
                JSONObject()
                    .put("id", c.id)
                    .put("name", c.name)
                    .put("type", c.type.name)
                    .put("iconKey", c.iconKey)
                    .put("colorHex", c.colorHex)
                    .put("isEssential", c.isEssential)
            )
        }

        val txsJson = JSONArray()
        val receiptsObj = JSONObject()
        txs.forEach { item ->
            val t = item.transaction
            val uid = t.clientUid.ifBlank { UUID.randomUUID().toString() }
            txsJson.put(
                JSONObject()
                    .put("clientUid", uid)
                    .put("title", t.title)
                    .put("amountCents", t.amountCents)
                    .put("type", t.type.name)
                    .put("categoryId", t.categoryId)
                    .put("categoryName", item.category.name)
                    .put("dateEpochDay", t.dateEpochDay)
                    .put("paymentMethod", t.paymentMethod.name)
                    .put("notes", t.notes)
                    .put("receiptFileName", t.receiptFileName ?: JSONObject.NULL)
                    .put("createdAt", t.createdAtMillis)
            )
            if (!t.receiptFileName.isNullOrBlank()) {
                val b64 = receiptStorageManager.readReceiptAsBase64(t.receiptFileName)
                if (!b64.isNullOrBlank()) {
                    val mime = if (t.receiptFileName.endsWith(".pdf", true)) "application/pdf" else "image/jpeg"
                    receiptsObj.put(t.receiptFileName, "data:$mime;base64,$b64")
                }
            }
        }

        return JSONObject()
            .put("backupFormat", "BOLSOFACIL_VAULT_V2")
            .put("schemaVersion", 2)
            .put("exportedAt", java.time.Instant.now().toString())
            .put("owner", JSONObject().put("monthlyBudgetCents", budget))
            .put(
                "personal",
                JSONObject()
                    .put("categories", catsJson)
                    .put("transactions", txsJson)
                    .put("cofrinhos", JSONArray()),
            )
            .put("receiptFiles", receiptsObj)
            .toString(2)
    }

    /**
     * Restaura/mescla um backup JSON (gerado pelo celular ou pelo site Web) sem apagar lançamentos atuais.
     */
    suspend fun importLocalBackupVaultJson(rawJson: String): Int {
        ensureDefaultCategories()
        val root = JSONObject(rawJson)
        val personal = root.optJSONObject("personal") ?: root
        val receiptsObj = root.optJSONObject("receiptFiles") ?: JSONObject()

        val catIdMap = mutableMapOf<Long, Long>()
        val incomingCats = personal.optJSONArray("categories") ?: JSONArray()
        val localCats = categoryDao.observeAll().first().toMutableList()

        for (i in 0 until incomingCats.length()) {
            val c = incomingCats.getJSONObject(i)
            val name = c.optString("name", "").trim()
            if (name.isBlank()) continue
            val type = runCatching { TransactionType.valueOf(c.optString("type", "EXPENSE")) }
                .getOrDefault(TransactionType.EXPENSE)
            var matched = localCats.firstOrNull { it.type == type && it.name.equals(name, ignoreCase = true) }
            if (matched == null) {
                val entity = CategoryEntity(
                    name = name,
                    type = type,
                    iconKey = c.optString("iconKey", "CATEGORY"),
                    colorHex = c.optLong("colorHex", 0xFF10B981),
                    isEssential = type == TransactionType.EXPENSE && c.optBoolean("isEssential", false),
                )
                val newId = categoryDao.insert(entity)
                matched = entity.copy(id = newId)
                localCats.add(matched)
            }
            val oldId = c.optLong("id", -1L)
            if (oldId > 0L) catIdMap[oldId] = matched.id
        }

        val currentTxs = transactionDao.observeAll().first()
        val incomingTxs = personal.optJSONArray("transactions") ?: JSONArray()
        var importedCount = 0

        for (i in 0 until incomingTxs.length()) {
            val t = incomingTxs.getJSONObject(i)
            val uid = t.optString("clientUid", "").trim().ifBlank { UUID.randomUUID().toString() }
            val title = t.optString("title", "").trim()
            val amountCents = t.optLong("amountCents", 0L)
            val dateEpochDay = t.optLong("dateEpochDay", DateUtils.todayEpochDay())
            if (title.isBlank() || amountCents <= 0L) continue

            val duplicate = currentTxs.any {
                it.transaction.clientUid == uid ||
                    (it.transaction.title == title &&
                        it.transaction.amountCents == amountCents &&
                        it.transaction.dateEpochDay == dateEpochDay)
            }
            if (duplicate) continue

            val type = runCatching { TransactionType.valueOf(t.optString("type", "EXPENSE")) }
                .getOrDefault(TransactionType.EXPENSE)
            val method = runCatching { PaymentMethod.valueOf(t.optString("paymentMethod", "PIX")) }
                .getOrDefault(PaymentMethod.PIX)
            val catName = t.optString("categoryName", "").trim()
            val mappedCatId = catIdMap[t.optLong("categoryId", -1L)]
                ?: localCats.firstOrNull { it.type == type && it.name.equals(catName, ignoreCase = true) }?.id
                ?: localCats.firstOrNull { it.type == type }?.id
                ?: localCats.first().id

            var savedReceipt: String? = null
            val oldReceiptName = if (t.isNull("receiptFileName")) "" else t.optString("receiptFileName", "")
            if (oldReceiptName.isNotBlank() && receiptsObj.has(oldReceiptName)) {
                savedReceipt = receiptStorageManager.saveReceiptFromBase64(receiptsObj.optString(oldReceiptName))
            }

            transactionDao.insert(
                TransactionEntity(
                    clientUid = uid,
                    title = title,
                    amountCents = amountCents,
                    type = type,
                    categoryId = mappedCatId,
                    dateEpochDay = dateEpochDay,
                    paymentMethod = method,
                    notes = t.optString("notes", ""),
                    receiptFileName = savedReceipt,
                    createdAtMillis = t.optLong("createdAt", System.currentTimeMillis()),
                )
            )
            importedCount++
        }

        val ownerBudget = root.optJSONObject("owner")?.optLong("monthlyBudgetCents", 0L) ?: 0L
        if (ownerBudget > 0L && (preferencesManager?.monthlyBudgetCents?.first() ?: 0L) == 0L) {
            preferencesManager?.setMonthlyBudgetCents(ownerBudget)
        }

        if (importedCount > 0) {
            onLocalMutationListener?.invoke()
        }
        return importedCount
    }
}
