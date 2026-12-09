package com.arthatis.wallet.core

import java.math.BigDecimal
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** US dollars in minor units (4 decimals). */
private fun usd(n: Long) = n * 10_000L

// Mirrored by web/test/subWallet.test.ts.
class SubWalletTest {
    private val binance = Wallet("bn", "Binance", WalletKind.investasi, "USD", usd(100), position = 0, updatedAt = 1)
    private val bca = Wallet("bca", "BCA", WalletKind.biasa, "IDR", 0, position = 1, updatedAt = 1)
    private val btc = newSubWallet("btc", binance, listOf(binance), "BTC", usd(500), null, null, 1)!!
    private val eth = newSubWallet("eth", binance, listOf(binance, btc), "ETH", usd(300), null, null, 1)!!
    private val wallets = listOf(binance, bca, btc, eth)
    private val rates = Rates(emptyMap(), mapOf("USD/IDR" to BigDecimal("16000")))

    @Test fun subWalletTakesParentKindAndCurrencyAndGoesLast() {
        assertEquals("bn", btc.parentId); assertEquals(WalletKind.investasi, btc.kind); assertEquals("USD", btc.currency)
        assertEquals(0, btc.position); assertEquals(1, eth.position)
        assertNull(newSubWallet("x", bca, wallets, "X", 0, null, null, 1), "only investment wallets hold subs")
        assertNull(newSubWallet("x", btc, wallets, "X", 0, null, null, 1), "one level only")
        assertEquals(listOf("bn", "bca"), topWallets(wallets).map { it.id })
        assertEquals(listOf("btc", "eth"), subWallets(binance, wallets).map { it.id })
    }

    @Test fun parentShowsItsOwnPlusSubsAndTotalsCountOnce() {
        assertEquals(usd(900), walletTotal(binance, wallets, emptyList()))
        assertEquals(usd(900) * 16_000, totalBalance(wallets, emptyList(), "IDR", rates))
        // A transfer between subs of one parent moves value inside it.
        val t = buildTransfer("t", btc, eth, usd(200), rates, null, 0, 0, categoryId = "c")!!
        assertEquals(usd(900), walletTotal(binance, wallets, listOf(t)))
        assertEquals(usd(300), walletBalance(btc, listOf(t))); assertEquals(usd(500), walletBalance(eth, listOf(t)))
    }

    @Test fun revaluationRecordsGainAsIncomeAndLossAsExpense() {
        val up = revaluation("r1", btc, emptyList(), usd(650), "inc", "incSub", "Penyesuaian nilai", 5)!!
        assertEquals(EntryKind.income, up.kind); assertEquals(usd(150), up.amountMinor); assertEquals("incSub", up.subCategoryId)
        assertEquals(usd(650), walletBalance(btc, listOf(up)))
        val down = revaluation("r2", btc, listOf(up), usd(400), "exp", null, "Penyesuaian nilai", 6)!!
        assertEquals(EntryKind.expense, down.kind); assertEquals(usd(250), down.amountMinor)
        assertNull(revaluation("r3", btc, listOf(up, down), usd(400), "exp", null, "", 7))
    }

    @Test fun revaluationCategoryUsesTheNewDefaults() {
        val cats = defaultCategoryWrites(emptyList(), emptySet(), 0)
        val (root, sub) = assertNotNull(revaluationCategory(true, cats))
        assertEquals(VALUE_UP_ROOT, cats.first { it.id == root }.key); assertEquals(VALUE_UP_KEY, cats.first { it.id == sub }.key)
        val (downRoot, downSub) = assertNotNull(revaluationCategory(false, cats))
        assertEquals(EntryKind.expense, cats.first { it.id == downRoot }.kind); assertEquals(VALUE_DOWN_KEY, cats.first { it.id == downSub }.key)
        assertNull(revaluationCategory(false, cats.map { if (it.key == VALUE_DOWN_ROOT) it.copy(deletedAt = 1) else it }))
    }

    @Test fun deletingASubKeepsTheParentTotal() {
        val buy = buildTransfer("t1", binance, btc, usd(50), rates, null, 0, 0, categoryId = "c")!!
        val feeBuy = buildTransfer("t2", binance, btc, usd(20), rates, null, 0, 0, feeMinor = usd(1), categoryId = "c")!!
        val gain = revaluation("r", btc, listOf(buy, feeBuy), usd(600), "inc", null, "", 1)!!
        val fromBank = buildTransfer("t3", bca, btc, usd(10) * 16_000, rates, null, 0, 0, categoryId = "c")!!
        val txs = listOf(buy, feeBuy, gain, fromBank)
        val before = walletTotal(binance, wallets, txs)
        val dca = Recurring("r", "DCA", "btc", "c", EntryKind.expense, usd(5), Frequency.monthly, updatedAt = 0)
        val d = subWalletDeletion(btc, binance, txs, 9, listOf(dca))
        assertEquals(listOf("bn"), d.recurring.map { it.walletId }, "recurring entries move to the parent")
        assertEquals(listOf("t1"), d.dropped.map { it.id }, "plain parent-sub transfer dropped, the one with a fee stays")
        assertTrue(d.moved.all { it.walletId != "btc" && it.toWalletId != "btc" })
        val after = txs.map { t -> d.moved.firstOrNull { it.id == t.id } ?: d.dropped.firstOrNull { it.id == t.id } ?: t }
        val newWallets = listOf(d.parent, bca, d.sub, eth)
        assertEquals(before, walletTotal(d.parent, newWallets, after))
        assertEquals(usd(100) + usd(500), d.parent.openingMinor)
    }

    @Test fun csvWritesAndReadsSubWalletsAsParentSlashSub() {
        val t = buildTransfer("t", binance, btc, usd(50), rates, null, 0, 0, categoryId = null)!!
        val csv = toCsv(ArchiveData(createdAt = 0, device = "x", wallets = wallets, categories = emptyList(), transactions = listOf(t)))
        assertTrue(csv.lines()[1].contains("\"Binance\"") && csv.lines()[1].contains("\"Binance / BTC\""), csv)
        val back = csvToArchive(csv, 1)!!
        val parent = back.wallets.first { it.name == "Binance" }; val sub = back.wallets.first { it.name == "BTC" }
        assertEquals(WalletKind.investasi, parent.kind); assertEquals(parent.id, sub.parentId)
        // Importing into a phone that already has Binance › BTC matches both instead of adding wallets.
        val local = ArchiveData(createdAt = 0, device = "p", wallets = wallets, categories = emptyList(), transactions = emptyList())
        val r = reconcileCsv(back, local)
        assertTrue(r.wallets.isEmpty()); assertEquals("bn", r.transactions[0].walletId); assertEquals("btc", r.transactions[0].toWalletId)
    }

    @Test fun reportListsSubWalletsUnderTheirParent() {
        val r = buildReport(wallets, emptyList(), "USD", rates, 0, Long.MAX_VALUE)!!
        assertEquals(listOf("bn", "btc", "eth", "bca"), r.wallets.map { it.wallet.id })
    }
}
