package com.arthatis.wallet.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.arthatis.wallet.AppViewModel
import com.arthatis.wallet.core.CurrencyInfo
import com.arthatis.wallet.core.RatePair
import com.arthatis.wallet.core.formatRate
import com.arthatis.wallet.core.parseRateInput
import com.arthatis.wallet.core.supportedCurrencies

/** Main currency (dropdown), then one row per currency with its rate against IDR. Add and remove live here too. */
@Composable
fun CurrencyScreen(vm: AppViewModel) {
    val ledger by vm.ledger.collectAsState()
    val rates by vm.rates.collectAsState()
    val primary = ledger.profile?.primaryCurrency ?: "IDR"
    var editRate by remember { mutableStateOf<RatePair?>(null) }
    var rateText by remember { mutableStateOf("") }
    var adding by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<CurrencyInfo?>(null) }
    var blocked by remember { mutableStateOf<String?>(null) }
    val others = supportedCurrencies.filter { it.code != "IDR" }

    Column(Modifier.fillMaxSize()) {
        TopBar(tr("Mata uang & kurs", "Currency & rates"), onBack = { vm.back() })
        Page {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(tr("Mata uang utama", "Main currency"), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                        CurrencyDropdown(
                            selected = supportedCurrencies.firstOrNull { it.code == primary } ?: supportedCurrencies.first(),
                            options = supportedCurrencies,
                            onPick = { vm.setPrimaryCurrency(it) },
                        )
                        Hint(tr("Saldo, total, dan input nominal mengikuti mata uang ini.", "Balances, totals and amount input follow this currency."))
                    }
                }

                AppCard(padding = 0.dp) {
                    Column {
                        Row(
                            Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 0.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(tr("Kurs ke rupiah", "Rates to rupiah"), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                            TextButton({ vm.refreshRates() }) { Text(tr("Perbarui", "Refresh")) }
                        }
                        Hint(
                            tr("Ketuk kurs untuk mengubahnya manual. Kosongkan untuk kembali ke kurs API.", "Tap a rate to change it. Clear it to return to the API rate."),
                            Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                        )
                        others.forEach { c ->
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            val pair = RatePair(c.code, "IDR")
                            val rate = rates.effective(pair)
                            Row(
                                Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 10.dp, bottom = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text("1 ${c.code}", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                                    Hint(c.name.ifBlank { c.code })
                                }
                                Column(horizontalAlignment = Alignment.End, modifier = Modifier.clickable { rateText = rate?.let { formatRate(it) } ?: ""; editRate = pair }.padding(horizontal = 8.dp)) {
                                    Text(
                                        rate?.let { "Rp${formatRate(it)}" } ?: "—",
                                        style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.End,
                                    )
                                    Hint(if (rates.isManual(pair)) tr("Manual", "Manual") else tr("Otomatis", "Automatic"), textAlign = TextAlign.End)
                                }
                                if (c.code != primary) {
                                    val users = ledger.wallets.filter { it.currency == c.code }.map { it.name }
                                    val blockedText = if (users.isEmpty()) null else tr(
                                        "${c.code} tidak bisa dihapus karena masih dipakai dompet: ${users.joinToString()}. Pindahkan atau hapus dompet itu dulu.",
                                        "${c.code} can't be removed because wallets still use it: ${users.joinToString()}. Move or delete those wallets first.",
                                    )
                                    IconButton(onClick = { if (blockedText == null) removing = c else blocked = blockedText }) {
                                        Icon(Icons.Rounded.Delete, contentDescription = tr("Hapus ${c.code}", "Remove ${c.code}"), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                } else {
                                    Spacer(Modifier.size(48.dp))
                                }
                            }
                        }
                        Spacer(Modifier.height(4.dp))
                    }
                }

                AppButton(tr("Tambah mata uang", "Add currency"), { adding = true }, Modifier.fillMaxWidth(), style = BtnStyle.Tonal, icon = Icons.Rounded.Add)
            }
        }
    }

    editRate?.let { pair ->
        AlertDialog(
            onDismissRequest = { editRate = null }, title = { Text(tr("Kurs ${pair.base} ke rupiah", "Rate ${pair.base} to rupiah")) },
            text = { AppTextField(rateText, { rateText = it }, tr("Rupiah per 1 ${pair.base}", "Rupiah per 1 ${pair.base}"), keyboard = KeyboardType.Decimal, supporting = tr("Kosongkan untuk kembali ke kurs API.", "Leave empty to use the API rate.")) },
            confirmButton = { TextButton({ vm.editRate(pair.base, pair.quote, parseRateInput(rateText)); editRate = null }) { Text(tr("Simpan", "Save")) } },
            dismissButton = { TextButton({ editRate = null }) { Text(tr("Batal", "Cancel")) } },
        )
    }
    blocked?.let { msg ->
        AlertDialog(
            onDismissRequest = { blocked = null },
            title = { Text(tr("Tidak bisa dihapus", "Can't remove")) },
            text = { Text(msg) },
            confirmButton = { TextButton({ blocked = null }) { Text(tr("Mengerti", "OK")) } },
        )
    }
    removing?.let { c ->
        AlertDialog(
            onDismissRequest = { removing = null },
            title = { Text(tr("Hapus ${c.code}?", "Remove ${c.code}?")) },
            text = { Text(tr("${c.code} hilang dari daftar. Bisa ditambah lagi nanti. Dompet yang memakainya harus dipindah atau dihapus dulu.", "${c.code} is removed from the list. You can add it again later. Wallets using it must be moved or deleted first.")) },
            confirmButton = { TextButton({ vm.removeCurrency(c.code); removing = null }) { Text(tr("Hapus", "Remove"), color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton({ removing = null }) { Text(tr("Batal", "Cancel")) } },
        )
    }
    if (adding) AddCurrencyDialog(vm) { adding = false }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CurrencyDropdown(selected: CurrencyInfo, options: List<CurrencyInfo>, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = open, onExpandedChange = { open = it }) {
        OutlinedTextField(
            value = "${selected.code} · ${selected.name.ifBlank { selected.code }}",
            onValueChange = {}, readOnly = true, singleLine = true,
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = open) },
            modifier = Modifier.menuAnchor(androidx.compose.material3.MenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
        )
        ExposedDropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { c ->
                DropdownMenuItem(
                    text = { Text("${c.code} · ${c.name.ifBlank { c.code }}") },
                    onClick = { onPick(c.code); open = false },
                )
            }
        }
    }
}

