package com.arthatis.wallet.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.runtime.snapshotFlow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.arthatis.wallet.AppViewModel
import com.arthatis.wallet.Route
import com.arthatis.wallet.core.CategoryRef
import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Frequency
import com.arthatis.wallet.core.NamedRef
import com.arthatis.wallet.core.Recurring
import com.arthatis.wallet.core.Tx
import com.arthatis.wallet.core.WalletKind
import com.arthatis.wallet.core.currencyInfo
import com.arthatis.wallet.core.dayOf
import com.arthatis.wallet.core.epochMillis
import com.arthatis.wallet.core.evaluateExpression
import com.arthatis.wallet.core.legacyIcon
import com.arthatis.wallet.core.formatMinor
import com.arthatis.wallet.core.formatRate
import com.arthatis.wallet.core.pairFor
import com.arthatis.wallet.core.parseChat
import com.arthatis.wallet.core.parseRateInput
import com.arthatis.wallet.core.supportedCurrencies
import com.arthatis.wallet.core.toMinor
import com.arthatis.wallet.core.toMajor
import com.arthatis.wallet.core.walletBalance
import com.arthatis.wallet.data.newId
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneOffset

@Composable
private fun Keypad(currency: String, onKey: (String) -> Unit) {
    val info = com.arthatis.wallet.core.currencyInfo(currency)
    // Every currency gets a decimal key labelled with its own mark. No `k` key: 000 covers thousands (quick entry still reads `45k`).
    val rows = buildList {
        add(listOf("7", "8", "9", "⌫")); add(listOf("4", "5", "6", "+")); add(listOf("1", "2", "3", "−"))
        add(listOf(info.decimal.toString(), "0", "000", "×"))
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        rows.forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { key ->
                    if (key.isEmpty()) { Box(Modifier.weight(1f).height(52.dp)); return@forEach }
                    Box(
                        Modifier.weight(1f).height(52.dp).clip(RoundedCornerShape(Radius.medium))
                            .background(if (key in listOf("+", "−", "×", "⌫", info.decimal.toString())) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh)
                            .clickable { onKey(key) },
                        contentAlignment = Alignment.Center,
                    ) {
                        if (key == "⌫") androidx.compose.material3.Icon(Icons.AutoMirrored.Rounded.Backspace, tr("Hapus", "Delete"), tint = MaterialTheme.colorScheme.onSecondaryContainer)
                        else Text(key, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
                    }
                }
            }
        }
    }
}

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
/** M05: amount keypad, category, wallet, date, note — plus recurring and receipt scan. Also edits an existing entry. */
@Composable
fun AddTxScreen(vm: AppViewModel, route: Route.AddTx) {
    val ledger by vm.ledger.collectAsState()
    val existing = route.editId?.let { id -> ledger.txs.firstOrNull { it.id == id } }
    val wallets = ledger.liveWallets
    var kind by remember { mutableStateOf(existing?.kind ?: route.kind ?: EntryKind.expense) }
    val rates by vm.rates.collectAsState()
    var toWalletId by remember { mutableStateOf<String?>(existing?.toWalletId) }
    var rateText by remember { mutableStateOf("") }
    // Editing a saved transfer: start from what was saved (a cross-currency one as "amount received", which is exact),
    // so saving again does not re-price it with today's API rate.
    val savedTransfer = existing?.takeIf { it.kind == EntryKind.transfer }
    val savedToCurrency = savedTransfer?.let { ledger.wallet(it.toWalletId)?.currency }
    val savedCrossCurrency = savedTransfer != null && savedToCurrency != null && savedToCurrency != ledger.wallet(savedTransfer.walletId)?.currency
    fun plainMinor(minor: Long, cur: String) = com.arthatis.wallet.core.toMajor(minor, cur).stripTrailingZeros().toPlainString()
    var byAmount by remember { mutableStateOf(savedCrossCurrency && savedTransfer?.toAmountMinor != null) }
    var receivedText by remember { mutableStateOf(if (savedCrossCurrency) savedTransfer?.toAmountMinor?.let { plainMinor(it + (savedTransfer.feeMinor ?: 0), savedToCurrency!!) } ?: "" else "") }
    var feeText by remember { mutableStateOf(savedTransfer?.feeMinor?.takeIf { it > 0 }?.let { plainMinor(it, savedToCurrency ?: "IDR") } ?: "") }
    var transferFailed by remember { mutableStateOf(false) }
    var expr by remember { mutableStateOf(existing?.let { com.arthatis.wallet.core.toMajor(it.amountMinor, ledger.wallet(it.walletId)?.currency ?: "IDR").toPlainString() } ?: "") }
    var categoryId by remember { mutableStateOf(existing?.categoryId) }
    var subCategoryId by remember { mutableStateOf(existing?.subCategoryId) }
    var walletId by remember { mutableStateOf(existing?.walletId ?: route.walletId ?: wallets.firstOrNull()?.id) }
    var note by remember { mutableStateOf(existing?.note ?: "") }
    var date by remember { mutableStateOf(existing?.occurredAt?.let { epochMillis(dayOf(it)) } ?: epochMillis(LocalDate.now(ZoneOffset.UTC))) }
    var repeat by remember { mutableStateOf(false) }
    var freq by remember { mutableStateOf(Frequency.monthly) }
    var remind by remember { mutableStateOf(true) }
    var confirmDelete by remember { mutableStateOf(false) }
    val wallet = ledger.wallet(walletId)
    val currency = wallet?.currency ?: "IDR"
    // Like a calculator's "=": an operator still waiting for its next number is ignored, so what is shown is what is saved.
    val value = com.arthatis.wallet.core.runningValue(expr)
    val minor = value?.let { runCatching { toMinor(it, currency) }.getOrNull() }
    // Transfer math (used only when kind is transfer; the same rules as the former transfer screen).
        val to = ledger.wallet(toWalletId)
        val different = wallet != null && to != null && wallet.currency != to.currency
        val pair = if (different) pairFor(wallet!!.currency, to!!.currency) else null
        val apiRate = pair?.let { rates.api(it) }
        val manual = parseRateInput(rateText)
        val receivedInput = if (different && byAmount) receivedText.let { r -> evaluateExpression(r)?.let { runCatching { toMinor(it, to!!.currency) }.getOrNull() } }?.takeIf { it > 0 } else null
        val fee = feeText.let { f -> evaluateExpression(f)?.let { runCatching { toMinor(it, to?.currency ?: "IDR") }.getOrNull() } }?.takeIf { it > 0 } ?: 0L
        val effective = when {
            receivedInput != null && minor != null && minor > 0 -> com.arthatis.wallet.core.rateFromAmounts(minor, wallet!!.currency, receivedInput, to!!.currency)
            byAmount && different -> null
            else -> manual ?: pair?.let { rates.effective(it) }
        }
        val gross = if (minor != null && wallet != null && to != null) {
            if (!different) minor else receivedInput ?: effective?.let { r -> com.arthatis.wallet.core.Rates(emptyMap(), mapOf(pair!!.key to r)).convert(minor, wallet.currency, to.currency) }
        } else null
        val net = gross?.let { it - fee }
    val fallbackName = categoryName(ledger.category(categoryId))
    val savedMsg = tr("Transaksi disimpan", "Transaction saved")
    val transferSavedMsg = tr("Transfer disimpan", "Transfer saved")
    val offlineSuffix = tr(" · offline", " · offline")
    val undoLabel = tr("Urungkan", "Undo")

    fun key(k: String) {
        val info = com.arthatis.wallet.core.currencyInfo(currency)
        val token = expr.takeLastWhile { it.isDigit() || it == '.' }
        expr = when {
            k == "⌫" -> expr.dropLast(1)
            k == info.decimal.toString() -> if ('.' in token) expr else (if (token.isEmpty()) expr + "0." else "$expr.")
            // Never take more fraction digits than the currency has: they would be rounded away silently.
            k.all { it.isDigit() } && '.' in token && token.substringAfter('.').length + k.length > info.scale -> expr
            else -> expr + k
        }
    }
    val scope = rememberCoroutineScope()

    Column(Modifier.fillMaxSize()) {
        TopBar(if (existing == null) tr("Tambah transaksi", "Add transaction") else tr("Ubah transaksi", "Edit transaction"), onBack = { vm.back() }, actions = {
            if (existing == null) AppIconButton(Icons.Rounded.CameraAlt, { vm.go(Route.Receipt) }, description = tr("Foto struk", "Receipt photo"))
            else AppIconButton(Icons.Rounded.Delete, { confirmDelete = true }, description = tr("Hapus", "Delete"))
        })
        Page {
            ChipRow {
                AppChip(tr("Pengeluaran", "Expense"), kind == EntryKind.expense, { kind = EntryKind.expense; categoryId = null; subCategoryId = null })
                AppChip(tr("Pemasukan", "Income"), kind == EntryKind.income, { kind = EntryKind.income; categoryId = null; subCategoryId = null })
                AppChip(tr("Transfer", "Transfer"), kind == EntryKind.transfer, { kind = EntryKind.transfer; categoryId = null; subCategoryId = null }, leading = Icons.Rounded.SwapHoriz)
            }
            val typedPlain = expr.isNotEmpty() && expr.all { it.isDigit() || it == '.' }
            // Calculator: the smaller upper line (right-aligned) shows the calculation as typed, the big line its result.
            // The upper line keeps its height when empty so the amount doesn't jump, and scrolls to the newest key when long.
            val calculating = com.arthatis.wallet.core.isCalculation(expr)
            val exprScroll = rememberScrollState()
            LaunchedEffect(exprScroll) { snapshotFlow { exprScroll.maxValue }.collect { exprScroll.scrollTo(it) } }
            Row(Modifier.fillMaxWidth().horizontalScroll(exprScroll), horizontalArrangement = Arrangement.End) {
                Text(if (calculating) com.arthatis.wallet.core.formatExpression(expr, currency) else "", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, softWrap = false)
            }
            val amountText = if (typedPlain) com.arthatis.wallet.core.currencyInfo(currency).symbol + com.arthatis.wallet.core.displayAmount(expr, currency).text else minor?.let { formatMinor(it, currency) } ?: com.arthatis.wallet.core.displayAmount(expr, currency).text.ifBlank { formatMinor(0, currency) }
            // The amount is the screen's main number: large, stepping down only when a long amount wouldn't fit on one line.
            val amountSize = when { amountText.length <= 12 -> 48; amountText.length <= 15 -> 40; else -> 32 }
            Text(amountText, Modifier.fillMaxWidth(), style = MaterialTheme.typography.headlineLarge.copy(fontSize = amountSize.sp, lineHeight = (amountSize + 8).sp), maxLines = 1, softWrap = false, color = if (minor == null && expr.isNotBlank()) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface, textAlign = TextAlign.Center)
            Hint(tr("Nominal", "Amount"), Modifier.fillMaxWidth())
            Keypad(currency, ::key)
            FieldLabel(tr("Kategori", "Category"))
            CategoryPicker(ledger, kind, categoryId, subCategoryId, { categoryId = it }, { subCategoryId = it })
            FieldLabel(tr("Dompet", "Wallet"))
            WalletPicker(wallet, ledger, { walletId = it.id; rateText = ""; receivedText = "" }, exclude = if (kind == EntryKind.transfer) toWalletId else null)
            if (kind == EntryKind.transfer) {
                FieldLabel(tr("Ke", "To"))
                WalletPicker(to, ledger, { toWalletId = it.id; rateText = ""; receivedText = "" }, exclude = walletId)
                if (different && pair != null) {
                    AppCard(padding = 20.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(tr("Konversi mata uang", "Currency conversion"), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                            ChipRow {
                                AppChip(tr("Pakai kurs", "By rate"), !byAmount, { byAmount = false })
                                AppChip(tr("Pakai nominal diterima", "By amount received"), byAmount, { byAmount = true })
                            }
                            if (byAmount) {
                                AmountField(receivedText, { receivedText = it }, to!!.currency, tr("Nominal diterima (sebelum fee)", "Amount received (before fee)"),
                                    supporting = tr("Isi kalau kamu tahu nominal sebelum dan sesudah, tanpa tahu kursnya.", "Use this when you know both amounts but not the rate."))
                                Hint(effective?.let { tr("Kurs ${pair.key} dihitung: ${formatRate(it)}", "Derived ${pair.key} rate: ${formatRate(it)}") } ?: tr("Isi nominal dikirim dan diterima.", "Fill in the amount sent and received."))
                            } else {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Text(formatMinor(minor ?: 0, wallet!!.currency), style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
                                    Text("=", color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(gross?.let { formatMinor(it, to!!.currency) } ?: "—", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.primary)
                                }
                                AppTextField(rateText, { rateText = it }, tr("Kurs ${pair.key}", "Rate ${pair.key}"), keyboard = KeyboardType.Decimal,
                                    supporting = if (apiRate != null) tr("Otomatis dari API (${formatRate(apiRate)}) · ubah jika kurs terasa kurang akurat. Kosongkan untuk kembali ke kurs API.", "Automatic from the API (${formatRate(apiRate)}) · change it if it feels off. Clear it to use the API rate again.") else tr("Tidak ada kurs API. Isi manual, atau pakai nominal diterima.", "No API rate. Enter one, or use the amount received."))
                            }
                        }
                    }
                }
                if (to != null) {
                    AmountField(feeText, { feeText = it }, to.currency, tr("Fee (opsional)", "Fee (optional)"),
                        supporting = tr("Dipotong dari yang diterima ${to.name}. Kosongkan bila gratis.", "Taken from what ${to.name} receives. Leave empty if free."),
                        error = net != null && net < 0)
                    net?.let { n -> Hint(if (fee > 0) tr("${to.name} menerima ${formatMinor(n, to.currency)} (setelah fee ${formatMinor(fee, to.currency)}).", "${to.name} receives ${formatMinor(n, to.currency)} (after a ${formatMinor(fee, to.currency)} fee).") else tr("${to.name} menerima ${formatMinor(n, to.currency)}.", "${to.name} receives ${formatMinor(n, to.currency)}.")) }
                }
            }
            FieldLabel(tr("Tanggal", "Date"))
            DateField(date) { date = it }
            AppTextField(note, { note = it }, tr("Catatan", "Note"), supporting = tr("Catatan (opsional)", "Note (optional)"), singleLine = false)
            if (existing == null && kind != EntryKind.transfer) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(tr("Ulangi otomatis", "Repeat automatically"), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface); Hint(tr("Dicatat sendiri sesuai jadwal; pengingat H-1 hanya di HP ini.", "Logged on schedule; the day-before reminder stays on this phone.")) }
                    AppSwitch(repeat, { repeat = it })
                }
                if (repeat) {
                    ChipRow { listOf(Frequency.daily to tr("Harian", "Daily"), Frequency.weekly to tr("Mingguan", "Weekly"), Frequency.monthly to tr("Bulanan", "Monthly"), Frequency.yearly to tr("Tahunan", "Yearly")).forEach { (f, l) -> AppChip(l, freq == f, { freq = f }) } }
                    Row(verticalAlignment = Alignment.CenterVertically) { Text(tr("Ingatkan H-1", "Remind the day before"), Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface); AppSwitch(remind, { remind = it }) }
                }
            }
            // Every entry needs a category: expense, income and transfer alike.
            val categoryOk = categoryId != null
            AppButton(tr("Simpan transaksi", "Save transaction"), {
                val w = wallet ?: return@AppButton
                val amount = minor ?: return@AppButton
                if (kind == EntryKind.transfer) {
                    val dest = to ?: return@AppButton
                    scope.launch {
                        // An edit replaces the saved transfer (same id; its time kept unless the day changed) instead of adding a second one.
                        val at = savedTransfer?.occurredAt?.takeIf { epochMillis(dayOf(it)) == date } ?: if (savedTransfer != null) date else System.currentTimeMillis()
                        val ok = vm.transfer(w, dest, amount, if (byAmount) null else manual, note.trim(), receivedInput, fee, categoryId, subCategoryId,
                            id = savedTransfer?.id ?: newId(), occurredAt = at)
                        if (ok) { vm.back(); vm.say(transferSavedMsg) } else transferFailed = true
                    }
                    return@AppButton
                }
                val saved = (existing ?: Tx(newId(), w.id, null, categoryId, kind, amount, occurredAt = date, updatedAt = 0)).copy(
                    walletId = w.id, categoryId = categoryId, subCategoryId = subCategoryId, kind = kind, amountMinor = amount, note = note.trim(), occurredAt = date,
                )
                val day = dayOf(date)
                if (existing == null && repeat) {
                    val r = Recurring(newId(), note.trim().ifBlank { fallbackName }, w.id, categoryId!!, kind, amount, freq,
                        dayOfMonth = day.dayOfMonth, weekday = day.dayOfWeek.value, month = day.monthValue, reminder = remind, lastRunDay = epochMillis(LocalDate.now(ZoneOffset.UTC)), updatedAt = 0)
                    vm.viewModelScope_launch { vm.repo.saveRecurring(r) }
                    vm.saveTx(saved.copy(recurringId = r.id))
                } else vm.saveTx(saved)
                vm.back()
                vm.say(savedMsg + if (vm.settings.value.connected) "" else offlineSuffix, undoLabel) { vm.deleteTx(saved) }
            }, Modifier.fillMaxWidth(), enabled = minor != null && minor > 0 && wallet != null && categoryOk &&
                (kind != EntryKind.transfer || (to != null && to.id != wallet?.id && net != null && net >= 0 && (!different || effective != null))))
            if (transferFailed) Text(tr("Transfer gagal: kurs belum tersedia atau fee melebihi nominal.", "Transfer failed: no rate, or the fee is larger than the amount."), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            if (!categoryOk && minor != null) Hint(tr("Pilih kategori dulu.", "Choose a category first."))
        }
    }
    if (confirmDelete && existing != null) ConfirmDialog(tr("Hapus transaksi ini?", "Delete this transaction?"), tr("Saldo dompet dihitung ulang.", "The wallet balance is recalculated."), tr("Hapus", "Delete"), { confirmDelete = false }) {
        confirmDelete = false; vm.deleteTx(existing); vm.back()
    }
}

