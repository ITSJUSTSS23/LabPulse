# LabPulse — Laboratory Equipment Management System

**LabPulse** is a full-stack laboratory inventory, checkout, and maintenance management application built with **Spring Boot**, **Spring Security**, **Spring Data JPA**, **MySQL**, **Bootstrap 5**, and **Vanilla JavaScript**.

It is designed for university and research laboratories to track equipment stock in real time, manage student and staff checkouts with overdue alerts, schedule equipment maintenance, and enforce role-based access control across **Admins**, **Lab Assistants**, and **Students**.

---

## Key Features

- **Real-Time Analytics Dashboard**
  - Dynamic KPIs for total equipment units, available units, availability percentage, currently issued units, pending maintenance, overdue loans, and registered users.
  - Interactive **Chart.js** visualizations (fleet status breakdown doughnut chart and category capacity bar chart) plus a live **Recent Equipment Activity** feed.
- **Role-Based Authentication & Security**
  - Genuine Spring Security HTTP session authentication backed by **BCrypt** password hashing.
  - Cookie-based CSRF protection (`XSRF-TOKEN` / `X-XSRF-TOKEN`) and strict backend input validation (`jakarta.validation`).
  - **Admin**: Full access to Equipment, Issues & Returns, Maintenance, and User Management.
  - **Lab Assistant**: Manage Equipment inventory, process Issues & Returns, manage Maintenance logs, and view the User directory.
  - **Student**: Browse Equipment availability and view personal Issue/Return history.
- **Equipment Inventory Management**
  - Full Create, Read, Update, and Delete (CRUD) workflow with stock consistency protection (`availableQuantity` adjustments, non-negative enforcement, and protection against deleting items with active issues or maintenance).
  - Search by name/category/location, filter by category and stock status, and multi-field sorting.
- **Issue & Return Workflow**
  - Issue equipment to users with stock validation, due-date validation, automatic availability decrementing, overdue highlighting, and transactional stock restoration on return.
  - Filter by status (`ISSUED`, `OVERDUE`, `RETURNED`), search by user/equipment/ID, and filter by issue date range.
- **Maintenance Tracking**
  - Send equipment into maintenance (automatically blocking issuing while under maintenance), inspect notes/reasons, and restore equipment status (`AVAILABLE` or `RETIRED`) upon completion.
- **Responsive Enterprise UI**
  - Collapsible mobile sidebar drawer, responsive tables, XSS-safe rendering, loading states, empty states, confirmation dialogs, and toast notifications.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Java 17, Spring Boot 3.1.5, Spring Web, Spring Security, Spring Data JPA, Hibernate, Bean Validation |
| **Database** | MySQL 8+ (HikariCP connection pool) |
| **Frontend** | HTML5, CSS3, Bootstrap 5.3.2, Bootstrap Icons 1.11.1, Chart.js 4.4.1, Vanilla ES6 JavaScript |
| **Build & Testing** | Maven Wrapper (`mvnw` / `mvnw.cmd`), JUnit 5, Mockito, Spring MockMvc |

---

## Project Structure

```text
src/
├── main/
│   ├── java/com/lab/
│   │   ├── config/          # SecurityConfig, CustomUserDetailsService, DataInitializer
│   │   ├── controller/      # REST controllers (Equipment, Issues, Maintenance, Users, Dashboard)
│   │   ├── dto/             # Request validation DTOs
│   │   ├── exception/       # GlobalExceptionHandler & custom exceptions
│   │   ├── model/           # JPA entities (Equipment, IssueRecord, MaintenanceRecord, User)
│   │   ├── repository/      # Spring Data JPA repositories with EntityGraph optimizations
│   │   └── service/         # Transactional business logic
│   └── resources/
│       ├── static/          # HTML views, css/style.css, img/logo.svg, js/*
│       ├── application.properties
│       └── application-example.properties
└── test/
    └── java/com/lab/        # Business rule unit tests & Spring Security MockMvc tests
```

---

## Prerequisites

- **Java Development Kit (JDK) 17** or higher
- **MySQL 8.0+** running locally or remotely
- **Maven** (optional — the included `./mvnw` / `mvnw.cmd` wrapper works out of the box)

---

## Setup & Local Installation

1. **Clone the repository**
   ```bash
   git clone <your-repository-url>
   cd Laboratory-Equipment-Management-System
   ```

