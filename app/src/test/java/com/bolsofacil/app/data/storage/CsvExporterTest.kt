package com.bolsofacil.app.data.storage

import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.data.local.entity.TransactionEntity
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.domain.model.PaymentMethod
import com.bolsofacil.app.domain.model.TransactionType
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class CsvExporterTest {

    @Test
    fun buildCsvContent_includesBomHeaderAndEscapedNotes() {
        val category = CategoryEntity(
            id = 1L,
            name = "Alimentação",
            type = TransactionType.EXPENSE,
            iconKey = "RESTAURANT",
            colorHex = 0xFFF97316,
            isEssential = true,
        )
        val item = TransactionWithCategory(
            transaction = TransactionEntity(
                id = 1L,
                title = "Compra; Supermercado",
                amountCents = 15490L,
                type = TransactionType.EXPENSE,
                categoryId = 1L,
                dateEpochDay = LocalDate.of(2026, 11, 22).toEpochDay(),
                paymentMethod = PaymentMethod.PIX,
                notes = "Nota \"importante\"",
                receiptFileName = "receipt_123.jpg",
            ),
            category = category,
        )

        val csv = CsvExporter.buildCsvContent(listOf(item))

        assertTrue(csv.startsWith("\uFEFFData;Tipo;Descrição;Categoria;Essencial;Pagamento;Valor (R$);Observações;Comprovante"))
        assertTrue(csv.contains("22/11/2026;Despesa;\"Compra; Supermercado\";Alimentação;Sim;Pix;R$ 154,90;\"Nota \"\"importante\"\"\";Sim"))
    }
}
