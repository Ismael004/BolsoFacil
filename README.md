# BolsoFácil — Ecossistema Completo (App Android + Web + Família & Feed)

Plataforma integrada de rotina financeira pessoal e compartilhada (**Android Nativo + Web Minimalista estilo PicPay + Servidor de Sincronização**), desenvolvida com foco em simplicidade, controle de gastos essenciais, comprovantes em **imagem ou PDF**, divisão de contas básicas em família ou grupo e compartilhamento social com privacidade de valores.

---

## O que compõe o Ecossistema

1. **Aplicativo Android Nativo (`app/`):**
   - Arquitetura **Offline-First** com **Kotlin**, **Jetpack Compose (Material 3)**, **Room (SQLite)** e **DataStore**.
   - Funciona **100% offline** sem obrigação de conta, e oferece sincronização bidirecional opcional com o site (**lançamentos, categorias, orçamento mensal e imagens de comprovantes**).
   - Abas dedicadas para **Início**, **Extrato**, **Família & Grupos**, **Feed Financeiro** e **Mais Opções** (Análises, Categorias, Galeria de Comprovantes em imagem/PDF e Exportação CSV).

2. **BolsoFácil Web — Mobile-First & Desktop (`web/`):**
   - Interface minimalista, rápida e direta inspirada no **PicPay**, adaptada tanto para celulares quanto para computadores (sidebar desktop + bento grid), com frases simples de resumo da rotina logo no topo.
   - **Cofrinhos (Metas):** Guarde e resgate valores para reserva de emergência, viagens ou objetivos pessoais.
   - **Sistema de Família & Contas Compartilhadas:**
     - Uma pessoa (**Autor**) cria a família ou grupo compartilhado e convida participantes por **Código de Convite (`BF-XXXXX`)** ou por **`@usuário` / e-mail**.
     - Definição de **Contas Básicas** (*Aluguel*, *Energia*, *Água*, *Internet*, *Gás*, *Mercado*) com divisão igualitária automática, valor personalizado por integrante ou responsável único.
     - Integrantes informam o pagamento anexando o comprovante em **foto ou PDF**, e **o Autor confirma se cada conta básica foi paga** (com opção de registrar automaticamente na despesa pessoal).
   - **Feed Financeiro estilo Instagram (com Privacidade de Valor):**
     - Publique compras, contas pagas ou conquistas com foto ou card estilizado.
     - **Sem obrigação de mostrar quanto gastou:** por padrão o valor fica oculto (`Valor privado 🔒`, omitido diretamente pela API no servidor), com curtidas e comentários em tempo real.
   - **Autenticação Completa:** Cadastro, login por e-mail ou `@usuário`, tokens JWT assinados (`HS256`), hash de senha com `scrypt` + salt, edição de perfil, troca e recuperação de senha.

---

## Como Iniciar o Site e o Servidor de Sincronização

### Pré-requisitos
- **Node.js 20+**

### Passos
```bash
cd web
npm install
npm run build
npm start
```

O servidor iniciará em:
- **Computador (Navegador):** `http://localhost:3333`
- **Emulador Android:** `http://10.0.2.2:3333`
- **Celular físico na mesma rede Wi-Fi:** `http://<SEU_IP_LOCAL>:3333` (exibido automaticamente no terminal ao iniciar)

### Executar testes automatizados da API
```bash
cd web
npm test
```

---

## Como Compilar e Executar o App Android

1. Abra a pasta raiz `BolsoFacil` no **Android Studio** e clique em **Run (▶)**.
2. Para sincronizar com o site:
   - No app, acesse **Mais → Sincronização Web & Conta**.
   - Entre com a mesma conta criada no site e toque em **Sincronizar Agora com o Site**.

### Gerar APK e rodar testes unitários via terminal
```bash
./gradlew testDebugUnitTest assembleDebug
```
O APK instalável é gerado em `app/build/outputs/apk/debug/app-debug.apk`.
