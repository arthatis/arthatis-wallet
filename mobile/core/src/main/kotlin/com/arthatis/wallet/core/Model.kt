package com.arthatis.wallet.core

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

val ledgerJson = Json { ignoreUnknownKeys = true; encodeDefaults = true }

@Serializable enum class WalletKind { rekening, tunai, ewallet, investasi, biasa, kartu }

/** Icon keys a wallet can use (the phone and the web draw them from the same list) and the colour palette. */
val walletIconKeys = listOf("wallet", "bank", "cash", "phone", "card", "savings", "trending", "gift", "home", "car", "shopping", "coin")
val walletColors = listOf("#2E7D32", "#00897B", "#1E88E5", "#3949AB", "#8E24AA", "#D81B60", "#E53935", "#FB8C00", "#FDD835", "#6D4C41")

/** Icon for wallets saved before icons existed. */
fun legacyIcon(kind: WalletKind): String = when (kind) {
    WalletKind.rekening -> "bank"; WalletKind.tunai -> "cash"; WalletKind.ewallet -> "phone"
    WalletKind.investasi -> "trending"; WalletKind.kartu -> "card"; WalletKind.biasa -> "wallet"
}

/** Old wallets saved as rekening/tunai/ewallet behave as [biasa]. */
val WalletKind.isCredit get() = this == WalletKind.kartu
val WalletKind.isInvestment get() = this == WalletKind.investasi
@Serializable enum class EntryKind { expense, income, transfer }
@Serializable enum class Frequency { daily, weekly, monthly, yearly }

/** Every synced record carries these. Delete = [deletedAt] set. */
interface Syncable {
    val id: String
    val updatedAt: Long
    val deletedAt: Long?
}

@Serializable
data class Wallet(
    override val id: String,
    val name: String,
    val kind: WalletKind,
    /** Fixed at creation: 1 wallet = 1 currency. */
    val currency: String,
    val openingMinor: Long = 0,
    val position: Int = 0,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
    /** One of [walletIconKeys]; null on wallets from before icons existed (see [legacyIcon]). */
    val icon: String? = null,
    /** `#RRGGBB`, null = theme primary. */
    val color: String? = null,
    /** Credit cards only: the card limit, for information. Never part of any balance. */
    val creditLimitMinor: Long? = null,
    /** Credit cards only: bill due day of the month (1–31; past the month's end = its last day). */
    val dueDay: Int? = null,
) : Syncable

@Serializable
data class Category(
    override val id: String,
    /** Set for design defaults; they can be hidden but not deleted. */
    val key: String? = null,
    val name: String,
    val kind: EntryKind,
    val color: String,
    val hidden: Boolean = false,
    val position: Int = 0,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
    /** Set for sub-categories: the parent category. Sub-categories inherit the parent's color and have no icon. */
    val parentId: String? = null,
    /** Optional icon name chosen on the web (e.g. "restaurant"); the phone keeps it so a sync never drops it. */
    val icon: String? = null,
) : Syncable

@Serializable
data class Tx(
    override val id: String,
    val walletId: String,
    val toWalletId: String? = null,
    val categoryId: String? = null,
    val kind: EntryKind,
    /** In the source wallet currency. */
    val amountMinor: Long,
    /** Transfers only: what the destination wallet receives, in its own currency. */
    val toAmountMinor: Long? = null,
    /** Transfers across currencies: the pair rate used, e.g. `16450`. */
    val rate: String? = null,
    val note: String = "",
    val occurredAt: Long,
    val recurringId: String? = null,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
    /** Transfers only: fee taken from what the recipient gets, in the destination currency. [toAmountMinor] is already net of it. */
    val feeMinor: Long? = null,
    /** Optional sub-category; [categoryId] is always the parent category. */
    val subCategoryId: String? = null,
) : Syncable

@Serializable
data class Recurring(
    override val id: String,
    val name: String,
    val walletId: String,
    val categoryId: String,
    val kind: EntryKind,
    val amountMinor: Long,
    val frequency: Frequency,
    val dayOfMonth: Int? = null,
    val weekday: Int? = null,
    val month: Int? = null,
    val reminder: Boolean = true,
    val paused: Boolean = false,
    val lastRunDay: Long? = null,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
) : Syncable

/** Manual rate for a pair such as `USD/IDR`. Absent or deleted = use the API. */
@Serializable
data class RateOverride(
    override val id: String,
    val rate: String,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
) : Syncable

/** Monthly budget for one expense category, in the profile's primary currency. */
@Serializable
data class Budget(
    override val id: String,
    val categoryId: String,
    val monthlyMinor: Long,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
) : Syncable

/**
 * Small synced settings: `profile` holds name + primary currency + an optional photo. [photo] is a base64 JPEG, square
 * 256 px, without a `data:` prefix. null means no photo. Records written before the field existed still parse.
 */
@Serializable
data class Profile(
    override val id: String = "profile",
    val name: String,
    val primaryCurrency: String,
    val photo: String? = null,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
) : Syncable

