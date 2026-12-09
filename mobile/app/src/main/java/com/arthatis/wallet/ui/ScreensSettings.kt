package com.arthatis.wallet.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CurrencyExchange
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.Category
import androidx.compose.material.icons.rounded.Cloud
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Phonelink
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.Savings
import androidx.compose.material.icons.rounded.Storage
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.arthatis.wallet.AppViewModel
import com.arthatis.wallet.Route
import com.arthatis.wallet.core.Category
import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Frequency
import com.arthatis.wallet.core.RatePair
import com.arthatis.wallet.core.formatMinor
import com.arthatis.wallet.core.formatRate
import com.arthatis.wallet.core.parseRateInput
import com.arthatis.wallet.core.supportedCurrencies
import com.arthatis.wallet.core.nextOccurrence
import com.arthatis.wallet.data.HOSTED_URL
import com.arthatis.wallet.data.ServerMode
import com.arthatis.wallet.data.newId
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneOffset

@Composable
private fun NavRow(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, value: String? = null, onClick: () -> Unit) {
    AppCard(onClick = onClick, padding = 0.dp) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 14.dp), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(title, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
            if (value != null) Hint(value)
            Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** M07 */
@Composable
fun SettingsScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    val settings by vm.settings.collectAsState()
    val primary = ledger.profile?.primaryCurrency ?: "IDR"
    var editName by remember { mutableStateOf(false) }
    var nameText by remember { mutableStateOf("") }
    var confirmOut by remember { mutableStateOf(false) }
    val sessions by produceState(0, settings.connected) { value = if (settings.connected) runCatching { vm.vault.webSessions().size }.getOrDefault(0) else 0 }
    Column(Modifier.fillMaxSize()) {
        TopBar(tr("Pengaturan", "Settings"))
        Page {
            AppCard(onClick = { nameText = ledger.profile?.name ?: ""; editName = true }, padding = 16.dp) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Avatar(ledger.profile?.name ?: "?", 48.dp, photo = ledger.profile?.photo)
                    Column(Modifier.weight(1f)) {
                        Text(ledger.profile?.name ?: "—", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                        Hint(if (settings.connected) tr("Terhubung · ${settings.serverUrl?.removePrefix("https://")}", "Connected · ${settings.serverUrl?.removePrefix("https://")}") else tr("Mode offline · data lokal", "Offline mode · local data"))
                    }
                }
            }
            NavRow(Icons.Rounded.AutoAwesome, tr("AI & privasi", "AI & privacy"), "On-device") { vm.go(Route.AiSettings) }
            NavRow(Icons.Rounded.Email, tr("Transaksi dari email", "Transactions from email"), if (vm.prefs.emailEnabled) tr("Aktif", "On") else tr("Nonaktif", "Off")) { vm.go(Route.EmailSync) }
            NavRow(Icons.Rounded.Storage, tr("Data & backup", "Data & backup"), if (settings.lastExportAt > 0) shortDate(com.arthatis.wallet.core.dayOf(settings.lastExportAt)) else null) { vm.go(Route.DataBackup) }
            NavRow(Icons.Rounded.Phonelink, tr("Sesi web", "Web sessions"), if (settings.connected) tr("$sessions aktif", "$sessions active") else tr("Butuh server", "Needs server")) { vm.go(Route.Security) }
            NavRow(Icons.Rounded.Lock, tr("Keamanan & enkripsi", "Security & encryption"), tr("E2EE aktif", "E2EE on")) { vm.go(Route.Security) }
            NavRow(Icons.Rounded.Cloud, "Server", when (settings.serverMode) { ServerMode.None -> tr("Mobile only", "Mobile only"); ServerMode.Hosted -> "wallet.arthatis.com"; ServerMode.Private -> tr("VPS pribadi", "My VPS") }) { vm.go(Route.ServerSettings) }
            NavRow(Icons.Rounded.Repeat, tr("Transaksi berulang", "Recurring"), null) { vm.go(Route.Recurring) }
            NavRow(Icons.Rounded.Savings, tr("Anggaran", "Budgets"), null) { vm.go(Route.Budgets) }
            NavRow(Icons.Rounded.Category, tr("Kategori", "Categories"), null) { vm.go(Route.Categories) }

            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Rounded.DarkMode, null, tint = MaterialTheme.colorScheme.onSurfaceVariant); Text(tr("  Tema", "  Theme"), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface) }
                    ChipRow {
                        AppChip(tr("Terang", "Light"), settings.theme == "light", { vm.setTheme("light") })
                        AppChip(tr("Gelap", "Dark"), settings.theme == "dark", { vm.setTheme("dark") })
                        AppChip(tr("Sistem", "System"), settings.theme == "system", { vm.setTheme("system") })
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Rounded.Language, null, tint = MaterialTheme.colorScheme.onSurfaceVariant); Text(tr("  Bahasa", "  Language"), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface) }
                    ChipRow { AppChip("Indonesia", settings.lang == "id", { vm.setLanguage("id") }); AppChip("English", settings.lang == "en", { vm.setLanguage("en") }) }
                }
            }

            NavRow(Icons.Rounded.CurrencyExchange, tr("Mata uang & kurs", "Currency & rates"), primary) { vm.go(Route.Currencies) }

            AppCard {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Ollie(Pose.Wave, 48.dp)
                    Column {
                        Text(tr("Tentang", "About"), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                        Text("Arthatis Wallet v${com.arthatis.wallet.BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                        Hint("Open source")
                    }
                }
            }
            if (settings.connected) AppButton(tr("Keluar dari server", "Sign out of server"), { confirmOut = true }, Modifier.fillMaxWidth(), style = BtnStyle.Outlined)
        }
    }
    if (editName) androidx.compose.material3.AlertDialog(
        onDismissRequest = { editName = false }, title = { Text(tr("Profil", "Profile")) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                ProfilePhotoEditor(vm, nameText.ifBlank { ledger.profile?.name ?: "?" }, ledger.profile?.photo)
                AppTextField(nameText, { nameText = it }, tr("Nama", "Name"))
            }
        },
        confirmButton = { androidx.compose.material3.TextButton({ vm.setName(nameText.trim()); editName = false }) { Text(tr("Simpan", "Save")) } },
        dismissButton = { androidx.compose.material3.TextButton({ editName = false }) { Text(tr("Batal", "Cancel")) } },
    )
    if (confirmOut) ConfirmDialog(tr("Keluar dari server?", "Sign out of the server?"), tr("Data di HP ini tetap ada. Sesi web tidak bisa lagi tersinkron sampai kamu menghubungkan server.", "Data on this phone stays. Web sessions stop syncing until you reconnect."), tr("Keluar", "Sign out"), { confirmOut = false }) { confirmOut = false; vm.disconnectServer() }
}

