package com.arthatis.wallet.core

/**
 * What the user put in "Recovery code": the code from the email (any case, with or without dashes or spaces) or the
 * whole link from it (`…/auth/recover#code=…`, `arthatis://recover?code=…`). Returns the code as `XXXX-XXXX-…`.
 */
fun parseRecoveryCode(input: String): String {
    val text = input.trim()
    val fromLink = Regex("[#?&]code=([^&#\\s]+)").find(text)?.groupValues?.get(1)
    val raw = (fromLink ?: text).replace(Regex("[\\s-]"), "").uppercase()
    return raw.chunked(4).joinToString("-")
}
