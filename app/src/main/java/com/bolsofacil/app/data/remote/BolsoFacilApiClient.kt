package com.bolsofacil.app.data.remote

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class RemoteAuthResult(
    val token: String,
    val userId: Long,
    val name: String,
    val username: String,
    val email: String,
)

data class RemoteCategoryDto(
    val name: String,
    val type: String,
    val iconKey: String,
    val colorHex: Long,
    val isEssential: Boolean,
)

data class RemoteTransactionDto(
    val clientUid: String,
    val title: String,
    val amountCents: Long,
    val type: String,
    val categoryName: String,
    val dateEpochDay: Long,
    val paymentMethod: String,
    val notes: String,
    val createdAtMillis: Long,
    val hasRemoteReceipt: Boolean = false,
    val receiptBase64: String? = null,
)

data class RemoteSyncResponse(
    val syncedAt: Long,
    val monthlyBudgetCents: Long,
    val categories: List<RemoteCategoryDto>,
    val transactions: List<RemoteTransactionDto>,
    val deletedClientUids: Set<String>,
)

data class RemoteFamilyMember(
    val userId: Long,
    val name: String,
    val username: String,
    val email: String = "",
    val avatarColor: String = "#11C76F",
)

data class RemoteMemberBalance(
    val userId: Long,
    val isOwner: Boolean,
    val name: String,
    val username: String,
    val email: String,
    val avatarColor: String,
    val openCents: Long,
    val waitingCents: Long,
    val paidCents: Long,
)

data class RemoteBillShare(
    val userId: Long,
    val userName: String,
    val amountCents: Long,
    val paidAmountCents: Long,
    val remainingCents: Long,
    val nextInstallmentCents: Long,
    val installmentsTotal: Int,
    val paidInstallments: Int,
    val status: String,
    val paymentMethod: String?,
)

data class RemoteFamilyBill(
    val id: Long,
    val title: String,
    val expenseKind: String,
    val categoryName: String,
    val paidByName: String,
    val totalAmountCents: Long,
    val confirmedCents: Long,
    val pendingCents: Long,
    val allConfirmed: Boolean,
    val canCurrentUserManage: Boolean,
    val shares: List<RemoteBillShare>,
)

data class RemoteFamilyGroup(
    val id: Long,
    val name: String,
    val description: String,
    val groupType: String,
    val inviteCode: String,
    val pixKey: String,
    val isCurrentUserAuthor: Boolean,
    val memberCount: Int,
    val members: List<RemoteFamilyMember>,
    val memberBalances: List<RemoteMemberBalance>,
    val totalMonthCents: Long,
    val confirmedMonthCents: Long,
    val pendingMonthCents: Long,
    val bills: List<RemoteFamilyBill>,
)

data class RemoteFeedComment(
    val id: Long,
    val username: String,
    val text: String,
)

data class RemoteFeedPost(
    val id: Long,
    val authorName: String,
    val authorUsername: String,
    val familyName: String?,
    val title: String,
    val caption: String,
    val categoryName: String,
    val isEssential: Boolean,
    val showAmount: Boolean,
    val amountCents: Long?,
    val imageUrl: String?,
    val likeCount: Int,
    val likedByMe: Boolean,
    val isMine: Boolean,
    val comments: List<RemoteFeedComment>,
)

class BolsoFacilApiClient {

