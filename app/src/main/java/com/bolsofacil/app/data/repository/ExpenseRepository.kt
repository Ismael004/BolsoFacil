package com.bolsofacil.app.data.repository

import com.bolsofacil.app.data.local.DefaultCategories
import com.bolsofacil.app.data.local.dao.CategoryDao
import com.bolsofacil.app.data.local.dao.TransactionDao
import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.data.storage.ReceiptStorageManager
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.util.DateUtils
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.YearMonth

sealed interface DeleteCategoryResult {
    data object Success : DeleteCategoryResult
    data class HasTransactions(val count: Int) : DeleteCategoryResult
    data object LastCategoryOfType : DeleteCategoryResult
}

class ExpenseRepository(
    private val transactionDao: TransactionDao,
    private val categoryDao: CategoryDao,
    private val receiptStorageManager: ReceiptStorageManager,
) {
    private val seedMutex = Mutex()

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
        val id = if (entity.id == 0L) {
            transactionDao.insert(entity)
        } else {
            transactionDao.update(entity)
            entity.id
        }
        if (!oldReceiptToDelete.isNullOrBlank() && oldReceiptToDelete != entity.receiptFileName) {
            receiptStorageManager.deleteReceipt(oldReceiptToDelete)
        }
        return id
    }

    suspend fun deleteTransaction(transaction: TransactionEntity) {
        transactionDao.deleteById(transaction.id)
        receiptStorageManager.deleteReceipt(transaction.receiptFileName)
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
}
