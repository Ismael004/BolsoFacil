# BolsoFácil — Controle de Gastos Offline

Aplicativo Android nativo para controle financeiro pessoal **100% offline**, desenvolvido em **Kotlin** e **Jetpack Compose (Material 3)** com foco em simplicidade, privacidade e organização de gastos essenciais e comprovantes.

> **Download do APK:** Acesse a seção [**Releases**](../../releases) deste repositório para baixar o arquivo `BolsoFacil-v1.0.0.apk` pronto para instalação no Android.

---

## Principais Funcionalidades

- **Controle 100% Offline:** Todos os lançamentos, categorias, orçamento mensal e imagens de comprovantes ficam salvos localmente no dispositivo (SQLite via Room + armazenamento interno privado).
- **Gastos Essenciais Pré-Configurados:** Categorias essenciais prontas desde o primeiro acesso (**Moradia**, **Alimentação**, **Transporte**, **Contas Básicas**, **Saúde**, **Educação**), além de **Lazer**, **Compras**, **Salário** e **Renda Extra**.
- **Categorias Personalizadas:** Crie e edite suas próprias categorias com nome, ícone, cor e marcação de **Gasto Essencial**.
- **Registro Completo de Lançamentos:** Informe valor em reais (`R$`), descrição do gasto/receita, dia exato (atalhos **Hoje**, **Ontem** ou **Calendário**), categoria, forma de pagamento (**Pix**, **Débito**, **Crédito**, **Dinheiro**, **Boleto**, **Transferência**) e observações.
- **Armazenamento de Comprovantes (Câmera e Galeria):** Tire fotos na hora ou importe da galeria; as imagens são redimensionadas e orientadas automaticamente via EXIF, salvas no armazenamento privado do app e exibidas em uma **Galeria de Comprovantes** com zoom por pinça e compartilhamento seguro via `FileProvider`.
- **Orçamento Mensal e Modo Privacidade:** Defina um limite mensal de gastos com barra de progresso colorida e oculte os valores da tela com um toque.
- **Análises e Gráficos Nativos:** Gráfico de rosca interativo por categoria, comparativo de **Essenciais vs. Não Essenciais** e evolução dos últimos 6 meses em gráfico de barras desenhados nativamente em `Canvas`.
- **Exportação CSV:** Exporte o extrato do mês ou o histórico completo em `.csv` compatível com Excel.
- **Tema Claro, Escuro e Automático:** Interface Material 3 adaptada ao tema do sistema.

---

## Tecnologias e Arquitetura

- **Linguagem:** Kotlin
- **Interface:** Jetpack Compose + Material 3 (`EdgeToEdge`)
- **Arquitetura:** MVVM com `StateFlow` e separação em camadas (`data`, `domain`, `ui`, `util`)
- **Banco de Dados Local:** Room (`CategoryEntity`, `TransactionEntity`, relacionamento `TransactionWithCategory`)
- **Preferências:** Jetpack DataStore Preferences
- **Imagens e EXIF:** Coil Compose + `ExifInterface` + `FileProvider`
- **Testes Unitários:** JUnit 4 (`CurrencyFormatterTest`, `DateUtilsTest`, `FinanceCalculatorTest`, `CsvExporterTest`)

### Estrutura do Projeto

```text
BolsoFacil/
├── app/
│   ├── src/main/java/com/bolsofacil/app/
│   │   ├── data/
│   │   │   ├── local/        # Room Database, DAOs, Entities, DataStore
│   │   │   ├── repository/   # ExpenseRepository
│   │   │   └── storage/      # ReceiptStorageManager e CsvExporter
│   │   ├── domain/           # Modelos de domínio e FinanceCalculator
│   │   ├── ui/
│   │   │   ├── components/   # Gráficos Canvas, BottomSheet, diálogos
│   │   │   ├── navigation/   # Rotas e NavHost Compose
│   │   │   ├── screens/      # Dashboard, Extrato, Lançamento, Análises, Categorias, Galeria, Ajustes
│   │   │   └── theme/        # Paleta e tema Material 3
│   │   └── util/             # Formatação de moeda BRL e datas
│   └── src/test/             # Testes unitários
└── gradle/libs.versions.toml # Catálogo de versões
```

---

## Como Compilar e Executar

### Pré-requisitos
- **Android Studio** (Ladybug / Meerkat ou superior)
- **JDK 17 ou 21**
- **Android SDK 35** (minSdk 26 / Android 8.0+)

### Passos
1. Clone este repositório:
   ```bash
   git clone https://github.com/SEU-USUARIO/BolsoFacil.git
   ```
2. Abra a pasta `BolsoFacil` no **Android Studio** e aguarde a sincronização do Gradle.
3. Conecte um dispositivo Android (ou inicie um emulador) e clique em **Run**.

### Gerar APK e rodar testes via terminal
```bash
./gradlew testDebugUnitTest assembleDebug
```
O APK compilado será gerado em `app/build/outputs/apk/debug/app-debug.apk`.
