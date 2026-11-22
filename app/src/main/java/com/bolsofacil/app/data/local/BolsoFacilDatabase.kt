package com.bolsofacil.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverters
import com.bolsofacil.app.data.local.dao.CategoryDao
import com.bolsofacil.app.data.local.dao.TransactionDao
import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.local.entity.TransactionEntity

@Database(
    entities = [CategoryEntity::class, TransactionEntity::class],
    version = 1,
    exportSchema = false,
)
@TypeConverters(Converters::class)
abstract class BolsoFacilDatabase : RoomDatabase() {
    abstract fun categoryDao(): CategoryDao
    abstract fun transactionDao(): TransactionDao

    companion object {
        @Volatile
        private var instance: BolsoFacilDatabase? = null

        fun getInstance(context: Context): BolsoFacilDatabase =
            instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    BolsoFacilDatabase::class.java,
                    "bolso_facil.db",
                ).build().also { instance = it }
            }
    }
}
