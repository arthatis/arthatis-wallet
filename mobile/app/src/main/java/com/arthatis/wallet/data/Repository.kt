package com.arthatis.wallet.data

import com.arthatis.wallet.core.Budget
import com.arthatis.wallet.core.Category
import com.arthatis.wallet.core.Entity
import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Profile
import com.arthatis.wallet.core.RateOverride
import com.arthatis.wallet.core.Recurring
import com.arthatis.wallet.core.Syncable
import com.arthatis.wallet.core.Tx
import com.arthatis.wallet.core.Wallet
import com.arthatis.wallet.core.categoryDeletion
import com.arthatis.wallet.core.defaultCategoryWrites
import com.arthatis.wallet.core.usedCategoryIds
import com.arthatis.wallet.core.walletInsertion
import com.arthatis.wallet.core.walletPositionWrites
import com.arthatis.wallet.core.ledgerJson
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.KSerializer
import java.util.UUID

data class Ledger(
    val wallets: List<Wallet> = emptyList(),
    val categories: List<Category> = emptyList(),
    val txs: List<Tx> = emptyList(),
    val recurring: List<Recurring> = emptyList(),
    val overrides: List<RateOverride> = emptyList(),
    val budgets: List<Budget> = emptyList(),
    val profile: Profile? = null,
) {
    /** Every live wallet, sub-wallets included (pickers, chat, totals). Lists of wallets use [topWallets]. */
    val liveWallets get() = wallets.filter { it.deletedAt == null }.sortedBy { it.position }
    /** Live wallets that are not sub-wallets, in the user's order. */
    val topWallets get() = com.arthatis.wallet.core.topWallets(wallets)
    /** Live sub-wallets of [w], in their order. */
    fun subsOf(w: Wallet) = com.arthatis.wallet.core.subWallets(w, wallets)
    /** What [w] shows: its own balance plus its sub-wallets'. */
    fun totalOf(w: Wallet) = com.arthatis.wallet.core.walletTotal(w, wallets, txs)
    val liveTxs get() = txs.filter { it.deletedAt == null }.sortedByDescending { it.occurredAt }
    val liveCategories get() = categories.filter { it.deletedAt == null }.sortedBy { it.position }
    fun wallet(id: String?) = wallets.firstOrNull { it.id == id }
    fun category(id: String?) = categories.firstOrNull { it.id == id }
    /** Live top-level categories of one kind, in order. */
    fun rootCategories(kind: EntryKind) = liveCategories.filter { it.parentId == null && it.kind == kind }
    /** Live sub-categories of a parent. */
    fun subCategories(parentId: String?) = if (parentId == null) emptyList() else liveCategories.filter { it.parentId == parentId }
}

fun newId(): String = UUID.randomUUID().toString().replace("-", "").take(20)

/** Single source of truth on the phone. Every write marks the row dirty for sync. */
class Repository(private val dao: WalletDao, private val clock: () -> Long = System::currentTimeMillis) {
    val ledger: Flow<Ledger> = dao.observeRecords().map { rows -> decode(rows) }

    suspend fun snapshot(): Ledger = decode(dao.records())

    private fun decode(rows: List<RecordRow>): Ledger {
        fun <T> of(entity: String, ser: KSerializer<T>) =
            rows.filter { it.entity == entity }.mapNotNull { runCatching { ledgerJson.decodeFromString(ser, it.json) }.getOrNull() }
        return Ledger(
            wallets = of(Entity.WALLET, Wallet.serializer()),
            categories = of(Entity.CATEGORY, Category.serializer()),
            txs = of(Entity.TRANSACTION, Tx.serializer()),
            recurring = of(Entity.RECURRING, Recurring.serializer()),
            overrides = of(Entity.RATE, RateOverride.serializer()),
            budgets = of(Entity.BUDGET, Budget.serializer()),
            profile = of(Entity.SETTING, Profile.serializer()).firstOrNull { it.id == "profile" },
        )
    }

    private suspend fun write(entity: String, record: Syncable, json: String) {
        dao.upsert(listOf(RecordRow(entity, record.id, json, record.updatedAt, record.deletedAt, dirty = true)))
    }

    fun now() = clock()

