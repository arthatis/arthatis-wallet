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
    /**
     * Set on a sub-wallet: the investment wallet it belongs to (one level only; same kind and currency as the parent).
     * A parent shows its own balance ("not allocated") plus its sub-wallets'; [position] orders subs within the parent.
     */
    val parentId: String? = null,
) : Syncable

@Serializable
data class Category(
    override val id: String,
    /** Set for defaults (stable across installs). Defaults behave exactly like user categories. */
    val key: String? = null,
    val name: String,
    val kind: EntryKind,
    val color: String,
    /** No longer used: kept so older records still parse. Every live category is shown. */
    val hidden: Boolean = false,
    val position: Int = 0,
    override val updatedAt: Long,
    override val deletedAt: Long? = null,
    /** Set for sub-categories: the parent category. Sub-categories inherit the parent's color and have no icon. */
    val parentId: String? = null,
    /** One of [categoryIconKeys]; null = the default's icon (see [categoryIconKey]). Sub-categories have none. */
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

/**
 * A default category ([parent] null) or sub-category ([parent] = parent's key). Keys are stable across installs.
 * [icon] is one of [categoryIconKeys] (roots only; sub-categories show their root's icon).
 */
data class DefaultCategory(val key: String, val name: String, val kind: EntryKind, val color: String, val parent: String? = null, val icon: String? = null)

/** Keys of the 0.0.5 defaults. Replaced by [defaultCategories]; see [retiredCategoryKeys]. */
val legacyCategoryKeys = setOf("food", "shopping", "bills", "transport", "fuel", "fun", "home", "health", "salary", "other_income", "transfer")

/**
 * Keys that were defaults once and are not any more (0.0.5 list + income/transfer entries of the 30 Nov 2026 list).
 * On start they are deleted when nothing uses them; a used one stays as an ordinary category the user can delete.
 */
val retiredCategoryKeys: Set<String> = legacyCategoryKeys + setOf(
    "inc:hiburan", "inc:hiburan/hobi", "inc:keluarga/kebutuhan-orang-tua", "inc:pendidikan/uang-sekolah-kuliah",
    "inc:tabungan", "inc:tabungan/investasi", "inc:tagihan", "inc:tagihan/asuransi", "inc:titipan-pembayaran-pinjaman", "inc:lainnya/pelunasan",
    "trf:pembayaran-pinjaman", "trf:tabungan/investasi", "trf:tagihan", "trf:tagihan/kartu-kredit", "trf:titipan-pembayaran-pinjaman",
    "trf:lainnya/pelunasan", "trf:lainnya/tarik-tunai", "trf:lainnya/top-up",
)

/** Colours a category can take (defaults cycle through them; the category form offers the same list). */
val categoryColors = listOf("#1B6D35", "#6750A4", "#8B5000", "#3A646F", "#00696E", "#B3261E", "#506352", "#717970")

/** Icon keys a category can use. The phone (ui/Molecules.kt) and the web (ui.ts) draw the same meanings. */
val categoryIconKeys = listOf(
    "food", "shopping", "bills", "transport", "entertainment", "home", "health", "credit", "savings", "gift",
    "cash", "transfer", "work", "store", "trending", "school", "refund", "loan", "bank", "topup",
)

private fun slugOf(name: String) = name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')

/** [color] pins a root's colour; the rest cycle through [categoryColors] in list order (so adding a root later keeps the others' colours). */
private class Root(val kind: EntryKind, val name: String, val icon: String, val subs: List<String>, val color: String? = null)

/**
 * Default categories and sub-categories. Expense: user list of 30 Nov 2026. Income and transfer: reviewed list of
 * 9 Dec 2026. Sub-categories are optional when recording. Defaults and user categories behave the same: both can be
 * renamed, recoloured, given another icon and deleted.
 */
val defaultCategories: List<DefaultCategory> = buildList {
    val e = EntryKind.expense; val i = EntryKind.income; val t = EntryKind.transfer
    val tree = listOf(
        Root(e, "Acara Sosial", "gift", listOf("Amal & Donasi", "Hadiah", "Pemakaman", "Pernikahan")),
        Root(e, "Belanja", "shopping", listOf("Belanja Bulanan", "Fashion", "Gadget & Elektronik")),
        Root(e, "Cicilan", "credit", listOf("Kendaraan", "Pinjaman", "Rumah")),
        Root(e, "Hiburan", "entertainment", listOf("Film/Musik", "Games", "Hobi", "Konser", "Layanan Streaming", "Liburan", "Nongkrong")),
        Root(e, "Keluarga", "home", listOf("Asisten Rumah Tangga", "Kebutuhan Anak", "Kebutuhan Orang Tua", "Laundry", "Peliharaan", "Renovasi")),
        Root(e, "Kesehatan", "health", listOf("Biaya Dokter", "Gym/Fitness", "Obat", "Olahraga", "Perawatan Diri")),
        Root(e, "Makanan & Minuman", "food", listOf("Kafe", "Pesanan Makanan", "Restoran")),
        Root(e, "Pembayaran Pinjaman", "loan", emptyList()),
        Root(e, "Pendidikan", "school", listOf("Buku", "Uang Sekolah/Kuliah")),
        Root(e, "Tagihan", "bills", listOf("Air", "Asuransi", "Biaya Pemeliharaan", "Gas", "Internet", "Kartu Kredit", "Langganan", "Listrik", "Pulsa & Data", "Sewa", "TV Kabel", "Telepon Rumah")),
        Root(e, "Transportasi", "transport", listOf("Bensin", "Biaya Parkir", "Servis Kendaraan", "Taksi/Ojol", "Tiket Perjalanan", "Transportasi Publik")),
        // Added 9 Dec 2026 for sub-wallet revaluation (a value decrease is an expense).
        Root(e, "Investasi", "trending", listOf("Penurunan Nilai"), color = "#00696E"),
        Root(e, "Lainnya", "cash", listOf("Biaya", "Pajak", "Pelunasan", "Uang Keluar")),
        Root(i, "Gaji", "work", listOf("Gaji Pokok", "Tunjangan", "Lembur", "THR", "Bonus")),
        Root(i, "Usaha & Freelance", "store", listOf("Penjualan", "Jasa/Proyek", "Komisi", "Hasil Hobi")),
        Root(i, "Investasi", "trending", listOf("Dividen", "Bunga/Bagi Hasil", "Keuntungan Jual", "Sewa Properti", "Kenaikan Nilai")),
        Root(i, "Acara Sosial", "gift", listOf("Hadiah", "Angpao", "Pernikahan", "Pemakaman")),
        Root(i, "Keluarga", "home", listOf("Dari Orang Tua", "Dari Pasangan", "Uang Saku")),
        Root(i, "Pengembalian Dana", "refund", listOf("Refund", "Cashback", "Reimburse", "Klaim Asuransi")),
        Root(i, "Pendidikan", "school", listOf("Beasiswa")),
        Root(i, "Pinjaman", "loan", listOf("Pinjaman Diterima", "Titipan Pembayaran Pinjaman", "Pelunasan Piutang")),
        Root(i, "Lainnya", "cash", listOf("Penjualan Barang", "Uang Masuk")),
        Root(t, "Antar Rekening", "bank", listOf("Pindah Dana", "Tarik Tunai", "Setor Tunai")),
        Root(t, "Top Up", "topup", listOf("E-Wallet", "Kartu Uang Elektronik", "Saldo Aplikasi")),
        Root(t, "Tabungan", "savings", listOf("Dana Darurat", "Liburan", "Pendidikan", "Pensiun", "Rumah/Apartemen")),
        Root(t, "Investasi", "trending", listOf("Beli Investasi", "Cairkan Investasi")),
        Root(t, "Kartu Kredit", "credit", listOf("Bayar Tagihan Kartu")),
        Root(t, "Cicilan", "credit", listOf("Kendaraan", "Pinjaman", "Rumah")),
        Root(t, "Pinjaman", "loan", listOf("Pembayaran Pinjaman", "Titipan Pembayaran Pinjaman", "Pelunasan")),
        Root(t, "Lainnya", "transfer", emptyList()),
    )
    val prefix = mapOf(EntryKind.expense to "exp", EntryKind.income to "inc", EntryKind.transfer to "trf")
    var cycle = 0
    tree.forEach { root ->
        val key = "${prefix[root.kind]}:${slugOf(root.name)}"
        val color = root.color ?: categoryColors[cycle++ % categoryColors.size]
        add(DefaultCategory(key, root.name, root.kind, color, icon = root.icon))
        root.subs.forEach { add(DefaultCategory("$key/${slugOf(it)}", it, root.kind, color, parent = key)) }
    }
}
