package com.arthatis.wallet.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.size
import androidx.compose.ui.zIndex
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.material.icons.rounded.DragIndicator
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import com.arthatis.wallet.core.isInvestment
import androidx.compose.material.icons.rounded.SwapVert
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.DocumentScanner
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.arthatis.wallet.AppViewModel
import com.arthatis.wallet.Route
import com.arthatis.wallet.bareng.GroupSummary
import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Sign
import com.arthatis.wallet.core.Tx
import com.arthatis.wallet.core.Wallet
import com.arthatis.wallet.core.dayOf
import com.arthatis.wallet.core.formatMinor
import com.arthatis.wallet.core.formatCompact
import com.arthatis.wallet.core.isCredit
import com.arthatis.wallet.core.monthBounds
import com.arthatis.wallet.core.periodFlow
import com.arthatis.wallet.core.totalBalance
import com.arthatis.wallet.core.walletBalance
import com.arthatis.wallet.data.Ledger
import com.arthatis.wallet.data.ServerMode
import java.time.LocalDate
import java.time.ZoneOffset

/** Second line of a wallet card. The currency already shows in the amount, so cash wallets have none. */
@Composable
fun walletMeta(w: Wallet, ledger: Ledger? = null): String? = when (w.kind) {
    com.arthatis.wallet.core.WalletKind.investasi -> {
        val parent = ledger?.wallet(w.parentId)
        val subs = ledger?.subsOf(w)?.size ?: 0
        when {
            parent != null -> tr("Sub-dompet ${parent.name}", "${parent.name} sub-wallet")
            subs > 0 -> walletKindLabel(w.kind) + " · " + tr("$subs sub-dompet", if (subs == 1) "1 sub-wallet" else "$subs sub-wallets")
            else -> walletKindLabel(w.kind)
        }
    }
    com.arthatis.wallet.core.WalletKind.kartu -> {
        val limit = w.creditLimitMinor?.takeIf { it > 0 }
        if (limit == null || ledger == null) walletKindLabel(w.kind)
        else {
            val left = limit + walletBalance(w, ledger.txs).coerceAtMost(0)
            "${walletKindLabel(w.kind)} · " + tr("sisa limit ${formatCompact(left, w.currency)}", "${formatCompact(left, w.currency)} limit left")
        }
    }
    else -> null
}

@Composable
fun lastUsed(w: Wallet, ledger: Ledger): String? {
    val ids = setOf(w.id) + ledger.subsOf(w).map { it.id }
    val last = ledger.liveTxs.firstOrNull { it.walletId in ids || it.toWalletId in ids } ?: return null
    val day = dayOf(last.occurredAt)
    return if (day == LocalDate.now(ZoneOffset.UTC)) tr("Terakhir dipakai hari ini", "Last used today") else "${tr("Terakhir dipakai", "Last used")} ${shortDate(day)}"
}

@Composable
fun TxList(txs: List<Tx>, ledger: Ledger, vm: AppViewModel, walletId: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        txs.forEach { tx ->
            val cat = ledger.category(tx.categoryId)
            TxRow(txTitle(tx, ledger), txSupporting(tx, ledger), txAmount(tx, ledger, walletId), tx.kind == EntryKind.income, categoryIcon(cat, tx.kind == EntryKind.transfer)) { vm.go(Route.AddTx(editId = tx.id)) }
        }
    }
}

