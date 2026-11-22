package com.bolsofacil.app.domain.model

enum class PaymentMethod(val label: String) {
    PIX("Pix"),
    DEBIT("Débito"),
    CREDIT("Crédito"),
    CASH("Dinheiro"),
    BOLETO("Boleto"),
    TRANSFER("Transferência"),
}
