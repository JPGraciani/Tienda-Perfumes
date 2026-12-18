function formatearPrecioCheckout(valor) {
    return "$ " + Number(valor).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

function renderizarResumenCheckout() {
    const carrito = JSON.parse(localStorage.getItem("carrito_perfumes")) || [];
    const vistaVacio = document.getElementById("checkout-vacio");
    const vistaContenido = document.getElementById("checkout-contenido");
    const lista = document.getElementById("checkout-lista-items");
    const totalEl = document.getElementById("checkout-total");

    if (carrito.length === 0) {
        vistaContenido.classList.add("hidden");
        vistaVacio.classList.remove("hidden");
        return;
    }

    let total = 0;

    lista.innerHTML = carrito.map((item) => {
        const subtotalLinea = item.precio * item.cantidad;
        total += subtotalLinea;

        return `
            <div class="py-3.5 flex items-center gap-3">
                <img src="${item.imagen_url}" alt="${item.nombre}"
                    class="w-12 h-14 object-cover rounded-lg bg-gray-100 shrink-0">
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-bold text-gray-900 truncate">${item.marca} ${item.nombre}</p>
                    <p class="text-xs text-gray-500">${item.volumen_ml} ml &times; ${item.cantidad}</p>
                </div>
                <span class="text-sm font-semibold text-gray-900">${formatearPrecioCheckout(subtotalLinea)}</span>
            </div>
        `;
    }).join("");

    totalEl.textContent = formatearPrecioCheckout(total);
}

async function procesarCompra(e) {
    e.preventDefault();

    const carrito = JSON.parse(localStorage.getItem("carrito_perfumes")) || [];
    if (carrito.length === 0) return;

    const btnConfirmar = document.getElementById("btn-confirmar-orden");
    const cajaError = document.getElementById("checkout-error");

    const nombre = document.getElementById("input-nombre").value.trim();
    const email = document.getElementById("input-email").value.trim();
    const direccion = document.getElementById("input-direccion").value.trim();

    cajaError.classList.add("hidden");
    btnConfirmar.disabled = true;
    btnConfirmar.textContent = "Procesando pedido...";

    try {
        const respuesta = await fetch("/api/ordenes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                cliente: { nombre, email, direccion },
                items: carrito.map((item) => ({
                    id: item.id,
                    cantidad: item.cantidad
                }))
            })
        });

        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            cajaError.textContent = resultado.error || "No se pudo completar la orden.";
            cajaError.classList.remove("hidden");
            btnConfirmar.disabled = false;
            btnConfirmar.textContent = "Confirmar y finalizar compra";
            return;
        }

     // 1. Vaciar carrito y actualizar contador global del Navbar
        localStorage.removeItem("carrito_perfumes");
        if (typeof actualizarContadorCarrito === "function") {
            actualizarContadorCarrito();
            }

     // 2. Redirigir a la pasarela de pago (Mercado Pago Sandbox)
        btnConfirmar.textContent = "Redirigiendo a Mercado Pago...";
        window.location.href = resultado.checkout_url;


        // 2. Mostrar pantalla de comprobante con el ID real generado en Supabase
        document.getElementById("comprobante-orden-id").textContent = resultado.orden_id;
        document.getElementById("comprobante-email").textContent = email;
        document.getElementById("comprobante-nombre").textContent = nombre;
        document.getElementById("comprobante-direccion").textContent = direccion;
        document.getElementById("comprobante-total").textContent = formatearPrecioCheckout(resultado.total);

        document.getElementById("checkout-contenido").classList.add("hidden");
        document.getElementById("checkout-exito").classList.remove("hidden");

    } catch (error) {
        console.error(error);
        cajaError.textContent = "Error de conexión con el servidor. Intentá nuevamente.";
        cajaError.classList.remove("hidden");
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = "Confirmar y finalizar compra";
    }
}

document.addEventListener("DOMContentLoaded", () => {
    renderizarResumenCheckout();
    const form = document.getElementById("form-checkout");
    if (form) form.addEventListener("submit", procesarCompra);
});
