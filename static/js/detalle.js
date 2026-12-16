let productoActual = null;
let cantidadSeleccionada = 1;
// Diccionario automático de colores por acorde (fondo y color de texto legible)
const PALETA_ACORDES = {
    "fresco especiado": { bg: "#8fd428", text: "#111827" },
    "ámbar":            { bg: "#b44418", text: "#ffffff" },
    "cítrico":          { bg: "#d9d936", text: "#111827" },
    "aromático":        { bg: "#2d7a6d", text: "#ffffff" },
    "almizclado":       { bg: "#9e93a8", text: "#111827" },
    "amaderado":        { bg: "#5c3a1e", text: "#ffffff" },
    "lavanda":          { bg: "#6a5885", text: "#ffffff" },
    "herbal":           { bg: "#486b52", text: "#ffffff" },
    "cálido especiado": { bg: "#9e3316", text: "#ffffff" },
    "dulce":            { bg: "#d94646", text: "#ffffff" },
    "vainilla":         { bg: "#f3e5ab", text: "#111827" },
    "canela":           { bg: "#9c4221", text: "#ffffff" },
    "atalcado":         { bg: "#e2d5d5", text: "#111827" },
    "ahumado":          { bg: "#4b5563", text: "#ffffff" },
    "floral":           { bg: "#f472b6", text: "#111827" },
    "frutal":           { bg: "#fb923c", text: "#111827" },
    "cuero":            { bg: "#3f2312", text: "#ffffff" }
};


