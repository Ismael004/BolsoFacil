package com.bolsofacil.app.util

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class DateUtilsTest {

    @Test
    fun utcMillisRoundtrip_preservesExactCalendarDay() {
        val originalDay = LocalDate.of(2026, 11, 22).toEpochDay()
        val utcMillis = DateUtils.epochDayToUtcMillis(originalDay)
        val decodedDay = DateUtils.utcMillisToEpochDay(utcMillis)
        assertEquals(originalDay, decodedDay)
    }

    @Test
    fun monthBounds_handlesLeapAndNonLeapFebruary() {
        val (leapStart, leapEnd) = DateUtils.monthBounds(YearMonth.of(2024, 2))
        assertEquals(LocalDate.of(2024, 2, 1).toEpochDay(), leapStart)
        assertEquals(LocalDate.of(2024, 2, 29).toEpochDay(), leapEnd)

        val (stdStart, stdEnd) = DateUtils.monthBounds(YearMonth.of(2026, 2))
        assertEquals(LocalDate.of(2026, 2, 1).toEpochDay(), stdStart)
        assertEquals(LocalDate.of(2026, 2, 28).toEpochDay(), stdEnd)
    }

    @Test
    fun formatDateBr_formatsDayMonthYear() {
        val day = LocalDate.of(2026, 11, 22).toEpochDay()
        assertEquals("22/11/2026", DateUtils.formatDateBr(day))
    }

    @Test
    fun lastNMonths_ordersFromOldestToNewest() {
        val result = DateUtils.lastNMonths(YearMonth.of(2026, 3), count = 4)
        assertEquals(
            listOf(
                YearMonth.of(2025, 12),
                YearMonth.of(2026, 1),
                YearMonth.of(2026, 2),
                YearMonth.of(2026, 3),
            ),
            result,
        )
    }
}
