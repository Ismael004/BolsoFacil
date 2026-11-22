package com.bolsofacil.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.bolsofacil.app.domain.model.AppThemeMode
import com.bolsofacil.app.ui.navigation.BolsoFacilNavHost
import com.bolsofacil.app.ui.theme.BolsoFacilTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val appContainer = (application as BolsoFacilApplication).container

        setContent {
            val themeMode by appContainer.preferencesManager.themeMode
                .collectAsStateWithLifecycle(initialValue = AppThemeMode.SYSTEM)

            BolsoFacilTheme(themeMode = themeMode) {
                BolsoFacilNavHost(container = appContainer)
            }
        }
    }
}
