// Actualiza el número del carrito leyendo localStorage (preparado para el Issue #6)
function actualizarContadorCarrito() {
    const carrito = JSON.parse(localStorage.getItem("carrito_perfumes")) || [];
    const totalUnidades = carrito.reduce((acum, item) => acum + item.cantidad, 0);
    const badge = document.getElementById("contador-carrito");
    if (badge) {
        badge.textContent = totalUnidades;
    }
}

// Sincroniza el texto entre el buscador de escritorio y el de celular
function configurarBuscadorGlobal() {
    const inputDesktop = document.getElementById("input-buscador-desktop");
    const inputMobile = document.getElementById("input-buscador-mobile");

    const manejarBusqueda = (valor) => {
        // Dispara un evento global para que el catálogo (Issue #4) filtre en tiempo real
        window.dispatchEvent(new CustomEvent("busquedaActualizada", { detail: valor.trim().toLowerCase() }));
    };

    if (inputDesktop) {
        inputDesktop.addEventListener("input", (e) => {
            if (inputMobile) inputMobile.value = e.target.value;
            manejarBusqueda(e.target.value);
        });
    }

    if (inputMobile) {
        inputMobile.addEventListener("input", (e) => {
            if (inputDesktop) inputDesktop.value = e.target.value;
            manejarBusqueda(e.target.value);
        });
    }
}

document.addEventListener("DOMContentLoaded", () => {
    actualizarContadorCarrito();
    configurarBuscadorGlobal();
});