/** Shown when the server refuses this vault: hosted vault awaiting activation (ID + QR + pay link), or suspended. Local data is untouched. */
@Composable
fun AccessCard(vm: AppViewModel) {
    val blocked by vm.blocked.collectAsState()
    val status by vm.vaultStatus.collectAsState()
    val en = vm.prefs.language == "en"
    // Late but within the grace period: sync still works; say until when, with a renew button.
    if (blocked == null) {
        val st = status?.takeIf { it.inGrace && it.graceUntil != null } ?: return
        val context = androidx.compose.ui.platform.LocalContext.current
        val scheme = MaterialTheme.colorScheme
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Radius.medium)).background(scheme.tertiaryContainer).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(tr("Masa aktif sudah habis", "Your access has ended"), style = MaterialTheme.typography.titleSmall, color = scheme.onTertiaryContainer)
            Text(tr("Sinkron masih berjalan sampai ${accessDate(st.graceUntil!!, en)}. Perpanjang sebelum itu supaya tidak terputus.", "Sync keeps working until ${accessDate(st.graceUntil!!, en)}. Renew before then so it doesn't stop."), style = MaterialTheme.typography.bodyMedium, color = scheme.onTertiaryContainer)
            st.payLink?.let { link -> AppButton(tr("Perpanjang", "Renew"), { vm.openPayment(context, link) }, size = BtnSize.S) }
        }
        return
    }
    val reason = blocked ?: return
    // Waiting for a payment: check again by itself, often right after the payment page was opened, then every minute.
    if (reason == "payment_required") LaunchedEffect(Unit) {
        while (true) {
            val recent = System.currentTimeMillis() - vm.payOpenedAt < 10 * 60_000
            kotlinx.coroutines.delay(if (recent) 15_000 else 60_000)
            vm.runSync()
        }
    }
    val context = androidx.compose.ui.platform.LocalContext.current
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    val scheme = MaterialTheme.colorScheme
    val copied = tr("ID vault disalin.", "Vault ID copied.")
    if (reason == "suspended") {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Radius.medium)).background(scheme.errorContainer).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(tr("Akses ditangguhkan", "Access suspended"), style = MaterialTheme.typography.titleSmall, color = scheme.onErrorContainer)
            Text(tr("Admin server menangguhkan vault ini, jadi sinkron berhenti. Data di HP ini tetap utuh dan bisa diekspor.", "The server admin suspended this vault, so sync has stopped. Data on this phone is intact and can be exported."), style = MaterialTheme.typography.bodySmall, color = scheme.onErrorContainer)
        }
        return
    }
    val id = status?.vaultId ?: vm.prefs.vaultId ?: ""
    val payLink = status?.payLink ?: status?.payUrl?.let { "$it${if (it.contains('?')) "&" else "?"}v=${android.net.Uri.encode(id)}" }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Radius.medium)).background(scheme.tertiaryContainer).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(tr("Menunggu aktivasi", "Awaiting activation"), style = MaterialTheme.typography.titleSmall, color = scheme.onTertiaryContainer)
        Text(tr("Server ini berbayar. Sinkron dijeda sampai vault-mu diaktifkan. Aplikasi tetap bisa dipakai offline dan datamu aman di HP.", "This server is paid. Sync is paused until your vault is activated. The app still works offline and your data is safe on the phone."), style = MaterialTheme.typography.bodySmall, color = scheme.onTertiaryContainer)
        status?.deleteAt?.let { Text(tr("Data di server dihapus pada ${accessDate(it, en)} kalau belum diperpanjang. Data di HP ini tidak ikut terhapus.", "Data on the server is deleted on ${accessDate(it, en)} unless you renew. Data on this phone stays."), style = MaterialTheme.typography.bodySmall, color = scheme.onTertiaryContainer) }
        Text(tr("ID vault", "Vault ID"), style = MaterialTheme.typography.labelSmall, color = scheme.onTertiaryContainer)
        Text(id, style = MaterialTheme.typography.bodyMedium, color = scheme.onTertiaryContainer)
        if (payLink != null) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { QrCode(payLink, 140.dp) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (payLink != null) AppButton(tr("Buka halaman bayar", "Open payment page"), { vm.openPayment(context, payLink) }, size = BtnSize.S)
            AppButton(tr("Salin ID", "Copy ID"), { clipboard.setText(androidx.compose.ui.text.AnnotatedString(id)); vm.say(copied) }, style = BtnStyle.Outlined, size = BtnSize.S)
            AppButton(tr("Periksa lagi", "Check again"), { vm.runSync() }, style = BtnStyle.Text, size = BtnSize.S)
        }
    }
}

