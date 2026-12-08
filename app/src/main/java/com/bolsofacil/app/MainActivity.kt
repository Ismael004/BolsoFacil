package com.bolsofacil.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.bolsofacil.app.domain.model.AppThemeMode
import com.bolsofacil.app.ui.navigation.BolsoFacilNavHost
import com.bolsofacil.app.ui.theme.BolsoFacilTheme
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val appContainer = (application as BolsoFacilApplication).container

        setContent {
            val themeMode by appContainer.preferencesManager.themeMode
                .collectAsStateWithLifecycle(initialValue = AppThemeMode.SYSTEM)
            val cloudSession by appContainer.preferencesManager.cloudSession
                .collectAsStateWithLifecycle(initialValue = com.bolsofacil.app.data.local.CloudSessionInfo())

            // Sincronização automática contínua enquanto o app está aberto e conectado
            LaunchedEffect(cloudSession.isLoggedIn, cloudSession.autoSyncEnabled) {
                if (cloudSession.isLoggedIn && cloudSession.autoSyncEnabled) {
                    while (true) {
                        delay(60_000L)
                        appContainer.requestAutoSync(force = false)
                    }
                }
            }

            BolsoFacilTheme(themeMode = themeMode) {
                BolsoFacilNavHost(container = appContainer)
            }
        }
    }

    override fun onStart() {
        super.onStart()
        val appContainer = (application as BolsoFacilApplication).container
        appContainer.requestAutoSync(debounceMs = 400L, force = false)
    }
}
