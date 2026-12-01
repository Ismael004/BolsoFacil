package com.bolsofacil.app.data.local.entity

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import com.bolsofacil.app.domain.model.PaymentMethod
import com.bolsofacil.app.domain.model.TransactionType
import java.util.UUID

@Entity(
    tableName = "transactions",
    foreignKeys = [
        ForeignKey(
            entity = CategoryEntity::class,
            parentColumns = ["id"],
            childColumns = ["categoryId"],
            onDelete = ForeignKey.RESTRICT,
        ),
    ],
    indices = [
        Index(value = ["categoryId"]),
        Index(value = ["dateEpochDay"]),
        Index(value = ["clientUid"]),
    ],
)
data class TransactionEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0L,
    val clientUid: String = UUID.randomUUID().toString(),
    val title: String,
    val amountCents: Long,
    val type: TransactionType,
    val categoryId: Long,
    val dateEpochDay: Long,
    val paymentMethod: PaymentMethod = PaymentMethod.PIX,
    val notes: String = "",
    val receiptFileName: String? = null,
    val createdAtMillis: Long = System.currentTimeMillis(),
)
