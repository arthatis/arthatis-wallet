package com.arthatis.wallet.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CategoriesTest {
    private val now = 1_700_000_000_000L
    private fun cat(id: String, kind: EntryKind = EntryKind.expense, key: String? = null, parent: String? = null, hidden: Boolean = false, position: Int = 0, deletedAt: Long? = null) =
        Category(id, key, id, kind, "#1B6D35", hidden, position, now, deletedAt, parentId = parent)
    private fun tx(id: String, cat: String?, sub: String? = null) = Tx(id, "w", null, cat, EntryKind.expense, 1, occurredAt = now, updatedAt = now, subCategoryId = sub)

    @Test fun seedsEveryDefaultOnAnEmptyLedger() {
        val writes = defaultCategoryWrites(emptyList(), emptySet(), now)
        assertEquals(defaultCategories.size, writes.size)
        assertTrue(writes.all { it.id == "cat_${it.key}" && it.updatedAt == 0L && !it.hidden })
        assertEquals("work", writes.single { it.key == "inc:gaji" }.icon)
        assertEquals("cat_inc:gaji", writes.single { it.key == "inc:gaji/thr" }.parentId)
        // Applying the writes again changes nothing.
        assertEquals(emptyList(), defaultCategoryWrites(writes, emptySet(), now))
    }

    @Test fun deletedDefaultsAreNotSeededAgain() {
        val seeded = defaultCategoryWrites(emptyList(), emptySet(), now)
        val deleted = seeded.map { if (it.key == "exp:hiburan") it.copy(deletedAt = now) else it }
        assertTrue(defaultCategoryWrites(deleted, emptySet(), now).none { it.key == "exp:hiburan" })
    }

    @Test fun retiredDefaultsGoUnlessUsedAndNothingStaysHidden() {
        val seeded = defaultCategoryWrites(emptyList(), emptySet(), now)
        val old = listOf(
            cat("cat_inc:tabungan", EntryKind.income, "inc:tabungan", hidden = false, position = 16),
            cat("cat_inc:tabungan/investasi", EntryKind.income, "inc:tabungan/investasi", parent = "cat_inc:tabungan", position = 17),
            cat("cat_inc:tagihan", EntryKind.income, "inc:tagihan", position = 18),
            cat("cat_food", key = "food", hidden = true),
            cat("mine", hidden = true, position = 200),
        )
        // Only the retired sub-category is used: it and its root stay, visible.
        val writes = defaultCategoryWrites(seeded + old, setOf("cat_inc:tabungan/investasi"), now).associateBy { it.id }
        assertNull(writes["cat_inc:tabungan"]?.deletedAt)
        assertEquals(null, writes["cat_inc:tabungan/investasi"]?.deletedAt)
        assertEquals(now, writes["cat_inc:tagihan"]?.deletedAt)
        assertEquals(now, writes["cat_food"]?.deletedAt)
        assertEquals(false, writes["mine"]?.hidden)
        assertEquals(200, writes["mine"]?.position)
    }

    @Test fun defaultsKeepListOrder() {
        val seeded = defaultCategoryWrites(emptyList(), emptySet(), now)
        val moved = seeded.map { if (it.key == "trf:tabungan") it.copy(position = 22 + 100) else it }
        val fix = defaultCategoryWrites(moved, emptySet(), now).single()
        assertEquals(defaultCategories.indexOfFirst { it.key == "trf:tabungan" }, fix.position)
    }

    @Test fun deletingARootMovesEverythingToTheReplacement() {
        val cats = listOf(cat("a"), cat("a1", parent = "a"), cat("b"), cat("c", EntryKind.income))
        val txs = listOf(tx("t1", "a", "a1"), tx("t2", "a"), tx("t3", "b"))
        val rec = listOf(Recurring("r", "Sewa", "w", "a", EntryKind.expense, 1, Frequency.monthly, updatedAt = now))
        val budgets = listOf(Budget("ba", "a", 10, now), Budget("bb", "b", 20, now))
        assertEquals(CategoryUsage(2, 1, 1), categoryUsage("a", cats, txs, rec, budgets))
        assertFailsWith<IllegalArgumentException> { categoryDeletion("a", null, cats, txs, rec, budgets, now) }
        val d = categoryDeletion("a", "b", cats, txs, rec, budgets, now)
        assertEquals(setOf("a", "a1"), d.categories.map { it.id }.toSet())
        assertTrue(d.categories.all { it.deletedAt == now })
        assertTrue(d.txs.all { it.categoryId == "b" && it.subCategoryId == null })
        assertEquals(setOf("t1", "t2"), d.txs.map { it.id }.toSet())
        assertEquals("b", d.recurring.single().categoryId)
        // "b" already has a budget, so the deleted root's budget is dropped.
        assertEquals(now, d.budgets.single().deletedAt)
        assertEquals(listOf("b"), replacementCategories("a", EntryKind.expense, cats).map { it.id })
    }

    @Test fun budgetMovesWhenTheReplacementHasNone() {
        val cats = listOf(cat("a"), cat("b"))
        val d = categoryDeletion("a", "b", cats, emptyList(), emptyList(), listOf(Budget("ba", "a", 10, now)), now)
        assertEquals("b", d.budgets.single().categoryId)
        assertNull(d.budgets.single().deletedAt)
    }

    @Test fun deletingASubKeepsTransactionsInTheRoot() {
        val cats = listOf(cat("a"), cat("a1", parent = "a"))
        val d = categoryDeletion("a1", null, cats, listOf(tx("t1", "a", "a1"), tx("t2", "a")), emptyList(), emptyList(), now)
        assertEquals(listOf("a1"), d.categories.map { it.id })
        assertEquals("a", d.txs.single().categoryId)
        assertNull(d.txs.single().subCategoryId)
    }

    @Test fun unusedRootNeedsNoReplacement() {
        val d = categoryDeletion("a", null, listOf(cat("a")), emptyList(), emptyList(), emptyList(), now)
        assertEquals(now, d.categories.single().deletedAt)
    }

    @Test fun iconsFallBackToTheDefault() {
        assertEquals("food", categoryIconKey("exp:makanan-minuman/kafe", null))
        assertEquals("store", categoryIconKey("exp:makanan-minuman", "store"))
        assertEquals("transfer", categoryIconKey("trf:tagihan", null))
        assertEquals("work", categoryIconKey("salary", null))
        assertEquals("cash", categoryIconKey(null, null))
        assertEquals("cash", categoryIconKey(null, "not-an-icon"))
    }

    @Test fun rootEditRecoloursSubs() {
        val root = cat("a").copy(color = "#B3261E")
        val out = rootEdit(root, listOf(cat("a"), cat("a1", parent = "a"), cat("b")))
        assertEquals(listOf("a", "a1"), out.map { it.id })
        assertTrue(out.all { it.color == "#B3261E" })
    }
}