/** M01 / M01b / M01c / M01d / M02. Tablet (≥ 600 dp) uses 2 columns. */
@Composable
fun HomeScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    val rates by vm.rates.collectAsState()
    val settings by vm.settings.collectAsState()
    val offline by vm.offline.collectAsState()
    val blockedReason by vm.blocked.collectAsState()
    val groups by vm.groups.collectAsState()
    LaunchedEffect(settings.connected) { vm.loadGroups() }
    val currency = ledger.profile?.primaryCurrency ?: "IDR"
    val name = ledger.profile?.name ?: ""
    val today = LocalDate.now(ZoneOffset.UTC)
    val (from, until) = monthBounds(today)
    val flow = periodFlow(ledger.liveTxs, ledger.liveWallets.associateBy { it.id }, currency, rates, from, until)
    val total = totalBalance(ledger.liveWallets, ledger.txs, currency, rates)
    var filter by remember { mutableStateOf(0) }
    var dialOpen by remember { mutableStateOf(false) }

    val chip = when {
        blockedReason == "payment_required" -> tr("Menunggu aktivasi", "Awaiting activation")
        blockedReason == "suspended" -> tr("Ditangguhkan", "Suspended")
        settings.connected && !offline -> tr("Tersinkron", "Synced")
        settings.connected -> tr("Offline · menunggu sinkron", "Offline · waiting to sync")
        else -> tr("Offline · data lokal", "Offline · local data")
    }

    BoxWithConstraints(Modifier.fillMaxSize()) {
        val wide = maxWidth >= 600.dp
        Page {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(if (name.isBlank()) tr("Halo", "Hello") else tr("Halo, $name", "Hello, $name"), style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
                    Hint(dateTitle(today))
                }
                Ollie(Pose.Wave, 40.dp)
            }
            AccessCard(vm)
            val emailDrafts by vm.emailDrafts.collectAsState()
            LaunchedEffect(Unit) { vm.loadEmailDrafts() }
            if (emailDrafts.isNotEmpty()) AppCard(onClick = { vm.go(Route.EmailDrafts) }, padding = 16.dp) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    androidx.compose.material3.Icon(Icons.Rounded.Email, null, tint = MaterialTheme.colorScheme.primary)
                    Column(Modifier.weight(1f)) {
                        Text(tr("${emailDrafts.size} transaksi dari email menunggu", "${emailDrafts.size} transactions from email waiting"), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                        Hint(tr("Ketuk untuk periksa dan konfirmasi.", "Tap to review and confirm."))
                    }
                }
            }
            BalanceHero(
                total = total?.let { formatMinor(it, currency) } ?: "—",
                subtitle = if (total == null) tr("Kurs belum tersedia. Ketuk Pengaturan → Mata uang & kurs.", "Rates unavailable. Open Settings → Currency & rates.") else null,
                statusChip = chip,
                incomeLabel = tr("Masuk", "Income"), income = flow?.let { formatMinor(it.incomeMinor, currency, Sign.Plus) } ?: "—",
                expenseLabel = tr("Keluar", "Expense"), expense = flow?.let { formatMinor(it.expenseMinor, currency, Sign.Minus) } ?: "—",
            )
            if (!wide) ChipRow {
                AppChip(tr("Semua", "All"), filter == 0, { filter = 0 })
                AppChip(tr("Pribadi", "Personal"), filter == 1, { filter = 1 })
                AppChip("Bareng", filter == 2, { filter = 2 })
            }
            SectionTitle(tr("Dompet", "Wallets"), tr("Lihat semua", "See all"), { vm.selectTab(Tab.Wallets) })
            // Phones show the first two cash/investment wallets in the user's order (Dompet → Atur urutan); tablets show all.
            val shown = if (wide) ledger.topWallets else com.arthatis.wallet.core.homeWallets(ledger.topWallets, 2)
            if (filter != 2) WalletGrid(shown, ledger, vm, wide)
            if (filter != 1) groups.filter { it.status == "active" }.forEach { g -> SharedAsWallet(g, vm) }
            AppButton(tr("Tambah dompet", "Add wallet"), { vm.go(Route.AddWallet) }, Modifier.fillMaxWidth(), style = BtnStyle.Outlined, icon = Icons.Rounded.Add)
            SectionTitle(tr("Transaksi terbaru", "Recent transactions"), if (ledger.liveTxs.isEmpty()) null else tr("Lihat semua", "See all"), { vm.selectTab(Tab.Transactions) })
            if (ledger.liveTxs.isEmpty()) {
                EmptyState(Pose.Sleepy, tr("Belum ada transaksi", "No transactions yet"), tr("Catatan pertamamu akan muncul di sini. Mulai dari yang kecil — kopi pagi tadi, misalnya.", "Your first entry will show up here. Start small — this morning's coffee, perhaps."), action = tr("Tambah transaksi pertama", "Add your first transaction"), onAction = { vm.go(Route.AddTx()) })
            } else TxList(ledger.liveTxs.take(if (wide) 5 else 3), ledger, vm)
        }
        if (dialOpen) Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.scrim.copy(alpha = 0.32f)).clickable(interactionSource = null, indication = null) { dialOpen = false })
        SpeedDialFab(
            actions = listOf(
                DialAction(tr("Tambah manual", "Add manually"), Icons.Rounded.Edit) { vm.go(Route.AddTx()) },
                DialAction("Chat AI", Icons.Rounded.AutoAwesome) { vm.go(Route.Chat) },
                DialAction(tr("Foto struk", "Receipt photo"), Icons.Rounded.CameraAlt) { vm.go(Route.Receipt) },
            ),
            open = dialOpen, onOpenChange = { dialOpen = it }, modifier = Modifier.align(Alignment.BottomEnd).padding(bottom = LocalPageBottom.current).padding(16.dp),
        )
    }
}