object Entity {
    const val WALLET = "wallet"
    const val CATEGORY = "category"
    const val TRANSACTION = "transaction"
    const val RECURRING = "recurring"
    const val RATE = "rate_override"
    const val SETTING = "setting"
    const val BUDGET = "budget"
}

/** A default category ([parent] null) or sub-category ([parent] = parent's key). Keys are stable across installs. */
data class DefaultCategory(val key: String, val name: String, val kind: EntryKind, val color: String, val parent: String? = null)

/** Keys of the 0.0.5 defaults. They are replaced by [defaultCategories] and hidden (not deleted), so old transactions keep their category. */
val legacyCategoryKeys = setOf("food", "shopping", "bills", "transport", "fuel", "fun", "home", "health", "salary", "other_income", "transfer")

private val categoryPalette = listOf("#1B6D35", "#6750A4", "#8B5000", "#3A646F", "#00696E", "#B3261E", "#506352", "#717970")

private fun slugOf(name: String) = name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')

/** Default categories and sub-categories (user list, 30 Nov 2026). Sub-categories are optional when recording. */
val defaultCategories: List<DefaultCategory> = buildList {
    val tree = listOf(
        Triple(EntryKind.expense, "Acara Sosial", listOf("Amal & Donasi", "Hadiah", "Pemakaman", "Pernikahan")),
        Triple(EntryKind.expense, "Belanja", listOf("Belanja Bulanan", "Fashion", "Gadget & Elektronik")),
        Triple(EntryKind.expense, "Cicilan", listOf("Kendaraan", "Pinjaman", "Rumah")),
        Triple(EntryKind.expense, "Hiburan", listOf("Film/Musik", "Games", "Hobi", "Konser", "Layanan Streaming", "Liburan", "Nongkrong")),
        Triple(EntryKind.expense, "Keluarga", listOf("Asisten Rumah Tangga", "Kebutuhan Anak", "Kebutuhan Orang Tua", "Laundry", "Peliharaan", "Renovasi")),
        Triple(EntryKind.expense, "Kesehatan", listOf("Biaya Dokter", "Gym/Fitness", "Obat", "Olahraga", "Perawatan Diri")),
        Triple(EntryKind.expense, "Makanan & Minuman", listOf("Kafe", "Pesanan Makanan", "Restoran")),
        Triple(EntryKind.expense, "Pembayaran Pinjaman", emptyList()),
        Triple(EntryKind.expense, "Pendidikan", listOf("Buku", "Uang Sekolah/Kuliah")),
        Triple(EntryKind.expense, "Tagihan", listOf("Air", "Asuransi", "Biaya Pemeliharaan", "Gas", "Internet", "Kartu Kredit", "Langganan", "Listrik", "Pulsa & Data", "Sewa", "TV Kabel", "Telepon Rumah")),
        Triple(EntryKind.expense, "Transportasi", listOf("Bensin", "Biaya Parkir", "Servis Kendaraan", "Taksi/Ojol", "Tiket Perjalanan", "Transportasi Publik")),
        Triple(EntryKind.expense, "Lainnya", listOf("Biaya", "Pajak", "Pelunasan", "Uang Keluar")),
        Triple(EntryKind.income, "Acara Sosial", listOf("Hadiah", "Pemakaman", "Pernikahan")),
        Triple(EntryKind.income, "Hiburan", listOf("Hobi")),
        Triple(EntryKind.income, "Keluarga", listOf("Kebutuhan Orang Tua")),
        Triple(EntryKind.income, "Pendidikan", listOf("Uang Sekolah/Kuliah")),
        Triple(EntryKind.income, "Tabungan", listOf("Investasi")),
        Triple(EntryKind.income, "Tagihan", listOf("Asuransi")),
        Triple(EntryKind.income, "Titipan Pembayaran Pinjaman", emptyList()),
        Triple(EntryKind.income, "Lainnya", listOf("Pelunasan")),
        Triple(EntryKind.transfer, "Cicilan", listOf("Kendaraan", "Pinjaman", "Rumah")),
        Triple(EntryKind.transfer, "Pembayaran Pinjaman", emptyList()),
        Triple(EntryKind.transfer, "Tabungan", listOf("Dana Darurat", "Investasi", "Liburan", "Pendidikan", "Pensiun", "Rumah/Apartemen")),
        Triple(EntryKind.transfer, "Tagihan", listOf("Kartu Kredit")),
        Triple(EntryKind.transfer, "Titipan Pembayaran Pinjaman", emptyList()),
        Triple(EntryKind.transfer, "Lainnya", listOf("Pelunasan", "Tarik Tunai", "Top Up")),
    )
    val prefix = mapOf(EntryKind.expense to "exp", EntryKind.income to "inc", EntryKind.transfer to "trf")
    tree.forEachIndexed { index, (kind, name, subs) ->
        val key = "${prefix[kind]}:${slugOf(name)}"
        val color = categoryPalette[index % categoryPalette.size]
        add(DefaultCategory(key, name, kind, color))
        subs.forEach { add(DefaultCategory("$key/${slugOf(it)}", it, kind, color, parent = key)) }
    }
}
