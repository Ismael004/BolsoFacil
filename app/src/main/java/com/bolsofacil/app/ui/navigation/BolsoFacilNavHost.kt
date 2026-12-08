package com.bolsofacil.app.ui.navigation

import android.net.Uri
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.bolsofacil.app.AppContainer
import com.bolsofacil.app.ui.screens.addedit.AddEditTransactionScreen
import com.bolsofacil.app.ui.screens.addedit.AddEditTransactionViewModel
import com.bolsofacil.app.ui.screens.analytics.AnalyticsScreen
import com.bolsofacil.app.ui.screens.analytics.AnalyticsViewModel
import com.bolsofacil.app.ui.screens.categories.CategoriesScreen
import com.bolsofacil.app.ui.screens.categories.CategoriesViewModel
import com.bolsofacil.app.ui.screens.cloud.CloudHubViewModel
import com.bolsofacil.app.ui.screens.cloud.CloudSyncScreen
import com.bolsofacil.app.ui.screens.cloud.FamilyMobileScreen
import com.bolsofacil.app.ui.screens.cloud.FeedMobileScreen
import com.bolsofacil.app.ui.screens.dashboard.DashboardScreen
import com.bolsofacil.app.ui.screens.dashboard.DashboardViewModel
import com.bolsofacil.app.ui.screens.receipts.ReceiptGalleryScreen
import com.bolsofacil.app.ui.screens.receipts.ReceiptGalleryViewModel
import com.bolsofacil.app.ui.screens.receipts.ReceiptViewerScreen
import com.bolsofacil.app.ui.screens.settings.SettingsScreen
import com.bolsofacil.app.ui.screens.settings.SettingsViewModel
import com.bolsofacil.app.ui.screens.transactions.TransactionsScreen
import com.bolsofacil.app.ui.screens.transactions.TransactionsViewModel

