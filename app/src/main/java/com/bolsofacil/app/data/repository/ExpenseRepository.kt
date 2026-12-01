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
import com.bolsofacil.app.data.remote.RemoteTransactionDto
import com.bolsofacil.app.data.storage.ReceiptStorageManager
import com.bolsofacil.app.domain.model.PaymentMethod
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.util.DateUtils
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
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
        }
        return id
    }

    suspend fun deleteTransaction(transaction: TransactionEntity) {
        transactionDao.deleteById(transaction.id)
        receiptStorageManager.deleteReceipt(transaction.receiptFileName)
        if (transaction.clientUid.isNotBlank()) {
            preferencesManager?.addDeletedClientUid(transaction.clientUid)
        }
    }

    suspend fun saveCategory(category: CategoryEntity): Long {
        val trimmed = category.name.trim()
        require(trimmed.isNotEmpty()) { "O nome da categoria não pode estar vazio." }
        val normalized = category.copy(
            name = trimmed,
            isEssential = if (category.type == TransactionType.EXPENSE) category.isEssential else false,
        )
        return if (normalized.id == 0L) {
            categoryDao.insert(normalized)
        } else {
            categoryDao.update(normalized)
            normalized.id
        }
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
        return DeleteCategoryResult.Success
    }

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

                // Ensure any legacy local rows have non-empty clientUid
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
                val deletedUids = prefs.getDeletedClientUids()

                val remoteResponse = apiClient.sync(
                    serverUrl = session.serverUrl,
                    token = session.authToken,
                    monthlyBudgetCents = budget,
                    categories = localCats.map { c ->
                        RemoteCategoryDto(
                            name = c.name,
                            type = c.type.name,
                            iconKey = c.iconKey,
                            colorHex = c.colorHex,
                            isEssential = c.isEssential,
                        )
                    },
                    transactions = currentTxs.map { item ->
                        val tx = item.transaction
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
                            receiptBase64 = receiptStorageManager.readReceiptAsBase64(tx.receiptFileName),
                        )
                    },
                    deletedClientUids = deletedUids,
                )

                // 1. Apply remote budget if set
                if (remoteResponse.monthlyBudgetCents > 0L) {
                    prefs.setMonthlyBudgetCents(remoteResponse.monthlyBudgetCents)
                }

                // 2. Merge remote categories into Room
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

                // 3. Delete any local transactions deleted on web
                for (delUid in remoteResponse.deletedClientUids) {
                    val existingTx = transactionDao.getByClientUid(delUid)
                    if (existingTx != null) {
                        transactionDao.deleteById(existingTx.id)
                        receiptStorageManager.deleteReceipt(existingTx.receiptFileName)
                    }
                }

                // 4. Upsert all remote transactions into Room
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

                prefs.clearDeletedClientUids()
                prefs.updateLastSyncMillis(remoteResponse.syncedAt)

                SyncResultSummary(
                    syncedTransactionsCount = remoteResponse.transactions.size,
                    syncedCategoriesCount = remoteResponse.categories.size,
                    syncedAtMillis = remoteResponse.syncedAt,
                )
            }
        }
}
