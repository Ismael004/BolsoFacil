package com.bolsofacil.app.data.storage

import android.content.Context
import android.net.Uri
import androidx.core.content.FileProvider
import com.bolsofacil.app.data.local.entity.TransactionWithCategory
import com.bolsofacil.app.domain.model.TransactionType
import com.bolsofacil.app.util.CurrencyFormatter
import com.bolsofacil.app.util.DateUtils
import java.io.File

object CsvExporter {
    private const val UTF8_BOM = "\uFEFF"

    fun buildCsvContent(items: List<TransactionWithCategory>): String {
        val builder = StringBuilder()
        builder.append(UTF8_BOM)
        builder.appendLine("Data;Tipo;Descrição;Categoria;Essencial;Pagamento;Valor (R$);Observações;Comprovante")

        for (item in items) {
            val tx = item.transaction
            val cat = item.category
            val date = DateUtils.formatDateBr(tx.dateEpochDay)
            val type = tx.type.label
            val essential = when {
                tx.type != TransactionType.EXPENSE -> "-"
                cat.isEssential -> "Sim"
                else -> "Não"
            }
            val amount = CurrencyFormatter.formatCents(tx.amountCents)
            val receiptStatus = if (tx.receiptFileName.isNullOrBlank()) "Não" else "Sim"

            val row = listOf(
                date,
                type,
                tx.title,
                cat.name,
                essential,
                tx.paymentMethod.label,
                amount,
                tx.notes,
                receiptStatus,
            ).joinToString(separator = ";") { escapeCsvCell(it) }

            builder.appendLine(row)
        }
        return builder.toString()
    }

    fun exportToFile(
        context: Context,
        fileName: String,
        items: List<TransactionWithCategory>,
    ): Uri {
        val exportsDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val outFile = File(exportsDir, "$safeName.csv")
        outFile.writeText(buildCsvContent(items), Charsets.UTF_8)

        return FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            outFile,
        )
    }

    private fun escapeCsvCell(value: String): String {
        val needsQuotes = value.contains(';') || value.contains('"') || value.contains('\n') || value.contains('\r')
        if (!needsQuotes) return value
        return "\"${value.replace("\"", "\"\"")}\""
    }
}