2. **Configure environment variables**

   Review [application-example.properties](src/main/resources/application-example.properties) and export the required environment variables before starting the application (do **not** commit real passwords to `application.properties`):

   **PowerShell (Windows):**
   ```powershell
   $env:DB_HOST="localhost"
   $env:DB_PORT="3306"
   $env:DB_NAME="lab_db"
   $env:DB_USERNAME="root"
   $env:DB_PASSWORD="your_mysql_password"

   # Optional: auto-creates the first ADMIN account if the users table is empty
   $env:APP_INIT_ADMIN_EMAIL="admin@lab.com"
   $env:APP_INIT_ADMIN_PASSWORD="your_initial_admin_password"
   ```

   **Bash (macOS/Linux):**
   ```bash
   export DB_HOST=localhost
   export DB_PORT=3306
   export DB_NAME=lab_db
   export DB_USERNAME=root
   export DB_PASSWORD=your_mysql_password
   export APP_INIT_ADMIN_EMAIL=admin@lab.com
   export APP_INIT_ADMIN_PASSWORD=your_initial_admin_password
   ```

3. **Run tests**
   ```bash
   ./mvnw test        # macOS/Linux
   .\mvnw.cmd test    # Windows
   ```

4. **Start the application**
   ```bash
   ./mvnw spring-boot:run        # macOS/Linux
   .\mvnw.cmd spring-boot:run    # Windows
   ```

5. **Open in browser**
   Navigate to `http://localhost:8080` and sign in with your initialized admin account.

---

## REST API Overview

All `/api/**` endpoints (except `POST /api/users/login` and `POST /api/users/logout`) require an authenticated session. Mutating requests (`POST`, `PUT`, `DELETE`) also require the `X-XSRF-TOKEN` header matching the `XSRF-TOKEN` cookie.

| Module | Endpoint | Allowed Roles | Description |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /api/users/login` | Public | Authenticate with email & password; creates session |
| **Auth** | `POST /api/users/logout` | Public | Invalidates active session |
| **Auth** | `GET /api/users/me` | Authenticated | Returns currently logged-in user |
| **Dashboard** | `GET /api/dashboard/summary` | Authenticated | Aggregated KPIs, category breakdown & recent activity |
| **Equipment** | `GET /api/equipment` | Admin, Lab Assistant, Student | List all equipment |
| **Equipment** | `POST /api/equipment` | Admin, Lab Assistant | Create new equipment |
| **Equipment** | `PUT /api/equipment/{id}` | Admin, Lab Assistant | Update equipment details & stock |
| **Equipment** | `DELETE /api/equipment/{id}` | Admin, Lab Assistant | Delete equipment (blocked if active loans/maintenance exist) |
| **Issues** | `GET /api/issues` | Admin, Lab Assistant, Student | List all issues (Students see only their own) |
| **Issues** | `POST /api/issues/issue` | Admin, Lab Assistant | Issue equipment to a user |
| **Issues** | `POST /api/issues/{id}/return` | Admin, Lab Assistant | Return equipment and restore availability |
| **Maintenance** | `GET /api/maintenance` | Admin, Lab Assistant | List maintenance logs |
| **Maintenance** | `POST /api/maintenance/send` | Admin, Lab Assistant | Send equipment to maintenance |
| **Maintenance** | `POST /api/maintenance/{id}/complete` | Admin, Lab Assistant | Complete maintenance and set equipment status |
| **Users** | `GET /api/users` | Admin, Lab Assistant | List system users |
| **Users** | `POST /api/users` | Admin | Create a user (`ADMIN`, `LAB_ASSISTANT`, `STUDENT`) |
| **Users** | `PUT /api/users/{id}` | Admin | Update a user |
| **Users** | `DELETE /api/users/{id}` | Admin | Delete a user (blocked for self or active loans) |

---

## Screenshots

> Add screenshots of your running application here before publishing:
> - `docs/screenshots/login.png` — Sign-in screen
> - `docs/screenshots/dashboard.png` — Dashboard KPIs, charts & activity feed
> - `docs/screenshots/equipment.png` — Equipment inventory with search, filters & sorting
> - `docs/screenshots/issues.png` — Issues & Returns with overdue tracking

---

## Pre-Deployment Checklist

Before deploying to production:
- Set strong `DB_PASSWORD` and `APP_INIT_ADMIN_PASSWORD` values via environment variables or a secrets manager.
- Configure HTTPS/TLS and set `server.servlet.session.cookie.secure=true` so `JSESSIONID` and `XSRF-TOKEN` cookies are transmitted only over HTTPS.
- Consider disabling `spring.jpa.hibernate.ddl-auto=update` in favor of `validate` with explicit Flyway/Liquibase migrations.
- Add an `application-local.properties` (already git-ignored) for local overrides without modifying tracked config files.