/** Lists every currency the rates API publishes; tapping one adds it. Already-added currencies are marked. */
@Composable
fun AddCurrencyDialog(vm: AppViewModel, onDone: () -> Unit) {
    var list by remember { mutableStateOf<Map<String, String>?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { list = vm.availableCurrencies(); loaded = true }
    val owned = supportedCurrencies.map { it.code }.toSet()
    val shown = list?.entries?.filter { (code, name) -> query.isBlank() || code.contains(query, true) || name.contains(query, true) }?.sortedBy { it.key }.orEmpty()
    AlertDialog(
        onDismissRequest = onDone, title = { Text(tr("Tambah mata uang", "Add currency")) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AppTextField(query, { query = it }, tr("Cari kode atau nama", "Search code or name"))
                when {
                    !loaded -> Hint(tr("Memuat daftar…", "Loading list…"))
                    list == null -> Hint(tr("Daftar mata uang tidak bisa dimuat. Periksa koneksi internet.", "Couldn't load the currency list. Check your connection."))
                    shown.isEmpty() -> Hint(tr("Tidak ada yang cocok.", "Nothing matches."))
                }
                Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState())) {
                    shown.forEach { (code, name) ->
                        val has = code in owned
                        Row(
                            Modifier.fillMaxWidth().clickable(enabled = !has) { vm.addCurrency(code, name); onDone() }.padding(vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(code, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                                Hint(name)
                            }
                            if (has) Hint(tr("Sudah ada", "Added"))
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onDone) { Text(tr("Tutup", "Close")) } },
    )
}
