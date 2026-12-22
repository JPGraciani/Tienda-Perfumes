let todosLosProductos = [];
let filtroActual = "todos";
let textoBusqueda = "";
let slideActivo = 0;
const filtros = Object.fromEntries(new URLSearchParams(location.search));
const precioFinal = (p) => Number(p.precio_descuento ?? p.precio) < Number(p.precio) ? Number(p.precio_descuento) : Number(p.precio);
const descuento = (p) => 1 - precioFinal(p) / p.precio;
const acordesDe = (p) => (Array.isArray(p.acordes) ? p.acordes : []).map((a) => a.nombre.toLowerCase());

function prepararFiltros() {
    const llenar = (id, valores, sufijo = "") => {
        const select = document.getElementById(id);
        [...new Set(valores)].sort((a, b) => String(a).localeCompare(String(b), "es", { numeric: true }))
            .forEach((v) => select.add(new Option(v + sufijo, v)));
    };
    llenar("f-marca", todosLosProductos.map((p) => p.marca));
    llenar("f-acorde", todosLosProductos.flatMap(acordesDe));
    llenar("f-ml", todosLosProductos.map((p) => p.volumen_ml), " ml");
    document.querySelectorAll("[data-f]").forEach((el) => {
        el.value = filtros[el.dataset.f] || "";
        el.addEventListener("input", () => { filtros[el.dataset.f] = el.value; aplicarFiltros(); });
    });
    if (filtros.q) {
        textoBusqueda = filtros.q.toLowerCase();
        document.querySelectorAll("[id^=input-buscador]").forEach((i) => (i.value = filtros.q));
    }
    if (filtros.ofertas) filtrarPorCategoria("ofertas");
}

// 1. Pide los productos a nuestro backend Flask (/api/productos)
async function cargarCatalogo() {
    try {
        const respuesta = await fetch("/api/productos");
        if (!respuesta.ok) throw new Error("Error al obtener productos");
        
        todosLosProductos = await respuesta.json();
        prepararFiltros();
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
                    ${botonFavorito(p.id)}
                    ${p.stock <= 0 ? '<span class="absolute bottom-3 left-3 z-10 bg-gray-900 text-white text-xs font-bold px-2.5 py-1 rounded-full">Sin stock</span>' : ""}
                    <img src="${p.imagen_url}" onerror="imagenRota(this)" loading="lazy" alt="${p.marca} ${p.nombre}"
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

        if (filtros.fav && !obtenerFavoritos().includes(p.id)) return false;
        if (filtros.marca && p.marca !== filtros.marca) return false;
        if (filtros.acorde && !acordesDe(p).includes(filtros.acorde)) return false;
        if (filtros.ml && String(p.volumen_ml) !== filtros.ml) return false;
        if (filtros.min && precioFinal(p) < Number(filtros.min)) return false;
        if (filtros.max && precioFinal(p) > Number(filtros.max)) return false;
        return true;
    });

    const ordenes = {
        vendidos: (a, b) => b.vendidos - a.vendidos,
        nuevos: (a, b) => b.id - a.id,
        menor: (a, b) => precioFinal(a) - precioFinal(b),
        mayor: (a, b) => precioFinal(b) - precioFinal(a),
        descuento: (a, b) => descuento(b) - descuento(a),
    };
    if (ordenes[filtros.orden]) filtrados.sort(ordenes[filtros.orden]);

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
