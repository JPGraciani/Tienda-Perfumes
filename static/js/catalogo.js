let todosLosProductos = [];
let filtroActual = "todos";
let textoBusqueda = "";
let slideActivo = 0;

// 1. Pide los productos a nuestro backend Flask (/api/productos)
async function cargarCatalogo() {
    try {
        const respuesta = await fetch("/api/productos");
        if (!respuesta.ok) throw new Error("Error al obtener productos");
        
        todosLosProductos = await respuesta.json();
        aplicarFiltros();
    } catch (error) {
        console.error(error);
        document.getElementById("contador-resultados").textContent =
            "Error al cargar el catálogo. Revisá la conexión con el servidor.";
    }
}

// 2. Formatea números a pesos argentinos (ej: 185000 -> $ 185.000)
function formatearPrecio(valor) {
    return "$ " + Number(valor).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

// 3. Dibuja las tarjetas HTML dentro de #grilla-productos
function renderizarProductos(lista) {
    const grilla = document.getElementById("grilla-productos");
    const sinResultados = document.getElementById("sin-resultados");
    const contador = document.getElementById("contador-resultados");

    contador.textContent = `Mostrando ${lista.length} ${lista.length === 1 ? "fragancia" : "fragancias"}`;

    if (lista.length === 0) {
        grilla.innerHTML = "";
        sinResultados.classList.remove("hidden");
        return;
    }

    sinResultados.classList.add("hidden");

    grilla.innerHTML = lista.map((p) => {
        const tieneDescuento = p.precio_descuento !== null && Number(p.precio_descuento) < Number(p.precio);
        const porcentajeOff = tieneDescuento
            ? Math.round(((p.precio - p.precio_descuento) / p.precio) * 100)
            : 0;

        return `
            <a href="/producto/${p.id}"
               class="group bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md hover:border-gray-300 transition flex flex-col">
                
                <!-- Imagen y etiqueta de descuento -->
                <div class="relative aspect-[4/5] bg-gray-100 overflow-hidden">
                    <img src="${p.imagen_url}" alt="${p.marca} ${p.nombre}"
                         class="w-full h-full object-cover group-hover:scale-105 transition duration-300">
                    
                    ${tieneDescuento ? `
                        <span class="absolute top-3 left-3 bg-amber-500 text-gray-950 text-xs font-bold px-2.5 py-1 rounded-full shadow-sm">
                            -${porcentajeOff}% OFF
                        </span>
                    ` : ""}

                    <span class="absolute top-3 right-3 bg-white/90 backdrop-blur-sm text-gray-700 text-xs font-medium px-2.5 py-1 rounded-full">
                        ${p.concentracion}
                    </span>
                </div>

                <!-- Datos del perfume -->
                <div class="p-5 flex-1 flex flex-col justify-between">
                    <div>
                        <p class="text-xs font-semibold uppercase tracking-wider text-gray-400">${p.marca}</p>
                        <h3 class="text-lg font-bold text-gray-900 mt-0.5 group-hover:text-amber-600 transition">
                            ${p.nombre}
                        </h3>

                        <!-- Pastilla de presentación (ml) como en el wireframe -->
                        <div class="mt-3 flex flex-wrap gap-1.5">
                            <span class="inline-block px-2.5 py-0.5 text-xs font-medium bg-gray-100 text-gray-700 rounded-md border border-gray-200">
                                ${p.volumen_ml} ml
                            </span>
                        </div>
                    </div>

                    <!-- Bloque de precios -->
                    <div class="mt-5 pt-4 border-t border-gray-100">
                        ${tieneDescuento ? `
                            <p class="text-xs text-gray-400 line-through">${formatearPrecio(p.precio)}</p>
                            <p class="text-xl font-bold text-gray-900">${formatearPrecio(p.precio_descuento)}</p>
                        ` : `
                            <p class="text-xl font-bold text-gray-900">${formatearPrecio(p.precio)}</p>
                        `}
                    </div>
                </div>
            </a>
        `;
    }).join("");
}

// 4. Combina el filtro de botones ("Todos" / "Con descuento") con el texto del buscador
function aplicarFiltros() {
    const filtrados = todosLosProductos.filter((p) => {
        // Filtro por botón de categoría
        if (filtroActual === "ofertas") {
            const enOferta = p.precio_descuento !== null && Number(p.precio_descuento) < Number(p.precio);
            if (!enOferta) return false;
        }

        // Filtro por buscador global del navbar
        if (textoBusqueda !== "") {
            const textoCompleto = `${p.marca} ${p.nombre} ${p.concentracion} ${p.volumen_ml}ml ${p.notas_olfativas || ""}`.toLowerCase();
            if (!textoCompleto.includes(textoBusqueda)) return false;
        }

        return true;
    });

    renderizarProductos(filtrados);
}

// 5. Control de botones de filtro
function filtrarPorCategoria(categoria) {
    filtroActual = categoria;

    const btnTodos = document.getElementById("btn-filtro-todos");
    const btnOfertas = document.getElementById("btn-filtro-ofertas");

    if (categoria === "todos") {
        btnTodos.className = "px-4 py-1.5 text-sm font-medium rounded-full bg-gray-900 text-white transition";
        btnOfertas.className = "px-4 py-1.5 text-sm font-medium rounded-full bg-white text-gray-700 border border-gray-300 hover:border-gray-900 transition";
    } else {
        btnOfertas.className = "px-4 py-1.5 text-sm font-medium rounded-full bg-gray-900 text-white transition";
        btnTodos.className = "px-4 py-1.5 text-sm font-medium rounded-full bg-white text-gray-700 border border-gray-300 hover:border-gray-900 transition";
    }

    aplicarFiltros();
}

// 6. Control básico del carrusel superior
function cambiarSlide(indice) {
    const slides = document.querySelectorAll(".slide-item");
    const dots = document.querySelectorAll(".dot-carrusel");
    if (!slides.length) return;

    slideActivo = indice;
    slides.forEach((slide, i) => {
        slide.classList.toggle("hidden", i !== indice);
    });
    dots.forEach((dot, i) => {
        dot.classList.toggle("bg-white", i === indice);
        dot.classList.toggle("bg-white/40", i !== indice);
    });
}

// Escucha el evento que dispara navbar.js cuando el usuario escribe arriba
window.addEventListener("busquedaActualizada", (e) => {
    textoBusqueda = e.detail;
    aplicarFiltros();
});

document.addEventListener("DOMContentLoaded", () => {
    cargarCatalogo();
    // Rotación automática del carrusel cada 6 segundos
    setInterval(() => {
        const total = document.querySelectorAll(".slide-item").length;
        if (total > 0) cambiarSlide((slideActivo + 1) % total);
    }, 6000);
});
