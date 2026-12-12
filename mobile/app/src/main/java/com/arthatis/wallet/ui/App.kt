package com.arthatis.wallet.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.ui.platform.LocalContext
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import com.arthatis.wallet.AppViewModel
import com.arthatis.wallet.Route

@Composable
fun ArthatisApp(vm: AppViewModel, pickBackup: () -> Unit) {
    val settings by vm.settings.collectAsState()
    val stack by vm.stack.collectAsState()
    val tab by vm.tab.collectAsState()
    val snack by vm.snack.collectAsState()
    val host = remember { SnackbarHostState() }
    val route = stack.last()

    LaunchedEffect(snack) {
        val m = snack ?: return@LaunchedEffect
        val result = host.showSnackbar(m.text, m.action, duration = SnackbarDuration.Short)
        if (result == SnackbarResult.ActionPerformed) m.onAction?.invoke()
        vm.snackShown()
    }
    EmailConflictDialogs(vm)
    BackHandler(stack.size > 1 || (route == Route.Main && tab != Tab.Home)) {
        if (stack.size > 1) vm.back() else vm.selectTab(Tab.Home)
    }

    // System bar icons follow the app's own theme (not just the system's), for gesture and 3-button navigation alike.
    val activity = androidx.activity.compose.LocalActivity.current as? ComponentActivity
    val dark = when (settings.theme) { "dark" -> true; "light" -> false; else -> isSystemInDarkTheme() }
    DisposableEffect(dark) {
        activity?.enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT) { dark },
            navigationBarStyle = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT) { dark },
        )
        // No translucent scrim behind the 3-button bar: the app draws its own surface edge to edge.
        if (android.os.Build.VERSION.SDK_INT >= 29) activity?.window?.isNavigationBarContrastEnforced = false
        onDispose { }
    }

    ArthatisTheme(settings.theme, settings.lang) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Scaffold(
                containerColor = MaterialTheme.colorScheme.surface,
                snackbarHost = { SnackbarHost(host) },
                bottomBar = { if (route == Route.Main) NavBar(tab, vm::selectTab) },
            ) { padding ->
                // Scrolling pages draw edge to edge down to the bottom (behind the nav bar / gesture bar) and reserve that
                // space at the end of their content instead, so nothing is clipped by a padded box above the bar.
                // Screens with controls pinned to the bottom (keypad, chat input, onboarding buttons) keep the inset padding.
                val pinned = route is Route.AddTx || route is Route.Revalue || route is Route.Transfer || route == Route.Chat || route == Route.Welcome || route == Route.Onboarding || route == Route.Restore || route == Route.Loading
                val navInset = androidx.compose.foundation.layout.WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
                val pageBottom = when { route == Route.Main -> padding.calculateBottomPadding(); pinned -> 0.dp; else -> navInset }
                androidx.compose.runtime.CompositionLocalProvider(LocalPageBottom provides pageBottom) {
                // Room for the keyboard, measured directly: how far the keyboard reaches up into this box. imePadding() alone
                // came out as 0 here (the keyboard insets were already consumed above), so fields at the bottom of a page
                // (opening balance in Add wallet) stayed hidden behind the keyboard.
                val density = androidx.compose.ui.platform.LocalDensity.current
                val windowHeight = androidx.compose.ui.platform.LocalView.current.rootView.height
                val imeTop = windowHeight - androidx.compose.foundation.layout.WindowInsets.ime.getBottom(density)
                var boxBottom by remember { androidx.compose.runtime.mutableIntStateOf(windowHeight) }
                val keyboard = with(density) { (boxBottom - imeTop).coerceAtLeast(0).toDp() }
                Box(
                    Modifier.fillMaxSize().statusBarsPadding().then(if (pinned) Modifier.navigationBarsPadding() else Modifier)
                        .onGloballyPositioned { boxBottom = (it.positionInWindow().y + it.size.height).toInt() }
                        .padding(bottom = keyboard)
                        .consumeWindowInsets(androidx.compose.foundation.layout.WindowInsets.ime),
                ) {
                    Crossfade(route to tab, label = "route") { (r, t) ->
                        when (r) {
                            Route.Loading -> LoadingScreen(vm)
                            Route.Welcome -> WelcomeScreen(vm)
                            Route.Restore -> RestoreScreen(vm, pickBackup)
                            Route.Onboarding -> OnboardingScreen(vm)
                            Route.Main -> when (t) {
                                Tab.Home -> HomeScreen(vm)
                                Tab.Wallets -> WalletsScreen(vm)
                                Tab.Transactions -> TransactionsScreen(vm)
                                Tab.Bareng -> BarengScreen(vm)
                                Tab.Settings -> SettingsScreen(vm)
                            }
                            is Route.WalletDetail -> WalletDetailScreen(vm, r.id)
                            is Route.AddTx -> AddTxScreen(vm, r)
                            Route.Receipt -> ReceiptScreen(vm)
                            Route.AddWallet -> AddWalletScreen(vm)
                            is Route.AddSubWallet -> AddWalletScreen(vm, parentId = r.parentId)
                            is Route.Revalue -> RevalueScreen(vm, r.walletId)
                            is Route.Transfer -> AddTxScreen(vm, Route.AddTx(walletId = r.fromId, kind = com.arthatis.wallet.core.EntryKind.transfer))
                            Route.Chat -> ChatScreen(vm)
                            is Route.BarengDetail -> BarengDetailScreen(vm, r.id)
                            Route.BarengCreate -> BarengCreateScreen(vm)
                            is Route.Invite -> InviteScreen(vm, r.id)
                            Route.BarengJoin -> BarengJoinScreen(vm)
                            Route.Security -> SecurityScreen(vm)
                            Route.DataBackup -> DataBackupScreen(vm, pickBackup)
                            Route.ImportPreview -> ImportPreviewScreen(vm)
                            Route.ServerSettings -> ServerSettingsScreen(vm)
                            Route.Recurring -> RecurringScreen(vm)
                            is Route.EditWallet -> AddWalletScreen(vm, r.id)
                            is Route.RecurringForm -> RecurringFormScreen(vm, r.id)
                            Route.Categories -> CategoriesScreen(vm)
                            is Route.CategoryForm -> CategoryFormScreen(vm, r)
                            Route.Currencies -> CurrencyScreen(vm)
                            Route.AiSettings -> AiSettingsScreen(vm)
                            Route.Budgets -> BudgetsScreen(vm)
                            Route.LinkWeb -> LinkWebScreen(vm)
                            Route.Report -> ReportScreen(vm)
                            Route.EmailSync -> EmailSyncScreen(vm)
                            Route.EmailDrafts -> EmailDraftsScreen(vm)
                        }
                    }
                }
                }
            }
        }
    }
}
