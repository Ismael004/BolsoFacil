package com.bolsofacil.app.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CurrencyFormatterTest {

    @Test
    fun parseInputToCents_acceptsValidBrazilianAndDecimalInputs() {
        assertEquals(12550L, CurrencyFormatter.parseInputToCents("125,50"))
        assertEquals(12550L, CurrencyFormatter.parseInputToCents("125.50"))
        assertEquals(125090L, CurrencyFormatter.parseInputToCents("1.250,90"))
        assertEquals(5000L, CurrencyFormatter.parseInputToCents("50"))
        assertEquals(8990L, CurrencyFormatter.parseInputToCents("R$ 89,90"))
        assertEquals(105L, CurrencyFormatter.parseInputToCents("1,05"))
    }

    @Test
    fun parseInputToCents_rejectsInvalidOrZeroAmounts() {
        assertNull(CurrencyFormatter.parseInputToCents(""))
        assertNull(CurrencyFormatter.parseInputToCents("   "))
        assertNull(CurrencyFormatter.parseInputToCents("0"))
        assertNull(CurrencyFormatter.parseInputToCents("0,00"))
        assertNull(CurrencyFormatter.parseInputToCents("-10,00"))
        assertNull(CurrencyFormatter.parseInputToCents("abc"))
        assertNull(CurrencyFormatter.parseInputToCents("10,20,30"))
    }

    @Test
    fun formatCents_formatsPositiveNegativeAndSignedValues() {
        assertEquals("R$ 0,00", CurrencyFormatter.formatCents(0L))
        assertEquals("R$ 1.250,50", CurrencyFormatter.formatCents(125050L))
        assertEquals("-R$ 45,90", CurrencyFormatter.formatCents(-4590L))
        assertEquals("+R$ 300,00", CurrencyFormatter.formatCents(30000L, showPlusSign = true))
    }

    @Test
    fun centsToInputText_formatsEditableText() {
        assertEquals("125,50", CurrencyFormatter.centsToInputText(12550L))
        assertEquals("0,05", CurrencyFormatter.centsToInputText(5L))
        assertEquals("", CurrencyFormatter.centsToInputText(0L))
    }
}
