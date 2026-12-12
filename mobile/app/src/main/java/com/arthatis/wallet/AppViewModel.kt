package com.arthatis.wallet

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.arthatis.wallet.ai.ChatReply
import com.arthatis.wallet.bareng.Approval
import com.arthatis.wallet.bareng.Bareng
import com.arthatis.wallet.bareng.Activity
import com.arthatis.wallet.bareng.Contribution
import com.arthatis.wallet.bareng.GroupMeta
import com.arthatis.wallet.bareng.MemberPreview
import com.arthatis.wallet.bareng.GroupSummary
import com.arthatis.wallet.bareng.JoinResult
import com.arthatis.wallet.bareng.Member
import com.arthatis.wallet.bareng.ownMemberProfile
import com.arthatis.wallet.core.ArchiveData
import com.arthatis.wallet.core.ArchiveResult
import com.arthatis.wallet.core.ChatDraft
import com.arthatis.wallet.core.EntryKind
import com.arthatis.wallet.core.Profile
import com.arthatis.wallet.core.RateOverride
import com.arthatis.wallet.core.Rates
import com.arthatis.wallet.core.Tx
import com.arthatis.wallet.core.Wallet
import com.arthatis.wallet.core.WalletKind
import com.arthatis.wallet.core.buildTransfer
import com.arthatis.wallet.core.crypto.Crypto
import com.arthatis.wallet.core.decodeArchive
import com.arthatis.wallet.core.encodeArchive
import com.arthatis.wallet.core.pairFor
import com.arthatis.wallet.core.registerCurrencies
import com.arthatis.wallet.core.supportedCurrencies
import kotlinx.coroutines.sync.withLock
import com.arthatis.wallet.core.planMerge
import com.arthatis.wallet.data.Ledger
import com.arthatis.wallet.data.ServerMode
import com.arthatis.wallet.data.newId
import com.arthatis.wallet.sync.SyncResult
import com.arthatis.wallet.sync.Vault
import com.arthatis.wallet.ui.Tab
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.math.BigDecimal

sealed interface Route {
    data object Loading : Route
    data object Welcome : Route
    data object Restore : Route
    data object Onboarding : Route
    data object Main : Route
    data class WalletDetail(val id: String) : Route
    data class AddTx(val walletId: String? = null, val editId: String? = null, val kind: EntryKind? = null) : Route
    data object Receipt : Route
    data object AddWallet : Route
    /** A new sub-wallet under the investment wallet [parentId]. */
    data class AddSubWallet(val parentId: String) : Route
    /** "Perbarui nilai": set a wallet's current value; the difference is recorded as a value adjustment. */
    data class Revalue(val walletId: String) : Route
    data class Transfer(val fromId: String?) : Route
    data object Chat : Route
    data class BarengDetail(val id: String) : Route
    data object BarengCreate : Route
    data class Invite(val id: String) : Route
    data object BarengJoin : Route
    data object Security : Route
    data object DataBackup : Route
    data object ImportPreview : Route
    data object ServerSettings : Route
    data object Recurring : Route
    data class RecurringForm(val id: String? = null) : Route
    data class EditWallet(val id: String) : Route
    data object Categories : Route
    data class CategoryForm(val id: String? = null, val kind: EntryKind? = null, val parentId: String? = null) : Route
    data object Currencies : Route
    data object AiSettings : Route
    data object Budgets : Route
    data object LinkWeb : Route
    data object Report : Route
    data object EmailSync : Route
    data object EmailDrafts : Route
}

data class Settings(
    val onboarded: Boolean, val theme: String, val lang: String, val serverMode: ServerMode, val serverUrl: String?,
    val connected: Boolean, val recoveryCreated: Boolean, val recoveryEmail: String?, val lastExportAt: Long,
)

data class SnackMsg(val text: String, val action: String? = null, val onAction: (() -> Unit)? = null)

data class ChatMessage(val fromUser: Boolean, val text: String, val draft: ChatDraft? = null, val time: String = "")

