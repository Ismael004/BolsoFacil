package com.bolsofacil.app.util

import java.math.BigDecimal
import java.math.RoundingMode
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.abs

object CurrencyFormatter {
    private val ptBrLocale = Locale("pt", "BR")
    private val currencySymbol = "R$"

    fun formatCents(cents: Long, showPlusSign: Boolean = false): String {
        val numberFormat = NumberFormat.getNumberInstance(ptBrLocale).apply {
            minimumFractionDigits = 2
            maximumFractionDigits = 2
        }
        val absValue = BigDecimal.valueOf(abs(cents)).movePointLeft(2)
        val formattedNumber = numberFormat.format(absValue)
        return when {
            cents < 0L -> "-$currencySymbol $formattedNumber"
            cents > 0L && showPlusSign -> "+$currencySymbol $formattedNumber"
            else -> "$currencySymbol $formattedNumber"
        }
    }

    /**
     * Parses Brazilian and dot-decimal user monetary inputs into positive cents.
     * Supports formats like "125,50", "125.50", "1.250,90", "R$ 50,00", "50".
     */
    fun parseInputToCents(input: String): Long? {
        val cleaned = input
            .replace("R$", "", ignoreCase = true)
            .replace("\\s".toRegex(), "")
            .trim()
        if (cleaned.isEmpty() || cleaned.startsWith("-")) return null
        if (!cleaned.matches(Regex("^[0-9.,]+$"))) return null

        val lastComma = cleaned.lastIndexOf(',')
        val lastDot = cleaned.lastIndexOf('.')

        val normalized = when {
            lastComma >= 0 && lastDot >= 0 -> {
                if (lastComma > lastDot) {
                    // Format like 1.250,90
                    cleaned.replace(".", "").replace(',', '.')
                } else {
                    // Format like 1,250.90
                    cleaned.replace(",", "")
                }
            }
            lastComma >= 0 -> {
                // Only comma(s) present: treat single comma as decimal separator if <=2 fractional digits
                val commaCount = cleaned.count { it == ',' }
                if (commaCount > 1) return null
                cleaned.replace(',', '.')
            }
            lastDot >= 0 -> {
                val dotCount = cleaned.count { it == '.' }
                if (dotCount > 1) {
                    // e.g. 1.000.000
                    val parts = cleaned.split('.')
                    if (parts.drop(1).all { it.length == 3 }) {
                        cleaned.replace(".", "")
                    } else {
                        return null
                    }
                } else {
                    cleaned
                }
            }
            else -> cleaned
        }

        return try {
            val decimal = BigDecimal(normalized)
            if (decimal <= BigDecimal.ZERO) {
                null
            } else {
                decimal
                    .setScale(2, RoundingMode.HALF_UP)
                    .movePointRight(2)
                    .longValueExact()
            }
        } catch (_: Exception) {
            null
        }
    }

    fun centsToInputText(cents: Long): String {
        if (cents <= 0L) return ""
        val integerPart = cents / 100L
        val decimalPart = (cents % 100L).toString().padStart(2, '0')
        return "$integerPart,$decimalPart"
    }
}