    suspend fun saveWallet(w: Wallet) { val r = w.copy(updatedAt = now()); write(Entity.WALLET, r, ledgerJson.encodeToString(Wallet.serializer(), r)) }
    suspend fun saveCategory(c: Category) { val r = c.copy(updatedAt = now()); write(Entity.CATEGORY, r, ledgerJson.encodeToString(Category.serializer(), r)) }
    suspend fun saveTx(t: Tx) { val r = t.copy(updatedAt = now()); write(Entity.TRANSACTION, r, ledgerJson.encodeToString(Tx.serializer(), r)) }
    suspend fun saveRecurring(x: Recurring) { val r = x.copy(updatedAt = now()); write(Entity.RECURRING, r, ledgerJson.encodeToString(Recurring.serializer(), r)) }
    suspend fun saveOverride(o: RateOverride) { val r = o.copy(updatedAt = now()); write(Entity.RATE, r, ledgerJson.encodeToString(RateOverride.serializer(), r)) }
    suspend fun saveBudget(b: Budget) { val r = b.copy(updatedAt = now()); write(Entity.BUDGET, r, ledgerJson.encodeToString(Budget.serializer(), r)) }
    suspend fun saveProfile(p: Profile) { val r = p.copy(updatedAt = now()); write(Entity.SETTING, r, ledgerJson.encodeToString(Profile.serializer(), r)) }

    suspend fun deleteTx(t: Tx) { val n = now(); saveTx(t.copy(deletedAt = n)) }
    suspend fun deleteRecurring(x: Recurring) { saveRecurring(x.copy(deletedAt = now())) }
    suspend fun clearOverride(o: RateOverride) { saveOverride(o.copy(deletedAt = now())) }

    /**
     * Deleting a wallet also deletes the transactions that touch it, and its sub-wallets with theirs.
     * A sub-wallet instead hands its entries and opening balance to its parent (see [subWalletDeletion]).
     */
    suspend fun deleteWallet(wallet: Wallet) {
        val ledger = snapshot()
        val parent = ledger.wallet(wallet.parentId)
        if (parent != null) {
            val d = com.arthatis.wallet.core.subWalletDeletion(wallet, parent, ledger.txs, now(), ledger.recurring)
            d.moved.forEach { saveTx(it) }; d.dropped.forEach { saveTx(it) }; d.recurring.forEach { saveRecurring(it) }; saveWallet(d.parent); saveWallet(d.sub)
            return
        }
        val ids = setOf(wallet.id) + ledger.subsOf(wallet).map { it.id }
        ledger.txs.filter { it.deletedAt == null && (it.walletId in ids || it.toWalletId in ids) }.forEach { deleteTx(it) }
        ledger.subsOf(wallet).forEach { saveWallet(it.copy(deletedAt = now())) }
        saveWallet(wallet.copy(deletedAt = now()))
    }

    /** Adds missing defaults, drops unused retired ones and unhides the rest (see [defaultCategoryWrites]). */
    suspend fun ensureDefaults() {
        val l = snapshot()
        defaultCategoryWrites(l.categories, usedCategoryIds(l.txs, l.recurring, l.budgets), now()).forEach { saveCategory(it) }
    }

    /** Deletes a category for good; what used it moves to [replacementId] (see [categoryDeletion]). */
    suspend fun deleteCategory(id: String, replacementId: String?) {
        val l = snapshot()
        val d = categoryDeletion(id, replacementId, l.categories, l.txs, l.recurring, l.budgets, now())
        d.txs.forEach { saveTx(it) }; d.recurring.forEach { saveRecurring(it) }; d.budgets.forEach { saveBudget(it) }; d.categories.forEach { saveCategory(it) }
    }

    /** Position for a new wallet: cards at the end, others just above the first card (the cards below shift down). */
    suspend fun placeNewWallet(isCard: Boolean): Int {
        val (at, shifted) = walletInsertion(snapshot().topWallets, isCard)
        shifted.forEach { saveWallet(it) }
        return at
    }

    /** Saves the wallet order the user arranged. */
    suspend fun saveWalletOrder(ordered: List<Wallet>) { walletPositionWrites(ordered).forEach { saveWallet(it) } }

    /** Used after a restore or when connecting a server: push everything. */
    suspend fun markAllDirty() = dao.markAllDirty()

    /** "Hapus semua data": tombstones for everything the user recorded (see [wipeLedgerWrites]); the vault and sign-in stay. */
    suspend fun wipeData() {
        val l = snapshot()
        val w = com.arthatis.wallet.core.wipeLedgerWrites(l.wallets, l.categories, l.txs, l.recurring, l.budgets, l.overrides, now())
        w.txs.forEach { saveTx(it) }; w.recurring.forEach { saveRecurring(it) }; w.budgets.forEach { saveBudget(it) }
        w.overrides.forEach { saveOverride(it) }; w.categories.forEach { saveCategory(it) }; w.wallets.forEach { saveWallet(it) }
        ensureDefaults()
    }

    suspend fun eraseAll() {
        dao.clearRecords(); dao.clearGroups(); dao.clearKv()
    }
}

fun EntryKind.isOutflow() = this == EntryKind.expense