    private suspend fun requestJson(
        serverUrl: String,
        path: String,
        method: String = "GET",
        token: String? = null,
        body: JSONObject? = null,
    ): JSONObject = withContext(Dispatchers.IO) {
        val base = serverUrl.trim().trimEnd('/')
        val conn = (URL("$base$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            // Generous timeouts so Render Free cold-starts (~30s wake-up) never fail auto-sync
            connectTimeout = 35_000
            readTimeout = 60_000
            setRequestProperty("Accept", "application/json")
            if (!token.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $token")
            }
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }

        try {
            if (body != null) {
                conn.outputStream.use { out ->
                    out.write(body.toString().toByteArray(Charsets.UTF_8))
                }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val json = if (text.isNotBlank()) JSONObject(text) else JSONObject()
            if (code !in 200..299) {
                throw IllegalStateException(json.optString("error", "Erro HTTP $code"))
            }
            json
        } finally {
            conn.disconnect()
        }
    }

    suspend fun login(serverUrl: String, identifier: String, password: String): RemoteAuthResult {
        val body = JSONObject()
            .put("identifier", identifier.trim())
            .put("password", password)
        val res = requestJson(serverUrl, "/api/auth/login", method = "POST", body = body)
        val user = res.getJSONObject("user")
        return RemoteAuthResult(
            token = res.getString("token"),
            userId = user.getLong("id"),
            name = user.getString("name"),
            username = user.getString("username"),
            email = user.getString("email"),
        )
    }

    suspend fun register(
        serverUrl: String,
        name: String,
        username: String,
        email: String,
        password: String,
    ): RemoteAuthResult {
        val body = JSONObject()
            .put("name", name.trim())
            .put("username", username.trim())
            .put("email", email.trim())
            .put("password", password)
            .put("accountType", "PERSONAL")
        val res = requestJson(serverUrl, "/api/auth/register", method = "POST", body = body)
        val user = res.getJSONObject("user")
        return RemoteAuthResult(
            token = res.getString("token"),
            userId = user.getLong("id"),
            name = user.getString("name"),
            username = user.getString("username"),
            email = user.getString("email"),
        )
    }

    suspend fun sync(
        serverUrl: String,
        token: String,
        monthlyBudgetCents: Long,
        categories: List<RemoteCategoryDto>,
        transactions: List<RemoteTransactionDto>,
        deletedClientUids: Set<String>,
        includeReceiptBase64: Boolean = true,
    ): RemoteSyncResponse {
        val catArray = JSONArray()
        for (c in categories) {
            catArray.put(
                JSONObject()
                    .put("name", c.name)
                    .put("type", c.type)
                    .put("iconKey", c.iconKey)
                    .put("colorHex", c.colorHex)
                    .put("isEssential", c.isEssential)
            )
        }

        val txArray = JSONArray()
        for (t in transactions) {
            val obj = JSONObject()
                .put("clientUid", t.clientUid)
                .put("title", t.title)
                .put("amountCents", t.amountCents)
                .put("type", t.type)
                .put("categoryName", t.categoryName)
                .put("dateEpochDay", t.dateEpochDay)
                .put("paymentMethod", t.paymentMethod)
                .put("notes", t.notes)
                .put("createdAtMillis", t.createdAtMillis)
            if (!t.receiptBase64.isNullOrBlank()) {
                obj.put("receiptBase64", t.receiptBase64)
            }
            txArray.put(obj)
        }

        val delArray = JSONArray()
        deletedClientUids.forEach { delArray.put(it) }

        val payload = JSONObject()
            .put("monthlyBudgetCents", monthlyBudgetCents)
            .put("categories", catArray)
            .put("transactions", txArray)
            .put("deletedClientUids", delArray)
            .put("includeReceiptBase64", includeReceiptBase64)

        val res = requestJson(serverUrl, "/api/sync", method = "POST", token = token, body = payload)

        val outCats = mutableListOf<RemoteCategoryDto>()
        val resCats = res.optJSONArray("categories") ?: JSONArray()
        for (i in 0 until resCats.length()) {
            val item = resCats.getJSONObject(i)
            outCats.add(
                RemoteCategoryDto(
                    name = item.getString("name"),
                    type = item.getString("type"),
                    iconKey = item.optString("iconKey", "CATEGORY"),
                    colorHex = item.optLong("colorHex", 0xFF10B981),
                    isEssential = item.optBoolean("isEssential", false),
                )
            )
        }

        val outTxs = mutableListOf<RemoteTransactionDto>()
        val resTxs = res.optJSONArray("transactions") ?: JSONArray()
        for (i in 0 until resTxs.length()) {
            val item = resTxs.getJSONObject(i)
            val receiptUrl = if (item.isNull("receiptUrl")) "" else item.optString("receiptUrl", "")
            outTxs.add(
                RemoteTransactionDto(
                    clientUid = item.getString("clientUid"),
                    title = item.getString("title"),
                    amountCents = item.getLong("amountCents"),
                    type = item.getString("type"),
                    categoryName = item.optString("categoryName", "Outros"),
                    dateEpochDay = item.getLong("dateEpochDay"),
                    paymentMethod = item.optString("paymentMethod", "PIX"),
                    notes = item.optString("notes", ""),
                    createdAtMillis = item.optLong("createdAt", System.currentTimeMillis()),
                    hasRemoteReceipt = receiptUrl.isNotBlank() || !item.isNull("receiptFileName") && item.optString("receiptFileName").isNotBlank(),
                    receiptBase64 = if (item.isNull("receiptBase64")) null else item.optString("receiptBase64"),
                )
            )
        }

        val outDeleted = mutableSetOf<String>()
        val resDel = res.optJSONArray("deletedClientUids") ?: JSONArray()
        for (i in 0 until resDel.length()) {
            outDeleted.add(resDel.getString(i))
        }

        return RemoteSyncResponse(
            syncedAt = res.optLong("syncedAt", System.currentTimeMillis()),
            monthlyBudgetCents = res.optLong("monthlyBudgetCents", 0L),
            categories = outCats,
            transactions = outTxs,
            deletedClientUids = outDeleted,
        )
    }

    suspend fun fetchFamilies(serverUrl: String, token: String): List<RemoteFamilyGroup> {
        val res = requestJson(serverUrl, "/api/families", token = token)
        val arr = res.optJSONArray("families") ?: JSONArray()
        val list = mutableListOf<RemoteFamilyGroup>()
        for (i in 0 until arr.length()) {
            list.add(parseFamily(arr.getJSONObject(i)))
        }
        return list
    }

    suspend fun createFamily(
        serverUrl: String,
        token: String,
        name: String,
        groupType: String,
        pixKey: String = "",
    ): RemoteFamilyGroup {
        val body = JSONObject()
            .put("name", name)
            .put("groupType", groupType)
            .put("pixKey", pixKey.trim())
        val res = requestJson(serverUrl, "/api/families", method = "POST", token = token, body = body)
        return parseFamily(res.getJSONObject("family"))
    }

    suspend fun updateFamilyPixKey(
        serverUrl: String,
        token: String,
        familyId: Long,
        pixKey: String,
    ): RemoteFamilyGroup {
        val body = JSONObject().put("pixKey", pixKey.trim())
        val res = requestJson(serverUrl, "/api/families/$familyId/settings", method = "PUT", token = token, body = body)
        return parseFamily(res.getJSONObject("family"))
    }

    suspend fun joinFamily(serverUrl: String, token: String, inviteCode: String): RemoteFamilyGroup {
        val body = JSONObject().put("inviteCode", inviteCode.trim().uppercase())
        val res = requestJson(serverUrl, "/api/families/join", method = "POST", token = token, body = body)
        return parseFamily(res.getJSONObject("family"))
    }

    suspend fun deleteFamily(serverUrl: String, token: String, familyId: Long) {
        requestJson(serverUrl, "/api/families/$familyId", method = "DELETE", token = token)
    }

    suspend fun createFamilyBill(
        serverUrl: String,
        token: String,
        familyId: Long,
        title: String,
        expenseKind: String,
        totalAmountCents: Long,
        participantIds: List<Long>,
        suggestedInstallments: Int,
        markPayerSharePaid: Boolean,
    ): RemoteFamilyGroup {
        val partArr = JSONArray()
        participantIds.forEach { partArr.put(it) }
        val body = JSONObject()
            .put("title", title.trim())
            .put("expenseKind", expenseKind)
            .put("totalAmountCents", totalAmountCents)
            .put("splitMode", "EQUAL")
            .put("participantIds", partArr)
            .put("suggestedInstallments", suggestedInstallments)
            .put("markPayerSharePaid", markPayerSharePaid)
        val res = requestJson(serverUrl, "/api/families/$familyId/bills", method = "POST", token = token, body = body)
        return parseFamily(res.getJSONObject("family"))
    }

    suspend fun updateShareInstallments(
        serverUrl: String,
        token: String,
        familyId: Long,
        billId: Long,
        memberUserId: Long,
        installmentsTotal: Int,
    ): RemoteFamilyGroup {
        val body = JSONObject().put("installmentsTotal", installmentsTotal)
        val res = requestJson(
            serverUrl,
            "/api/families/$familyId/bills/$billId/shares/$memberUserId/installments",
            method = "PUT",
            token = token,
            body = body,
        )
        return parseFamily(res.getJSONObject("family"))
    }

    suspend fun excludeMemberFromBill(
        serverUrl: String,
        token: String,
        familyId: Long,
        billId: Long,
        memberUserId: Long,
    ): RemoteFamilyGroup {
        val body = JSONObject().put("recalculate", true)
        val res = requestJson(
            serverUrl,
            "/api/families/$familyId/bills/$billId/shares/$memberUserId/exclude",
            method = "POST",
            token = token,
            body = body,
        )
        return parseFamily(res.getJSONObject("family"))
    }

    suspend fun sendFamilyCharge(
        serverUrl: String,
        token: String,
        familyId: Long,
        targetUserId: Long,
        billId: Long?,
        sendEmail: Boolean = true,
    ): Pair<RemoteFamilyGroup, Int> {
        val body = JSONObject()
            .put("targetUserId", targetUserId)
            .put("tone", "FRIENDLY")
            .put("sendEmail", sendEmail)
            .put("appUrl", serverUrl.trim().trimEnd('/'))
        if (billId != null) body.put("billId", billId)
        val res = requestJson(
            serverUrl,
            "/api/families/$familyId/charges",
            method = "POST",
            token = token,
            body = body,
        )
        val emailSentCount = res.optInt("emailSentCount", 0)
        return parseFamily(res.getJSONObject("family")) to emailSentCount
    }

    suspend fun payFamilyShare(
        serverUrl: String,
        token: String,
        familyId: Long,
        billId: Long,
        memberUserId: Long,
        settleFull: Boolean = false,
    ): RemoteFamilyGroup {
        val body = JSONObject()
            .put("paymentMethod", "PIX")
            .put("settleFull", settleFull)
            .put("installmentsCount", 1)
            .put("recordPersonalExpense", false)
        val res = requestJson(
            serverUrl,
            "/api/families/$familyId/bills/$billId/shares/$memberUserId/pay",
            method = "POST",
            token = token,
            body = body,
        )
        return parseFamily(res.getJSONObject("family"))
    }

    suspend fun confirmFamilyShare(
        serverUrl: String,
        token: String,
        familyId: Long,
        billId: Long,
        memberUserId: Long,
    ): RemoteFamilyGroup {
        val body = JSONObject().put("action", "CONFIRM")
        val res = requestJson(
            serverUrl,
            "/api/families/$familyId/bills/$billId/shares/$memberUserId/confirm",
            method = "POST",
            token = token,
            body = body,
        )
        return parseFamily(res.getJSONObject("family"))
    }

    private fun parseFamily(obj: JSONObject): RemoteFamilyGroup {
        val stats = obj.optJSONObject("stats") ?: JSONObject()
        val membersArr = obj.optJSONArray("members") ?: JSONArray()
        val parsedMembers = mutableListOf<RemoteFamilyMember>()
        for (i in 0 until membersArr.length()) {
            val m = membersArr.getJSONObject(i)
            val u = m.optJSONObject("user") ?: JSONObject()
            parsedMembers.add(
                RemoteFamilyMember(
                    userId = m.getLong("userId"),
                    name = u.optString("name", "Integrante"),
                    username = u.optString("username", "usuario"),
                    email = u.optString("email", ""),
                    avatarColor = u.optString("avatarColor", "#11C76F"),
                )
            )
        }

        val balancesArr = obj.optJSONArray("memberBalances") ?: JSONArray()
        val parsedBalances = mutableListOf<RemoteMemberBalance>()
        for (i in 0 until balancesArr.length()) {
            val mb = balancesArr.getJSONObject(i)
            val u = mb.optJSONObject("user") ?: JSONObject()
            parsedBalances.add(
                RemoteMemberBalance(
                    userId = mb.getLong("userId"),
                    isOwner = mb.optBoolean("isOwner", false),
                    name = u.optString("name", "Integrante"),
                    username = u.optString("username", "usuario"),
                    email = u.optString("email", ""),
                    avatarColor = u.optString("avatarColor", "#11C76F"),
                    openCents = mb.optLong("openCents", 0L),
                    waitingCents = mb.optLong("waitingCents", 0L),
                    paidCents = mb.optLong("paidCents", 0L),
                )
            )
        }

        val billsJson = obj.optJSONArray("bills") ?: JSONArray()
        val bills = mutableListOf<RemoteFamilyBill>()

        for (i in 0 until billsJson.length()) {
            val b = billsJson.getJSONObject(i)
            val paidByObj = b.optJSONObject("paidBy") ?: b.optJSONObject("createdBy") ?: JSONObject()
            val sharesJson = b.optJSONArray("shares") ?: JSONArray()
            val shares = mutableListOf<RemoteBillShare>()
            for (j in 0 until sharesJson.length()) {
                val s = sharesJson.getJSONObject(j)
                val u = s.optJSONObject("user") ?: JSONObject()
                val amount = s.getLong("amountCents")
                val paid = s.optLong("paidAmountCents", if (s.optString("status") == "CONFIRMED") amount else 0L)
                val rem = s.optLong("remainingCents", (amount - paid).coerceAtLeast(0L))
                shares.add(
                    RemoteBillShare(
                        userId = s.getLong("userId"),
                        userName = u.optString("name", "Integrante"),
                        amountCents = amount,
                        paidAmountCents = paid,
                        remainingCents = rem,
                        nextInstallmentCents = s.optLong("nextInstallmentCents", rem),
                        installmentsTotal = s.optInt("installmentsTotal", 1),
                        paidInstallments = s.optInt("paidInstallments", 0),
                        status = s.getString("status"),
                        paymentMethod = if (s.isNull("paymentMethod")) null else s.optString("paymentMethod"),
                    )
                )
            }
            bills.add(
                RemoteFamilyBill(
                    id = b.getLong("id"),
                    title = b.getString("title"),
                    expenseKind = b.optString("expenseKind", "MONTHLY_ESSENTIAL"),
                    categoryName = b.optString("categoryName", "Contas Básicas"),
                    paidByName = paidByObj.optString("name", ""),
                    totalAmountCents = b.getLong("totalAmountCents"),
                    confirmedCents = b.optLong("confirmedCents", 0L),
                    pendingCents = b.optLong("pendingCents", 0L),
                    allConfirmed = b.optBoolean("allConfirmed", false),
                    canCurrentUserManage = b.optBoolean("canCurrentUserManage", false),
                    shares = shares,
                )
            )
        }

        return RemoteFamilyGroup(
            id = obj.getLong("id"),
            name = obj.getString("name"),
            description = obj.optString("description", ""),
            groupType = obj.optString("groupType", "FAMILY"),
            inviteCode = obj.getString("inviteCode"),
            pixKey = obj.optString("pixKey", ""),
            isCurrentUserAuthor = obj.optBoolean("isCurrentUserAuthor", false),
            memberCount = parsedMembers.size,
            members = parsedMembers,
            memberBalances = parsedBalances,
            totalMonthCents = stats.optLong("totalMonthCents", 0L),
            confirmedMonthCents = stats.optLong("confirmedMonthCents", 0L),
            pendingMonthCents = stats.optLong("pendingMonthCents", 0L),
            bills = bills,
        )
    }

    suspend fun fetchFeed(serverUrl: String, token: String): List<RemoteFeedPost> {
        val base = serverUrl.trim().trimEnd('/')
        val res = requestJson(serverUrl, "/api/feed?scope=ALL", token = token)
        val arr = res.optJSONArray("posts") ?: JSONArray()
        val out = mutableListOf<RemoteFeedPost>()
        for (i in 0 until arr.length()) {
            out.add(parsePost(arr.getJSONObject(i), base))
        }
        return out
    }

    suspend fun publishFeedPost(
        serverUrl: String,
        token: String,
        title: String,
        caption: String,
        categoryName: String,
        showAmount: Boolean,
        amountCents: Long?,
    ): RemoteFeedPost {
        val base = serverUrl.trim().trimEnd('/')
        val body = JSONObject()
            .put("title", title.trim())
            .put("caption", caption.trim())
            .put("categoryName", categoryName)
            .put("showAmount", showAmount)
        if (showAmount && amountCents != null && amountCents > 0) {
            body.put("amountCents", amountCents)
        }
        val res = requestJson(serverUrl, "/api/feed", method = "POST", token = token, body = body)
        return parsePost(res.getJSONObject("post"), base)
    }

    suspend fun toggleLike(serverUrl: String, token: String, postId: Long): RemoteFeedPost {
        val base = serverUrl.trim().trimEnd('/')
        val res = requestJson(serverUrl, "/api/feed/$postId/like", method = "POST", token = token)
        return parsePost(res.getJSONObject("post"), base)
    }

    suspend fun addComment(serverUrl: String, token: String, postId: Long, text: String): RemoteFeedPost {
        val base = serverUrl.trim().trimEnd('/')
        val body = JSONObject().put("text", text.trim())
        val res = requestJson(serverUrl, "/api/feed/$postId/comments", method = "POST", token = token, body = body)
        return parsePost(res.getJSONObject("post"), base)
    }

    private fun parsePost(p: JSONObject, base: String): RemoteFeedPost {
        val author = p.optJSONObject("author") ?: JSONObject()
        val fam = p.optJSONObject("family")
        val rawImage = if (p.isNull("imageUrl")) null else p.optString("imageUrl")
        val fullImage = if (!rawImage.isNullOrBlank()) {
            if (rawImage.startsWith("http")) rawImage else "$base$rawImage"
        } else null

        val commentsArr = p.optJSONArray("comments") ?: JSONArray()
        val comments = mutableListOf<RemoteFeedComment>()
        for (i in 0 until commentsArr.length()) {
            val c = commentsArr.getJSONObject(i)
            val ca = c.optJSONObject("author") ?: JSONObject()
            comments.add(
                RemoteFeedComment(
                    id = c.getLong("id"),
                    username = ca.optString("username", "usuario"),
                    text = c.getString("text"),
                )
            )
        }

        return RemoteFeedPost(
            id = p.getLong("id"),
            authorName = author.optString("name", "Usuário"),
            authorUsername = author.optString("username", "usuario"),
            familyName = fam?.optString("name"),
            title = p.getString("title"),
            caption = p.optString("caption", ""),
            categoryName = p.optString("categoryName", "Gastos"),
            isEssential = p.optBoolean("isEssential", false),
            showAmount = p.optBoolean("showAmount", false),
            amountCents = if (p.isNull("amountCents")) null else p.optLong("amountCents"),
            imageUrl = fullImage,
            likeCount = p.optInt("likeCount", 0),
            likedByMe = p.optBoolean("likedByMe", false),
            isMine = p.optBoolean("isMine", false),
            comments = comments,
        )
    }
}
