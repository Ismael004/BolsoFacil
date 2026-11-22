package com.bolsofacil.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.bolsofacil.app.domain.model.AppThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "bolso_facil_prefs")

class PreferencesManager(private val context: Context) {

    private object Keys {
        val MONTHLY_BUDGET_CENTS = longPreferencesKey("monthly_budget_cents")
        val THEME_MODE = stringPreferencesKey("theme_mode")
        val HIDE_VALUES = booleanPreferencesKey("hide_values")
    }

    val monthlyBudgetCents: Flow<Long> = context.dataStore.data.map { prefs ->
        prefs[Keys.MONTHLY_BUDGET_CENTS] ?: 0L
    }

    val themeMode: Flow<AppThemeMode> = context.dataStore.data.map { prefs ->
        val raw = prefs[Keys.THEME_MODE]
        AppThemeMode.entries.firstOrNull { it.name == raw } ?: AppThemeMode.SYSTEM
    }

    val hideValues: Flow<Boolean> = context.dataStore.data.map { prefs ->
        prefs[Keys.HIDE_VALUES] ?: false
    }

    suspend fun setMonthlyBudgetCents(cents: Long) {
        context.dataStore.edit { prefs ->
            prefs[Keys.MONTHLY_BUDGET_CENTS] = cents.coerceAtLeast(0L)
        }
    }

    suspend fun setThemeMode(mode: AppThemeMode) {
        context.dataStore.edit { prefs ->
            prefs[Keys.THEME_MODE] = mode.name
        }
    }

    suspend fun toggleHideValues() {
        context.dataStore.edit { prefs ->
            val current = prefs[Keys.HIDE_VALUES] ?: false
            prefs[Keys.HIDE_VALUES] = !current
        }
    }
}
