const ACORDES_DISPONIBLES = [
    "fresco especiado", "ámbar", "cítrico", "aromático", "almizclado",
    "amaderado", "lavanda", "herbal", "cálido especiado", "dulce",
    "vainilla", "canela", "atalcado", "ahumado", "floral", "frutal", "cuero"
];

let productosAdminCache = [];
let productoEditandoId = null;

function obtenerClaveAdmin() {
    return sessionStorage.getItem("admin_password") || "";
}

function mostrarPanelAdmin() {
    document.getElementById("admin-login-box").classList.add("hidden");
    document.getElementById("admin-panel-contenido").classList.remove("hidden");
    cargarProductosAdmin();
}

function bloquearPanelAdmin() {
    sessionStorage.removeItem("admin_password");
    document.getElementById("admin-panel-contenido").classList.add("hidden");
    document.getElementById("admin-login-box").classList.remove("hidden");
    document.getElementById("input-admin-password").value = "";
}

// 1. Validar contraseña contra el backend
async function manejarLoginAdmin(e) {
    e.preventDefault();
    const password = document.getElementById("input-admin-password").value;
    const errorEl = document.getElementById("admin-login-error");
    errorEl.classList.add("hidden");

    try {
        const res = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password })
        });

        if (!res.ok) {
            errorEl.textContent = "Clave incorrecta. Revisá ADMIN_PASSWORD en tu archivo .env.";
            errorEl.classList.remove("hidden");
            return;
        }

        sessionStorage.setItem("admin_password", password);
        mostrarPanelAdmin();
    } catch (err) {
        errorEl.textContent = "Error de conexión con el servidor.";
        errorEl.classList.remove("hidden");
    }
}

// 2. Constructor de filas de acordes
function agregarFilaAcorde(nombreDefault = "cítrico", porcentajeDefault = 100) {
    const contenedor = document.getElementById("contenedor-inputs-acordes");
    const opciones = ACORDES_DISPONIBLES.map(
        (a) => `<option value="${a}" ${a === nombreDefault ? "selected" : ""}>${a}</option>`
    ).join("");

    const fila = document.createElement("div");
    fila.className = "fila-acorde flex items-center gap-2 bg-white p-2 rounded-lg border border-gray-200";
    fila.innerHTML = `
        <select class="acorde-nombre flex-1 text-xs font-medium text-gray-800 bg-transparent focus:outline-none">
            ${opciones}
        </select>
        <input type="number" min="10" max="100" value="${porcentajeDefault}"
            class="acorde-porcentaje w-16 px-2 py-1 text-xs text-center border border-gray-200 rounded">
        <span class="text-xs text-gray-400">%</span>
        <button type="button" onclick="this.parentElement.remove()" class="text-gray-400 hover:text-red-600 px-1">&times;</button>
    `;
    contenedor.appendChild(fila);
}

function resetearFormularioPerfume() {
    productoEditandoId = null;
    document.getElementById("form-nuevo-perfume").reset();
    document.getElementById("nuevo-volumen").value = 100;
    document.getElementById("nuevo-stock").value = 10;

    const btn = document.getElementById("btn-crear-perfume");
    btn.disabled = false;
    btn.textContent = "Guardar perfume en catálogo";

    document.getElementById("titulo-form-perfume").textContent = "Cargar nuevo perfume";
    document.getElementById("subtitulo-form-perfume").textContent = "Se publicará inmediatamente en el catálogo principal.";
    document.getElementById("btn-cancelar-edicion").classList.add("hidden");

    const contenedor = document.getElementById("contenedor-inputs-acordes");
    contenedor.innerHTML = "";
    agregarFilaAcorde("fresco especiado", 100);
    agregarFilaAcorde("cítrico", 75);
    agregarFilaAcorde("amaderado", 60);

    const inputArchivo = document.getElementById("nuevo-imagen-archivo");
    const preview = document.getElementById("preview-imagen-perfume");
    if (inputArchivo) inputArchivo.value = "";
    if (preview) {
        preview.src = "";
        preview.classList.add("hidden");
    }
}




