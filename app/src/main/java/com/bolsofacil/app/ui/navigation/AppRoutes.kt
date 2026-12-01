package com.bolsofacil.app.ui.navigation

import android.net.Uri
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.ui.graphics.vector.ImageVector

enum class TopLevelTab(
    val route: String,
    val label: String,
    val icon: ImageVector,
) {
    DASHBOARD("dashboard", "Início", Icons.Rounded.Home),
    TRANSACTIONS("transactions", "Extrato", Icons.AutoMirrored.Rounded.ReceiptLong),
    FAMILY("family", "Família", Icons.Rounded.Groups),
    FEED("feed", "Feed", Icons.Rounded.AutoAwesome),
    SETTINGS("settings", "Mais", Icons.Rounded.MoreHoriz),
}

object AppRoutes {
    const val DASHBOARD = "dashboard"
    const val TRANSACTIONS = "transactions"
    const val FAMILY = "family"
    const val FEED = "feed"
    const val SETTINGS = "settings"

    const val ANALYTICS = "analytics"
    const val CLOUD_SYNC = "cloud_sync"
    const val ADD_EDIT = "add_edit?transactionId={transactionId}"
    const val CATEGORIES = "categories"
    const val RECEIPT_GALLERY = "receipt_gallery"
    const val RECEIPT_VIEWER = "receipt_viewer/{fileName}?title={title}&subtitle={subtitle}"

    fun addEdit(transactionId: Long? = null): String =
        if (transactionId != null) "add_edit?transactionId=$transactionId" else "add_edit"

    fun receiptViewer(fileName: String, title: String, subtitle: String): String =
        "receipt_viewer/${Uri.encode(fileName)}?title=${Uri.encode(title)}&subtitle=${Uri.encode(subtitle)}"
}
