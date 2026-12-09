package com.arthatis.wallet.ui

import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Rates
import com.arthatis.wallet.core.Wallet
import com.arthatis.wallet.core.WalletKind
import com.arthatis.wallet.core.buildTransfer
import com.arthatis.wallet.core.formatMinor
import com.arthatis.wallet.data.Ledger
import kotlin.test.Test
import kotlin.test.assertEquals

/** A transfer IDR → USD saved "by amount received" shows the USD it received in the USD wallet, not rupiah. */
class TransferAmountTest {
    private val idr = Wallet("idr", "BCA", WalletKind.biasa, "IDR", updatedAt = 0)
    private val usd = Wallet("usd", "Wise", WalletKind.biasa, "USD", updatedAt = 0)

    @Test fun destinationWalletShowsReceivedAmountInItsCurrency() {
        // Rp1.600.000 sent, $100 received, $1 fee: the USD wallet got $99.
        val tx = buildTransfer("t", idr, usd, 1_600_000_0000L, Rates(emptyMap(), emptyMap()), null, 0, 0,
            receivedMinor = 100_0000L, feeMinor = 1_0000L)!!
        assertEquals(EntryKind.transfer, tx.kind)
        assertEquals(99_0000L, tx.toAmountMinor)
        val ledger = Ledger(wallets = listOf(idr, usd), txs = listOf(tx))
        val sign = txSign(EntryKind.transfer)
        assertEquals(formatMinor(99_0000L, "USD", sign), txAmount(tx, ledger, usd.id))
        assertEquals(formatMinor(1_600_000_0000L, "IDR", sign), txAmount(tx, ledger, idr.id))
        assertEquals(formatMinor(1_600_000_0000L, "IDR", sign), txAmount(tx, ledger))
    }
}
