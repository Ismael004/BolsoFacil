package com.bolsofacil.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.bolsofacil.app.domain.model.CategoryIcon
import com.bolsofacil.app.ui.theme.EssentialBlue
import com.bolsofacil.app.ui.theme.EssentialBlueSoft

@Composable
fun CategoryBadge(
    iconKey: String,
    colorHex: Long,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
    iconSize: Dp = 22.dp,
) {
    val categoryColor = Color(colorHex)
    val categoryIcon = CategoryIcon.fromKey(iconKey).icon

    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(categoryColor.copy(alpha = 0.15f)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            imageVector = categoryIcon,
            contentDescription = null,
            tint = categoryColor,
            modifier = Modifier.size(iconSize),
        )
    }
}

@Composable
fun EssentialTag(
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = EssentialBlueSoft,
    ) {
        Text(
            text = "Essencial",
            style = MaterialTheme.typography.labelSmall,
            color = EssentialBlue,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
        )
    }
}
