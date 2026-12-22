// Menú lateral, favoritos, buscador y perfumes similares
function obtenerFavoritos() {
    try { return JSON.parse(localStorage.getItem("favoritos_perfumes")) || []; } catch { return []; }
}

function botonFavorito(id) {
    const activo = obtenerFavoritos().includes(id);
    return `<button type="button" data-fav="${id}" aria-label="Favorito"
        class="absolute bottom-3 right-3 z-10 w-9 h-9 rounded-full bg-white shadow text-xl ${activo ? "text-red-500" : "text-gray-400"}">${activo ? "♥" : "♡"}</button>`;
}

function imagenRota(img) {
    img.onerror = null;
    img.src = "https://placehold.co/400x500?text=Sin+imagen";
}

document.addEventListener("click", (e) => {
    const boton = e.target.closest("[data-fav]");
    if (!boton) return;
    e.preventDefault();
    const id = Number(boton.dataset.fav);
    let favs = obtenerFavoritos();
    favs = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id];
    localStorage.setItem("favoritos_perfumes", JSON.stringify(favs));
    if (typeof aplicarFiltros === "function") aplicarFiltros();
});

function crearMenu() {
    const enlaces = [
        ["Inicio", "/"], ["Más vendidos", "/?orden=vendidos"], ["Novedades", "/?orden=nuevos"],
        ["Ofertas", "/?ofertas=1"], ["Menor precio", "/?orden=menor"], ["Mis favoritos", "/?fav=1"],
        ["Cómo comprar", "#como-comprar"], ["Envíos", "#envios"], ["Contacto", "#contacto"],
    ];
    const menu = document.createElement("div");
    menu.className = "fixed inset-0 z-50 hidden";
    menu.innerHTML = `<div class="absolute inset-0 bg-black/50" data-cerrar></div>
        <nav class="relative h-full w-72 bg-white p-6 overflow-y-auto shadow-2xl">
            <button type="button" data-cerrar class="float-right text-2xl" aria-label="Cerrar menú">×</button>
            <p class="font-bold mb-4">Menú</p>
            ${enlaces.map(([t, u]) => `<a href="${u}" data-cerrar class="block py-2 hover:text-amber-600">${t}</a>`).join("")}
        </nav>`;
    document.body.appendChild(menu);
    document.getElementById("btn-menu").addEventListener("click", () => menu.classList.remove("hidden"));
    menu.addEventListener("click", (e) => { if (e.target.closest("[data-cerrar]")) menu.classList.add("hidden"); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") menu.classList.add("hidden"); });
}

// En otras pantallas, Enter en el buscador lleva al catálogo
document.querySelectorAll("[id^=input-buscador]").forEach((input) => {
    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && location.pathname !== "/") location.href = "/?q=" + encodeURIComponent(input.value.trim());
    });
});

async function mostrarSimilares() {
    const id = Number((location.pathname.match(/^\/producto\/(\d+)/) || [])[1]);
    if (!id) return;
    const lista = await (await fetch("/api/productos")).json();
    const actual = lista.find((p) => p.id === id);
    if (!actual) return;
    const nombres = (p) => (p.acordes || []).map((a) => a.nombre);
    const puntaje = (p) => nombres(p).filter((n) => nombres(actual).includes(n)).length;
    const similares = lista.filter((p) => p.id !== id && puntaje(p) > 0)
        .sort((a, b) => puntaje(b) - puntaje(a)).slice(0, 4);
    if (!similares.length) return;
    document.querySelector("main").insertAdjacentHTML("beforeend", `<h2 class="text-xl font-bold mt-10 mb-4">Perfumes similares</h2>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">${similares.map((p) => `
        <a href="/producto/${p.id}" class="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <img src="${p.imagen_url}" onerror="imagenRota(this)" alt="${p.nombre}" class="w-full aspect-[4/5] object-cover">
            <p class="p-3 text-sm font-bold">${p.marca} ${p.nombre}</p>
        </a>`).join("")}</div>`);
}

crearMenu();
mostrarSimilares();
