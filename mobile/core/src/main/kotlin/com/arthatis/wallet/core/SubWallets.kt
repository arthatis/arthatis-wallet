package com.arthatis.wallet.core

// Sub-wallets of an investment wallet (e.g. Binance → BTC, ETH, XRP). Decided 9 Dec 2026:
// - a sub-wallet is a wallet record with parentId, holding an amount in the parent's currency (no units, no prices);
// - the parent shows its own balance ("not allocated") plus every sub-wallet's;
// - entries and transfers can use a sub-wallet, including transfers between subs of one parent;
// - updating a value records a "value adjustment" entry (gain = income, loss = expense).
// The web mirrors these rules in web/src/app/model.ts.

/** Only top-level investment wallets can hold sub-wallets. */
fun canHaveSubWallets(wallet: Wallet): Boolean = wallet.kind.isInvestment && wallet.parentId == null

/** Live top-level wallets (no sub-wallets), in the user's order. */
fun topWallets(wallets: List<Wallet>): List<Wallet> = wallets.filter { it.deletedAt == null && it.parentId == null }.sortedBy { it.position }

/** Live sub-wallets of [parent], in their order within the parent. */
fun subWallets(parent: Wallet, wallets: List<Wallet>): List<Wallet> =
    wallets.filter { it.deletedAt == null && it.parentId == parent.id }.sortedBy { it.position }

/**
 * What a wallet shows: its own balance plus its sub-wallets'. Totals over many wallets keep using [walletBalance] per
 * record ([totalBalance] and friends), so nothing is counted twice.
 */
fun walletTotal(wallet: Wallet, wallets: List<Wallet>, txs: List<Tx>): Long =
    walletBalance(wallet, txs) + subWallets(wallet, wallets).sumOf { walletBalance(it, txs) }

/** A new sub-wallet under [parent]: same kind and currency, placed last among its siblings. Null when [parent] cannot hold one. */
fun newSubWallet(
    id: String, parent: Wallet, wallets: List<Wallet>, name: String, openingMinor: Long, icon: String?, color: String?, now: Long,
): Wallet? {
    if (!canHaveSubWallets(parent) || name.isBlank()) return null
    val position = (subWallets(parent, wallets).maxOfOrNull { it.position } ?: -1) + 1
    return Wallet(id, name.trim(), parent.kind, parent.currency, openingMinor, position, now, icon = icon, color = color, parentId = parent.id)
}

/** Category keys of a value adjustment: a gain is income, a loss is an expense. */
const val VALUE_UP_ROOT = "inc:investasi"
const val VALUE_UP_KEY = "inc:investasi/kenaikan-nilai"
const val VALUE_DOWN_ROOT = "exp:investasi"
const val VALUE_DOWN_KEY = "exp:investasi/penurunan-nilai"

/** The default (root id, sub id) for a value adjustment, or null when the user deleted those categories. */
fun revaluationCategory(up: Boolean, categories: List<Category>): Pair<String, String?>? {
    val live = categories.filter { it.deletedAt == null }
    val root = live.firstOrNull { it.key == if (up) VALUE_UP_ROOT else VALUE_DOWN_ROOT } ?: return null
    val sub = live.firstOrNull { it.key == (if (up) VALUE_UP_KEY else VALUE_DOWN_KEY) && it.parentId == root.id }
    return root.id to sub?.id
}

/**
 * The entry that brings [wallet]'s own balance to [newValueMinor]: income for a gain, expense for a loss.
 * Null when the value is unchanged.
 */
fun revaluation(
    id: String, wallet: Wallet, txs: List<Tx>, newValueMinor: Long, categoryId: String, subCategoryId: String?, note: String, occurredAt: Long,
): Tx? {
    val diff = newValueMinor - walletBalance(wallet, txs)
    if (diff == 0L) return null
    val kind = if (diff > 0) EntryKind.income else EntryKind.expense
    return Tx(id, wallet.id, null, categoryId, kind, kotlin.math.abs(diff), note = note, occurredAt = occurredAt, updatedAt = 0, subCategoryId = subCategoryId)
}

/** Records changed by deleting a sub-wallet: its entries move to the parent, transfers between the two are dropped. */
data class SubWalletDeletion(val parent: Wallet, val sub: Wallet, val moved: List<Tx>, val dropped: List<Tx>, val recurring: List<Recurring> = emptyList())

/**
 * Deletes [sub] without changing the parent's total: the parent takes its opening balance, its entries and its
 * recurring entries. A transfer
 * between the parent and this sub would become a transfer to itself: without a fee it never changed the total, so it
 * is deleted; with a fee it stays (parent to parent), so the fee is still counted.
 */
fun subWalletDeletion(sub: Wallet, parent: Wallet, txs: List<Tx>, now: Long, recurring: List<Recurring> = emptyList()): SubWalletDeletion {
    val moved = mutableListOf<Tx>(); val dropped = mutableListOf<Tx>()
    txs.filter { it.deletedAt == null && (it.walletId == sub.id || it.toWalletId == sub.id) }.forEach { t ->
        val from = if (t.walletId == sub.id) parent.id else t.walletId
        val to = if (t.toWalletId == sub.id) parent.id else t.toWalletId
        if (t.kind == EntryKind.transfer && from == to && (t.feeMinor ?: 0L) == 0L) dropped += t.copy(deletedAt = now)
        else moved += t.copy(walletId = from, toWalletId = to)
    }
    val rec = recurring.filter { it.deletedAt == null && it.walletId == sub.id }.map { it.copy(walletId = parent.id) }
    return SubWalletDeletion(parent.copy(openingMinor = parent.openingMinor + sub.openingMinor), sub.copy(deletedAt = now), moved, dropped, rec)
}
