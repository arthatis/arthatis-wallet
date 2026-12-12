package com.arthatis.wallet.ui

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.arthatis.wallet.AppViewModel

/**
 * The email the user verified already belongs to another vault on this server (e.g. after the phone was reset).
 * Two ways on (decided 12 Dec 2026): continue that vault, which needs its recovery key (data is end-to-end encrypted),
 * or start over, which deletes it for good after a second, explicit confirmation.
 */
@Composable
fun EmailConflictDialogs(vm: AppViewModel) {
    val conflict by vm.emailConflict.collectAsState()
    var confirmReplace by remember { mutableStateOf(false) }
    val c = conflict ?: return
    if (!confirmReplace) AlertDialog(
        onDismissRequest = { vm.dismissEmailConflict() },
        title = { Text(tr("Email ini sudah punya vault", "This email already has a vault")) },
        text = {
            Text(
                if (c.canReplace) tr("${c.email.ifBlank { "Email ini" }} sudah dipakai vault lain di server ini. Lanjutkan vault lama untuk mengembalikan datanya (butuh recovery key), atau mulai baru.", "${c.email.ifBlank { "This email" }} already belongs to another vault on this server. Continue that vault to get its data back (needs its recovery key), or start over.")
                else tr("${c.email.ifBlank { "Email ini" }} sudah dipakai vault lain di server ini. Lanjutkan vault lama untuk mengembalikan datanya (butuh recovery key). Mulai baru butuh server versi terbaru.", "${c.email.ifBlank { "This email" }} already belongs to another vault on this server. Continue that vault to get its data back (needs its recovery key). Starting over needs the latest server version."),
            )
        },
        confirmButton = { TextButton({ vm.continueOldVault() }) { Text(tr("Lanjutkan vault lama", "Continue old vault")) } },
        // Only a server that sends `canReplace` can delete the old vault; offering it anyway would loop back here.
        dismissButton = {
            if (c.canReplace) TextButton({ confirmReplace = true }) { Text(tr("Mulai baru", "Start over"), color = MaterialTheme.colorScheme.error) }
            else TextButton({ vm.dismissEmailConflict() }) { Text(tr("Tutup", "Close")) }
        },
    ) else AlertDialog(
        onDismissRequest = { confirmReplace = false },
        title = { Text(tr("Hapus vault lama?", "Delete the old vault?")) },
        text = { Text(tr("Vault lama dan semua datanya di server ini dihapus permanen dan tidak bisa dikembalikan. Email ini, hak admin, dan masa aktif hosted pindah ke vault baru di HP ini.", "The old vault and all its data on this server are deleted for good. This email, admin rights and hosted access move to the new vault on this phone.")) },
        confirmButton = { TextButton({ confirmReplace = false; vm.replaceOldVault() }) { Text(tr("Hapus & mulai baru", "Delete & start over"), color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton({ confirmReplace = false }) { Text(tr("Batal", "Cancel")) } },
    )
}
