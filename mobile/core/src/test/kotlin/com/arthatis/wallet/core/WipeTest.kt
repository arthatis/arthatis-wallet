package com.arthatis.wallet.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class WipeTest {
    @Test fun deletesUserDataAndRestoresDefaultCategories() {
        val defaults = defaultCategoryWrites(emptyList(), emptySet(), 0)
        val food = defaults.first { it.key == "exp:makanan-minuman" }
        val renamed = food.copy(name = "Jajan", color = "#000000")
        val deletedDefault = defaults.first { it.key == "inc:gaji" }.copy(deletedAt = 5)
        val mine = Category("mine", null, "Kopi", EntryKind.expense, "#123456", position = 99, updatedAt = 1)
        val cats = defaults.filter { it.id != food.id && it.key != "inc:gaji" } + renamed + deletedDefault + mine
        val w = Wallet("w", "BCA", WalletKind.biasa, "IDR", updatedAt = 1)
        val sub = Wallet("s", "BTC", WalletKind.investasi, "USD", updatedAt = 1, parentId = "p")
        val gone = Wallet("g", "Old", WalletKind.biasa, "IDR", updatedAt = 1, deletedAt = 3)
        val tx = Tx("t", "w", null, mine.id, EntryKind.expense, 10, occurredAt = 0, updatedAt = 1)
        val rec = Recurring("r", "Netflix", "w", mine.id, EntryKind.expense, 10, Frequency.monthly, updatedAt = 1)
        val budget = Budget("b", food.id, 100, updatedAt = 1)

        val out = wipeLedgerWrites(listOf(w, sub, gone), cats, listOf(tx), listOf(rec), listOf(budget), emptyList(), 9)

        assertEquals(listOf("w", "s"), out.wallets.map { it.id }); assertTrue(out.wallets.all { it.deletedAt == 9L })
        assertEquals(9L, out.txs.single().deletedAt); assertEquals(9L, out.recurring.single().deletedAt); assertEquals(9L, out.budgets.single().deletedAt)
        // user category deleted, renamed and deleted defaults back as shipped, untouched defaults not rewritten
        assertEquals(9L, out.categories.first { it.id == "mine" }.deletedAt)
        assertEquals(food.copy(updatedAt = renamed.updatedAt), out.categories.first { it.id == food.id }.copy(updatedAt = renamed.updatedAt))
        assertEquals(null, out.categories.first { it.key == "inc:gaji" }.deletedAt)
        assertEquals(3, out.categories.size)
    }
}
