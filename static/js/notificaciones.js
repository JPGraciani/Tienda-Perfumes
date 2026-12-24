(function () {
    const ESTILOS = {
        success: {
            borde: "border-emerald-500/60",
            iconoColor: "text-emerald-400",
            icono: '<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>'
        },
        error: {
            borde: "border-red-500/60",
            iconoColor: "text-red-400",
            icono: '<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>'
        },
        warning: {
            borde: "border-amber-500/60",
            iconoColor: "text-amber-400",
            icono: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>'
        },
        info: {
            borde: "border-gray-600",
            iconoColor: "text-sky-400",
            icono: '<path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>'
        }
    };

    function obtenerContenedor() {
        let contenedor = document.getElementById("toast-container");
        if (!contenedor) {
            contenedor = document.createElement("div");
            contenedor.id = "toast-container";
            contenedor.className =
                "fixed top-20 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 sm:w-full sm:max-w-sm pointer-events-none";
            document.body.appendChild(contenedor);
        }
        return contenedor;
    }

    function mostrarToast(mensaje, tipo = "info", duracion = 3200) {
        const config = ESTILOS[tipo] || ESTILOS.info;
        const contenedor = obtenerContenedor();

        const toast = document.createElement("div");
        toast.setAttribute("role", tipo === "error" ? "alert" : "status");
        toast.className = `pointer-events-auto flex items-start gap-3 bg-gray-900 text-white border ${config.borde} rounded-xl px-4 py-3 shadow-xl transition-all duration-300 ease-out opacity-0 -translate-y-2`;

        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", `w-5 h-5 shrink-0 mt-0.5 ${config.iconoColor}`);
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.innerHTML = config.icono;

        const texto = document.createElement("p");
        texto.className = "text-sm leading-snug flex-1";
        texto.textContent = String(mensaje);

        const btnCerrar = document.createElement("button");
        btnCerrar.type = "button";
        btnCerrar.setAttribute("aria-label", "Cerrar notificación");
        btnCerrar.className = "text-gray-400 hover:text-white transition text-lg leading-none ml-1";
        btnCerrar.textContent = "×";

        toast.appendChild(svg);
        toast.appendChild(texto);
        toast.appendChild(btnCerrar);
        contenedor.appendChild(toast);

        requestAnimationFrame(() => {
            toast.classList.remove("opacity-0", "-translate-y-2");
            toast.classList.add("opacity-100", "translate-y-0");
        });

        let timer;
        function cerrar() {
            clearTimeout(timer);
            toast.classList.remove("opacity-100", "translate-y-0");
            toast.classList.add("opacity-0", "-translate-y-2");
            setTimeout(() => toast.remove(), 300);
        }

        btnCerrar.addEventListener("click", cerrar);
        if (duracion > 0) {
            timer = setTimeout(cerrar, duracion);
        }
    }

    window.mostrarToast = mostrarToast;
})();
