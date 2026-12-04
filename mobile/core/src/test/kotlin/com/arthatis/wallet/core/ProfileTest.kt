package com.arthatis.wallet.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ProfileTest {
    @Test
    fun `a profile written before photos existed still parses, with no photo`() {
        val old = """{"id":"profile","name":"Randi","primaryCurrency":"IDR","updatedAt":5,"deletedAt":null}"""
        val p = ledgerJson.decodeFromString(Profile.serializer(), old)
        assertEquals("Randi", p.name)
        assertNull(p.photo)
    }

    @Test
    fun `photo survives a round trip and is null when unset`() {
        val withPhoto = Profile(name = "Sinta", primaryCurrency = "IDR", photo = "AAEC", updatedAt = 9)
        val back = ledgerJson.decodeFromString(Profile.serializer(), ledgerJson.encodeToString(Profile.serializer(), withPhoto))
        assertEquals("AAEC", back.photo)
        assertNull(Profile(name = "Sinta", primaryCurrency = "IDR", updatedAt = 9).photo)
    }
}