@Composable
private fun WalletGrid(wallets: List<Wallet>, ledger: Ledger, vm: AppViewModel, wide: Boolean) {
    val items: @Composable (Wallet) -> Unit = { w ->
        WalletCard(w.name, walletMeta(w, ledger), lastUsed(w, ledger), formatMinor(ledger.totalOf(w), w.currency), walletIcon(w), tint = walletTint(w)) { vm.go(Route.WalletDetail(w.id)) }
    }
    if (wide) wallets.chunked(2).forEach { pair ->
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { pair.forEach { Column(Modifier.weight(1f)) { items(it) } }; if (pair.size == 1) Column(Modifier.weight(1f)) {} }
    } else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { wallets.forEach { items(it) } }
}

@Composable
private fun SharedAsWallet(g: GroupSummary, vm: AppViewModel) {
    val meta = g.meta ?: return
    // A shared wallet always shows how much it holds (contributions minus withdrawals); "—" only until the totals load.
    val totals by vm.groupTotals.collectAsState()
    val amount = totals[g.id]?.let { formatMinor(it, meta.currency) } ?: "—"
    WalletCard(meta.name, tr("Bareng · ${meta.currency}", "Shared · ${meta.currency}"), tr("${g.memberCount} anggota", if (g.memberCount == 1) "1 member" else "${g.memberCount} members"), amount, iconFor("wallet"), shared = true) { vm.go(Route.BarengDetail(g.id)) }
}

/**
 * Dompet tab: the full list in the user's order. "Atur urutan" switches to an edit mode where each wallet is dragged
 * up or down by its handle; Selesai saves the order (synced through `Wallet.position`).
 */
@Composable
fun WalletsScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    var arranging by remember { mutableStateOf(false) }
    val order = remember { androidx.compose.runtime.mutableStateListOf<Wallet>() }
    fun finish() { vm.saveWalletOrder(order.toList()); arranging = false }
    Column(Modifier.fillMaxSize()) {
        TopBar(if (arranging) tr("Atur urutan", "Arrange") else tr("Dompet", "Wallets"), actions = {
            if (arranging) AppButton(tr("Selesai", "Done"), { finish() }, style = BtnStyle.Text, size = BtnSize.S)
            else {
                if (ledger.topWallets.size > 1) AppIconButton(Icons.Rounded.SwapVert, { order.clear(); order.addAll(ledger.topWallets); arranging = true }, description = tr("Atur urutan", "Arrange"))
                AppIconButton(Icons.Rounded.Add, { vm.go(Route.AddWallet) }, description = tr("Tambah dompet", "Add wallet"))
            }
        })
        if (arranging) {
            androidx.activity.compose.BackHandler { finish() }
            Page { WalletOrderList(order, ledger) }
        } else Page(center = ledger.topWallets.isEmpty()) {
            if (ledger.topWallets.isEmpty()) EmptyState(Pose.Sleepy, tr("Belum ada dompet", "No wallets yet"), tr("Tambahkan dompet pertamamu.", "Add your first wallet."), action = tr("Tambah dompet", "Add wallet"), onAction = { vm.go(Route.AddWallet) })
            // Sub-wallets live inside their investment wallet (open it to see them); the card shows the whole amount.
            ledger.topWallets.forEach { w ->
                WalletCard(w.name, walletMeta(w, ledger), lastUsed(w, ledger), formatMinor(ledger.totalOf(w), w.currency), walletIcon(w), tint = walletTint(w)) { vm.go(Route.WalletDetail(w.id)) }
            }
            if (ledger.liveWallets.size > 1) AppButton(tr("Transfer antar dompet", "Transfer between wallets"), { vm.go(Route.Transfer(null)) }, Modifier.fillMaxWidth(), style = BtnStyle.Tonal, icon = Icons.Rounded.SwapHoriz)
        }
    }
}

