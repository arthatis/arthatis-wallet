package com.arthatis.wallet.ui

import androidx.compose.runtime.Composable
import com.arthatis.wallet.core.Category
import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Sign
import com.arthatis.wallet.core.Tx
import com.arthatis.wallet.core.dayOf
import com.arthatis.wallet.core.formatMinor
import com.arthatis.wallet.data.Ledger
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

@Composable
fun locale(): Locale = Locale.forLanguageTag(if (LocalLang.current == "en") "en" else "id-ID")

/** `Jumat, 20 November 2026`. */
@Composable
fun dateTitle(day: LocalDate): String =
    DateTimeFormatter.ofPattern("EEEE, d MMMM yyyy", locale()).format(day).replaceFirstChar { it.uppercase() }

/** `20 Nov`. */
@Composable
fun shortDate(day: LocalDate): String = "${day.dayOfMonth} ${day.month.getDisplayName(TextStyle.SHORT, locale())}"

@Composable
fun categoryName(c: Category?, ledger: Ledger? = null): String {
    if (c == null) return tr("Tanpa kategori", "Uncategorised")
    val en = when (c.key) {
        "food" -> "Food"; "shopping" -> "Shopping"; "bills" -> "Bills"; "transport" -> "Transport"; "fuel" -> "Fuel"
        "fun" -> "Entertainment"; "home" -> "Home"; "health" -> "Health"; "salary" -> "Salary"
        "other_income" -> "Income"; "transfer" -> "Transfer"; else -> null
    }
    val defaultEn = if (c.key != null) defaultNamesEn[c.name] else null
    return if (en != null && LocalLang.current == "en") en else if (defaultEn != null && LocalLang.current == "en") defaultEn else c.name
}

/** English labels for the default categories, keyed by their Indonesian name (user categories keep what they typed). */
private val defaultNamesEn = mapOf(
    "Acara Sosial" to "Social events",
    "Amal & Donasi" to "Charity & donations",
    "Hadiah" to "Gifts",
    "Pemakaman" to "Funerals",
    "Pernikahan" to "Weddings",
    "Belanja" to "Shopping",
    "Belanja Bulanan" to "Monthly groceries",
    "Fashion" to "Fashion",
    "Gadget & Elektronik" to "Gadgets & electronics",
    "Cicilan" to "Installments",
    "Kendaraan" to "Vehicle",
    "Pinjaman" to "Loan",
    "Rumah" to "Home",
    "Hiburan" to "Entertainment",
    "Film/Musik" to "Movies/Music",
    "Games" to "Games",
    "Hobi" to "Hobbies",
    "Konser" to "Concerts",
    "Layanan Streaming" to "Streaming services",
    "Liburan" to "Holidays",
    "Nongkrong" to "Hangouts",
    "Keluarga" to "Family",
    "Asisten Rumah Tangga" to "Domestic help",
    "Kebutuhan Anak" to "Kids",
    "Kebutuhan Orang Tua" to "Parents' needs",
    "Laundry" to "Laundry",
    "Peliharaan" to "Pets",
    "Renovasi" to "Renovation",
    "Kesehatan" to "Health",
    "Biaya Dokter" to "Doctor fees",
    "Gym/Fitness" to "Gym/Fitness",
    "Obat" to "Medicine",
    "Olahraga" to "Sports",
    "Perawatan Diri" to "Personal care",
    "Makanan & Minuman" to "Food & drink",
    "Kafe" to "Cafés",
    "Pesanan Makanan" to "Food delivery",
    "Restoran" to "Restaurants",
    "Pembayaran Pinjaman" to "Loan payments",
    "Pendidikan" to "Education",
    "Buku" to "Books",
    "Uang Sekolah/Kuliah" to "School/Tuition fees",
    "Tagihan" to "Bills",
    "Air" to "Water",
    "Asuransi" to "Insurance",
    "Biaya Pemeliharaan" to "Maintenance fees",
    "Gas" to "Gas",
    "Internet" to "Internet",
    "Kartu Kredit" to "Credit card",
    "Langganan" to "Subscriptions",
    "Listrik" to "Electricity",
    "Pulsa & Data" to "Phone credit & data",
    "Sewa" to "Rent",
    "TV Kabel" to "Cable TV",
    "Telepon Rumah" to "Landline",
    "Transportasi" to "Transport",
    "Bensin" to "Fuel",
    "Biaya Parkir" to "Parking",
    "Servis Kendaraan" to "Vehicle service",
    "Taksi/Ojol" to "Taxi/ride-hailing",
    "Tiket Perjalanan" to "Travel tickets",
    "Transportasi Publik" to "Public transport",
    "Lainnya" to "Other",
    "Biaya" to "Fees",
    "Pajak" to "Taxes",
    "Pelunasan" to "Settlement",
    "Uang Keluar" to "Money out",
    "Tabungan" to "Savings",
    "Investasi" to "Investment",
    "Titipan Pembayaran Pinjaman" to "Loan payment deposits",
    "Dana Darurat" to "Emergency fund",
    "Pensiun" to "Retirement",
    "Rumah/Apartemen" to "House/Apartment",
    "Tarik Tunai" to "Cash withdrawal",
    "Top Up" to "Top up",
)


fun txSign(kind: EntryKind) = when (kind) { EntryKind.income -> Sign.Plus; EntryKind.expense -> Sign.Minus; EntryKind.transfer -> Sign.None }

@Composable
fun txTitle(tx: Tx, ledger: Ledger): String =
    tx.note.ifBlank { if (tx.kind == EntryKind.transfer) tr("Transfer", "Transfer") else categoryName(txDisplayCategory(tx, ledger)) }

/** The sub-category when one is set, otherwise the category. */
fun txDisplayCategory(tx: Tx, ledger: Ledger): Category? = ledger.category(tx.subCategoryId) ?: ledger.category(tx.categoryId)

/** `Pemasukan · BCA · 20 Nov`. */
@Composable
fun txSupporting(tx: Tx, ledger: Ledger): String {
    val kindLabel = when (tx.kind) {
        EntryKind.income -> categoryName(txDisplayCategory(tx, ledger)).takeIf { tx.categoryId != null } ?: tr("Pemasukan", "Income")
        EntryKind.expense -> categoryName(txDisplayCategory(tx, ledger))
        EntryKind.transfer -> "${ledger.wallet(tx.walletId)?.name ?: "?"} → ${ledger.wallet(tx.toWalletId)?.name ?: "?"}"
    }
    val fee = tx.feeMinor?.takeIf { it > 0 }?.let { f -> " · " + tr("fee ", "fee ") + formatMinor(f, ledger.wallet(tx.toWalletId)?.currency ?: "IDR") } ?: ""
    return if (tx.kind == EntryKind.transfer) "$kindLabel$fee · ${shortDate(dayOf(tx.occurredAt))}"
    else "$kindLabel · ${ledger.wallet(tx.walletId)?.name ?: "?"} · ${shortDate(dayOf(tx.occurredAt))}"
}

fun txAmount(tx: Tx, ledger: Ledger): String {
    val cur = ledger.wallet(tx.walletId)?.currency ?: "IDR"
    return formatMinor(tx.amountMinor, cur, txSign(tx.kind))
}