/** Server choice outside onboarding. */
@Composable
fun ServerSettingsScreen(vm: AppViewModel) {
    val settings by vm.settings.collectAsState()
    var mode by remember { mutableStateOf(settings.serverMode) }
    var url by remember { mutableStateOf(vm.prefs.privateUrl) }
    var tested by remember { mutableStateOf<Boolean?>(null) }
    var testing by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val gate = remember { GateState() }
    val updated = tr("Server diperbarui.", "Server updated.")
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize()) {
        TopBar("Server", onBack = { vm.back() })
        Page {
            Body(tr("Server dipakai untuk web mirror dan wallet bareng. Isinya hanya ciphertext.", "The server powers the web mirror and shared wallets. It only holds ciphertext."))
            ServerPicker(mode, { mode = it; tested = null }, url, { url = it; tested = null }, tested, { scope.launch { testing = true; tested = vm.testServer(url); testing = false } }, testing)
            if (mode != ServerMode.None) GateFields(vm, gate, mode, url, tested == true)
            Hint(tr("Mengganti server mengunggah ulang datamu (terenkripsi) ke server baru. Wallet bareng tetap di server lamanya.", "Switching servers re-uploads your data (encrypted) to the new one. Shared wallets stay on the old server."))
            AppButton(tr("Terapkan", "Apply"), { scope.launch { busy = true; val ok = vm.connect(mode, url.trim().trimEnd('/'), email = gate.email.trim(), emailCode = gate.code); busy = false; if (ok) { vm.back(); vm.say(updated) } } }, Modifier.fillMaxWidth(), enabled = (mode != ServerMode.Private || tested == true) && (mode == ServerMode.None || (gate.info != null && gate.ready)), loading = busy)
        }
    }
}