/** Edit mode of the Dompet tab: drag a wallet by its handle (right of the card); it swaps with a neighbour once dragged past half of it. */
@Composable
private fun WalletOrderList(order: androidx.compose.runtime.snapshots.SnapshotStateList<Wallet>, ledger: Ledger) {
    val haptics = androidx.compose.ui.platform.LocalHapticFeedback.current
    val gap = with(androidx.compose.ui.platform.LocalDensity.current) { 16.dp.toPx() }
    val heights = remember { mutableMapOf<String, Int>() }
    var dragging by remember { mutableStateOf<String?>(null) }
    var offset by remember { mutableStateOf(0f) }
    Hint(tr("Tahan dan geser ikon ⋮⋮ untuk memindahkan dompet. Dua dompet teratas (selain kartu kredit) tampil di Beranda.", "Hold and drag the ⋮⋮ handle to move a wallet. The top two wallets (other than credit cards) show on Home."))
    order.forEach { w ->
        androidx.compose.runtime.key(w.id) {
            val lifted = dragging == w.id
            Row(
                Modifier.fillMaxWidth()
                    .zIndex(if (lifted) 1f else 0f)
                    .graphicsLayer { translationY = if (lifted) offset else 0f; shadowElevation = if (lifted) 12f else 0f; shape = RoundedCornerShape(Radius.medium); clip = false }
                    .onSizeChanged { heights[w.id] = it.height },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                WalletCard(w.name, walletMeta(w, ledger), null, formatMinor(ledger.totalOf(w), w.currency), walletIcon(w), Modifier.weight(1f), tint = walletTint(w))
                Box(
                    Modifier.size(40.dp, 56.dp).pointerInput(w.id) {
                        detectDragGestures(
                            onDragStart = { dragging = w.id; offset = 0f; haptics.performHapticFeedback(androidx.compose.ui.hapticfeedback.HapticFeedbackType.LongPress) },
                            onDragEnd = { dragging = null; offset = 0f },
                            onDragCancel = { dragging = null; offset = 0f },
                        ) { change, amount ->
                            change.consume()
                            offset += amount.y
                            val i = order.indexOfFirst { it.id == w.id }
                            if (offset > 0 && i < order.lastIndex) {
                                val step = (heights[order[i + 1].id] ?: 0) + gap
                                if (offset > step / 2) { order.add(i + 1, order.removeAt(i)); offset -= step; haptics.performHapticFeedback(androidx.compose.ui.hapticfeedback.HapticFeedbackType.TextHandleMove) }
                            } else if (offset < 0 && i > 0) {
                                val step = (heights[order[i - 1].id] ?: 0) + gap
                                if (-offset > step / 2) { order.add(i - 1, order.removeAt(i)); offset += step; haptics.performHapticFeedback(androidx.compose.ui.hapticfeedback.HapticFeedbackType.TextHandleMove) }
                            }
                        }
                    },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Rounded.DragIndicator, tr("Geser ${w.name}", "Drag ${w.name}"), tint = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
        }
    }
}

/** M03 */
@Composable
fun WalletDetailScreen(vm: AppViewModel, id: String) {
    val ledger by vm.ledger.collectAsState()
    val rates by vm.rates.collectAsState()
    val wallet = ledger.wallet(id)
    if (wallet == null || wallet.deletedAt != null) { LaunchedEffect(Unit) { vm.back() }; return }
    val today = LocalDate.now(ZoneOffset.UTC)
    val (from, until) = monthBounds(today)
    val prev = monthBounds(today.minusMonths(1))
    // An investment wallet with sub-wallets counts them too: its figures and list cover the whole wallet.
    val subs = ledger.subsOf(wallet)
    val parent = ledger.wallet(wallet.parentId)
    val canSplit = com.arthatis.wallet.core.canHaveSubWallets(wallet)
    val map = (listOf(wallet) + subs).associateBy { it.id }
    val cur = periodFlow(ledger.liveTxs.filter { it.walletId in map || it.toWalletId in map }, map, wallet.currency, rates, from, until)
    val old = periodFlow(ledger.liveTxs.filter { it.walletId in map || it.toWalletId in map }, map, wallet.currency, rates, prev.first, prev.second)
    val txs = ledger.liveTxs.filter { it.walletId in map || it.toWalletId in map }
    val total = ledger.totalOf(wallet)
    val month = java.time.format.DateTimeFormatter.ofPattern("MMM", locale()).format(today)
    var dialOpen by remember { mutableStateOf(false) }
    val lastMo = tr("bln lalu", "last mo.")
    fun delta(now: Long?, before: Long?): String? {
        if (now == null || before == null || before == 0L) return null
        val pct = (now - before) * 100.0 / before
        return "${if (pct >= 0) "+" else "−"}${"%.1f".format(kotlin.math.abs(pct)).replace('.', ',')}% vs $lastMo"
    }
    Box(Modifier.fillMaxSize()) {
    Column(Modifier.fillMaxSize()) {
        TopBar(wallet.name, onBack = { vm.back() }, actions = { AppIconButton(Icons.Rounded.Edit, { vm.go(Route.EditWallet(wallet.id)) }, description = if (parent != null) tr("Ubah sub-dompet", "Edit sub-wallet") else tr("Ubah dompet", "Edit wallet")) })
        Page {
            AppCard(padding = 20.dp) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Hint(tr("Saldo ${wallet.name}", "${wallet.name} balance"))
                    FitAmount(formatMinor(total, wallet.currency), style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onSurface)
                    walletMeta(wallet, ledger)?.let { Hint(it) }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                StatCard(tr("Masuk $month", "Income $month"), formatMinor(cur?.incomeMinor ?: 0, wallet.currency), delta(cur?.incomeMinor, old?.incomeMinor), Modifier.weight(1f))
                StatCard(tr("Keluar $month", "Expense $month"), formatMinor(cur?.expenseMinor ?: 0, wallet.currency), delta(cur?.expenseMinor, old?.expenseMinor), Modifier.weight(1f))
            }
            if (canSplit) SubWalletSection(wallet, subs, total, ledger, vm)
            SectionTitle(tr("Transaksi ${wallet.name}", "${wallet.name} transactions"))
            if (txs.isEmpty()) EmptyState(Pose.Sleepy, tr("Belum ada transaksi", "No transactions yet"), tr("Transaksi di dompet ini akan muncul di sini.", "Transactions in this wallet will show up here."), ollieSize = 96.dp) else TxList(txs, ledger, vm, wallet.id)
        }
    }
        // One FAB for both actions, like Home.
        if (dialOpen) Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.scrim.copy(alpha = 0.32f)).clickable(interactionSource = null, indication = null) { dialOpen = false })
        SpeedDialFab(
            actions = listOfNotNull(
                DialAction(tr("Tambah transaksi", "Add transaction"), Icons.Rounded.Edit) { vm.go(Route.AddTx(walletId = wallet.id)) },
                // Investments change value without a transaction: set the current value, the difference becomes an entry.
                if (wallet.kind.isInvestment) DialAction(tr("Perbarui nilai", "Update value"), Icons.AutoMirrored.Rounded.TrendingUp) { vm.go(Route.Revalue(wallet.id)) } else null,
                if (ledger.liveWallets.size > 1) DialAction(tr("Transfer ke dompet lain", "Transfer to another wallet"), Icons.Rounded.SwapHoriz) { vm.go(Route.Transfer(wallet.id)) } else null,
            ),
            open = dialOpen, onOpenChange = { dialOpen = it }, modifier = Modifier.align(Alignment.BottomEnd).padding(bottom = LocalPageBottom.current).padding(16.dp),
        )
    }
}

