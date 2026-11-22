package com.bolsofacil.app.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.bolsofacil.app.util.CurrencyFormatter

@Composable
fun BudgetInputDialog(
    currentBudgetCents: Long,
    onDismiss: () -> Unit,
    onConfirm: (Long) -> Unit,
) {
    var inputText by remember {
        mutableStateOf(
            if (currentBudgetCents > 0L) CurrencyFormatter.centsToInputText(currentBudgetCents) else "",
        )
    }
    var hasError by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Limite mensal de gastos") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Defina um teto mensal para acompanhar seu orçamento e evitar excessos.")
                OutlinedTextField(
                    value = inputText,
                    onValueChange = {
                        inputText = it
                        hasError = false
                    },
                    label = { Text("Valor limite") },
                    prefix = { Text("R$ ") },
                    placeholder = { Text("Ex: 2500,00") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    isError = hasError,
                    supportingText = if (hasError) {
                        { Text("Digite um valor válido maior que zero.") }
                    } else {
                        null
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val cents = CurrencyFormatter.parseInputToCents(inputText)
                    if (cents == null) {
                        hasError = true
                    } else {
                        onConfirm(cents)
                    }
                },
            ) {
                Text("Salvar")
            }
        },
        dismissButton = {
            if (currentBudgetCents > 0L) {
                TextButton(onClick = { onConfirm(0L) }) {
                    Text("Remover limite")
                }
            } else {
                TextButton(onClick = onDismiss) {
                    Text("Cancelar")
                }
            }
        },
    )
}
