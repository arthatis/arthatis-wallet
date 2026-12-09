package com.arthatis.wallet.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CalendarToday
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.arthatis.wallet.core.Wallet
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import com.arthatis.wallet.core.formatMinor
import com.arthatis.wallet.core.walletBalance
import com.arthatis.wallet.data.Ledger

/** A wallet card that opens a list to choose from. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WalletPicker(selected: Wallet?, ledger: Ledger, onSelect: (Wallet) -> Unit, exclude: String? = null, placeholder: String = tr("Pilih dompet", "Choose wallet"), compact: Boolean = false) {
    var open by remember { mutableStateOf(false) }
    // A wallet with sub-wallets is picked for its own part ("not allocated"); its subs are listed under it.
    @Composable fun ownLabel(w: Wallet) = if (ledger.subsOf(w).isNotEmpty()) tr("Belum dialokasikan", "Not allocated") else walletMeta(w)
    if (selected == null) AppButton(placeholder, { open = true }, Modifier, style = BtnStyle.Outlined)
    else WalletCard(walletLabel(selected, ledger), ownLabel(selected), lastUsed(selected, ledger), formatMinor(walletBalance(selected, ledger.txs), selected.currency), walletIcon(selected), tint = walletTint(selected), compact = compact) { open = true }
    if (open) ModalBottomSheet(onDismissRequest = { open = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ledger.topWallets.forEach { w ->
                if (w.id != exclude) WalletCard(w.name, ownLabel(w), null, formatMinor(walletBalance(w, ledger.txs), w.currency), walletIcon(w), tint = walletTint(w)) { onSelect(w); open = false }
                ledger.subsOf(w).filter { it.id != exclude }.forEach { s ->
                    WalletCard(s.name, tr("Sub-dompet ${w.name}", "${w.name} sub-wallet"), null, formatMinor(walletBalance(s, ledger.txs), s.currency), walletIcon(s), Modifier.padding(start = 24.dp), tint = walletTint(s)) { onSelect(s); open = false }
                }
            }
        }
    }
}

/** Date chip that opens the M3 date picker. [millis] is UTC midnight. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateChip(millis: Long, onPick: (Long) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val day = com.arthatis.wallet.core.dayOf(millis)
    AppChip(if (day == java.time.LocalDate.now(java.time.ZoneOffset.UTC)) tr("Hari ini", "Today") else shortDate(day), false, { open = true }, leading = Icons.Rounded.CalendarToday)
    if (open) {
        val state = androidx.compose.material3.rememberDatePickerState(initialSelectedDateMillis = millis)
        androidx.compose.material3.DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = { androidx.compose.material3.TextButton({ state.selectedDateMillis?.let(onPick); open = false }) { androidx.compose.material3.Text("OK") } },
            dismissButton = { androidx.compose.material3.TextButton({ open = false }) { androidx.compose.material3.Text(tr("Batal", "Cancel")) } },
        ) { androidx.compose.material3.DatePicker(state) }
    }
}

/**
 * Category is required: top-level chips of one kind. Sub-category is optional: after a category is picked, its
 * sub-categories appear below, and tapping the selected one clears it. Switching category clears the sub-category.
 */
@Composable
fun CategoryPicker(ledger: Ledger, kind: com.arthatis.wallet.core.EntryKind, categoryId: String?, subCategoryId: String?, onCategory: (String) -> Unit, onSubCategory: (String?) -> Unit) {
    ChipRow {
        ledger.rootCategories(kind).forEach { c ->
            AppChip(categoryName(c), categoryId == c.id, { if (categoryId != c.id) { onCategory(c.id); onSubCategory(null) } }, leading = categoryIcon(c))
        }
    }
    val subs = ledger.subCategories(categoryId)
    if (subs.isNotEmpty()) {
        FieldLabel(tr("Sub-kategori (opsional)", "Sub-category (optional)"))
        ChipRow {
            subs.forEach { s -> AppChip(categoryName(s), subCategoryId == s.id, { onSubCategory(if (subCategoryId == s.id) null else s.id) }) }
        }
    }
}

/** Full-width date row that matches the wallet and note fields. Opens the M3 date picker. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateField(millis: Long, onPick: (Long) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val day = com.arthatis.wallet.core.dayOf(millis)
    val label = if (day == java.time.LocalDate.now(java.time.ZoneOffset.UTC)) tr("Hari ini", "Today") else shortDate(day)
    AppCard(onClick = { open = true }, padding = 16.dp) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(Icons.Rounded.CalendarToday, null, tint = MaterialTheme.colorScheme.primary)
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
        }
    }
    if (open) {
        val state = androidx.compose.material3.rememberDatePickerState(initialSelectedDateMillis = millis)
        androidx.compose.material3.DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = { androidx.compose.material3.TextButton({ state.selectedDateMillis?.let(onPick); open = false }) { androidx.compose.material3.Text("OK") } },
            dismissButton = { androidx.compose.material3.TextButton({ open = false }) { androidx.compose.material3.Text(tr("Batal", "Cancel")) } },
        ) { androidx.compose.material3.DatePicker(state) }
    }
}
