package com.arthatis.wallet.core

/** Records to write for "Hapus semua data" (see [wipeLedgerWrites]). */
data class LedgerWipe(
    val wallets: List<Wallet>, val categories: List<Category>, val txs: List<Tx>,
    val recurring: List<Recurring>, val budgets: List<Budget>, val overrides: List<RateOverride>,
)

/**
 * "Hapus semua data" (12 Dec 2026): every wallet (sub-wallets too), transaction, recurring entry, budget, rate override
 * and user category gets a tombstone, so the deletion syncs to the server and the web like any other delete. Default
 * categories come back as they ship (name, colour, icon, order), even ones the user renamed or deleted. The profile,
 * shared wallets and the device's place in the vault are untouched: the user stays signed in.
 */
fun wipeLedgerWrites(
    wallets: List<Wallet>, categories: List<Category>, txs: List<Tx>, recurring: List<Recurring>,
    budgets: List<Budget>, overrides: List<RateOverride>, now: Long,
): LedgerWipe {
    val defaults = defaultCategories.withIndex().associate { (i, d) -> d.key to (i to d) }
    val idOfKey = categories.filter { it.key != null }.associate { it.key!! to it.id }
    val cats = categories.mapNotNull { c ->
        val d = c.key?.let { defaults[it] }
        when {
            d != null -> {
                val (position, def) = d
                val restored = c.copy(
                    name = def.name, kind = def.kind, color = def.color, hidden = false, position = position, icon = def.icon,
                    parentId = def.parent?.let { idOfKey[it] ?: "cat_$it" }, deletedAt = null,
                )
                restored.takeIf { it != c }
            }
            c.deletedAt == null -> c.copy(deletedAt = now)
            else -> null
        }
    }
    fun <T> live(list: List<T>, deleted: (T) -> Long?, kill: (T) -> T) = list.filter { deleted(it) == null }.map(kill)
    return LedgerWipe(
        wallets = live(wallets, { it.deletedAt }) { it.copy(deletedAt = now) },
        categories = cats,
        txs = live(txs, { it.deletedAt }) { it.copy(deletedAt = now) },
        recurring = live(recurring, { it.deletedAt }) { it.copy(deletedAt = now) },
        budgets = live(budgets, { it.deletedAt }) { it.copy(deletedAt = now) },
        overrides = live(overrides, { it.deletedAt }) { it.copy(deletedAt = now) },
    )
}
