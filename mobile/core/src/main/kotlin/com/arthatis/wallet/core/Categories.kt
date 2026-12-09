package com.arthatis.wallet.core

// Category rules shared by the phone screens. The web mirrors them in web/src/app/categories.ts.

private val defaultsByKey = defaultCategories.associateBy { it.key }
private val legacyIcons = mapOf(
    "food" to "food", "shopping" to "shopping", "bills" to "bills", "transport" to "transport", "fuel" to "transport",
    "fun" to "entertainment", "home" to "home", "health" to "health", "salary" to "work", "other_income" to "cash", "transfer" to "transfer",
)

/** The icon a category shows: its own, else its default's (by root key), else a legacy mapping, else `cash`. */
fun categoryIconKey(key: String?, icon: String?): String {
    if (icon != null && icon in categoryIconKeys) return icon
    if (key == null) return "cash"
    defaultsByKey[key.substringBefore('/')]?.icon?.let { return it }
    legacyIcons[key]?.let { return it }
    return if (key.startsWith("trf:")) "transfer" else "cash"
}

/** Indonesian default name for [key], or null for user categories and retired keys. */
fun defaultCategoryName(key: String?): String? = key?.let { defaultsByKey[it]?.name }

/** Ids that transactions, recurring entries or budgets point at (live records only). */
fun usedCategoryIds(txs: List<Tx>, recurring: List<Recurring>, budgets: List<Budget>): Set<String> = buildSet {
    txs.filter { it.deletedAt == null }.forEach { t -> t.categoryId?.let(::add); t.subCategoryId?.let(::add) }
    recurring.filter { it.deletedAt == null }.forEach { add(it.categoryId) }
    budgets.filter { it.deletedAt == null }.forEach { add(it.categoryId) }
}

/**
 * Category records to write on start (phone) or after the first sync (web), given every category record (deleted
 * ones included) and the ids in use:
 * - missing defaults are added (a default the user deleted stays deleted: its tombstone keeps the key);
 * - retired defaults nothing uses are deleted, used ones stay as ordinary categories;
 * - nothing stays hidden (there is no hide switch any more);
 * - defaults keep the list order.
 * Seeds have `updatedAt = 0`; the caller stamps the save time.
 */
fun defaultCategoryWrites(existing: List<Category>, used: Set<String>, now: Long): List<Category> {
    val have = existing.mapNotNull { it.key }.toSet()
    val out = mutableListOf<Category>()
    defaultCategories.forEachIndexed { index, d ->
        if (d.key !in have) out += Category("cat_${d.key}", d.key, d.name, d.kind, d.color, false, index, 0, parentId = d.parent?.let { "cat_$it" }, icon = d.icon)
    }
    val position = defaultCategories.withIndex().associate { (i, d) -> d.key to i }
    val live = existing.filter { it.deletedAt == null }
    // A retired root stays when one of its live sub-categories is used, so no sub is left without its root.
    val keep = used + live.filter { it.id in used && it.parentId != null }.mapNotNull { it.parentId }
    live.forEach { c ->
        if (c.key in retiredCategoryKeys && c.id !in keep) { out += c.copy(deletedAt = now); return@forEach }
        val p = position[c.key]
        if (c.hidden || (p != null && p != c.position)) out += c.copy(hidden = false, position = p ?: c.position)
    }
    return out
}

/** Where a category is used: live transactions (as category or sub-category), recurring entries and budgets. */
data class CategoryUsage(val txs: Int, val recurring: Int, val budgets: Int) {
    val total get() = txs + recurring + budgets
}

fun categoryUsage(id: String, categories: List<Category>, txs: List<Tx>, recurring: List<Recurring>, budgets: List<Budget>): CategoryUsage {
    val ids = setOf(id) + categories.filter { it.parentId == id && it.deletedAt == null }.map { it.id }
    return CategoryUsage(
        txs = txs.count { it.deletedAt == null && (it.categoryId in ids || it.subCategoryId in ids) },
        recurring = recurring.count { it.deletedAt == null && it.categoryId in ids },
        budgets = budgets.count { it.deletedAt == null && it.categoryId in ids },
    )
}

/** Records changed by deleting a category. */
data class CategoryDeletion(val categories: List<Category>, val txs: List<Tx>, val recurring: List<Recurring>, val budgets: List<Budget>)

/**
 * Deletes [id] for good (a tombstone that syncs). A root takes its sub-categories with it; whatever used them moves to
 * [replacementId] (a live root of the same kind; null only when nothing uses the root). A budget moves too, unless the
 * replacement already has one, then it is dropped. Deleting a sub-category keeps its transactions in the root.
 */
fun categoryDeletion(
    id: String, replacementId: String?, categories: List<Category>, txs: List<Tx>, recurring: List<Recurring>, budgets: List<Budget>, now: Long,
): CategoryDeletion {
    val target = categories.first { it.id == id }
    val live = { c: Category -> c.deletedAt == null }
    if (target.parentId != null) {
        return CategoryDeletion(
            categories = listOf(target.copy(deletedAt = now)),
            txs = txs.filter { it.deletedAt == null && it.subCategoryId == id }.map { it.copy(subCategoryId = null) },
            recurring = emptyList(), budgets = emptyList(),
        )
    }
    val subs = categories.filter { live(it) && it.parentId == id }.map { it.id }.toSet()
    val usage = categoryUsage(id, categories, txs, recurring, budgets)
    require(usage.total == 0 || replacementId != null) { "category in use needs a replacement" }
    val replacementBudget = budgets.any { it.deletedAt == null && it.categoryId == replacementId }
    return CategoryDeletion(
        categories = categories.filter { live(it) && (it.id == id || it.id in subs) }.map { it.copy(deletedAt = now) },
        txs = txs.filter { it.deletedAt == null && (it.categoryId == id || it.subCategoryId in subs) }.map { t ->
            if (t.categoryId == id) t.copy(categoryId = replacementId, subCategoryId = null) else t.copy(subCategoryId = null)
        },
        recurring = recurring.filter { it.deletedAt == null && it.categoryId == id }.map { it.copy(categoryId = replacementId!!) },
        budgets = budgets.filter { it.deletedAt == null && it.categoryId == id }.map {
            if (replacementBudget) it.copy(deletedAt = now) else it.copy(categoryId = replacementId!!)
        },
    )
}

/** Roots of [kind] that can take over from [id] when it is deleted. */
fun replacementCategories(id: String, kind: EntryKind, categories: List<Category>): List<Category> =
    categories.filter { it.deletedAt == null && it.parentId == null && it.kind == kind && it.id != id }.sortedBy { it.position }

/** Saving a root also recolours its live sub-categories (they inherit the root's colour). */
fun rootEdit(root: Category, categories: List<Category>): List<Category> =
    listOf(root) + categories.filter { it.deletedAt == null && it.parentId == root.id && it.color != root.color }.map { it.copy(color = root.color) }

/** Position for a new category: after every other one. */
fun nextCategoryPosition(categories: List<Category>): Int = (categories.maxOfOrNull { it.position } ?: -1) + 1
