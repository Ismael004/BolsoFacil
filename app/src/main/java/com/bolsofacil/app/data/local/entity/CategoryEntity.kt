package com.bolsofacil.app.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.bolsofacil.app.domain.model.TransactionType

@Entity(tableName = "categories")
data class CategoryEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0L,
    val name: String,
    val type: TransactionType,
    val iconKey: String,
    val colorHex: Long,
    val isEssential: Boolean = false,
    val isDefault: Boolean = false,
    val createdAtMillis: Long = System.currentTimeMillis(),
)