/** M17 (add) and edit. When editing, type and currency stay fixed; name, icon, colour and opening balance can change. */
@Composable
fun AddWalletScreen(vm: AppViewModel, editId: String? = null, parentId: String? = null) {
    val ledger by vm.ledger.collectAsState()
    val existing = editId?.let { ledger.wallet(it) }
    // Sub-wallet mode: a new one under [parentId], or editing one. Its type and currency are the parent's.
    val parent = ledger.wallet(parentId ?: existing?.parentId)
    val sub = parent != null
    var name by remember { mutableStateOf(existing?.name ?: "") }
    var kind by remember { mutableStateOf(existing?.kind?.let { if (it == WalletKind.investasi || it == WalletKind.kartu) it else WalletKind.biasa } ?: WalletKind.biasa) }
    var icon by remember { mutableStateOf(existing?.let { it.icon ?: legacyIcon(it.kind) } ?: "wallet") }
    var color by remember { mutableStateOf(existing?.color) }
    var currency by remember { mutableStateOf(existing?.currency ?: parent?.currency ?: ledger.profile?.primaryCurrency ?: "IDR") }
    if (sub && existing == null) LaunchedEffect(Unit) { kind = WalletKind.investasi; if (icon == "wallet") icon = "trending" }
    var confirmDelete by remember { mutableStateOf(false) }
    fun plain(minor: Long, cur: String) = com.arthatis.wallet.core.toMajor(minor, cur).stripTrailingZeros().toPlainString()
    // A card's opening value is the bill it already had (a debt, stored negative); it is entered as a positive amount.
    var opening by remember { mutableStateOf(existing?.let { if (it.openingMinor == 0L) "" else plain(if (it.kind == WalletKind.kartu) -it.openingMinor else it.openingMinor, it.currency) } ?: "") }
    var limit by remember { mutableStateOf(existing?.creditLimitMinor?.let { plain(it, existing.currency) } ?: "") }
    var dueDay by remember { mutableStateOf(existing?.dueDay?.toString() ?: "") }
    Column(Modifier.fillMaxSize()) {
        TopBar(when {
            sub && existing == null -> tr("Tambah sub-dompet", "Add sub-wallet")
            sub -> tr("Ubah sub-dompet", "Edit sub-wallet")
            existing == null -> tr("Tambah dompet", "Add wallet")
            else -> tr("Ubah dompet", "Edit wallet")
        }, onBack = { vm.back() })
        Page {
            if (sub) {
                AppTextField(name, { name = it }, tr("Nama sub-dompet", "Sub-wallet name"), supporting = tr("Contoh: BTC, ETH, Saham, Reksa dana.", "Example: BTC, ETH, Stocks, Mutual fund."))
                Hint(tr("Bagian dari ${parent!!.name} (${parent.currency}). Saldonya ikut dihitung di saldo ${parent.name}.", "Part of ${parent!!.name} (${parent.currency}). Its balance counts toward ${parent.name}'s."))
                WalletStyleFields(icon, { icon = it }, color, { color = it })
                AmountField(opening, { opening = it }, currency, tr("Nilai awal (opsional)", "Starting value (optional)"), supporting = tr("Nilai yang sudah ada sebelum mulai mencatat. Bukan pemasukan.", "Value already there before you started tracking. Not income."))
                AppButton(if (existing == null) tr("Simpan sub-dompet", "Save sub-wallet") else tr("Simpan perubahan", "Save changes"), {
                    val minor = evaluateExpression(opening)?.let { runCatching { toMinor(it, currency) }.getOrNull() } ?: 0L
                    if (existing == null) vm.saveSubWallet(parent, name.trim(), minor, icon, color)
                    else vm.updateWallet(existing.copy(name = name.trim(), icon = icon, color = color, openingMinor = minor))
                    vm.back()
                }, Modifier.fillMaxWidth(), enabled = name.isNotBlank())
            } else {
            AppTextField(name, { name = it }, tr("Nama dompet", "Wallet name"), supporting = tr("Contoh: Wise, Jenius, Celengan.", "Example: Wise, Jenius, Piggy bank."))
            FieldLabel(tr("Tipe", "Type"))
            ChipRow { listOf(WalletKind.biasa, WalletKind.investasi, WalletKind.kartu).forEach { k -> AppChip(walletKindLabel(k), kind == k, { if (existing == null) { kind = k; if (icon == "wallet" || icon == "trending" || icon == "card") icon = legacyIcon(k) } }, enabled = existing == null) } }
            if (kind == WalletKind.kartu) Hint(tr("Limit kartu bukan uangmu: saldo kartu 0 bila tidak dipakai dan minus (utang) bila dipakai. Utangnya mengurangi total saldo di Beranda.", "A card's limit isn't your money: the card is 0 when unused and negative (debt) when used. The debt reduces the total balance on Home."))
            if (kind == WalletKind.investasi) Hint(tr("Ikut dihitung di total saldo.", "Counted in the total balance."))
            WalletStyleFields(icon, { icon = it }, color, { color = it })
            FieldLabel(tr("Mata uang", "Currency"))
            ChipRow { supportedCurrencies.forEach { c -> AppChip("${c.code} ${c.symbol}", currency == c.code, { if (existing == null) currency = c.code }, enabled = existing == null) } }
            if (kind == WalletKind.kartu) {
                AmountField(opening, { opening = it }, currency, tr("Tagihan saat ini (opsional)", "Current bill (optional)"), supporting = tr("Utang kartu yang sudah ada sebelum mulai mencatat. Bukan pengeluaran baru.", "Debt the card already had before you started tracking. Not a new expense."))
                AmountField(limit, { limit = it }, currency, tr("Limit (opsional)", "Limit (optional)"), supporting = tr("Hanya info sisa limit; tidak pernah dihitung sebagai saldo.", "Only for the remaining limit; never counted as a balance."))
                AppTextField(dueDay, { v -> dueDay = v.filter(Char::isDigit).take(2) }, tr("Tanggal jatuh tempo (1–31, opsional)", "Due date (1–31, optional)"), keyboard = KeyboardType.Number,
                    supporting = tr("Pengingat bayar tagihan muncul H-3 dan pada hari jatuh tempo bila masih ada utang.", "A bill reminder appears 3 days before and on the due date while there is debt."),
                    error = dueDay.isNotEmpty() && dueDay.toInt() !in 1..31)
            } else AmountField(opening, { opening = it }, currency, tr("Saldo awal (opsional)", "Opening balance (optional)"), supporting = tr("Uang yang sudah ada sebelum mulai mencatat. Tidak dihitung sebagai pemasukan.", "Money already there before you started tracking. Not counted as income."))
            val dueOk = dueDay.isEmpty() || dueDay.toInt() in 1..31
            AppButton(if (existing == null) tr("Simpan dompet", "Save wallet") else tr("Simpan perubahan", "Save changes"), {
                val entered = evaluateExpression(opening)?.let { runCatching { toMinor(it, currency) }.getOrNull() } ?: 0L
                val card = kind == WalletKind.kartu
                val minor = if (card) -kotlin.math.abs(entered) else entered
                val limitMinor = if (card) evaluateExpression(limit)?.let { runCatching { toMinor(it, currency) }.getOrNull() }?.takeIf { it > 0 } else null
                val due = if (card) dueDay.toIntOrNull()?.takeIf { it in 1..31 } else null
                if (existing == null) vm.saveWallet(name.trim(), kind, currency, minor, icon, color, limitMinor, due)
                else vm.updateWallet(existing.copy(name = name.trim(), icon = icon, color = color, openingMinor = minor, creditLimitMinor = limitMinor, dueDay = due))
                vm.back()
            }, Modifier.fillMaxWidth(), enabled = name.isNotBlank() && dueOk)
            }
            if (existing != null) {
                androidx.compose.foundation.layout.Spacer(Modifier.height(24.dp))
                androidx.compose.material3.OutlinedButton(
                    { confirmDelete = true }, Modifier.fillMaxWidth().height(48.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                    colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                ) {
                    androidx.compose.material3.Icon(Icons.Rounded.Delete, null, Modifier.size(18.dp))
                    androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                    Text(if (sub) tr("Hapus sub-dompet", "Delete sub-wallet") else tr("Hapus dompet", "Delete wallet"))
                }
            }
        }
    }
    if (existing != null && confirmDelete) {
        val subs = ledger.subsOf(existing)
        val ids = setOf(existing.id) + subs.map { it.id }
        val count = ledger.liveTxs.count { it.walletId in ids || it.toWalletId in ids }
        ConfirmDialog(
            tr("Hapus ${existing.name}?", "Delete ${existing.name}?"),
            when {
                // A sub-wallet hands everything to its parent, so the parent's total stays the same.
                sub -> tr("$count transaksi dan nilai awalnya pindah ke ${parent!!.name} (Belum dialokasikan). Saldo ${parent.name} tidak berubah.", "Its $count transactions and starting value move to ${parent!!.name} (Not allocated). ${parent.name}'s balance stays the same.")
                subs.isNotEmpty() -> tr("Dompet, ${subs.size} sub-dompet, dan $count transaksinya dihapus dari perangkat ini dan perangkat tersinkron.", "The wallet, its ${subs.size} sub-wallets and $count transactions are removed from this device and synced devices.")
                else -> tr("Dompet dan $count transaksinya dihapus dari perangkat ini dan perangkat tersinkron.", "The wallet and its $count transactions are removed from this device and synced devices.")
            },
            tr("Hapus", "Delete"), { confirmDelete = false },
        ) { confirmDelete = false; vm.deleteWallet(existing); vm.back() }
    }
}