/** Not connected / sync failed. Everything still works locally. */
@Composable
fun OfflinePanel(vm: AppViewModel, onLocal: (() -> Unit)? = null) {
    EmptyState(Pose.Worried, tr("Kamu sedang offline", "You're offline"), tr("Tenang — semua tetap bisa dicatat. Data akan tersinkron otomatis begitu internet kembali.", "Don't worry — you can still log everything. Data syncs automatically once the internet is back."),
        action = tr("Coba lagi", "Try again"), onAction = { vm.runSync(); vm.loadGroups() })
    if (onLocal != null) AppButton(tr("Lihat data lokal", "View local data"), onLocal, Modifier.fillMaxWidth(), style = BtnStyle.Text)
}

@Composable
fun RecurringScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    val items = ledger.recurring.filter { it.deletedAt == null }
    Column(Modifier.fillMaxSize()) {
        TopBar(tr("Transaksi berulang", "Recurring"), onBack = { vm.back() }, actions = { AppIconButton(Icons.Rounded.Add, { vm.go(Route.RecurringForm()) }, description = tr("Tambah", "Add")) })
        Page(center = items.isEmpty()) {
            if (items.isEmpty()) EmptyState(Pose.Sleepy, tr("Belum ada yang berulang", "Nothing recurring yet"), tr("Gaji, tagihan, langganan — catat sekali.", "Salary, bills, subscriptions — log once."), action = tr("Tambah", "Add"), onAction = { vm.go(Route.RecurringForm()) })
            items.forEach { r ->
                val cur = ledger.wallet(r.walletId)?.currency ?: "IDR"
                val freq = when (r.frequency) { Frequency.daily -> tr("Harian", "Daily"); Frequency.weekly -> tr("Mingguan", "Weekly"); Frequency.monthly -> tr("Bulanan", "Monthly"); Frequency.yearly -> tr("Tahunan", "Yearly") }
                val next = nextOccurrence(r, LocalDate.now(ZoneOffset.UTC))
                AppCard(onClick = { vm.go(Route.RecurringForm(r.id)) }) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(r.name, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                                Hint("$freq · ${formatMinor(r.amountMinor, cur)}" + (next?.let { " · ${tr("berikutnya", "next")} ${shortDate(it)}" } ?: ""))
                            }
                            AppSwitch(!r.paused, { vm.viewModelScope_launch { vm.repo.saveRecurring(r.copy(paused = !it)) } })
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(tr("Ingatkan H-1", "Remind the day before"), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            AppSwitch(r.reminder, { vm.viewModelScope_launch { vm.repo.saveRecurring(r.copy(reminder = it)) } })
                        }
                        AppButton(tr("Hapus", "Delete"), { vm.viewModelScope_launch { vm.repo.deleteRecurring(r) } }, style = BtnStyle.Text, size = BtnSize.XS)
                    }
                }
            }
        }
    }
}

@Composable
private fun kindLabel(k: EntryKind) = when (k) { EntryKind.income -> tr("Pemasukan", "Income"); EntryKind.expense -> tr("Pengeluaran", "Expense"); EntryKind.transfer -> tr("Transfer", "Transfer") }

/** Tab order asked by the user: income, expense, transfer. */
private val categoryTabs = listOf(EntryKind.income, EntryKind.expense, EntryKind.transfer)

/**
 * Kategori: one tab per kind (the same name can exist in two kinds). Defaults and the user's own categories look and
 * behave the same: edit (name, icon, colour) and delete for good. Sub-categories sit inside their root's card.
 */
