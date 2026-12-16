function formatearMonedaCarrito(valor) {
    return "$ " + Number(valor).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

function obtenerCarrito() {
    return JSON.parse(localStorage.getItem("carrito_perfumes")) || [];
}

function guardarCarrito(carrito) {
    localStorage.setItem("carrito_perfumes", JSON.stringify(carrito));
    if (typeof actualizarContadorCarrito === "function") {
        actualizarContadorCarrito();
    }
    renderizarCarrito();
}

// Abre el panel deslizable desde la derecha
function abrirCarrito() {
    const overlay = document.getElementById("carrito-overlay");
    const panel = document.getElementById("carrito-panel");
    if (!overlay || !panel) return;

    renderizarCarrito();
    overlay.classList.remove("hidden");
    // Pequeño delay para que el navegador aplique la transición CSS de desplazamiento
    requestAnimationFrame(() => {
        panel.classList.remove("translate-x-full");
    });
}

// Cierra el panel deslizable
function cerrarCarrito() {
    const overlay = document.getElementById("carrito-overlay");
    const panel = document.getElementById("carrito-panel");
    if (!overlay || !panel) return;

    panel.classList.add("translate-x-full");
    setTimeout(() => {
        overlay.classList.add("hidden");
    }, 300);
}

// Suma o resta unidades de un producto en el carrito
function cambiarCantidadItem(indice, delta) {
    const carrito = obtenerCarrito();
    const item = carrito[indice];
    if (!item) return;

    const nuevaCantidad = item.cantidad + delta;

    if (nuevaCantidad <= 0) {
        carrito.splice(indice, 1);
    } else if (nuevaCantidad <= item.stock) {
        item.cantidad = nuevaCantidad;
    }

    guardarCarrito(carrito);
}

// Elimina un producto completo del carrito
function eliminarItemCarrito(indice) {
    const carrito = obtenerCarrito();
    carrito.splice(indice, 1);
    guardarCarrito(carrito);
}

// Dibuja los ítems, calcula el subtotal y alterna entre vista vacía o llena
function renderizarCarrito() {
    const carrito = obtenerCarrito();
    const lista = document.getElementById("carrito-lista-items");
    const vacio = document.getElementById("carrito-vacio");
    const footer = document.getElementById("carrito-footer");
    const badgeDrawer = document.getElementById("drawer-cantidad-items");
    const subtotalEl = document.getElementById("carrito-subtotal");

    const totalUnidades = carrito.reduce((acc, item) => acc + item.cantidad, 0);
    if (badgeDrawer) badgeDrawer.textContent = totalUnidades;

    if (carrito.length === 0) {
        lista.classList.add("hidden");
        footer.classList.add("hidden");
        vacio.classList.remove("hidden");
        return;
    }

    vacio.classList.add("hidden");
    lista.classList.remove("hidden");
    footer.classList.remove("hidden");

    let subtotal = 0;

    lista.innerHTML = carrito.map((item, index) => {
        const totalLinea = item.precio * item.cantidad;
        subtotal += totalLinea;

        return `
            <div class="flex gap-4 bg-white p-3 rounded-xl border border-gray-200">
                <img src="${item.imagen_url}" alt="${item.nombre}"
                    class="w-16 h-20 object-cover rounded-lg bg-gray-100 shrink-0">
                
                <div class="flex-1 min-w-0">
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <p class="text-[11px] font-bold uppercase tracking-wider text-gray-400">${item.marca}</p>
                            <h3 class="text-sm font-bold text-gray-900 truncate">${item.nombre}</h3>
                            <p class="text-xs text-gray-500">${item.volumen_ml} ml</p>
                        </div>
                        <button type="button" onclick="eliminarItemCarrito(${index})" title="Quitar producto"
                            class="text-gray-400 hover:text-red-600 transition p-1">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                            </svg>
                        </button>
                    </div>

                    <div class="mt-3 flex items-center justify-between">
                        <!-- Selector compacto - / cantidad / + -->
                        <div class="flex items-center border border-gray-200 rounded-full px-2 py-0.5">
                            <button type="button" onclick="cambiarCantidadItem(${index}, -1)"
                                class="text-sm font-bold text-gray-600 hover:text-gray-900 px-1.5">
                                &minus;
                            </button>
                            <span class="text-xs font-semibold text-gray-900 px-2 select-none">${item.cantidad}</span>
                            <button type="button" onclick="cambiarCantidadItem(${index}, 1)"
                                ${item.cantidad >= item.stock ? "disabled" : ""}
                                class="text-sm font-bold text-gray-600 hover:text-gray-900 disabled:opacity-30 px-1.5">
                                +
                            </button>
                        </div>

                        <span class="text-sm font-bold text-gray-900">${formatearMonedaCarrito(totalLinea)}</span>
                    </div>
                </div>
            </div>
        `;
    }).join("");

    subtotalEl.textContent = formatearMonedaCarrito(subtotal);
}

document.addEventListener("DOMContentLoaded", () => {
    const btnAbrir = document.getElementById("btn-abrir-carrito");
    const btnCerrar = document.getElementById("btn-cerrar-carrito");
    const backdrop = document.getElementById("carrito-backdrop");
    const btnSeguir = document.getElementById("btn-seguir-comprando");

    if (btnAbrir) btnAbrir.addEventListener("click", abrirCarrito);
    if (btnCerrar) btnCerrar.addEventListener("click", cerrarCarrito);
    if (backdrop) backdrop.addEventListener("click", cerrarCarrito);
    if (btnSeguir) btnSeguir.addEventListener("click", cerrarCarrito);

    // Permite cerrar con la tecla Escape
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") cerrarCarrito();
    });
});