/**
 * Sub-wallets of an investment wallet (e.g. Binance → BTC, ETH): each with its amount and share of the whole, plus
 * what is not allocated to any of them (the wallet's own balance; tap it to update its value).
 */
@Composable
private fun SubWalletSection(wallet: Wallet, subs: List<Wallet>, total: Long, ledger: Ledger, vm: AppViewModel) {
    SectionTitle(tr("Sub-dompet", "Sub-wallets"), tr("Tambah", "Add"), { vm.go(Route.AddSubWallet(wallet.id)) })
    if (subs.isEmpty()) {
        Hint(tr("Pisahkan isi ${wallet.name} per aset, misalnya BTC, ETH, atau saham. Totalnya tetap saldo ${wallet.name}.", "Split ${wallet.name} by asset, e.g. BTC, ETH or stocks. Together they stay ${wallet.name}'s balance."))
        AppButton(tr("Tambah sub-dompet", "Add sub-wallet"), { vm.go(Route.AddSubWallet(wallet.id)) }, Modifier.fillMaxWidth(), style = BtnStyle.Outlined, icon = Icons.Rounded.Add)
        return
    }
    val ofTotal = tr("dari total", "of the total")
    fun share(minor: Long) = if (total > 0 && minor >= 0) "${minor * 100 / total}% $ofTotal" else null
    subs.forEach { s ->
        val bal = walletBalance(s, ledger.txs)
        WalletCard(s.name, share(bal), null, formatMinor(bal, s.currency), walletIcon(s), tint = walletTint(s)) { vm.go(Route.WalletDetail(s.id)) }
    }
    val own = walletBalance(wallet, ledger.txs)
    val tapToUpdate = tr("Ketuk untuk perbarui nilai", "Tap to update its value")
    WalletCard(tr("Belum dialokasikan", "Not allocated"), share(own) ?: tapToUpdate, null, formatMinor(own, wallet.currency), iconFor("wallet")) { vm.go(Route.Revalue(wallet.id)) }
}

