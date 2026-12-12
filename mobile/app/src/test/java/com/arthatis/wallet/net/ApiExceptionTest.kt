package com.arthatis.wallet.net

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ApiExceptionTest {
    @Test fun onlyAServerThatSaysSoCanStartOver() {
        assertTrue(ApiException(409, "email_in_use", buildJsonObject { put("error", JsonPrimitive("email_in_use")); put("canReplace", JsonPrimitive(true)) }).canReplace)
        // Older servers answer email_in_use without the flag and ignore `replace`: "Mulai baru" must not be offered.
        assertFalse(ApiException(409, "email_in_use", buildJsonObject { put("error", JsonPrimitive("email_in_use")) }).canReplace)
        assertFalse(ApiException(409, "email_in_use", null).canReplace)
    }
}
