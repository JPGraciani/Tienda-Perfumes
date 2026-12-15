# 🌸 E-Commerce Perfumería (MVP)

Aplicación web de comercio electrónico orientada a la venta de perfumes, desarrollada con arquitectura cliente-servidor y base de datos relacional en la nube.

## Arquitectura y Stack Tecnológico

* **Frontend:** HTML5, CSS3 / Tailwind CSS, JavaScript (o Next.js / React)
* **Backend:** API REST (Python Flask / Node.js)
* **Base de Datos:** PostgreSQL alojada en [Supabase](https://supabase.com)
* **Control de Versiones y Gestión:** Git, GitHub (Feature Branch Workflow) y Kanban

## Modelo de Datos

El esquema relacional completo se encuentra en [`database/schema.sql`](database/schema.sql) y consta de 4 entidades principales:

1. **`usuarios`**: Gestión de clientes y administradores (`rol`: `cliente` | `admin`).
2. **`productos`**: Catálogo de fragancias (marca, concentración EDT/EDP/Parfum, volumen en ml, notas olfativas, precio, descuentos y stock).
3. **`ordenes`**: Cabecera de pedidos, estado de pago/envío y dirección de entrega.
4. **`detalles_ordenes`**: Ítems incluidos en cada orden con el precio unitario congelado al momento de la compra.

## Roadmap del MVP

- [] Definición de alcance y wireframes en Figma (Catálogo, Detalle, Carrito lateral, Checkout)
- [] Diseño del esquema relacional y carga inicial en Supabase
- [ ] Configuración inicial del proyecto web y conexión a base de datos
- [ ] **Pantalla 1:** Catálogo de perfumes con buscador y filtros
- [ ] **Pantalla 2:** Vista de detalle de producto (notas olfativas, volumen y stock)
- [ ] **Pantalla 3:** Carrito desplegable lateral con cálculo de subtotal
- [ ] **Pantalla 4:** Checkout y registro de órdenes en base de datos
- [ ] Panel básico de administración (alta y edición de perfumes)
- [ ] Integración de pasarela de pagos en modo prueba (Sandbox) y deploy

## Flujo de Trabajo en el Repositorio

1. Crear una rama desde `main` siguiendo el formato `feature/nombre-tarea` o `fix/nombre-error`.
2. Realizar commits atómicos usando [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`).
3. Abrir un **Pull Request** hacia `main` describiendo los cambios realizados antes de hacer merge.