@Composable
fun ConfirmDialog(title: String, body: String, confirm: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss, title = { Text(title) }, text = { Text(body) },
        confirmButton = { androidx.compose.material3.TextButton(onConfirm) { Text(confirm, color = MaterialTheme.colorScheme.error) } },
        dismissButton = { androidx.compose.material3.TextButton(onDismiss) { Text(tr("Batal", "Cancel")) } },
    )
}

/** M04 */
@Composable
fun TransactionsScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    val groups by vm.groups.collectAsState()
    var query by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf(0) }
    val q = query.trim().lowercase()
    val all = ledger.liveTxs.filter { tx ->
        (filter == 0 || (filter == 1 && tx.kind == EntryKind.income) || (filter == 2 && tx.kind == EntryKind.expense)) &&
            (q.isEmpty() || tx.note.lowercase().contains(q) || ledger.wallet(tx.walletId)?.name?.lowercase()?.contains(q) == true ||
                ledger.category(tx.categoryId)?.name?.lowercase()?.contains(q) == true)
    }
    Column(Modifier.fillMaxSize()) {
        TopBar(tr("Transaksi", "Transactions"))
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            SearchField(query, { query = it }, tr("Cari transaksi…", "Search transactions…"))
            ChipRow {
                AppChip(tr("Semua", "All"), filter == 0, { filter = 0 })
                AppChip(tr("Pemasukan", "Income"), filter == 1, { filter = 1 })
                AppChip(tr("Pengeluaran", "Expenses"), filter == 2, { filter = 2 })
                AppChip("Bareng", filter == 3, { filter = 3 })
            }
        }
        val listEmpty = if (filter == 3) groups.isEmpty() else all.isEmpty()
        Page(center = listEmpty) {
            if (filter == 3) {
                if (groups.isEmpty()) EmptyState(Pose.HappyCoin, tr("Belum ada wallet bareng", "No shared wallets yet"), tr("Buat satu di tab Bareng, lalu undang teman atau keluarga.", "Create one in the Together tab, then invite friends or family."), ollieSize = 96.dp) else groups.filter { it.status == "active" }.forEach { SharedAsWallet(it, vm) }
            } else if (all.isEmpty()) {
                EmptyState(Pose.Sleepy, tr("Tidak ada transaksi", "No transactions"), if (q.isNotEmpty()) tr("Coba kata kunci lain.", "Try another keyword.") else tr("Catatanmu akan muncul di sini.", "Your entries will show up here."))
            } else {
                all.groupBy { dayOf(it.occurredAt) }.toSortedMap(compareByDescending { it }).forEach { (day, items) ->
                    Hint(dateTitle(day))
                    TxList(items, ledger, vm)
                }
            }
        }
    }
}