@Composable
fun BolsoFacilNavHost(
    container: AppContainer,
) {
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentDestination = backStackEntry?.destination

    val topLevelRoutes = TopLevelTab.entries.map { it.route }.toSet()
    val showBottomBar = currentDestination?.route in topLevelRoutes

    val navigateToAddEdit: (Long?) -> Unit = { txId ->
        navController.navigate(AppRoutes.addEdit(txId))
    }

    val navigateToReceiptViewer: (String, String, String) -> Unit = { fileName, title, subtitle ->
        navController.navigate(AppRoutes.receiptViewer(fileName, title, subtitle))
    }

    val navigateToTab: (String) -> Unit = { route ->
        navController.navigate(route) {
            popUpTo(navController.graph.findStartDestination().id) {
                saveState = true
            }
            launchSingleTop = true
            restoreState = true
        }
    }

    val cloudHubVm: CloudHubViewModel = viewModel(
        factory = CloudHubViewModel.Factory(
            repository = container.repository,
            preferencesManager = container.preferencesManager,
            apiClient = container.apiClient,
            isAutoSyncingFlow = container.isAutoSyncing,
        ),
    )

    Scaffold(
        bottomBar = {
            if (showBottomBar) {
                NavigationBar {
                    TopLevelTab.entries.forEach { tab ->
                        val selected = currentDestination?.hierarchy?.any { it.route == tab.route } == true
                        NavigationBarItem(
                            selected = selected,
                            onClick = { navigateToTab(tab.route) },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) },
                        )
                    }
                }
            }
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(bottom = innerPadding.calculateBottomPadding()),
        ) {
            NavHost(
                navController = navController,
                startDestination = AppRoutes.DASHBOARD,
            ) {
                composable(AppRoutes.DASHBOARD) {
                    val vm: DashboardViewModel = viewModel(
                        factory = DashboardViewModel.Factory(
                            repository = container.repository,
                            preferencesManager = container.preferencesManager,
                        ),
                    )
                    DashboardScreen(
                        viewModel = vm,
                        getReceiptFile = container.receiptStorageManager::getReceiptFile,
                        onAddTransaction = { navigateToAddEdit(null) },
                        onEditTransaction = { id -> navigateToAddEdit(id) },
                        onViewAllTransactions = { navigateToTab(AppRoutes.TRANSACTIONS) },
                        onOpenReceipt = navigateToReceiptViewer,
                    )
                }

                composable(AppRoutes.TRANSACTIONS) {
                    val vm: TransactionsViewModel = viewModel(
                        factory = TransactionsViewModel.Factory(
                            repository = container.repository,
                            preferencesManager = container.preferencesManager,
                        ),
                    )
                    TransactionsScreen(
                        viewModel = vm,
                        getReceiptFile = container.receiptStorageManager::getReceiptFile,
                        onAddTransaction = { navigateToAddEdit(null) },
                        onEditTransaction = { id -> navigateToAddEdit(id) },
                        onOpenReceipt = navigateToReceiptViewer,
                    )
                }

                composable(AppRoutes.FAMILY) {
                    FamilyMobileScreen(
                        viewModel = cloudHubVm,
                        onOpenCloudSync = { navController.navigate(AppRoutes.CLOUD_SYNC) },
                    )
                }

                composable(AppRoutes.FEED) {
                    FeedMobileScreen(
                        viewModel = cloudHubVm,
                        onOpenCloudSync = { navController.navigate(AppRoutes.CLOUD_SYNC) },
                    )
                }

                composable(AppRoutes.SETTINGS) {
                    val vm: SettingsViewModel = viewModel(
                        factory = SettingsViewModel.Factory(
                            repository = container.repository,
                            preferencesManager = container.preferencesManager,
                            onBudgetChangedSync = {
                                container.requestAutoSync(debounceMs = 1_200L, force = true)
                            },
                        ),
                    )
                    SettingsScreen(
                        viewModel = vm,
                        onOpenCloudSync = { navController.navigate(AppRoutes.CLOUD_SYNC) },
                        onOpenAnalytics = { navController.navigate(AppRoutes.ANALYTICS) },
                        onOpenCategories = { navController.navigate(AppRoutes.CATEGORIES) },
                        onOpenReceiptGallery = { navController.navigate(AppRoutes.RECEIPT_GALLERY) },
                    )
                }

                composable(AppRoutes.ANALYTICS) {
                    val vm: AnalyticsViewModel = viewModel(
                        factory = AnalyticsViewModel.Factory(repository = container.repository),
                    )
                    AnalyticsScreen(viewModel = vm)
                }

                composable(AppRoutes.CLOUD_SYNC) {
                    CloudSyncScreen(
                        viewModel = cloudHubVm,
                        onNavigateBack = { navController.popBackStack() },
                    )
                }

                composable(
                    route = AppRoutes.ADD_EDIT,
                    arguments = listOf(
                        navArgument("transactionId") {
                            type = NavType.LongType
                            defaultValue = -1L
                        },
                    ),
                ) { entry ->
                    val rawId = entry.arguments?.getLong("transactionId") ?: -1L
                    val transactionId = if (rawId > 0L) rawId else null
                    val vm: AddEditTransactionViewModel = viewModel(
                        factory = AddEditTransactionViewModel.Factory(
                            transactionId = transactionId,
                            repository = container.repository,
                            receiptStorageManager = container.receiptStorageManager,
                        ),
                    )
                    AddEditTransactionScreen(
                        viewModel = vm,
                        onNavigateBack = { navController.popBackStack() },
                        onOpenReceipt = navigateToReceiptViewer,
                    )
                }

                composable(AppRoutes.CATEGORIES) {
                    val vm: CategoriesViewModel = viewModel(
                        factory = CategoriesViewModel.Factory(repository = container.repository),
                    )
                    CategoriesScreen(
                        viewModel = vm,
                        onNavigateBack = { navController.popBackStack() },
                    )
                }

                composable(AppRoutes.RECEIPT_GALLERY) {
                    val vm: ReceiptGalleryViewModel = viewModel(
                        factory = ReceiptGalleryViewModel.Factory(
                            repository = container.repository,
                            receiptStorageManager = container.receiptStorageManager,
                        ),
                    )
                    ReceiptGalleryScreen(
                        viewModel = vm,
                        onNavigateBack = { navController.popBackStack() },
                        onOpenReceipt = navigateToReceiptViewer,
                    )
                }

                composable(
                    route = AppRoutes.RECEIPT_VIEWER,
                    arguments = listOf(
                        navArgument("fileName") { type = NavType.StringType },
                        navArgument("title") {
                            type = NavType.StringType
                            defaultValue = "Comprovante"
                        },
                        navArgument("subtitle") {
                            type = NavType.StringType
                            defaultValue = ""
                        },
                    ),
                ) { entry ->
                    val fileName = Uri.decode(entry.arguments?.getString("fileName").orEmpty())
                    val title = Uri.decode(entry.arguments?.getString("title").orEmpty())
                    val subtitle = Uri.decode(entry.arguments?.getString("subtitle").orEmpty())
                    ReceiptViewerScreen(
                        fileName = fileName,
                        title = title,
                        subtitle = subtitle,
                        receiptStorageManager = container.receiptStorageManager,
                        onNavigateBack = { navController.popBackStack() },
                    )
                }
            }
        }
    }
}
