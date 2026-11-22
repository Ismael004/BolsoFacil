package com.bolsofacil.app.util

import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

object DateUtils {
    private val ptBrLocale = Locale("pt", "BR")
    private val brDateFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy", ptBrLocale)
    private val dayMonthShortFormatter = DateTimeFormatter.ofPattern("d MMM", ptBrLocale)
    private val weekdayDayMonthFormatter = DateTimeFormatter.ofPattern("EEE, d MMM", ptBrLocale)
    private val dayMonthYearShortFormatter = DateTimeFormatter.ofPattern("d MMM yyyy", ptBrLocale)
    private val monthYearFormatter = DateTimeFormatter.ofPattern("MMMM yyyy", ptBrLocale)
    private val shortMonthFormatter = DateTimeFormatter.ofPattern("MMM", ptBrLocale)

    fun todayEpochDay(): Long = LocalDate.now().toEpochDay()

    fun currentYearMonth(): YearMonth = YearMonth.now()

    fun monthBounds(yearMonth: YearMonth): Pair<Long, Long> {
        val start = yearMonth.atDay(1).toEpochDay()
        val end = yearMonth.atEndOfMonth().toEpochDay()
        return start to end
    }

    /**
     * Converts Material 3 DatePicker UTC milliseconds directly to epochDay in UTC,
     * preventing off-by-one day shifts in negative UTC offsets such as Brazil (UTC-3).
     */
    fun utcMillisToEpochDay(utcMillis: Long): Long =
        Instant.ofEpochMilli(utcMillis).atZone(ZoneOffset.UTC).toLocalDate().toEpochDay()

    /**
     * Converts an epochDay to midnight UTC milliseconds for Material 3 DatePicker state.
     */
    fun epochDayToUtcMillis(epochDay: Long): Long =
        LocalDate.ofEpochDay(epochDay).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

    fun formatDateBr(epochDay: Long): String =
        LocalDate.ofEpochDay(epochDay).format(brDateFormatter)

    fun formatRelativeDayHeader(epochDay: Long, today: Long = todayEpochDay()): String {
        val date = LocalDate.ofEpochDay(epochDay)
        val todayDate = LocalDate.ofEpochDay(today)
        return when (epochDay) {
            today -> "Hoje • ${date.format(dayMonthShortFormatter)}"
            today - 1L -> "Ontem • ${date.format(dayMonthShortFormatter)}"
            else -> {
                if (date.year == todayDate.year) {
                    date.format(weekdayDayMonthFormatter).replaceFirstChar { it.titlecase(ptBrLocale) }
                } else {
                    date.format(dayMonthYearShortFormatter)
                }
            }
        }
    }

    fun formatMonthYear(yearMonth: YearMonth): String =
        yearMonth.atDay(1)
            .format(monthYearFormatter)
            .replaceFirstChar { it.titlecase(ptBrLocale) }

    fun formatShortMonth(yearMonth: YearMonth): String =
        yearMonth.atDay(1)
            .format(shortMonthFormatter)
            .replace(".", "")
            .replaceFirstChar { it.titlecase(ptBrLocale) }

    fun lastNMonths(anchor: YearMonth, count: Int = 6): List<YearMonth> {
        if (count <= 0) return emptyList()
        return ((count - 1) downTo 0).map { offset ->
            anchor.minusMonths(offset.toLong())
        }
    }
}
