package com.arthatis.wallet.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.arthatis.wallet.AppViewModel
import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Sign
import com.arthatis.wallet.core.evaluateExpression
import com.arthatis.wallet.core.formatMinor
import com.arthatis.wallet.core.revaluationCategory
import com.arthatis.wallet.core.toMajor
import com.arthatis.wallet.core.toMinor
import com.arthatis.wallet.core.walletBalance

/**
 * "Perbarui nilai": an investment (or one of its sub-wallets) changed value without a transaction. The user types the
 * current value; the difference is saved as a "value adjustment" entry: a gain as income (Investasi › Kenaikan Nilai),
 * a loss as an expense (Investasi › Penurunan Nilai). Both categories can be changed; one is required.
 */
@Composable
fun RevalueScreen(vm: AppViewModel, walletId: String) {
    val ledger by vm.ledger.collectAsState()
    val wallet = ledger.wallet(walletId)
    if (wallet == null || wallet.deletedAt != null) { LaunchedEffect(Unit) { vm.back() }; return }
    val current = walletBalance(wallet, ledger.txs)
    val hasSubs = ledger.subsOf(wallet).isNotEmpty()
    val name = if (hasSubs) "${wallet.name} · ${tr("Belum dialokasikan", "Not allocated")}" else walletLabel(wallet, ledger)
    var value by remember { mutableStateOf(toMajor(current, wallet.currency).stripTrailingZeros().toPlainString()) }
    val newMinor = evaluateExpression(value)?.let { runCatching { toMinor(it, wallet.currency) }.getOrNull() }
    val diff = newMinor?.let { it - current }
    val up = (diff ?: 0) > 0
    // One choice per direction, so flipping between gain and loss keeps what was picked for each.
    var upCat by remember { mutableStateOf(revaluationCategory(true, ledger.categories)) }
    var downCat by remember { mutableStateOf(revaluationCategory(false, ledger.categories)) }
    val chosen = if (up) upCat else downCat
    var note by remember { mutableStateOf("") }
    val defaultNote = tr("Penyesuaian nilai", "Value adjustment")
    val updated = tr("Nilai diperbarui", "Value updated")
    Column(Modifier.fillMaxSize()) {
        TopBar(tr("Perbarui nilai", "Update value"), onBack = { vm.back() })
        Page {
            Hint(tr("Nilai $name tercatat ${formatMinor(current, wallet.currency)}. Isi nilainya sekarang; selisihnya dicatat sebagai transaksi.", "$name is recorded at ${formatMinor(current, wallet.currency)}. Enter its value now; the difference is saved as an entry."))
            AmountField(value, { value = it }, wallet.currency, tr("Nilai sekarang", "Current value"), error = newMinor == null || newMinor < 0)
            when {
                diff == null || diff == 0L -> Hint(tr("Nilainya sama, tidak ada yang dicatat.", "Same value, nothing to record."))
                up -> Text(tr("Untung ${formatMinor(diff, wallet.currency, Sign.Plus)}, dicatat sebagai pemasukan.", "Gain of ${formatMinor(diff, wallet.currency, Sign.Plus)}, saved as income."), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary)
                else -> Text(tr("Rugi ${formatMinor(-diff, wallet.currency, Sign.Minus)}, dicatat sebagai pengeluaran.", "Loss of ${formatMinor(-diff, wallet.currency, Sign.Minus)}, saved as an expense."), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.error)
            }
            if (diff != null && diff != 0L) {
                FieldLabel(tr("Kategori", "Category"))
                CategoryPicker(ledger, if (up) EntryKind.income else EntryKind.expense, chosen?.first, chosen?.second,
                    { id -> if (up) upCat = id to null else downCat = id to null },
                    { sub -> if (up) upCat = upCat?.first?.let { it to sub } else downCat = downCat?.first?.let { it to sub } })
                AppTextField(note, { note = it }, tr("Catatan", "Note"), supporting = tr("Kosong = \"$defaultNote\".", "Empty = \"$defaultNote\"."))
            }
            AppButton(tr("Simpan", "Save"), {
                val cat = chosen ?: return@AppButton
                vm.revalue(wallet, newMinor ?: return@AppButton, cat.first, cat.second, note.trim().ifBlank { defaultNote })
                vm.back(); vm.say(updated)
            }, Modifier.fillMaxWidth(), enabled = diff != null && diff != 0L && newMinor >= 0 && chosen != null)
            if (diff != null && diff != 0L && chosen == null) Hint(tr("Pilih kategori dulu.", "Choose a category first."))
        }
    }
}
