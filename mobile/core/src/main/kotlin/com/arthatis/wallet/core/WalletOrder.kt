package com.arthatis.wallet.core

// Manual wallet order (Wallet.position, synced). The web mirrors this in web/src/app/model.ts.

/** [list] with the item at [from] moved to [to]. */
fun <T> moveItem(list: List<T>, from: Int, to: Int): List<T> {
    if (from == to || from !in list.indices || to !in list.indices) return list
    return list.toMutableList().apply { add(to, removeAt(from)) }
}

/** Wallets whose `position` differs from their index in [ordered], with the new position. */
fun walletPositionWrites(ordered: List<Wallet>): List<Wallet> =
    ordered.mapIndexedNotNull { i, w -> if (w.position == i) null else w.copy(position = i) }

/**
 * Where a new wallet goes in [live] (already in order): a credit card at the end, anything else just above the first
 * card, so cards start out at the bottom. Returns the new wallet's position and the wallets that shift down.
 */
fun walletInsertion(live: List<Wallet>, isCard: Boolean): Pair<Int, List<Wallet>> {
    val at = if (isCard) live.size else live.indexOfFirst { it.kind.isCredit }.takeIf { it >= 0 } ?: live.size
    val shifted = live.mapIndexedNotNull { i, w ->
        val p = if (i < at) i else i + 1
        if (w.position == p) null else w.copy(position = p)
    }
    return at to shifted
}

/** The first [count] cash/investment wallets in the user's order (Home). Credit cards are never shown there. */
fun homeWallets(live: List<Wallet>, count: Int): List<Wallet> = live.sortedBy { it.position }.filterNot { it.kind.isCredit }.take(count)