class WalletOrderTest {
    private fun w(id: String, position: Int, kind: WalletKind = WalletKind.biasa) = Wallet(id, id, kind, "IDR", 0, position, 1)

    @Test fun moveAndWritePositions() {
        val list = listOf(w("a", 0), w("b", 1), w("c", 2))
        val moved = moveItem(list, 2, 0)
        assertEquals(listOf("c", "a", "b"), moved.map { it.id })
        assertEquals(listOf("c" to 0, "a" to 1, "b" to 2), walletPositionWrites(moved).map { it.id to it.position })
        assertEquals(list, moveItem(list, 1, 1))
        assertEquals(emptyList(), walletPositionWrites(list))
    }

    @Test fun newWalletGoesAboveTheFirstCard() {
        val live = listOf(w("a", 0), w("k", 1, WalletKind.kartu), w("b", 2))
        val (at, shifted) = walletInsertion(live, isCard = false)
        assertEquals(1, at)
        assertEquals(listOf("k" to 2, "b" to 3), shifted.map { it.id to it.position })
        val (cardAt, none) = walletInsertion(live, isCard = true)
        assertEquals(3, cardAt)
        assertEquals(emptyList(), none)
        assertEquals(0 to emptyList<Wallet>(), walletInsertion(emptyList(), isCard = false))
    }
}
