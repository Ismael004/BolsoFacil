package com.bolsofacil.app.data.local

import com.bolsofacil.app.data.local.entity.CategoryEntity
import com.bolsofacil.app.domain.model.CategoryIcon
import com.bolsofacil.app.domain.model.TransactionType

object DefaultCategories {
    val all: List<CategoryEntity> = listOf(
        // 6 Gastos Essenciais
        CategoryEntity(
            name = "Moradia",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.HOME.key,
            colorHex = 0xFF3B82F6,
            isEssential = true,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Alimentação",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.RESTAURANT.key,
            colorHex = 0xFFF97316,
            isEssential = true,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Transporte",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.DIRECTIONS_CAR.key,
            colorHex = 0xFF06B6D4,
            isEssential = true,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Contas Básicas",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.BOLT.key,
            colorHex = 0xFFEAB308,
            isEssential = true,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Saúde",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.LOCAL_HOSPITAL.key,
            colorHex = 0xFFEF4444,
            isEssential = true,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Educação",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.SCHOOL.key,
            colorHex = 0xFF8B5CF6,
            isEssential = true,
            isDefault = true,
        ),
        // 3 Outras Despesas
        CategoryEntity(
            name = "Lazer",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.SPORTS_ESPORTS.key,
            colorHex = 0xFFEC4899,
            isEssential = false,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Compras",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.SHOPPING_BAG.key,
            colorHex = 0xFF14B8A6,
            isEssential = false,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Outros Gastos",
            type = TransactionType.EXPENSE,
            iconKey = CategoryIcon.CATEGORY.key,
            colorHex = 0xFF64748B,
            isEssential = false,
            isDefault = true,
        ),
        // 3 Receitas
        CategoryEntity(
            name = "Salário",
            type = TransactionType.INCOME,
            iconKey = CategoryIcon.PAYMENTS.key,
            colorHex = 0xFF10B981,
            isEssential = false,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Renda Extra",
            type = TransactionType.INCOME,
            iconKey = CategoryIcon.WORK.key,
            colorHex = 0xFF22C55E,
            isEssential = false,
            isDefault = true,
        ),
        CategoryEntity(
            name = "Outros Ganhos",
            type = TransactionType.INCOME,
            iconKey = CategoryIcon.SAVINGS.key,
            colorHex = 0xFF059669,
            isEssential = false,
            isDefault = true,
        ),
    )
}