// Carga los datos de un perfume existente en el formulario superior para editarlo
function iniciarEdicionPerfume(id) {
    const prod = productosAdminCache.find((p) => p.id === id);
    if (!prod) return;

    productoEditandoId = id;

    document.getElementById("nuevo-marca").value = prod.marca;
    document.getElementById("nuevo-nombre").value = prod.nombre;
    document.getElementById("nuevo-concentracion").value = prod.concentracion;
    document.getElementById("nuevo-volumen").value = prod.volumen_ml;
    document.getElementById("nuevo-precio").value = prod.precio;
    document.getElementById("nuevo-descuento").value = prod.precio_descuento ?? "";
    document.getElementById("nuevo-stock").value = prod.stock;
    document.getElementById("nuevo-imagen").value = prod.imagen_url || "";

    const contenedor = document.getElementById("contenedor-inputs-acordes");
    contenedor.innerHTML = "";
    if (Array.isArray(prod.acordes) && prod.acordes.length > 0) {
        prod.acordes.forEach((a) => agregarFilaAcorde(a.nombre, a.porcentaje));
    } else {
        agregarFilaAcorde("fresco especiado", 100);
    }

    document.getElementById("titulo-form-perfume").textContent = `Editando: ${prod.marca} ${prod.nombre}`;
    document.getElementById("subtitulo-form-perfume").textContent = "Modificá cualquier campo o acorde y guardá los cambios.";
    document.getElementById("btn-crear-perfume").textContent = "Guardar cambios del perfume";
    document.getElementById("btn-cancelar-edicion").classList.remove("hidden");
    document.getElementById("mensaje-nuevo-perfume").textContent = "";

    window.scrollTo({ top: 0, behavior: "smooth" });
}

// 3. Crear o actualizar un perfume desde el formulario principal
// Vista previa local apenas se selecciona un archivo
document.addEventListener("DOMContentLoaded", () => {
    const inputArchivo = document.getElementById("nuevo-imagen-archivo");
    const preview = document.getElementById("preview-imagen-perfume");

    if (inputArchivo && preview) {
        inputArchivo.addEventListener("change", () => {
            const archivo = inputArchivo.files[0];
            if (!archivo) {
                preview.src = "";
                preview.classList.add("hidden");
                return;
            }
            preview.src = URL.createObjectURL(archivo);
            preview.classList.remove("hidden");
        });
    }
});

