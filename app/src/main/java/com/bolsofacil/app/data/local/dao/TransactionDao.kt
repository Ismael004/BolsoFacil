package com.bolsofacil.app.data.local.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import kotlinx.coroutines.flow.Flow

@Dao
interface TransactionDao {
    @Transaction
    @Query(
        "SELECT * FROM transactions " +
            "WHERE dateEpochDay BETWEEN :startDay AND :endDay " +
            "ORDER BY dateEpochDay DESC, createdAtMillis DESC"
    )
    fun observeByDateRange(startDay: Long, endDay: Long): Flow<List<TransactionWithCategory>>

    @Transaction
    @Query("SELECT * FROM transactions ORDER BY dateEpochDay DESC, createdAtMillis DESC")
    fun observeAll(): Flow<List<TransactionWithCategory>>

    @Transaction
    @Query(
        "SELECT * FROM transactions " +
            "WHERE receiptFileName IS NOT NULL AND receiptFileName != '' " +
            "ORDER BY dateEpochDay DESC, createdAtMillis DESC"
    )
    fun observeWithReceipts(): Flow<List<TransactionWithCategory>>

    @Transaction
    @Query("SELECT * FROM transactions WHERE id = :id")
    suspend fun getById(id: Long): TransactionWithCategory?

    @Query("SELECT * FROM transactions WHERE clientUid = :clientUid LIMIT 1")
    suspend fun getByClientUid(clientUid: String): TransactionEntity?

    @Query("SELECT COUNT(*) FROM transactions WHERE categoryId = :categoryId")
    suspend fun countByCategory(categoryId: Long): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(transaction: TransactionEntity): Long

    @Update
    suspend fun update(transaction: TransactionEntity)

    @Query("DELETE FROM transactions WHERE id = :id")
    suspend fun deleteById(id: Long)
}