data class PendingImport(val name: String, val bytes: ByteArray, val data: ArchiveData?, val error: String? = null)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val graph = (app as WalletApplication).graph
    val repo = graph.repo
    val prefs = graph.prefs
    val vault: Vault = graph.vault
    val bareng: Bareng = graph.bareng

    val ledger: StateFlow<Ledger> = repo.ledger.stateIn(viewModelScope, SharingStarted.Eagerly, Ledger())

    private val rateTick = MutableStateFlow(0)
    val rates: StateFlow<Rates> = combine(ledger, rateTick) { l, _ -> graph.rates.build(l.overrides) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, Rates())

    private val _settings = MutableStateFlow(readSettings())
    val settings: StateFlow<Settings> = _settings
    private fun readSettings() = Settings(
        prefs.onboarded, prefs.theme, prefs.language, prefs.serverMode, prefs.serverUrl,
        vault.connected, prefs.recoveryCreated, prefs.recoveryEmail, prefs.lastExportAt,
    )
    fun reloadSettings() { _settings.value = readSettings() }

    private val _stack = MutableStateFlow<List<Route>>(listOf(Route.Loading))
    val stack: StateFlow<List<Route>> = _stack
    private val _tab = MutableStateFlow(Tab.Home)
    val tab: StateFlow<Tab> = _tab
    private val _snack = MutableStateFlow<SnackMsg?>(null)
    val snack: StateFlow<SnackMsg?> = _snack
    private val _offline = MutableStateFlow(false)
    val offline: StateFlow<Boolean> = _offline
    private val _blocked = MutableStateFlow<String?>(null)
    /** `payment_required` (hosted vault not activated / expired) or `suspended`; null when the server accepts this vault. */
    val blocked: StateFlow<String?> = _blocked
    private val _vaultStatus = MutableStateFlow<com.arthatis.wallet.sync.VaultStatus?>(null)
    val vaultStatus: StateFlow<com.arthatis.wallet.sync.VaultStatus?> = _vaultStatus
    private var statusCheckedAt = 0L
    /** When the user last opened the payment page; the app then checks for the activation more often for a while. */
    var payOpenedAt = 0L
        private set

    /** Opens the payment page for this vault in the browser. */
    fun openPayment(context: android.content.Context, link: String) {
        payOpenedAt = System.currentTimeMillis()
        runCatching { context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(link))) }
    }
    private val _ready = MutableStateFlow(false)
    /** True once local keys and default categories exist. The splash waits for this, never for the network. */
    val ready: StateFlow<Boolean> = _ready
    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy

    fun viewModelScope_launch(block: suspend () -> Unit) { viewModelScope.launch { block() } }

    /** Inline bilingual text for messages raised outside Compose. */
    fun t(id: String, en: String) = if (prefs.language == "en") en else id

    fun say(message: String, action: String? = null, onAction: (() -> Unit)? = null) { _snack.value = SnackMsg(message, action, onAction) }
    fun snackShown() { _snack.value = null }

    fun go(route: Route) = _stack.update { it + route }
    fun back() = _stack.update { if (it.size > 1) it.dropLast(1) else it }
    fun reset(route: Route) { _stack.value = listOf(route) }
    fun selectTab(tab: Tab) { _tab.value = tab; _stack.update { it.takeWhile { r -> r != Route.Main } + Route.Main } }

    init {
        applyCurrencySettings()
        viewModelScope.launch {
            vault.ensureKeys()
            repo.ensureDefaults()
            _ready.value = true
            graph.rates.refresh().also { rateTick.update { it + 1 } }
            runSync()
        }
    }

    /** Loading → Welcome (first run) or Main. Called when the splash is tapped or after a short delay. */
    fun leaveSplash() { if (_stack.value.singleOrNull() == Route.Loading) reset(if (prefs.onboarded) Route.Main else Route.Welcome) }

    // --- Onboarding ---------------------------------------------------------------------------

    /** One onboarding run at a time: a second tap while saving is ignored, so no second wallet or vault appears. */
    private val onboardLock = kotlinx.coroutines.sync.Mutex()

    fun finishOnboarding(name: String, currency: String, walletName: String, kind: WalletKind, icon: String, color: String?, openingMinor: Long, mode: ServerMode, url: String, email: String = "", emailCode: String = "") {
        if (!onboardLock.tryLock()) return
        viewModelScope.launch {
            try {
                repo.saveProfile(Profile(name = name.ifBlank { "—" }, primaryCurrency = currency, updatedAt = 0))
                repo.saveWallet(Wallet(newId(), walletName.ifBlank { "Tunai" }, kind, currency, openingMinor, 0, 0, icon = icon, color = color))
                prefs.onboarded = true
                if (mode != ServerMode.None) connect(mode, url, silent = false, email = email, emailCode = emailCode)
                reloadSettings()
                reset(Route.Main)
            } finally {
                onboardLock.unlock()
            }
        }
    }

    // --- Server -------------------------------------------------------------------------------

    suspend fun testServer(url: String): Boolean = vault.ping(url.trim().trimEnd('/'))

    /** Connects (or switches) the server. Local data is pushed encrypted; nothing else changes on the phone. */
    suspend fun connect(mode: ServerMode, url: String, silent: Boolean = false, email: String = "", emailCode: String = ""): Boolean =
        connectResult(mode, url, silent, email, emailCode) == null

    private val connectLock = kotlinx.coroutines.sync.Mutex()

    /**
     * Null on success, else an error code from the server (`wrong_code`, `email_not_allowed`, `rate_limited`, …) or `network`.
     * Choosing the server this phone is already registered on keeps the existing vault; only a different server registers.
     */
    suspend fun connectResult(mode: ServerMode, url: String, silent: Boolean = false, email: String = "", emailCode: String = "", replace: Boolean = false): String? = connectLock.withLock {
        val before = prefs.serverUrl
        val wasRegistered = vault.connected && prefs.vaultId != null
        if (mode == ServerMode.Private) prefs.privateUrl = url
        val target = when (mode) {
            ServerMode.None -> null
            ServerMode.Hosted -> com.arthatis.wallet.data.HOSTED_URL
            ServerMode.Private -> prefs.privateUrl.takeIf { it.isNotBlank() }
        }
        if (mode != ServerMode.None && wasRegistered && target == before) {
            prefs.serverMode = mode
            reloadSettings()
            runSync()
            // The register-code from the server gate is not a vault email code; email is bound from Keamanan instead.
            if (email.isNotBlank() && !silent) say(t("Perangkat sudah terhubung. Atur email pemulihan di Keamanan.", "This device is already connected. Set the recovery email in Security."))
            return@withLock null
        }
        prefs.disconnect()
        prefs.serverMode = mode
        if (mode == ServerMode.None) { reloadSettings(); return@withLock null }
        if (target != before) prefs.recoveryEmail = null
        try {
            vault.connect(android.os.Build.MODEL, email.ifBlank { null }, emailCode.ifBlank { null }, replace)
            if (email.isNotBlank() && emailCode.isNotBlank()) prefs.recoveryEmail = email.trim()
            reloadSettings()
            runSync()
            null
        } catch (e: com.arthatis.wallet.net.ApiException) {
            // A refused registration must not leave a half-connected state behind.
            prefs.disconnect(); prefs.serverMode = ServerMode.None; reloadSettings()
            // The code was right but the email holds another vault: ask instead of failing. Never ask again after
            // "Mulai baru" was already sent: an older server ignores `replace`, and asking again would loop forever.
            val code = if (e.code == "email_in_use" && (replace || !e.canReplace)) com.arthatis.wallet.sync.EMAIL_IN_USE_OLD_SERVER else e.code ?: "http_${e.status}"
            if (!replace && e.code == "email_in_use" && email.isNotBlank() && emailCode.isNotBlank()) reportEmailConflict(EmailConflict(true, mode, url, email, emailCode, e.canReplace))
            else if (!silent) say(gateMessage(code))
            code
        } catch (e: Exception) {
            _offline.value = true
            if (!silent) say(t("Tidak bisa terhubung ke server.", "Can't reach the server."))
            reloadSettings()
            "network"
        }
    }

    /** Plain-language reason for a refused registration (no composable context needed). */
    fun gateMessage(code: String): String = when (code) {
        "email_required" -> t("Server ini hanya menerima email yang terdaftar. Masukkan email dan kodenya.", "This server only accepts listed emails. Enter your email and the code.")
        "email_not_allowed" -> t("Email ini tidak ada di daftar server.", "This email isn't on the server's list.")
        "wrong_code" -> t("Kode salah.", "Wrong code.")
        "too_many_attempts" -> t("Terlalu banyak percobaan. Minta kode baru nanti.", "Too many attempts. Ask for a new code later.")
        "email_in_use" -> t("Email ini sudah dipakai vault lain.", "This email is already used by another vault.")
        com.arthatis.wallet.sync.EMAIL_IN_USE_OLD_SERVER -> t("Email ini sudah dipakai vault lain, dan server ini belum mendukung Mulai baru. Perbarui server ke versi terbaru, atau pulihkan vault lama.", "This email already belongs to another vault, and this server can't start over yet. Update the server, or restore the old vault.")
        "rate_limited" -> t("Terlalu banyak pendaftaran dari jaringan ini. Coba lagi nanti.", "Too many registrations from this network. Try again later.")
        "mail_not_configured" -> t("Server ini belum punya pengiriman email (SMTP).", "This server has no email delivery (SMTP).")
        "resend_cooldown" -> t("Tunggu semenit sebelum meminta kode lagi.", "Wait a minute before asking for another code.")
        "already_registered" -> t("Perangkat ini sudah terdaftar di server ini. Pulihkan akun untuk menyambungkannya lagi.", "This device is already registered on this server. Restore your account to reconnect it.")
        else -> t("Tidak bisa mendaftar di server ini.", "Couldn't register on this server.")
    }

    suspend fun serverInfo(mode: ServerMode, url: String) = vault.serverInfo(if (mode == ServerMode.Hosted) com.arthatis.wallet.data.HOSTED_URL else url.trim().trimEnd('/'))

    suspend fun sendRegisterCode(mode: ServerMode, url: String, email: String): String? =
        vault.requestRegisterCode(if (mode == ServerMode.Hosted) com.arthatis.wallet.data.HOSTED_URL else url.trim().trimEnd('/'), email.trim())

    fun disconnectServer() { prefs.disconnect(); prefs.serverMode = ServerMode.None; reloadSettings() }

    /** Deletes the vault from the server, then continues without a server. Returns an error code, or null when done. */
    suspend fun deleteVaultFromServer(): String? = try {
        vault.deleteFromServer()
        _blocked.value = null; _vaultStatus.value = null
        disconnectServer()
        null
    } catch (e: com.arthatis.wallet.net.ApiException) {
        e.code ?: "http_${e.status}"
    } catch (e: Exception) {
        "network"
    }

    fun runSync() {
        viewModelScope.launch {
            if (!vault.connected) { _offline.value = false; return@launch }
            when (val r = vault.sync()) {
                is SyncResult.Ok -> {
                    _offline.value = false; _blocked.value = null
                    // Hosted: refresh the paid-until date now and then, so the grace warning shows while sync still works.
                    if (System.currentTimeMillis() - statusCheckedAt > 30 * 60_000 || _vaultStatus.value?.active == false) {
                        statusCheckedAt = System.currentTimeMillis(); _vaultStatus.value = vault.status()
                    }
                }
                is SyncResult.Offline -> _offline.value = true
                SyncResult.NoServer -> _offline.value = false
                is SyncResult.Blocked -> { _offline.value = false; _blocked.value = r.reason; statusCheckedAt = System.currentTimeMillis(); _vaultStatus.value = vault.status() }
                SyncResult.Gone -> {
                    _offline.value = false; _blocked.value = null; _vaultStatus.value = null
                    disconnectServer()
                    say(t("Vault ini sudah tidak ada di server. HP kembali ke mode tanpa server; data di HP tetap.", "This vault no longer exists on the server. The phone is back to no-server mode; data on the phone stays."))
                }
            }
            reloadSettings()
        }
    }

    // --- Ledger -------------------------------------------------------------------------------

    fun saveWallet(name: String, kind: WalletKind, currency: String, openingMinor: Long, icon: String? = null, color: String? = null, creditLimitMinor: Long? = null, dueDay: Int? = null) {
        viewModelScope.launch {
            repo.saveWallet(Wallet(newId(), name, kind, currency, openingMinor, repo.placeNewWallet(kind == WalletKind.kartu), 0, icon = icon, color = color, creditLimitMinor = creditLimitMinor, dueDay = dueDay))
            runSync()
        }
    }

    /** Name, icon, colour and opening balance can change; type and currency never do. */
    fun updateWallet(w: Wallet) { viewModelScope.launch { repo.saveWallet(w); runSync() } }

    /** A sub-wallet under an investment wallet (see core/SubWallets.kt). */
    fun saveSubWallet(parent: Wallet, name: String, openingMinor: Long, icon: String?, color: String?) {
        viewModelScope.launch {
            com.arthatis.wallet.core.newSubWallet(newId(), parent, ledger.value.wallets, name, openingMinor, icon, color, 0)?.let { repo.saveWallet(it) }
            runSync()
        }
    }

    /** Records the entry that brings [wallet]'s own balance to [newValueMinor] (a gain is income, a loss an expense). */
    fun revalue(wallet: Wallet, newValueMinor: Long, categoryId: String, subCategoryId: String?, note: String) {
        viewModelScope.launch {
            com.arthatis.wallet.core.revaluation(newId(), wallet, ledger.value.txs, newValueMinor, categoryId, subCategoryId, note, System.currentTimeMillis())?.let { repo.saveTx(it) }
            runSync()
        }
    }

    fun saveTx(tx: Tx) { viewModelScope.launch { repo.saveTx(tx); runSync() } }
    fun deleteTx(tx: Tx) { viewModelScope.launch { repo.deleteTx(tx); runSync() } }
    fun deleteWallet(w: Wallet) { viewModelScope.launch { repo.deleteWallet(w); runSync() } }
    fun saveWalletOrder(ordered: List<Wallet>) { viewModelScope.launch { repo.saveWalletOrder(ordered); runSync() } }
    fun saveCategories(cats: List<com.arthatis.wallet.core.Category>) { viewModelScope.launch { cats.forEach { repo.saveCategory(it) }; runSync() } }
    fun deleteCategory(id: String, replacementId: String?) { viewModelScope.launch { repo.deleteCategory(id, replacementId); runSync() } }

    /** Returns false when a needed rate is missing (the UI then asks for a manual rate). */
    /** [id] of a saved transfer replaces it (an edit); a new id adds one. */
    suspend fun transfer(from: Wallet, to: Wallet, amountMinor: Long, manualRate: BigDecimal?, note: String, receivedMinor: Long? = null, feeMinor: Long = 0, categoryId: String? = null, subCategoryId: String? = null,
                         id: String = newId(), occurredAt: Long = System.currentTimeMillis()): Boolean {
        val tx = buildTransfer(id, from, to, amountMinor, rates.value, manualRate, occurredAt, 0, note, receivedMinor, feeMinor,
            categoryId, subCategoryId = subCategoryId) ?: return false
        repo.saveTx(tx); runSync(); return true
    }

    fun setPrimaryCurrency(code: String) {
        viewModelScope.launch {
            val current = ledger.value.profile
            repo.saveProfile((current ?: Profile(name = "—", primaryCurrency = code, updatedAt = 0)).copy(primaryCurrency = code))
            runSync()
        }
    }

    fun setName(name: String) {
        viewModelScope.launch {
            val current = ledger.value.profile ?: Profile(name = name, primaryCurrency = "IDR", updatedAt = 0)
            repo.saveProfile(current.copy(name = name)); runSync()
            publishProfile()
        }
    }

    /** Saves a new profile photo (base64 JPEG, already cropped and scaled) or removes it when [photo] is null. */
    fun setPhoto(photo: String?) {
        viewModelScope.launch {
            val current = ledger.value.profile ?: Profile(name = myName(), primaryCurrency = "IDR", updatedAt = 0)
            repo.saveProfile(current.copy(photo = photo)); runSync()
            publishProfile()
        }
    }

    /** Sends this member's name and photo to every group they're active in, so others see the change without a rejoin. */
    fun publishProfile() {
        if (!vault.connected) return
        // Fetch the list fresh: the screen may not have been opened since launch, so the cached list can be empty.
        viewModelScope.launch { runCatching { bareng.publishProfile(bareng.list(), ownMemberProfile(ledger.value.profile)) } }
    }

    /** Icon and colour of a shared wallet. Managers only; the server refuses anyone else. */
    fun updateGroupLook(group: GroupView, icon: String?, color: String?) {
        val meta = group.summary.meta ?: return
        viewModelScope.launch {
            runCatching { bareng.updateLook(group.summary.id, group.summary.epoch, meta, icon, color) }
                .onFailure { say(t("Tidak bisa menyimpan tampilan grup.", "Couldn't save the group look.")) }
            loadGroup(group.summary.id); loadGroups()
        }
    }

    /** Blank [value] clears the manual override and falls back to the API rate. */
    fun editRate(base: String, quote: String, value: BigDecimal?) {
        viewModelScope.launch {
            val key = pairFor(base, quote).key
            val existing = ledger.value.overrides.firstOrNull { it.id == key }
            if (value == null) existing?.let { repo.clearOverride(it) }
            else repo.saveOverride(RateOverride(key, value.toPlainString(), 0))
            rateTick.update { it + 1 }; runSync()
        }
    }

    /** Every currency the rates API publishes, for the "Tambah mata uang" list. Null when offline. */
    suspend fun availableCurrencies(): Map<String, String>? = graph.rates.availableCurrencies()

    /** Pushes the saved currency list (added, removed defaults) into the core formatter. */
    fun applyCurrencySettings() {
        registerCurrencies(prefs.extraCurrencies.map { it to (prefs.currencyNames[it] ?: it) }, prefs.hiddenCurrencies)
    }

    /**
     * Adds a currency from the API list. A removed default comes back as it was; anything else is stored with its name.
     * It gets a daily rate and can be picked like the defaults.
     */
    fun addCurrency(code: String, name: String) {
        val up = code.trim().uppercase()
        if (up.isEmpty() || supportedCurrencies.any { it.code == up }) return
        if (up in prefs.hiddenCurrencies) {
            prefs.hiddenCurrencies = prefs.hiddenCurrencies - up
        } else {
            prefs.extraCurrencies = prefs.extraCurrencies + up
            prefs.currencyNames = prefs.currencyNames + (up to name)
        }
        applyCurrencySettings()
        viewModelScope.launch { graph.rates.refresh(); rateTick.update { it + 1 }; reloadSettings() }
        say(t("$up ditambahkan.", "$up added."))
    }

    /**
     * Removes a currency from the list. Refused for the main currency and while any wallet still uses it, so no
     * balance is left without a currency. Defaults are hidden (added back later); added ones are forgotten.
     */
    fun removeCurrency(code: String) {
        val primary = ledger.value.profile?.primaryCurrency ?: "IDR"
        val inUse = ledger.value.wallets.any { it.currency == code }
        when {
            code == "IDR" -> say(t("Rupiah tidak bisa dihapus.", "Rupiah can't be removed."))
            code == primary -> say(t("Ubah mata uang utama dulu sebelum menghapus $code.", "Change the main currency before removing $code."))
            inUse -> say(t("Masih ada dompet dalam $code. Pindahkan atau hapus dompetnya dulu.", "Wallets still use $code. Move or delete them first."))
            else -> {
                if (code in prefs.extraCurrencies) {
                    prefs.extraCurrencies = prefs.extraCurrencies - code
                    prefs.currencyNames = prefs.currencyNames - code
                } else {
                    prefs.hiddenCurrencies = prefs.hiddenCurrencies + code
                }
                applyCurrencySettings()
                rateTick.update { it + 1 }
                say(t("$code dihapus.", "$code removed."))
            }
        }
    }

    fun refreshRates() { viewModelScope.launch { val ok = graph.rates.refresh(); rateTick.update { it + 1 }; if (!ok) say(t("Kurs tidak bisa diperbarui. Memakai kurs terakhir.", "Couldn't update rates. Using the last known rates.")) } }

    // --- Settings -----------------------------------------------------------------------------

    fun setTheme(v: String) { prefs.theme = v; reloadSettings() }
    fun setLanguage(v: String) {
        prefs.language = v; reloadSettings()
        // Material pickers and dialogs take their own strings from the app locale.
        androidx.appcompat.app.AppCompatDelegate.setApplicationLocales(androidx.core.os.LocaleListCompat.forLanguageTags(if (v == "en") "en" else "id"))
    }

    // --- AI chat ------------------------------------------------------------------------------

    private val _chat = MutableStateFlow<List<ChatMessage>>(emptyList())
    val chat: StateFlow<List<ChatMessage>> = _chat
    private val _thinking = MutableStateFlow(false)
    val thinking: StateFlow<Boolean> = _thinking

    /** Label under the chat title: which engine answers first on this phone. */
    suspend fun engineLabel(): String = when {
        graph.chat.nanoAvailable() -> "On-device · Gemini Nano"
        prefs.aiUseServer && vault.connected -> "Server · ${prefs.serverUrl?.removePrefix("https://")}"
        prefs.aiUseCloudKey && prefs.aiProvider != "none" -> "Cloud · ${prefs.aiProvider}"
        else -> "On-device · parser"
    }

    suspend fun nanoStatus() = graph.chat.nanoStatus()
    fun nanoDetail() = graph.chat.nanoDetail

    /** OCR text → receipt lines, through the same engines as chat (parser fallback). */
    suspend fun readReceipt(ocr: String): com.arthatis.wallet.ai.ChatEngine.ReceiptRead =
        graph.chat.readReceipt(ocr, ledger.value, ledger.value.profile?.primaryCurrency ?: "IDR")

    fun ask(text: String, time: String) {
        if (text.isBlank()) return
        _chat.update { it + ChatMessage(true, text, time = time) }
        viewModelScope.launch {
            _thinking.value = true
            val currency = ledger.value.profile?.primaryCurrency ?: "IDR"
            // Earlier turns (not drafts or status markers) so the engine can follow the conversation.
            val history = _chat.value.dropLast(1).filter { it.draft == null && it.text !in setOf("UNKNOWN", "SAVED", "") }
                .map { com.arthatis.wallet.ai.ChatEngine.Turn(if (it.fromUser) "user" else "assistant", it.text) }
            val reply = graph.chat.reply(text, ledger.value, rates.value, currency, prefs.language, history)
            _thinking.value = false
            _chat.update {
                it + when (reply) {
                    is ChatReply.Draft -> ChatMessage(false, "", reply.draft, time)
                    is ChatReply.Answer -> ChatMessage(false, reply.text, time = time)
                    ChatReply.Unknown -> ChatMessage(false, "UNKNOWN", time = time)
                }
            }
        }
    }

    fun confirmDraft(draft: ChatDraft, walletId: String?, toWalletId: String? = draft.toWalletId) {
        viewModelScope.launch {
            val id = walletId ?: draft.walletId ?: ledger.value.liveWallets.firstOrNull()?.id ?: return@launch
            if (draft.kind == EntryKind.transfer) {
                // Through buildTransfer, so the destination amount and the rate are right across currencies.
                val from = ledger.value.wallet(id) ?: return@launch
                val to = toWalletId?.let { ledger.value.wallet(it) } ?: return@launch
                val categoryId = draft.categoryId ?: ledger.value.rootCategories(EntryKind.transfer).firstOrNull()?.id
                if (categoryId == null) { say(t("Buat kategori transfer dulu di Pengaturan → Kategori.", "Add a transfer category first in Settings → Categories.")); return@launch }
                if (!transfer(from, to, draft.amountMinor, null, draft.note, categoryId = categoryId)) {
                    say(t("Kurs belum tersedia. Isi kurs manual di layar Transfer.", "Rate unavailable. Enter a manual rate on the Transfer screen."))
                    go(Route.Transfer(from.id)); return@launch
                }
            } else {
                repo.saveTx(Tx(newId(), id, null, draft.categoryId, draft.kind, draft.amountMinor, note = draft.note, occurredAt = System.currentTimeMillis(), updatedAt = 0))
                runSync()
            }
            _chat.update { list -> list.map { if (it.draft == draft) it.copy(draft = null, text = "SAVED") else it } }
        }
    }

    // --- Receipt scan -------------------------------------------------------------------------

    sealed interface ScanState {
        data object Idle : ScanState
        data object Reading : ScanState
        data object Structuring : ScanState
        data class Done(val read: com.arthatis.wallet.ai.ChatEngine.ReceiptRead) : ScanState
        /** [reason]: `ocr` (text could not be read), `image` (photo could not be opened). */
        data class Failed(val reason: String) : ScanState
    }

    private val _scan = MutableStateFlow<ScanState>(ScanState.Idle)
    val scan: StateFlow<ScanState> = _scan
    private var scanJob: kotlinx.coroutines.Job? = null

    /** Photo file → on-device OCR → same AI chain as chat (each engine time-limited) → parser fallback. The photo is deleted. */
    fun scanReceipt(file: java.io.File) {
        scanJob?.cancel()
        scanJob = viewModelScope.launch {
            _scan.value = ScanState.Reading
            val text = try {
                val bitmap = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { com.arthatis.wallet.scan.ReceiptImage.load(file) }
                if (bitmap == null) { _scan.value = ScanState.Failed("image"); return@launch }
                kotlinx.coroutines.withTimeoutOrNull(30_000) { com.arthatis.wallet.scan.ReceiptImage.recognize(bitmap) }
            } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { null } finally { file.delete() }
            if (text == null) { _scan.value = ScanState.Failed("ocr"); return@launch }
            _scan.value = ScanState.Structuring
            _scan.value = ScanState.Done(readReceipt(text))
        }
    }

    fun cancelScan() { scanJob?.cancel(); scanJob = null; _scan.value = ScanState.Idle }

    // --- Email auto-tracking --------------------------------------------------------------------

    private val _emailDrafts = MutableStateFlow<List<com.arthatis.wallet.email.EmailDraft>>(emptyList())
    val emailDrafts: StateFlow<List<com.arthatis.wallet.email.EmailDraft>> = _emailDrafts
    private val _emailBusy = MutableStateFlow(false)
    val emailBusy: StateFlow<Boolean> = _emailBusy

    fun loadEmailDrafts() { viewModelScope.launch { _emailDrafts.value = graph.emailDrafts.all().sortedByDescending { it.receivedAt } } }

    /** From the notification: wait for the splash, then open the drafts. */
    /** Code and server from a recovery link, waiting for the Restore account screen to pick them up. */
    data class RecoveryPrefill(val code: String, val server: String?, val email: String? = null)
    private val _recoveryPrefill = MutableStateFlow<RecoveryPrefill?>(null)
    val recoveryPrefill: StateFlow<RecoveryPrefill?> = _recoveryPrefill
    fun takeRecoveryPrefill() { _recoveryPrefill.value = null }

    /** Opens Restore account with the code filled in. A phone that already has an account is left as it is. */
    fun openRecovery(code: String, server: String?) {
        viewModelScope.launch {
            ready.first { it }
            if (_stack.value.singleOrNull() == Route.Loading) leaveSplash()
            if (prefs.onboarded) { say(t("HP ini sudah terhubung ke akun. Kode pemulihan dipakai di HP baru.", "This phone already has an account. Use the recovery code on the new phone.")); return@launch }
            _recoveryPrefill.value = RecoveryPrefill(com.arthatis.wallet.core.parseRecoveryCode(code), server?.trimEnd('/'))
            if (_stack.value.last() != Route.Restore) go(Route.Restore)
        }
    }

    fun openEmailDrafts() {
        viewModelScope.launch {
            ready.first { it }
            if (_stack.value.singleOrNull() == Route.Loading) leaveSplash()
            if (prefs.onboarded && _stack.value.last() != Route.EmailDrafts) go(Route.EmailDrafts)
        }
    }

    /** Null on success, else the server's error message. */
    suspend fun testEmail(host: String, port: Int, user: String, password: String): String? =
        com.arthatis.wallet.email.Imap.test(host, port, user, password)

    fun saveEmailSettings(enabled: Boolean, provider: String, host: String, port: Int, user: String, password: String?, senders: List<String>) {
        val changedAccount = host != prefs.emailHost || user != prefs.emailUser
        prefs.emailProvider = provider
        prefs.emailHost = host; prefs.emailPort = port; prefs.emailUser = user; prefs.emailSenders = senders
        if (!password.isNullOrEmpty()) prefs.emailPassword = password
        if (changedAccount) { prefs.emailLastUid = 0; prefs.emailUidValidity = 0 }
        prefs.emailEnabled = enabled
        com.arthatis.wallet.email.EmailWorker.schedule(getApplication(), enabled)
    }

    /** Forgets the account, its password and every pending email draft. */
    fun removeEmailAccount() {
        viewModelScope.launch {
            prefs.emailEnabled = false; prefs.emailPassword = null; prefs.emailUser = ""; prefs.emailLastUid = 0; prefs.emailUidValidity = 0
            com.arthatis.wallet.email.EmailWorker.schedule(getApplication(), false)
            graph.emailDrafts.clear(); loadEmailDrafts()
        }
    }

    fun checkEmailNow() {
        viewModelScope.launch {
            _emailBusy.value = true
            val result = runCatching { com.arthatis.wallet.email.EmailSyncer.run(getApplication()) }
            _emailBusy.value = false
            result.onSuccess { n -> say(if (n == 0) t("Tidak ada transaksi baru dari email.", "No new transactions from email.") else t("$n draf baru dari email.", "$n new drafts from email.")) }
                .onFailure { prefs.emailLastError = it.message; say(t("Gagal membaca email: ${it.message ?: ""}", "Couldn't read email: ${it.message ?: ""}")) }
            loadEmailDrafts()
        }
    }

    fun confirmEmailDraft(d: com.arthatis.wallet.email.EmailDraft, walletId: String, categoryId: String?, subCategoryId: String? = null) {
        viewModelScope.launch {
            repo.saveTx(Tx(newId(), walletId, null, categoryId, d.kind, d.amountMinor, note = d.note, occurredAt = d.receivedAt, updatedAt = 0, subCategoryId = subCategoryId))
            graph.emailDrafts.remove(d.id); loadEmailDrafts(); runSync()
        }
    }

    fun discardEmailDraft(d: com.arthatis.wallet.email.EmailDraft) { viewModelScope.launch { graph.emailDrafts.remove(d.id); loadEmailDrafts() } }

    // --- Backup -------------------------------------------------------------------------------

    suspend fun archiveData(): ArchiveData {
        val l = repo.snapshot()
        val groups = if (vault.connected) runCatching { bareng.list().mapNotNull { it.meta?.name } }.getOrDefault(emptyList()) else emptyList()
        return ArchiveData(
            createdAt = System.currentTimeMillis(), device = android.os.Build.MODEL,
            wallets = l.wallets, categories = l.categories, transactions = l.txs, recurring = l.recurring,
            rates = l.overrides, profile = l.profile, sharedWallets = groups,
        )
    }

    fun markExported() { prefs.lastExportAt = System.currentTimeMillis(); reloadSettings() }

    suspend fun createRecoveryKey(): String = vault.createRecoveryKey().also { reloadSettings() }

    fun encodeBackup(data: ArchiveData, recoveryKeyText: String): ByteArray? {
        val key = Crypto.parseRecoveryKey(recoveryKeyText) ?: return null
        return encodeArchive(data, key)
    }

    private val _pendingImport = MutableStateFlow<PendingImport?>(null)
    val pendingImport: StateFlow<PendingImport?> = _pendingImport
    fun stageImport(name: String, bytes: ByteArray) { _pendingImport.value = PendingImport(name, bytes, null); go(Route.ImportPreview) }
    fun clearImport() { _pendingImport.value = null }

    /** `.arthatis` stays encrypted until unlocked; a CSV is readable right away. */
    fun stageFile(name: String, bytes: ByteArray) {
        val csv = runCatching { com.arthatis.wallet.core.csvToArchive(String(bytes), System.currentTimeMillis()) }.getOrNull()
        _pendingImport.value = PendingImport(name, bytes, csv)
        go(Route.ImportPreview)
    }

    /** Decrypts the staged file with the recovery key. Returns null on success, or an error key. */
    fun unlockImport(recoveryKeyText: String): String? {
        val staged = _pendingImport.value ?: return "none"
        val key = Crypto.parseRecoveryKey(recoveryKeyText) ?: return "key"
        return when (val r = decodeArchive(staged.bytes, key)) {
            is ArchiveResult.Ok -> { _pendingImport.value = staged.copy(data = r.data); null }
            ArchiveResult.WrongKey -> "key"
            ArchiveResult.NotArchive -> "file"
        }
    }

    /** Merge keeps what is newer; replace erases the phone first. Returns how many records were written. */
    suspend fun applyImport(replace: Boolean): Int {
        var staged = _pendingImport.value?.data ?: return 0
        if (replace) repo.eraseAll()
        val local = if (replace) ArchiveData(createdAt = 0) else archiveData()
        if (staged.device == "CSV" && !replace) staged = com.arthatis.wallet.core.reconcileCsv(staged, local)
        val plan = planMerge(staged, local)
        plan.wallets.forEach { repo.saveWallet(it.copy(updatedAt = it.updatedAt)) }
        plan.categories.forEach { repo.saveCategory(it) }
        plan.transactions.forEach { repo.saveTx(it) }
        plan.recurring.forEach { repo.saveRecurring(it) }
        plan.rates.forEach { repo.saveOverride(it) }
        plan.profile?.let { repo.saveProfile(it) }
        repo.ensureDefaults()
        _pendingImport.value = null
        prefs.onboarded = true
        reloadSettings()
        runSync()
        return plan.wallets.size + plan.categories.size + plan.transactions.size + plan.recurring.size + plan.rates.size
    }

    /**
     * "Hapus semua data" (12 Dec 2026): deletes what the user recorded here and, through sync, on the server and the web.
     * The phone stays in its vault (no new keys, no sign-out); settings, profile and shared wallets stay.
     */
    fun wipeData() {
        viewModelScope.launch {
            repo.wipeData(); graph.emailDrafts.clear(); loadEmailDrafts()
            runSync(); reset(Route.Main)
            say(t("Semua data dihapus.", "All data deleted."))
        }
    }

    // --- Restore on a new phone ----------------------------------------------------------------

    /** Null when restored, else why not (shown as is). */
    suspend fun restoreFromServer(mode: ServerMode, url: String, token: String, recoveryKey: String): String? {
        // A failed restore puts the phone back where it was (e.g. still on its new vault after "Lanjutkan vault lama").
        val before = listOf(prefs.serverMode, prefs.privateUrl, prefs.token, prefs.vaultId, prefs.syncCursor)
        prefs.disconnect(); prefs.serverMode = mode
        if (mode == ServerMode.Private) prefs.privateUrl = url
        val r = try { vault.restore(token, recoveryKey, android.os.Build.MODEL) } catch (e: Exception) { null }
        if (r == com.arthatis.wallet.sync.Vault.RestoreResult.Ok) { prefs.onboarded = true; runSync(); reloadSettings(); reset(Route.Main); return null }
        prefs.serverMode = before[0] as ServerMode; prefs.privateUrl = before[1] as String
        prefs.token = before[2] as String?; prefs.vaultId = before[3] as String?; prefs.syncCursor = before[4] as Long
        reloadSettings()
        return when (r) {
            com.arthatis.wallet.sync.Vault.RestoreResult.BadCode -> t("Kode pemulihan salah atau kedaluwarsa. Minta kode baru.", "The recovery code is wrong or expired. Ask for a new one.")
            com.arthatis.wallet.sync.Vault.RestoreResult.BadKey -> t("Recovery key tidak cocok. Kodenya masih berlaku, coba lagi.", "The recovery key doesn't match. The code still works; try again.")
            com.arthatis.wallet.sync.Vault.RestoreResult.NoBackup -> t("Vault ini tidak punya cadangan recovery key di server, jadi datanya tidak bisa dibuka. Pilih Mulai baru untuk memakai email ini di vault baru.", "This vault has no recovery key backup on the server, so its data can't be opened. Choose Start over to use this email on a new vault.")
            com.arthatis.wallet.sync.Vault.RestoreResult.TooManyTries -> t("Terlalu banyak percobaan dengan kode ini. Minta kode baru.", "Too many tries with this code. Ask for a new one.")
            else -> t("Tidak bisa terhubung ke server.", "Can't reach the server.")
        }
    }

    /**
     * The email typed while registering (or verifying it in Security) belongs to another vault on this server, and the
     * code proved it is the user's. The app asks: continue that vault (recovery key) or start over (it is deleted).
     */
    data class EmailConflict(val viaRegister: Boolean, val mode: ServerMode, val url: String, val email: String, val code: String, val canReplace: Boolean = true)
    private val _emailConflict = MutableStateFlow<EmailConflict?>(null)
    val emailConflict: StateFlow<EmailConflict?> = _emailConflict
    fun reportEmailConflict(c: EmailConflict) { _emailConflict.value = c }
    fun dismissEmailConflict() { _emailConflict.value = null }
    /** Bumped when "Mulai baru" moved the email to this vault, so Keamanan reloads its email state. */
    private val _emailChanged = MutableStateFlow(0)
    val emailChanged: StateFlow<Int> = _emailChanged

    /** "Lanjutkan vault lama": a recovery code goes to the email and Pulihkan akun opens with server and email filled in. */
    fun continueOldVault() {
        val c = _emailConflict.value ?: return
        _emailConflict.value = null
        val server = if (c.mode == ServerMode.Hosted) com.arthatis.wallet.data.HOSTED_URL else c.url.trim().trimEnd('/')
        viewModelScope.launch {
            runCatching { com.arthatis.wallet.net.Http({ server }, { null }).call("POST", "/v1/recovery/request", kotlinx.serialization.json.buildJsonObject { put("email", kotlinx.serialization.json.JsonPrimitive(c.email.trim())) }, auth = false) }
            _recoveryPrefill.value = RecoveryPrefill("", server, c.email.trim())
            go(Route.Restore)
        }
    }

    /** "Mulai baru": the old vault and its data are deleted on the server; this phone takes the email (and admin/hosted access). */
    fun replaceOldVault() {
        val c = _emailConflict.value ?: return
        _emailConflict.value = null
        viewModelScope.launch {
            if (c.viaRegister) {
                if (connectResult(c.mode, c.url, email = c.email, emailCode = c.code, replace = true) == null) say(t("Vault baru siap. Vault lama sudah dihapus.", "Your new vault is ready. The old one was deleted."))
            } else {
                val e = vault.verifyEmailCode(c.code, replace = true)
                if (e == null) { prefs.recoveryEmail = c.email.trim().ifBlank { null }; reloadSettings(); _emailChanged.value++; say(t("Email dipindah ke vault ini. Vault lama sudah dihapus.", "The email moved to this vault. The old one was deleted.")) }
                else say(gateMessage(e))
            }
        }
    }

    // --- Bareng -------------------------------------------------------------------------------

    private val _groups = MutableStateFlow<List<GroupSummary>>(emptyList())
    val groups: StateFlow<List<GroupSummary>> = _groups
    private val _groupTotals = MutableStateFlow<Map<String, Long>>(emptyMap())
    val groupTotals: StateFlow<Map<String, Long>> = _groupTotals
    // Member faces for the list cards, filled after the list shows. A null entry = not loaded, so the card shows the count.
    private val _groupPreviews = MutableStateFlow<Map<String, List<MemberPreview>?>>(emptyMap())
    val groupPreviews: StateFlow<Map<String, List<MemberPreview>?>> = _groupPreviews
    private val _groupsLoading = MutableStateFlow(false)
    val groupsLoading: StateFlow<Boolean> = _groupsLoading

    fun loadGroups() {
        if (!vault.connected) { _groups.value = emptyList(); return }
        viewModelScope.launch {
            _groupsLoading.value = true
            runCatching { bareng.list() }.onSuccess { list ->
                _groups.value = list
                launch { _groupPreviews.value = bareng.previews(list) }
                list.filter { it.status == "active" }.forEach { runCatching { bareng.syncGroup(it) } }
                _groupTotals.value = list.filter { it.status == "active" }.associate { g ->
                    g.id to bareng.contributions(g.id).first().sumOf { if (it.kind == "withdrawal") -it.amountMinor else it.amountMinor }
                }
                _offline.value = false
            }.onFailure {
                // 402/403 are not "offline": the server answered and refused this vault; AccessCard explains it.
                val refused = it is com.arthatis.wallet.net.ApiException && (it.status == 402 || it.status == 403)
                if (!refused) _offline.value = true
            }
            _groupsLoading.value = false
        }
    }

    data class GroupView(
        val summary: GroupSummary, val members: List<Member>, val activity: List<Activity>,
        val approvals: List<Approval>, val contributions: List<Contribution>,
    )

    private val _groupView = MutableStateFlow<GroupView?>(null)
    val groupView: StateFlow<GroupView?> = _groupView

    fun loadGroup(id: String) {
        viewModelScope.launch {
            val (summary, members) = runCatching { bareng.detail(id) }.getOrNull() ?: return@launch
            if (summary.rotateRequired) runCatching { bareng.rotateIfNeeded(id) }
            runCatching { bareng.syncGroup(summary) }
            val approvals = runCatching { bareng.approvals(id, summary.epoch) }.getOrDefault(emptyList())
            bareng.settleApproved(id, summary.epoch, prefs.vaultId ?: "", approvals)
            runCatching { bareng.syncGroup(summary) }
            val activity = runCatching { bareng.activity(id, summary.epoch) }.getOrDefault(emptyList())
            val contributions = bareng.contributions(id).first()
            _groupView.value = GroupView(summary, members, activity, approvals, contributions)
        }
    }

    private fun myName() = ledger.value.profile?.name ?: "—"
    private fun myPhoto() = ledger.value.profile?.photo

    fun createGroup(meta: GroupMeta, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            val id = runCatching { bareng.create(meta, myName(), null, myPhoto()) }.getOrNull()
            loadGroups(); onDone(id)
        }
    }

    fun contribute(group: GroupView, amountMinor: Long, note: String, withdraw: Boolean) {
        viewModelScope.launch {
            val me = prefs.vaultId ?: return@launch
            val epoch = group.summary.epoch
            val name = myName()
            if (withdraw && amountMinor > com.arthatis.wallet.bareng.withdrawThresholdMinor(group.summary.meta?.currency ?: "IDR")) {
                bareng.requestWithdrawal(group.summary.id, epoch, amountMinor, note)
                bareng.logActivity(group.summary.id, epoch, "$name meminta penarikan")
            } else {
                bareng.addContribution(group.summary.id, Contribution(bareng.newContributionId(), me, if (withdraw) "withdrawal" else "contribution", amountMinor, note, System.currentTimeMillis(), 0))
                bareng.logActivity(group.summary.id, epoch, if (withdraw) "$name menarik dana" else "$name menambah kontribusi")
            }
            runCatching { bareng.syncGroup(group.summary) }
            loadGroup(group.summary.id)
        }
    }

    fun vote(group: GroupView, approval: Approval, approve: Boolean) {
        viewModelScope.launch {
            runCatching { bareng.vote(group.summary.id, approval.id, approve) }
            bareng.logActivity(group.summary.id, group.summary.epoch, "${myName()} ${if (approve) "menyetujui" else "menolak"} penarikan")
            loadGroup(group.summary.id)
        }
    }

    suspend fun joinGroup(link: String): JoinResult = runCatching { bareng.join(link, myName(), null, myPhoto()) }.getOrDefault(JoinResult.Invalid)

    fun approveMember(group: GroupView, member: Member) {
        viewModelScope.launch { runCatching { bareng.approveMember(group.summary.id, group.summary.epoch, member, null) }; loadGroup(group.summary.id) }
    }

    fun removeMember(group: GroupView, member: Member) {
        viewModelScope.launch { runCatching { bareng.removeMember(group.summary.id, member.vaultId) }; loadGroup(group.summary.id) }
    }

    fun setRole(group: GroupView, member: Member, role: String) {
        viewModelScope.launch { runCatching { bareng.setRole(group.summary.id, member.vaultId, role) }; loadGroup(group.summary.id) }
    }

    fun leaveGroup(id: String) { viewModelScope.launch { runCatching { bareng.leave(id) }; loadGroups(); back() } }

    suspend fun createInvite(group: GroupView, role: String) =
        runCatching { bareng.invite(group.summary.id, group.summary.epoch, group.summary.meta?.name ?: "", role, prefs.serverUrl ?: "") }.getOrNull()
}