// 3. Crear o actualizar un perfume desde el formulario principal
async function guardarFormularioPerfume(e) {
    e.preventDefault();
    const btn = document.getElementById("btn-crear-perfume");
    const msg = document.getElementById("mensaje-nuevo-perfume");
    const inputArchivo = document.getElementById("nuevo-imagen-archivo");
    const archivo = inputArchivo ? inputArchivo.files[0] : null;

    const acordes = [];
    const nombresUsados = new Set();
    let hayDuplicados = false;

    document.querySelectorAll(".fila-acorde").forEach((fila) => {
        const nombre = fila.querySelector(".acorde-nombre").value;
        const porcentaje = Number(fila.querySelector(".acorde-porcentaje").value);
        if (nombre && porcentaje > 0) {
            if (nombresUsados.has(nombre)) hayDuplicados = true;
            nombresUsados.add(nombre);
            acordes.push({ nombre, porcentaje });
        }
    });

    if (hayDuplicados) {
        msg.className = "text-sm font-medium text-red-600";
        msg.textContent = "Tenés acordes repetidos. Eliminá o cambiá los duplicados antes de guardar.";
        return;
    }

    if (archivo) {
        const tiposPermitidos = ["image/jpeg", "image/png", "image/webp"];
        if (!tiposPermitidos.includes(archivo.type)) {
            msg.className = "text-sm font-medium text-red-600";
            msg.textContent = "Formato no permitido. Subí un archivo JPG, PNG o WEBP.";
            return;
        }
        if (archivo.size > 2 * 1024 * 1024) {
            msg.className = "text-sm font-medium text-red-600";
            msg.textContent = "La imagen supera el límite máximo de 2 MB.";
            return;
        }
    }

    acordes.sort((a, b) => b.porcentaje - a.porcentaje);

    const esEdicion = productoEditandoId !== null;
    const url = esEdicion ? `/api/admin/productos/${productoEditandoId}` : "/api/admin/productos";
    const metodo = esEdicion ? "PUT" : "POST";

    btn.disabled = true;
    msg.textContent = "";

    let imagenUrl = document.getElementById("nuevo-imagen").value.trim();

    try {
        // Paso 1: si eligieron un archivo, subirlo primero a Supabase Storage
        if (archivo) {
            btn.textContent = "Subiendo imagen...";
            const formData = new FormData();
            formData.append("imagen", archivo);

            // Importante: NO poner Content-Type acá, el navegador arma el boundary solo
            const resUpload = await fetch("/api/admin/upload-imagen", {
                method: "POST",
                headers: {
                    "X-Admin-Password": obtenerClaveAdmin()
                },
                body: formData
            });

            const dataUpload = await resUpload.json();
            if (!resUpload.ok) {
                msg.className = "text-sm font-medium text-red-600";
                msg.textContent = dataUpload.error || "No se pudo subir la imagen.";
                btn.disabled = false;
                btn.textContent = esEdicion ? "Guardar cambios del perfume" : "Guardar perfume en catálogo";
                return;
            }

            imagenUrl = dataUpload.imagen_url;
        }

        // Paso 2: guardar el producto con la URL (nueva o existente)
        btn.textContent = "Guardando...";
        const payload = {
            marca: document.getElementById("nuevo-marca").value.trim(),
            nombre: document.getElementById("nuevo-nombre").value.trim(),
            concentracion: document.getElementById("nuevo-concentracion").value,
            volumen_ml: document.getElementById("nuevo-volumen").value,
            precio: document.getElementById("nuevo-precio").value,
            precio_descuento: document.getElementById("nuevo-descuento").value,
            stock: document.getElementById("nuevo-stock").value,
            imagen_url: imagenUrl,
            acordes
        };

        const res = await fetch(url, {
            method: metodo,
            headers: {
                "Content-Type": "application/json",
                "X-Admin-Password": obtenerClaveAdmin()
            },
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        if (!res.ok) {
            msg.className = "text-sm font-medium text-red-600";
            msg.textContent = data.error || "No se pudo guardar el perfume.";
            btn.disabled = false;
            btn.textContent = esEdicion ? "Guardar cambios del perfume" : "Guardar perfume en catálogo";
            return;
        }

        msg.className = "text-sm font-medium text-emerald-600";
        msg.textContent = esEdicion
            ? `¡${data.marca} ${data.nombre} actualizado correctamente!`
            : `¡${data.marca} ${data.nombre} agregado al catálogo!`;

        resetearFormularioPerfume();
        cargarProductosAdmin();
    } catch (err) {
        msg.className = "text-sm font-medium text-red-600";
        msg.textContent = "Error de red al guardar.";
        btn.disabled = false;
        btn.textContent = esEdicion ? "Guardar cambios del perfume" : "Guardar perfume en catálogo";
    }
}

// 4. Cargar tabla de inventario
async function cargarProductosAdmin() {
    const tbody = document.getElementById("tabla-admin-productos");

    const res = await fetch("/api/admin/productos", {
        headers: { "X-Admin-Password": obtenerClaveAdmin() }
    });

    if (res.status === 401) {
        bloquearPanelAdmin();
        return;
    }

    productosAdminCache = await res.json();

    tbody.innerHTML = productosAdminCache.map((p) => `
        <tr id="fila-prod-${p.id}" class="hover:bg-gray-50/70">
            <td class="py-3.5 px-4">
                <div class="flex items-center gap-3">
                    <img src="${p.imagen_url}" alt="${p.nombre}" class="w-10 h-12 object-cover rounded-lg bg-gray-100 shrink-0">
                    <div>
                        <p class="text-xs font-bold uppercase text-gray-400">${p.marca}</p>
                        <p class="font-bold text-gray-900">${p.nombre}</p>
                        <p class="text-xs text-gray-500">${p.concentracion} · ${p.volumen_ml} ml</p>
                    </div>
                </div>
            </td>
            <td class="py-3.5 px-4">
                <input type="number" step="0.01" min="1" value="${p.precio}"
                    class="edit-precio w-28 px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:border-gray-900 focus:outline-none">
            </td>
            <td class="py-3.5 px-4">
                <input type="number" step="0.01" min="0" value="${p.precio_descuento ?? ""}" placeholder="Sin oferta"
                    class="edit-descuento w-28 px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:border-gray-900 focus:outline-none">
            </td>
            <td class="py-3.5 px-4">
                <input type="number" min="0" value="${p.stock}"
                    class="edit-stock w-20 px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:border-gray-900 focus:outline-none">
            </td>
            <td class="py-3.5 px-4 text-center">
                <input type="checkbox" ${p.activo ? "checked" : ""}
                    class="edit-activo w-4 h-4 accent-gray-900 cursor-pointer">
            </td>
            <td class="py-3.5 px-4 text-right">
                <div class="inline-flex items-center gap-2">
                    <button type="button" onclick="guardarCambiosFila(${p.id}, this)"
                        class="px-3.5 py-1.5 bg-gray-900 text-white text-xs font-semibold rounded-full hover:bg-amber-600 transition">
                        Guardar
                    </button>
                    <button type="button" onclick="iniciarEdicionPerfume(${p.id})" title="Editar ficha completa y acordes"
                        class="px-3 py-1.5 bg-gray-100 text-gray-800 text-xs font-semibold rounded-full hover:bg-gray-200 transition">
                        Editar
                    </button>
                    <button type="button" onclick="eliminarPerfume(${p.id}, '${p.marca} ${p.nombre}')" title="Eliminar definitivamente"
                        class="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A22 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                        </svg>
                    </button>
                </div>
            </td>
        </tr>
    `).join("");
}

// 5. Guardar cambios rápidos de una fila
async function guardarCambiosFila(id, boton) {
    const fila = document.getElementById(`fila-prod-${id}`);
    const precio = fila.querySelector(".edit-precio").value;
    const precio_descuento = fila.querySelector(".edit-descuento").value;
    const stock = fila.querySelector(".edit-stock").value;
    const activo = fila.querySelector(".edit-activo").checked;

    const textoOriginal = boton.textContent;
    boton.disabled = true;
    boton.textContent = "...";

    try {
        const res = await fetch(`/api/admin/productos/${id}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "X-Admin-Password": obtenerClaveAdmin()
            },
            body: JSON.stringify({ precio, precio_descuento, stock, activo })
        });

        const data = await res.json();
        if (!res.ok) {
            alert(data.error || "Error al actualizar");
            boton.textContent = textoOriginal;
            return;
        }

        cargarProductosAdmin();
    } catch (err) {
        alert("Error de conexión con el servidor");
        boton.textContent = textoOriginal;
    } finally {
        boton.disabled = false;
    }
}

// 6. Eliminar un perfume definitivamente
async function eliminarPerfume(id, nombreCompleto) {
    const confirmar = confirm(`¿Seguro que querés eliminar "${nombreCompleto}" de forma permanente?`);
    if (!confirmar) return;

    try {
        const res = await fetch(`/api/admin/productos/${id}`, {
            method: "DELETE",
            headers: { "X-Admin-Password": obtenerClaveAdmin() }
        });

        const data = await res.json();
        if (!res.ok) {
            alert(data.error || "No se pudo eliminar el producto.");
            return;
        }

        if (productoEditandoId === id) {
            resetearFormularioPerfume();
        }
        cargarProductosAdmin();
    } catch (err) {
        alert("Error de conexión al intentar eliminar.");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    resetearFormularioPerfume();

    document.getElementById("form-admin-login").addEventListener("submit", manejarLoginAdmin);
    document.getElementById("btn-admin-logout").addEventListener("click", bloquearPanelAdmin);
    document.getElementById("btn-agregar-acorde").addEventListener("click", () => agregarFilaAcorde("dulce", 70));
    document.getElementById("btn-cancelar-edicion").addEventListener("click", resetearFormularioPerfume);
    document.getElementById("form-nuevo-perfume").addEventListener("submit", guardarFormularioPerfume);

    if (obtenerClaveAdmin()) {
        mostrarPanelAdmin();
    }
});
