package com.arthatis.wallet.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CategoryTreeTest {
    @Test fun everySubCategoryPointsAtAnExistingRootOfTheSameKind() {
        val keys = defaultCategories.associateBy { it.key }
        assertEquals(keys.size, defaultCategories.size, "keys are unique")
        defaultCategories.filter { it.parent != null }.forEach { sub ->
            val parent = assertNotNull(keys[sub.parent], "parent of ${sub.key}")
            assertNull(parent.parent, "sub-categories are one level deep")
            assertEquals(parent.kind, sub.kind)
            assertEquals(parent.color, sub.color, "sub-categories inherit the parent color")
        }
    }

    @Test fun roots() {
        val roots = defaultCategories.filter { it.parent == null }
        assertTrue(roots.any { it.key == "exp:tagihan" && it.kind == EntryKind.expense })
        assertTrue(roots.any { it.key == "inc:gaji" && it.kind == EntryKind.income })
        assertTrue(roots.any { it.key == "trf:tabungan" && it.kind == EntryKind.transfer })
        // Expense 13: the user's 12 plus Investasi (value decrease, 9 Dec 2026).
        assertEquals(listOf(13, 9, 8), EntryKind.entries.map { k -> roots.count { it.kind == k } })
        assertTrue(defaultCategories.any { it.key == "exp:investasi/penurunan-nilai" && it.parent == "exp:investasi" })
        assertTrue(defaultCategories.any { it.key == "inc:investasi/kenaikan-nilai" && it.parent == "inc:investasi" })
        // Adding that root kept every other root's colour (they cycle as before; it has its own).
        assertEquals("#3A646F", roots.first { it.key == "exp:lainnya" }.color)
        assertEquals("#6750A4", roots.first { it.key == "inc:pengembalian-dana" }.color)
        roots.forEach { assertTrue(it.icon in categoryIconKeys, "icon of ${it.key}") }
        assertTrue(defaultCategories.filter { it.parent != null }.all { it.icon == null })
    }

    @Test fun retiredKeysAreNotDefaultsAnyMore() {
        val keys = defaultCategories.map { it.key }.toSet()
        assertTrue(retiredCategoryKeys.none { it in keys })
    }

    @Test fun subCategoryRoundTripsThroughCsv() {
        val now = 1_700_000_000_000L
        val wallet = Wallet("w1", "BCA", WalletKind.biasa, "IDR", 0, 0, now)
        val parent = Category("c-belanja", "exp:belanja", "Belanja", EntryKind.expense, "#6750A4", false, 0, now)
        val sub = Category("c-fashion", "exp:belanja/fashion", "Fashion", EntryKind.expense, "#6750A4", false, 0, now, parentId = "c-belanja")
        val tx = Tx("t1", "w1", null, "c-belanja", EntryKind.expense, 50_000 * 100, occurredAt = now, updatedAt = now, subCategoryId = "c-fashion")
        val csv = toCsv(ArchiveData(createdAt = now, wallets = listOf(wallet), categories = listOf(parent, sub), transactions = listOf(tx)))
        assertTrue(csv.lines().first().endsWith(",subcategory"))
        val back = assertNotNull(csvToArchive(csv, now))
        val importedTx = back.transactions.single()
        val importedSub = back.categories.single { it.id == importedTx.subCategoryId }
        assertEquals("Fashion", importedSub.name)
        val importedParent = back.categories.single { it.id == importedTx.categoryId }
        assertEquals("Belanja", importedParent.name)
        assertEquals(importedParent.id, importedSub.parentId)
    }

    @Test fun oldNineColumnCsvStillImports() {
        val csv = "date,wallet,kind,category,amount,currency,to_wallet,to_amount,note\n2026-11-01,BCA,expense,Belanja,10,IDR,,,\"bakso\"\n"
        val back = assertNotNull(csvToArchive(csv, 1L))
        assertNull(back.transactions.single().subCategoryId)
    }

    @Test fun csvImportMatchesCategoryByKind() {
        val now = 1_700_000_000_000L
        val expenseBills = Category("local-exp", "exp:tagihan", "Tagihan", EntryKind.expense, "#8B5000", false, 0, now)
        val incomeBills = Category("in-inc", null, "Tagihan", EntryKind.income, "#1B6D35", false, 0, now)
        val wallet = Wallet("w1", "BCA", WalletKind.biasa, "IDR", 0, 0, now)
        val incoming = ArchiveData(createdAt = now, wallets = listOf(wallet), categories = listOf(incomeBills),
            transactions = listOf(Tx("t1", "w1", null, "in-inc", EntryKind.income, 10_000, occurredAt = now, updatedAt = now)))
        val local = ArchiveData(createdAt = now, wallets = listOf(wallet), categories = listOf(expenseBills), transactions = emptyList())
        val merged = reconcileCsv(incoming, local)
        assertEquals("in-inc", merged.transactions.single().categoryId, "income Tagihan must not map to the expense root")
    }
}
