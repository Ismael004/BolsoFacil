package com.bolsofacil.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.bolsofacil.app.domain.model.AppThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "bolso_facil_prefs")

data class CloudSessionInfo(
    val serverUrl: String = "http://10.0.2.2:3333",
    val authToken: String = "",
    val userId: Long = 0L,
    val userName: String = "",
    val username: String = "",
    val email: String = "",
    val lastSyncMillis: Long = 0L,
    val autoSyncEnabled: Boolean = true,
) {
    val isLoggedIn: Boolean get() = authToken.isNotBlank()
}

class PreferencesManager(private val context: Context) {

    private object Keys {
        val MONTHLY_BUDGET_CENTS = longPreferencesKey("monthly_budget_cents")
        val THEME_MODE = stringPreferencesKey("theme_mode")
        val HIDE_VALUES = booleanPreferencesKey("hide_values")

        val SERVER_URL = stringPreferencesKey("cloud_server_url")
        val AUTH_TOKEN = stringPreferencesKey("cloud_auth_token")
        val USER_ID = longPreferencesKey("cloud_user_id")
        val USER_NAME = stringPreferencesKey("cloud_user_name")
        val USERNAME = stringPreferencesKey("cloud_username")
        val USER_EMAIL = stringPreferencesKey("cloud_user_email")
        val LAST_SYNC_MILLIS = longPreferencesKey("cloud_last_sync_millis")
        val AUTO_SYNC_ENABLED = booleanPreferencesKey("cloud_auto_sync_enabled")
        val DELETED_CLIENT_UIDS = stringSetPreferencesKey("deleted_client_uids")
        val UPLOADED_RECEIPT_UIDS = stringSetPreferencesKey("uploaded_receipt_client_uids")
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

    val cloudSession: Flow<CloudSessionInfo> = context.dataStore.data.map { prefs ->
        CloudSessionInfo(
            serverUrl = prefs[Keys.SERVER_URL] ?: "http://10.0.2.2:3333",
            authToken = prefs[Keys.AUTH_TOKEN] ?: "",
            userId = prefs[Keys.USER_ID] ?: 0L,
            userName = prefs[Keys.USER_NAME] ?: "",
            username = prefs[Keys.USERNAME] ?: "",
            email = prefs[Keys.USER_EMAIL] ?: "",
            lastSyncMillis = prefs[Keys.LAST_SYNC_MILLIS] ?: 0L,
            autoSyncEnabled = prefs[Keys.AUTO_SYNC_ENABLED] ?: true,
        )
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

    suspend fun setAutoSyncEnabled(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[Keys.AUTO_SYNC_ENABLED] = enabled
        }
    }

    suspend fun setServerUrl(url: String) {
        val cleaned = url.trim().trimEnd('/')
        if (cleaned.isBlank()) return
        context.dataStore.edit { prefs ->
            prefs[Keys.SERVER_URL] = cleaned
        }
    }

    suspend fun saveCloudAuth(
        serverUrl: String,
        token: String,
        userId: Long,
        name: String,
        username: String,
        email: String,
    ) {
        context.dataStore.edit { prefs ->
            prefs[Keys.SERVER_URL] = serverUrl.trim().trimEnd('/')
            prefs[Keys.AUTH_TOKEN] = token
            prefs[Keys.USER_ID] = userId
            prefs[Keys.USER_NAME] = name
            prefs[Keys.USERNAME] = username
            prefs[Keys.USER_EMAIL] = email
            if (prefs[Keys.AUTO_SYNC_ENABLED] == null) {
                prefs[Keys.AUTO_SYNC_ENABLED] = true
            }
        }
    }

    suspend fun clearCloudAuth() {
        context.dataStore.edit { prefs ->
            prefs[Keys.AUTH_TOKEN] = ""
            prefs[Keys.USER_ID] = 0L
            prefs[Keys.USER_NAME] = ""
            prefs[Keys.USERNAME] = ""
            prefs[Keys.USER_EMAIL] = ""
            prefs[Keys.UPLOADED_RECEIPT_UIDS] = emptySet()
        }
    }

    suspend fun updateLastSyncMillis(millis: Long) {
        context.dataStore.edit { prefs ->
            prefs[Keys.LAST_SYNC_MILLIS] = millis
        }
    }

    suspend fun addDeletedClientUid(uid: String) {
        if (uid.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = prefs[Keys.DELETED_CLIENT_UIDS] ?: emptySet()
            prefs[Keys.DELETED_CLIENT_UIDS] = current + uid
        }
    }

    suspend fun getDeletedClientUids(): Set<String> =
        context.dataStore.data.first()[Keys.DELETED_CLIENT_UIDS] ?: emptySet()

    suspend fun clearDeletedClientUids() {
        context.dataStore.edit { prefs ->
            prefs[Keys.DELETED_CLIENT_UIDS] = emptySet()
        }
    }

    suspend fun getUploadedReceiptUids(): Set<String> =
        context.dataStore.data.first()[Keys.UPLOADED_RECEIPT_UIDS] ?: emptySet()

    suspend fun markReceiptsUploaded(uids: Collection<String>) {
        if (uids.isEmpty()) return
        context.dataStore.edit { prefs ->
            val current = prefs[Keys.UPLOADED_RECEIPT_UIDS] ?: emptySet()
            prefs[Keys.UPLOADED_RECEIPT_UIDS] = current + uids
        }
    }

    suspend fun unmarkReceiptUploaded(uid: String) {
        if (uid.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = prefs[Keys.UPLOADED_RECEIPT_UIDS] ?: emptySet()
            prefs[Keys.UPLOADED_RECEIPT_UIDS] = current - uid
        }
    }
}