@Composable
fun CategoriesScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    var kind by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(EntryKind.expense) }
    var openIds by remember { mutableStateOf(setOf<String>()) }
    Column(Modifier.fillMaxSize()) {
        TopBar(tr("Kategori", "Categories"), onBack = { vm.back() }, actions = {
            AppIconButton(Icons.Rounded.Add, { vm.go(Route.CategoryForm(kind = kind)) }, description = tr("Tambah kategori", "Add category"))
        })
        androidx.compose.material3.TabRow(selectedTabIndex = categoryTabs.indexOf(kind), containerColor = MaterialTheme.colorScheme.surface) {
            categoryTabs.forEach { k ->
                androidx.compose.material3.Tab(selected = kind == k, onClick = { kind = k }, text = { Text(kindLabel(k), maxLines = 1) })
            }
        }
        Page {
            val roots = ledger.rootCategories(kind)
            if (roots.isEmpty()) EmptyState(Pose.Thinking, tr("Belum ada kategori", "No categories yet"), tr("Tambahkan kategori ${kindLabel(kind).lowercase()} pertamamu.", "Add your first ${kindLabel(kind).lowercase()} category."),
                action = tr("Tambah kategori", "Add category"), onAction = { vm.go(Route.CategoryForm(kind = kind)) })
            // Each top-level category is one card. Tap its row to open the sub-categories inside the same card.
            roots.forEach { c ->
                val subs = ledger.subCategories(c.id)
                val open = c.id in openIds
                val tint = hexColor(c.color)
                AppCard(padding = 0.dp) {
                    Column {
                        Row(
                            Modifier.fillMaxWidth()
                                .clickable { openIds = if (open) openIds - c.id else openIds + c.id }
                                .padding(start = 16.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(Modifier.size(36.dp).clip(CircleShape).background(tint ?: MaterialTheme.colorScheme.secondaryContainer), contentAlignment = Alignment.Center) {
                                Icon(categoryIcon(c), null, Modifier.size(20.dp), tint = tint?.let { glyphOn(it) } ?: MaterialTheme.colorScheme.onSecondaryContainer)
                            }
                            Column(Modifier.weight(1f)) {
                                Text(categoryName(c), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                                if (subs.isNotEmpty()) Hint(tr("${subs.size} sub-kategori", if (subs.size == 1) "1 sub-category" else "${subs.size} sub-categories"))
                            }
                            AppIconButton(Icons.Rounded.Edit, { vm.go(Route.CategoryForm(id = c.id)) }, description = tr("Ubah ${categoryName(c)}", "Edit ${categoryName(c)}"))
                            Icon(if (open) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, if (open) tr("Tutup", "Collapse") else tr("Buka", "Expand"), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (open) {
                            Box(Modifier.fillMaxWidth().height(1.dp).background(MaterialTheme.colorScheme.outlineVariant))
                            subs.forEach { sub ->
                                Row(
                                    Modifier.fillMaxWidth().clickable { vm.go(Route.CategoryForm(id = sub.id)) }.padding(start = 28.dp, end = 16.dp, top = 12.dp, bottom = 12.dp),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    // A sub-category takes its parent's colour and has no icon of its own.
                                    Box(Modifier.size(10.dp).clip(CircleShape).background(tint ?: MaterialTheme.colorScheme.onSurfaceVariant))
                                    Text(categoryName(sub), Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                                    Icon(Icons.Rounded.Edit, tr("Ubah", "Edit"), Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            Row(
                                Modifier.fillMaxWidth().clickable { vm.go(Route.CategoryForm(parentId = c.id)) }.padding(start = 24.dp, end = 16.dp, top = 12.dp, bottom = 12.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(Icons.Rounded.Add, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.primary)
                                Text(tr("Tambah sub-kategori", "Add sub-category"), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Add or edit a category ([id] set) or a sub-category ([parentId] set, or an existing one with a parent).
 * A root has a name, icon and colour; a sub-category only a name (it inherits the root's colour). The kind is fixed
 * by the tab it was added from. Delete sits at the bottom, like Ubah dompet.
 */
@Composable
fun CategoryFormScreen(vm: AppViewModel, r: Route.CategoryForm) {
    val ledger by vm.ledger.collectAsState()
    val existing = r.id?.let { id -> ledger.liveCategories.firstOrNull { it.id == id } }
    if (r.id != null && existing == null) { LaunchedEffect(Unit) { vm.back() }; return }
    val parent = (existing?.parentId ?: r.parentId)?.let { id -> ledger.liveCategories.firstOrNull { it.id == id } }
    val isSub = parent != null
    val kind = existing?.kind ?: parent?.kind ?: r.kind ?: EntryKind.expense
    // The form shows the English label for an untouched default in English; saving it unchanged keeps the stored name.
    val shownName = existing?.let { categoryName(it) }
    var name by remember { mutableStateOf(shownName ?: "") }
    val firstColor = com.arthatis.wallet.core.categoryColors[ledger.rootCategories(kind).size % com.arthatis.wallet.core.categoryColors.size]
    var icon by remember { mutableStateOf(existing?.let { com.arthatis.wallet.core.categoryIconKey(it.key, it.icon) } ?: "cash") }
    var color by remember { mutableStateOf(existing?.color ?: parent?.color ?: firstColor) }
    var deleting by remember { mutableStateOf(false) }
    val title = when {
        existing == null && isSub -> tr("Sub-kategori baru", "New sub-category")
        existing == null -> tr("Kategori ${kindLabel(kind).lowercase()} baru", "New ${kindLabel(kind).lowercase()} category")
        isSub -> tr("Ubah sub-kategori", "Edit sub-category")
        else -> tr("Ubah kategori", "Edit category")
    }
    Column(Modifier.fillMaxSize()) {
        TopBar(title, onBack = { vm.back() })
        Page {
            if (parent != null) Hint(tr("Di dalam ${categoryName(parent)} · ${kindLabel(kind)}", "Inside ${categoryName(parent)} · ${kindLabel(kind)}"))
            else Hint(kindLabel(kind))
            AppTextField(name, { name = it }, if (isSub) tr("Nama sub-kategori", "Sub-category name") else tr("Nama kategori", "Category name"))
            if (!isSub) CategoryStyleFields(icon, { icon = it }, color, { color = it })
            AppButton(if (existing == null) tr("Simpan kategori", "Save category") else tr("Simpan perubahan", "Save changes"), {
                val clean = name.trim()
                val saved = when {
                    existing != null && clean == shownName -> existing
                    existing != null -> existing.copy(name = clean)
                    else -> Category(newId(), null, clean, kind, parent?.color ?: color, false, com.arthatis.wallet.core.nextCategoryPosition(ledger.categories), 0, parentId = parent?.id)
                }
                vm.saveCategories(if (isSub) listOf(saved) else com.arthatis.wallet.core.rootEdit(saved.copy(color = color, icon = icon), ledger.categories))
                vm.back()
            }, Modifier.fillMaxWidth(), enabled = name.isNotBlank())
            if (existing != null) {
                androidx.compose.foundation.layout.Spacer(Modifier.height(24.dp))
                androidx.compose.material3.OutlinedButton(
                    { deleting = true }, Modifier.fillMaxWidth().height(48.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                    colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                ) {
                    Icon(Icons.Rounded.Delete, null, Modifier.size(18.dp))
                    androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                    Text(if (isSub) tr("Hapus sub-kategori", "Delete sub-category") else tr("Hapus kategori", "Delete category"))
                }
            }
        }
    }
    if (existing != null && deleting) CategoryDeleteDialog(vm, existing, ledger, onDismiss = { deleting = false }) { deleting = false; vm.back() }
}

/**
 * Delete for good. Unused: a plain confirmation. A used root asks for a replacement of the same kind, and everything
 * that used it (transactions, recurring entries, budget) moves there. A sub-category's transactions stay in the root.
 */
@Composable
private fun CategoryDeleteDialog(vm: AppViewModel, c: Category, ledger: com.arthatis.wallet.data.Ledger, onDismiss: () -> Unit, onDone: () -> Unit) {
    val usage = com.arthatis.wallet.core.categoryUsage(c.id, ledger.categories, ledger.txs, ledger.recurring, ledger.budgets)
    val label = categoryName(c)
    if (c.parentId != null || usage.total == 0) {
        val body = when {
            c.parentId != null && usage.txs > 0 -> tr("${usage.txs} transaksinya tetap di ${categoryName(ledger.category(c.parentId))}, tanpa sub-kategori. Tidak bisa dibatalkan.", "Its ${usage.txs} transactions stay in ${categoryName(ledger.category(c.parentId))}, without a sub-category. This can't be undone.")
            c.parentId == null && ledger.subCategories(c.id).isNotEmpty() -> tr("Sub-kategorinya ikut terhapus. Tidak bisa dibatalkan.", "Its sub-categories are deleted too. This can't be undone.")
            else -> tr("Tidak bisa dibatalkan.", "This can't be undone.")
        }
        ConfirmDialog(tr("Hapus $label?", "Delete $label?"), body, tr("Hapus", "Delete"), onDismiss) { vm.deleteCategory(c.id, null); onDone() }
        return
    }
    val options = com.arthatis.wallet.core.replacementCategories(c.id, c.kind, ledger.categories)
    var target by remember { mutableStateOf<String?>(null) }
    val parts = buildList {
        if (usage.txs > 0) add(tr("${usage.txs} transaksi", if (usage.txs == 1) "1 transaction" else "${usage.txs} transactions"))
        if (usage.recurring > 0) add(tr("${usage.recurring} transaksi berulang", if (usage.recurring == 1) "1 recurring entry" else "${usage.recurring} recurring entries"))
        if (usage.budgets > 0) add(tr("anggaran", "a budget"))
    }.joinToString(", ")
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss, title = { Text(tr("Hapus $label?", "Delete $label?")) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (options.isEmpty()) Text(tr("$label dipakai $parts. Buat kategori ${kindLabel(c.kind).lowercase()} lain dulu untuk menampungnya.", "$label is used by $parts. Create another ${kindLabel(c.kind).lowercase()} category first to take them over."))
                else {
                    Text(tr("$label dipakai $parts. Pilih kategori pengganti; semuanya dipindah ke sana. Tidak bisa dibatalkan.", "$label is used by $parts. Pick a replacement; everything moves there. This can't be undone."))
                    Column(Modifier.heightIn(max = 280.dp).verticalScroll(rememberScrollState())) {
                        ChipRow { options.forEach { o -> AppChip(categoryName(o), target == o.id, { target = o.id }, leading = categoryIcon(o)) } }
                    }
                }
            }
        },
        confirmButton = { if (options.isNotEmpty()) androidx.compose.material3.TextButton({ target?.let { vm.deleteCategory(c.id, it); onDone() } }, enabled = target != null) { Text(tr("Pindahkan dan hapus", "Move and delete"), color = if (target != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant) } },
        dismissButton = { androidx.compose.material3.TextButton(onDismiss) { Text(if (options.isEmpty()) tr("Tutup", "Close") else tr("Batal", "Cancel")) } },
    )
}

@Composable
fun AiSettingsScreen(vm: AppViewModel) {
    val settings by vm.settings.collectAsState()
    val p = vm.prefs
    var useServer by remember { mutableStateOf(p.aiUseServer) }
    var useCloud by remember { mutableStateOf(p.aiUseCloudKey) }
    var provider by remember { mutableStateOf(p.aiProvider.takeIf { it != "none" } ?: "anthropic") }
    var key by remember { mutableStateOf(p.aiKey ?: "") }
    var model by remember { mutableStateOf(p.aiModel) }
    Column(Modifier.fillMaxSize()) {
        TopBar(tr("AI & privasi", "AI & privacy"), onBack = { vm.back() })
        Page {
            val nano by produceState<com.arthatis.wallet.ai.ChatEngine.NanoStatus?>(null) { value = vm.nanoStatus() }
            AppCard { Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(tr("1 · Di perangkat (Gemini Nano)", "1 · On device (Gemini Nano)"), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                Hint(tr("Dicoba lebih dulu bila HP mendukung. Tidak ada data yang keluar dari perangkat.", "Tried first if your phone supports it. Nothing leaves the device."))
                when (nano) {
                    com.arthatis.wallet.ai.ChatEngine.NanoStatus.Ready -> Text(tr("Tersedia di HP ini ✓", "Available on this phone ✓"), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
                    com.arthatis.wallet.ai.ChatEngine.NanoStatus.NotInstalled -> Text(tr("Model Gemini Nano belum bisa dipakai aplikasi ini (belum diunduh sistem, atau AICore belum siap). Diperiksa dengan uji coba nyata. Sampai siap, aplikasi memakai pilihan berikutnya.", "The Gemini Nano model is not usable by this app yet (not downloaded by the system, or AICore not ready). Checked with a real test run. Until then the app uses the next option."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                    com.arthatis.wallet.ai.ChatEngine.NanoStatus.Unsupported -> Text(tr("Tidak tersedia di device ini, silahkan pakai opsi lain.", "Not available on this device, please use another option."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                    null -> Hint(tr("Memeriksa…", "Checking…"))
                }
                if (nano == com.arthatis.wallet.ai.ChatEngine.NanoStatus.NotInstalled || nano == com.arthatis.wallet.ai.ChatEngine.NanoStatus.Unsupported) Hint(tr("Detail: ", "Detail: ") + vm.nanoDetail())
            } }
            AppCard { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(tr("2 · AI di servermu", "2 · AI on your server"), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface); Hint(tr("Ollama di VPS-mu. Teks pertanyaan dikirim ke servermu, tidak terenkripsi E2EE.", "Ollama on your VPS. The question text is sent to your server, not E2EE.")) }
                    AppSwitch(useServer, { useServer = it; p.aiUseServer = it }, Modifier) }
                if (useServer && !settings.connected) Text(tr("Hubungkan server dulu.", "Connect a server first."), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            } }
            AppCard { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(tr("3 · API pribadi (kunci milikmu)", "3 · Your own API key"), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface); Hint(tr("Teks pertanyaan dikirim ke penyedia yang kamu pilih. Kunci disimpan terenkripsi di HP ini.", "The question text is sent to the provider you pick. The key is stored encrypted on this phone.")) }
                    AppSwitch(useCloud, { useCloud = it; p.aiUseCloudKey = it; if (it) p.aiProvider = provider }) }
                if (useCloud) {
                    ChipRow { listOf("anthropic" to "Anthropic", "openai" to "OpenAI", "deepseek" to "DeepSeek").forEach { (id, label) -> AppChip(label, provider == id, { provider = id; p.aiProvider = id }) } }
                    SecretTextField(key, { key = it; p.aiKey = it.ifBlank { null } }, tr("Kunci API", "API key"), supporting = if (key.isNotBlank()) tr("Tersimpan terenkripsi di HP ini.", "Stored encrypted on this phone.") else null)
                    AppTextField(model, { model = it; p.aiModel = it }, tr("Nama model (opsional)", "Model name (optional)"), supporting = tr("Kosong = bawaan penyedia.", "Empty = provider default."))
                }
            } }
            Hint(tr("Hasil AI selalu berupa draf yang kamu konfirmasi. Tidak ada yang tersimpan otomatis.", "AI output is always a draft you confirm. Nothing is saved automatically."))
        }
    }
}

/** Monthly budget per expense category, in the main currency. Bills are fixed costs and are not budgeted. */
@Composable
fun BudgetsScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    val rates by vm.rates.collectAsState()
    val currency = ledger.profile?.primaryCurrency ?: "IDR"
    val lines = com.arthatis.wallet.core.budgetLines(ledger.budgets, ledger.liveTxs, ledger.liveWallets.associateBy { it.id }, currency, rates, LocalDate.now(ZoneOffset.UTC))?.associateBy { it.categoryId } ?: emptyMap()
    var editing by remember { mutableStateOf<Category?>(null) }
    var text by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        TopBar(tr("Anggaran", "Budgets"), onBack = { vm.back() })
        Page {
            Body(tr("Anggaran bulanan per kategori dalam $currency. Tagihan bersifat tetap dan tidak dianggarkan.", "Monthly budget per category in $currency. Bills are fixed and not budgeted."))
            ledger.liveCategories.filter { it.parentId == null && it.kind == EntryKind.expense && it.key != "exp:tagihan" }.forEach { c ->
                val line = lines[c.id]
                AppCard(onClick = { text = line?.budgetMinor?.let { com.arthatis.wallet.core.toMajor(it, currency).toPlainString() } ?: ""; editing = c }) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(categoryName(c), Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                            Hint(if (line != null) "${formatMinor(line.spentMinor, currency)} / ${formatMinor(line.budgetMinor, currency)}" else tr("Belum diatur", "Not set"))
                        }
                        if (line != null) ProgressBar(line.fraction)
                    }
                }
            }
        }
    }
    editing?.let { c ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { editing = null }, title = { Text(categoryName(c)) },
            text = { AmountField(text, { text = it }, currency, tr("Anggaran per bulan ($currency)", "Monthly budget ($currency)"), supporting = tr("Kosongkan untuk menghapus.", "Leave empty to remove.")) },
            confirmButton = { androidx.compose.material3.TextButton({
                val minor = com.arthatis.wallet.core.evaluateExpression(text)?.let { runCatching { com.arthatis.wallet.core.toMinor(it, currency) }.getOrNull() }
                val existing = ledger.budgets.firstOrNull { it.categoryId == c.id }
                vm.viewModelScope_launch {
                    if (minor == null || minor <= 0) existing?.let { vm.repo.saveBudget(it.copy(deletedAt = vm.repo.now())) }
                    else vm.repo.saveBudget((existing ?: com.arthatis.wallet.core.Budget("bud_${c.id}", c.id, minor, 0)).copy(monthlyMinor = minor, deletedAt = null))
                }
                editing = null
            }) { Text(tr("Simpan", "Save")) } },
            dismissButton = { androidx.compose.material3.TextButton({ editing = null }) { Text(tr("Batal", "Cancel")) } },
        )
    }
}