function formatearPrecio(valor) {
    return "$ " + Number(valor).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

// 1. Carga los datos del perfume usando el ID que vino en el HTML
async function cargarDetalleProducto() {
    const contenedor = document.getElementById("contenedor-detalle");
    const productoId = contenedor.dataset.productoId;

    try {
        const respuesta = await fetch(`/api/productos/${productoId}`);
        if (!respuesta.ok) {
            mostrarError();
            return;
        }

        productoActual = await respuesta.json();
        renderizarFicha(productoActual);
    } catch (error) {
        console.error(error);
        mostrarError();
    }
}

function mostrarError() {
    document.getElementById("estado-carga").classList.add("hidden");
    document.getElementById("estado-error").classList.remove("hidden");
}

// 2. Rellena todos los campos de la interfaz
function renderizarFicha(p) {
    document.getElementById("estado-carga").classList.add("hidden");
    document.getElementById("ficha-producto").classList.remove("hidden");
    document.title = `${p.marca} ${p.nombre} | ESSENCE Perfumería`;

    // Imagen y datos básicos
    const img = document.getElementById("detalle-imagen");
    img.src = p.imagen_url;
    img.alt = `${p.marca} ${p.nombre}`;

    document.getElementById("detalle-marca").textContent = p.marca;
    document.getElementById("detalle-concentracion").textContent = p.concentracion;
    document.getElementById("detalle-nombre").textContent = p.nombre;
    document.getElementById("detalle-volumen").textContent = `Presentación: ${p.volumen_ml} ml`;

    // Precios y descuento
    const tieneDescuento = p.precio_descuento !== null && Number(p.precio_descuento) < Number(p.precio);
    const precioAnterior = document.getElementById("detalle-precio-anterior");
    const precioFinal = document.getElementById("detalle-precio-final");
    const badgeDescuento = document.getElementById("detalle-badge-descuento");

    if (tieneDescuento) {
        const porcentajeOff = Math.round(((p.precio - p.precio_descuento) / p.precio) * 100);
        badgeDescuento.textContent = `-${porcentajeOff}% OFF`;
        badgeDescuento.classList.remove("hidden");

        precioAnterior.textContent = formatearPrecio(p.precio);
        precioAnterior.classList.remove("hidden");
        precioFinal.textContent = formatearPrecio(p.precio_descuento);
    } else {
        precioFinal.textContent = formatearPrecio(p.precio);
    }

    // Notas olfativas (separa el texto por comas y crea una pastilla por cada nota)
    // const contenedorNotas = document.getElementById("detalle-notas");
    // if (p.notas_olfativas) {
    //     const notas = p.notas_olfativas.split(",").map((n) => n.trim()).filter(Boolean);
    //     contenedorNotas.innerHTML = notas
    //         .map((nota) => `<span class="px-3 py-1 text-xs font-medium bg-amber-50 text-amber-900 border border-amber-200 rounded-full">${nota}</span>`)
    //         .join("");
    // } else {
    //     contenedorNotas.innerHTML = `<span class="text-sm text-gray-400">Sin notas especificadas</span>`;
    // }

    // Acordes principales (barras proporcionales estilo Fragrantica)
        // Acordes principales (ordenados de mayor a menor intensidad)
    const contenedorAcordes = document.getElementById("detalle-acordes");
    if (Array.isArray(p.acordes) && p.acordes.length > 0) {
        const acordesOrdenados = [...p.acordes].sort(
            (a, b) => Number(b.porcentaje) - Number(a.porcentaje)
        );

        contenedorAcordes.innerHTML = acordesOrdenados
            .map((acorde) => {
                const clave = acorde.nombre.toLowerCase().trim();
                const estilo = PALETA_ACORDES[clave] || { bg: "#374151", text: "#ffffff" };
                const ancho = Math.max(38, Math.min(100, Number(acorde.porcentaje) || 50));

                return `
                    <div style="width: ${ancho}%; background-color: ${estilo.bg}; color: ${estilo.text};"
                         class="h-7 px-3 flex items-center justify-center text-xs font-semibold rounded-r-lg shadow-xs whitespace-nowrap">
                        ${acorde.nombre}
                    </div>
                `;
            })
            .join("");
    } else {
        contenedorAcordes.innerHTML = `<span class="text-sm text-gray-400">Sin acordes especificados</span>`;
    }



    // Stock disponible y estado de los botones
        // Aviso de stock (oculto si hay más de 2 unidades; alerta si quedan 1 o 2)
    const contenedorStock = document.getElementById("contenedor-alerta-stock");
    const badgeStock = document.getElementById("badge-stock");
    const textoStock = document.getElementById("detalle-stock");
    const puntoStock = document.getElementById("indicador-stock-punto");
    const btnAgregar = document.getElementById("btn-agregar-carrito");

    if (p.stock > 3) {
        // Hay stock suficiente: no mostramos ningún mensaje ni número
        contenedorStock.classList.add("hidden");
    } else if (p.stock > 0) {
        // Quedan 1 o 2 unidades: mostramos alerta llamativa sin revelar el número exacto
        contenedorStock.classList.remove("hidden");
        badgeStock.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wide bg-amber-100 text-amber-900 border border-amber-300";
        puntoStock.className = "w-2 h-2 rounded-full bg-amber-500 animate-pulse";
        textoStock.textContent = "¡Últimas unidades!";
    } else {
        // Stock en 0
        contenedorStock.classList.remove("hidden");
        badgeStock.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wide bg-red-50 text-red-700 border border-red-200";
        puntoStock.className = "w-2 h-2 rounded-full bg-red-500";
        textoStock.textContent = "Sin stock disponible";
        btnAgregar.disabled = true;
        btnAgregar.textContent = "Agotado";
    }


    actualizarBotonesCantidad();
}

// 3. Controla el selector - / + para respetar límites (mínimo 1, máximo stock)
function actualizarBotonesCantidad() {
    if (!productoActual) return;
    document.getElementById("valor-cantidad").textContent = cantidadSeleccionada;
    document.getElementById("btn-restar-cantidad").disabled = cantidadSeleccionada <= 1 || productoActual.stock === 0;
    document.getElementById("btn-sumar-cantidad").disabled = cantidadSeleccionada >= productoActual.stock;
}

// 4. Guarda el producto en localStorage y actualiza el contador del Navbar
function agregarAlCarrito() {
    if (!productoActual || productoActual.stock <= 0) return;

    const carrito = JSON.parse(localStorage.getItem("carrito_perfumes")) || [];
    const indiceExistente = carrito.findIndex((item) => item.id === productoActual.id);

    const precioUnitario =
        productoActual.precio_descuento !== null && Number(productoActual.precio_descuento) < Number(productoActual.precio)
            ? Number(productoActual.precio_descuento)
            : Number(productoActual.precio);

    if (indiceExistente !== -1) {
        const nuevaCantidad = carrito[indiceExistente].cantidad + cantidadSeleccionada;
        if (nuevaCantidad > productoActual.stock) {
            mostrarFeedback(
                `Ya tenés ${carrito[indiceExistente].cantidad} en el carrito. El stock máximo es ${productoActual.stock}.`,
                "text-red-600"
            );
            return;
        }
        carrito[indiceExistente].cantidad = nuevaCantidad;
    } else {
        carrito.push({
            id: productoActual.id,
            nombre: productoActual.nombre,
            marca: productoActual.marca,
            volumen_ml: productoActual.volumen_ml,
            precio: precioUnitario,
            imagen_url: productoActual.imagen_url,
            stock: productoActual.stock,
            cantidad: cantidadSeleccionada
        });
    }

    localStorage.setItem("carrito_perfumes", JSON.stringify(carrito));

    // Llama a la función global definida en navbar.js para refrescar el número arriba a la derecha
    if (typeof actualizarContadorCarrito === "function") {
        actualizarContadorCarrito();
    }

    mostrarFeedback(
        `¡Agregaste ${cantidadSeleccionada} ${cantidadSeleccionada === 1 ? "unidad" : "unidades"} al carrito!`,
        "text-emerald-600"
    );
    cantidadSeleccionada = 1;
    actualizarBotonesCantidad();
}

function mostrarFeedback(texto, claseColor) {
    const mensaje = document.getElementById("mensaje-carrito");
    mensaje.textContent = texto;
    mensaje.className = `text-sm font-medium mt-3 ${claseColor}`;
    mensaje.classList.remove("hidden");
}

document.addEventListener("DOMContentLoaded", () => {
    cargarDetalleProducto();

    document.getElementById("btn-restar-cantidad").addEventListener("click", () => {
        if (cantidadSeleccionada > 1) {
            cantidadSeleccionada--;
            actualizarBotonesCantidad();
        }
    });

    document.getElementById("btn-sumar-cantidad").addEventListener("click", () => {
        if (productoActual && cantidadSeleccionada < productoActual.stock) {
            cantidadSeleccionada++;
            actualizarBotonesCantidad();
        }
    });

    document.getElementById("btn-agregar-carrito").addEventListener("click", agregarAlCarrito);
});
