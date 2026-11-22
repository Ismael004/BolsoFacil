package com.bolsofacil.app.domain.model

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Category
import androidx.compose.material.icons.rounded.Checkroom
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.FitnessCenter
import androidx.compose.material.icons.rounded.Flight
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LocalHospital
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Pets
import androidx.compose.material.icons.rounded.Restaurant
import androidx.compose.material.icons.rounded.Savings
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material.icons.rounded.ShoppingCart
import androidx.compose.material.icons.rounded.SportsEsports
import androidx.compose.material.icons.rounded.Subscriptions
import androidx.compose.material.icons.rounded.Work
import androidx.compose.ui.graphics.vector.ImageVector

enum class CategoryIcon(
    val key: String,
    val label: String,
    val icon: ImageVector,
) {
    HOME("HOME", "Moradia", Icons.Rounded.Home),
    RESTAURANT("RESTAURANT", "Alimentação", Icons.Rounded.Restaurant),
    DIRECTIONS_CAR("DIRECTIONS_CAR", "Transporte", Icons.Rounded.DirectionsCar),
    BOLT("BOLT", "Contas", Icons.Rounded.Bolt),
    LOCAL_HOSPITAL("LOCAL_HOSPITAL", "Saúde", Icons.Rounded.LocalHospital),
    SCHOOL("SCHOOL", "Educação", Icons.Rounded.School),
    SPORTS_ESPORTS("SPORTS_ESPORTS", "Lazer", Icons.Rounded.SportsEsports),
    SHOPPING_BAG("SHOPPING_BAG", "Compras", Icons.Rounded.ShoppingBag),
    PAYMENTS("PAYMENTS", "Salário", Icons.Rounded.Payments),
    WORK("WORK", "Trabalho", Icons.Rounded.Work),
    SAVINGS("SAVINGS", "Economias", Icons.Rounded.Savings),
    PETS("PETS", "Pets", Icons.Rounded.Pets),
    FITNESS_CENTER("FITNESS_CENTER", "Academia", Icons.Rounded.FitnessCenter),
    CHECKROOM("CHECKROOM", "Roupas", Icons.Rounded.Checkroom),
    FLIGHT("FLIGHT", "Viagem", Icons.Rounded.Flight),
    SUBSCRIPTIONS("SUBSCRIPTIONS", "Assinaturas", Icons.Rounded.Subscriptions),
    SHOPPING_CART("SHOPPING_CART", "Mercado", Icons.Rounded.ShoppingCart),
    CATEGORY("CATEGORY", "Outros", Icons.Rounded.Category),
    ;

    companion object {
        fun fromKey(key: String): CategoryIcon =
            entries.firstOrNull { it.key == key } ?: CATEGORY
    }
}

val CategoryColorPalette: List<Long> = listOf(
    0xFF3B82F6,
    0xFFF97316,
    0xFF06B6D4,
    0xFFEAB308,
    0xFFEF4444,
    0xFF8B5CF6,
    0xFFEC4899,
    0xFF14B8A6,
    0xFF10B981,
    0xFF22C55E,
    0xFF6366F1,
    0xFF64748B,
)
