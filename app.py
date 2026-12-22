import requests
import os
import uuid
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from supabase import Client, create_client
from urllib.parse import quote_plus


# Cargar variables desde el archivo .env
load_dotenv()

app = Flask(__name__)

# Inicializar conexión con Supabase
url = os.environ.get("SUPABASE_URL")
key = os.environ.get("SUPABASE_KEY")
supabase: Client = create_client(url, key)
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD")
MP_ACCESS_TOKEN = os.environ.get("MP_ACCESS_TOKEN", "").strip()
MODO_SANDBOX = os.environ.get("MODO_SANDBOX", "false").lower() == "true"



def es_admin_valido():
    clave_recibida = request.headers.get("X-Admin-Password", "")
    return bool(ADMIN_PASSWORD) and clave_recibida == ADMIN_PASSWORD



@app.route("/")
def inicio():
    return render_template("index.html")


@app.route("/api/productos")
def obtener_productos():
    # Consulta todos los perfumes activos en Supabase
    productos = supabase.table("productos").select("*").eq("activo", True).execute().data
    # Unidades vendidas (solo órdenes pagadas o enviadas)
    vendidos = {}
    try:
        detalles = (
            supabase.table("detalles_ordenes")
            .select("producto_id, cantidad, ordenes!inner(estado)")
            .in_("ordenes.estado", ["pagada", "enviada"])
            .execute()
        )
        for d in detalles.data:
            vendidos[d["producto_id"]] = vendidos.get(d["producto_id"], 0) + d["cantidad"]
    except Exception as e:
        print("No se pudieron calcular los más vendidos:", e)
    for p in productos:
        p["vendidos"] = vendidos.get(p["id"], 0)
    return jsonify(productos)


@app.route("/producto/<int:producto_id>")
def vista_detalle_producto(producto_id):
    return render_template("detalle.html", producto_id=producto_id)


@app.route("/api/productos/<int:producto_id>")
def obtener_producto_por_id(producto_id):
    respuesta = (
        supabase.table("productos")
        .select("*")
        .eq("id", producto_id)
        .eq("activo", True)
        .execute()
    )

    if not respuesta.data:
        return jsonify({"error": "Perfume no encontrado"}), 404

    return jsonify(respuesta.data[0])

@app.route("/checkout")
def vista_checkout():
    return render_template("checkout.html")


@app.route("/api/ordenes", methods=["POST"])
def crear_orden():
    datos = request.get_json()
    if not datos:
        return jsonify({"error": "No se recibieron datos en la solicitud"}), 400

    cliente = datos.get("cliente", {})
    items = datos.get("items", [])

    nombre = cliente.get("nombre", "").strip()
    email = cliente.get("email", "").strip().lower()
    direccion = cliente.get("direccion", "").strip()

    if not nombre or not email or not direccion:
        return jsonify({"error": "Completá tu nombre, email y dirección de envío"}), 400

    if not items:
        return jsonify({"error": "El carrito está vacío"}), 400

    try:
        # 1. Validar stock y calcular precios reales desde Supabase
        items_validados = []
        total_orden = 0

        for item in items:
            prod_id = item.get("id")
            cantidad = int(item.get("cantidad", 0))

            if cantidad <= 0:
                return jsonify({"error": "Cantidad inválida en el carrito"}), 400

            res_prod = (
                supabase.table("productos")
                .select("id, nombre, precio, precio_descuento, stock")
                .eq("id", prod_id)
                .eq("activo", True)
                .execute()
            )

            if not res_prod.data:
                return jsonify({"error": f"El producto con ID {prod_id} ya no está disponible"}), 404

            prod_db = res_prod.data[0]

            if prod_db["stock"] < cantidad:
                return jsonify({
                    "error": f"Stock insuficiente para {prod_db['nombre']}. Disponibles: {prod_db['stock']}"
                }), 400

            precio_real = (
                float(prod_db["precio_descuento"])
                if prod_db["precio_descuento"] is not None
                and float(prod_db["precio_descuento"]) < float(prod_db["precio"])
                else float(prod_db["precio"])
            )

            total_orden += precio_real * cantidad
            items_validados.append({
                "producto_id": prod_db["id"],
                "cantidad": cantidad,
                "precio_unitario": precio_real,
                "nuevo_stock": prod_db["stock"] - cantidad
            })

        # 2. Buscar o crear el cliente en la tabla 'usuarios'
        res_usuario = supabase.table("usuarios").select("id").eq("email", email).execute()

        if res_usuario.data:
            usuario_id = res_usuario.data[0]["id"]
            supabase.table("usuarios").update({
                "nombre": nombre,
                "direccion": direccion
            }).eq("id", usuario_id).execute()
        else:
            nuevo_usuario = supabase.table("usuarios").insert({
                "nombre": nombre,
                "email": email,
                "password_hash": "checkout_invitado",
                "rol": "cliente",
                "direccion": direccion
            }).execute()
            usuario_id = nuevo_usuario.data[0]["id"]

        # 3. Crear la cabecera en la tabla 'ordenes'
        nueva_orden = supabase.table("ordenes").insert({
            "usuario_id": usuario_id,
            "estado": "pendiente",
            "total": total_orden,
            "direccion_envio": direccion
        }).execute()

        orden_id = nueva_orden.data[0]["id"]

        # 4. Guardar los detalles en 'detalles_ordenes' y descontar el stock en 'productos'
        detalles_a_insertar = [
            {
                "orden_id": orden_id,
                "producto_id": item["producto_id"],
                "cantidad": item["cantidad"],
                "precio_unitario": item["precio_unitario"]
            }
            for item in items_validados
        ]
        supabase.table("detalles_ordenes").insert(detalles_a_insertar).execute()

        for item in items_validados:
            supabase.table("productos").update({
                "stock": item["nuevo_stock"]
            }).eq("id", item["producto_id"]).execute()

                # 5. Generar preferencia de pago en Mercado Pago Sandbox
        proto = request.headers.get("X-Forwarded-Proto", request.scheme).split(",")[0].strip()
        base_url = f"{proto}://{request.host}"

        checkout_url = f"/pago-sandbox/{orden_id}"

        if MP_ACCESS_TOKEN:
            preferencia_payload = {
                "items": [
                    {
                        "title": f"Orden #{orden_id} - ESSENCE Perfumería",
                        "quantity": 1,
                        "currency_id": "ARS",
                        "unit_price": round(total_orden, 2)
                    }
                ],
                "payer": {
                    "name": nombre,
                    "email": email
                },
                "external_reference": str(orden_id),
                "back_urls": {
                    "success": f"{base_url}/checkout/resultado?orden_id={orden_id}",
                    "failure": f"{base_url}/checkout/resultado?orden_id={orden_id}",
                    "pending": f"{base_url}/checkout/resultado?orden_id={orden_id}"
                }
            }
            if base_url.startswith("https://"):
                preferencia_payload["auto_return"] = "approved"
                preferencia_payload["notification_url"] = f"{base_url}/api/webhooks/mercadopago"


            mp_resp = requests.post(
                "https://api.mercadopago.com/checkout/preferences",
                json=preferencia_payload,
                headers={
                    "Authorization": f"Bearer {MP_ACCESS_TOKEN}",
                    "Content-Type": "application/json"
                },
                timeout=10
            )

            if mp_resp.status_code in (200, 201):
                mp_data = mp_resp.json()
                checkout_url = mp_data.get("init_point") or mp_data.get("sandbox_init_point")
            else:
                print("Error Mercado Pago:", mp_resp.text)
                return jsonify({"error": "No se pudo iniciar la pasarela de pago. Revisá tu MP_ACCESS_TOKEN."}), 502

        return jsonify({
            "mensaje": "Orden creada, redirigiendo al pago",
            "orden_id": orden_id,
            "total": total_orden,
            "checkout_url": checkout_url
        }), 201


    except Exception as e:
        print("Error al procesar la orden:", e)
        return jsonify({"error": "Ocurrió un error interno al procesar la compra"}), 500

@app.route("/pago-sandbox/<int:orden_id>")
def vista_pago_sandbox(orden_id):
    res = supabase.table("ordenes").select("id, total, estado").eq("id", orden_id).execute()
    if not res.data:
        return "Orden no encontrada", 404
    return render_template("pago_sandbox.html", orden=res.data[0])


@app.route("/checkout/resultado")
def vista_resultado_pago():
    return render_template("resultado_pago.html")


@app.route("/api/ordenes/<int:orden_id>/confirmar-pago", methods=["POST"])
def confirmar_pago_orden(orden_id):
    datos = request.get_json() or {}
    payment_id = str(datos.get("payment_id", "")).strip()
    status_recibido = str(datos.get("status", "")).strip().lower()

    res_orden = (
        supabase.table("ordenes")
        .select("id, total, estado, direccion_envio, id_pago_externo, usuarios(nombre, email)")
        .eq("id", orden_id)
        .execute()
    )

    if not res_orden.data:
        return jsonify({"error": "Orden no encontrada"}), 404

    orden = res_orden.data[0]

    # Evita modificar órdenes ya finalizadas (por ejemplo, bajar de "pagada" a "cancelada")
    if orden.get("estado") in ("pagada", "enviada", "entregada"):
        return jsonify(orden)

    estado_verificado = None
    id_pago_final = None

    if MP_ACCESS_TOKEN:
        if not payment_id.isdigit():
            return jsonify({"error": "ID de pago inválido o faltante"}), 400

        try:
            mp_check = requests.get(
                f"https://api.mercadopago.com/v1/payments/{payment_id}",
                headers={"Authorization": f"Bearer {MP_ACCESS_TOKEN}"},
                timeout=10
            )
        except requests.RequestException:
            return jsonify({"error": "No se pudo verificar el pago con Mercado Pago"}), 502

        if mp_check.status_code != 200:
            return jsonify({"error": "Pago no encontrado en Mercado Pago"}), 502

        pago_mp = mp_check.json()
        estado_verificado = str(pago_mp.get("status", "")).strip().lower()
        id_pago_final = payment_id

        # Validar que el pago corresponda a esta orden (si la preferencia envió external_reference)
        ext_ref = pago_mp.get("external_reference")
        if ext_ref is not None and str(ext_ref) != str(orden_id):
            return jsonify({"error": "El pago no corresponde a esta orden"}), 400

        # Validar que el monto abonado cubra el total guardado en la orden
        if estado_verificado == "approved":
            monto_pagado = float(pago_mp.get("transaction_amount") or 0)
            total_orden = float(orden.get("total") or 0)
            if monto_pagado + 0.01 < total_orden:
                return jsonify({"error": "El monto pagado no coincide con el total de la orden"}), 400

    elif MODO_SANDBOX:
        # Solo para pruebas locales con MODO_SANDBOX=true en .env (nunca activar en Render)
        estado_verificado = status_recibido
        id_pago_final = payment_id or f"MP-SANDBOX-{orden_id}"
    else:
        return jsonify({"error": "Pagos no configurados para verificación"}), 503

    if estado_verificado == "approved":
        supabase.table("ordenes").update({
            "estado": "pagada",
            "id_pago_externo": id_pago_final
        }).eq("id", orden_id).execute()
        orden["estado"] = "pagada"
        orden["id_pago_externo"] = id_pago_final
    elif estado_verificado in ("rejected", "cancelled"):
        supabase.table("ordenes").update({
            "estado": "cancelada"
        }).eq("id", orden_id).execute()
        orden["estado"] = "cancelada"

    return jsonify(orden)


@app.route("/api/webhooks/mercadopago", methods=["POST"])
def webhook_mercadopago():
    if not MP_ACCESS_TOKEN:
        return jsonify({"ok": True}), 200

    datos = request.get_json(silent=True) or {}
    tipo = datos.get("type") or request.args.get("type") or request.args.get("topic")
    payment_id = (
        (datos.get("data") or {}).get("id")
        or request.args.get("data.id")
        or request.args.get("id")
    )

    if tipo != "payment" or not payment_id:
        return jsonify({"ok": True}), 200

    try:
        mp_check = requests.get(
            f"https://api.mercadopago.com/v1/payments/{payment_id}",
            headers={"Authorization": f"Bearer {MP_ACCESS_TOKEN}"},
            timeout=10
        )
        if mp_check.status_code != 200:
            return jsonify({"ok": True}), 200

        pago = mp_check.json()
        external_ref = str(pago.get("external_reference", "")).strip()
        status_pago = str(pago.get("status", "")).lower()

        if not external_ref.isdigit():
            return jsonify({"ok": True}), 200

        orden_id = int(external_ref)

        if status_pago == "approved":
            supabase.table("ordenes").update({
                "estado": "pagada",
                "id_pago_externo": str(payment_id)
            }).eq("id", orden_id).execute()
        elif status_pago == "rejected":
            supabase.table("ordenes").update({
                "estado": "cancelada"
            }).eq("id", orden_id).execute()
    except Exception as e:
        print("Error procesando webhook MP:", e)

    return jsonify({"ok": True}), 200

@app.route("/admin")
def vista_admin():
    return render_template("admin.html")


@app.route("/api/admin/login", methods=["POST"])
def admin_login():
    datos = request.get_json() or {}
    if datos.get("password") == ADMIN_PASSWORD:
        return jsonify({"ok": True})
    return jsonify({"error": "Contraseña de administrador incorrecta"}), 401


@app.route("/api/admin/productos", methods=["GET"])
def admin_listar_productos():
    if not es_admin_valido():
        return jsonify({"error": "No autorizado"}), 401

    respuesta = supabase.table("productos").select("*").order("id").execute()
    return jsonify(respuesta.data)


@app.route("/api/admin/productos", methods=["POST"])
def admin_crear_producto():
    if not es_admin_valido():
        return jsonify({"error": "No autorizado"}), 401

    datos = request.get_json() or {}
    nombre = datos.get("nombre", "").strip()
    marca = datos.get("marca", "").strip()
    concentracion = datos.get("concentracion", "EDP").strip()

    try:
        volumen_ml = int(datos.get("volumen_ml", 0))
        precio = float(datos.get("precio", 0))
        stock = int(datos.get("stock", 0))
        precio_desc_raw = datos.get("precio_descuento")
        precio_descuento = (
            float(precio_desc_raw)
            if precio_desc_raw not in (None, "", 0, "0")
            else None
        )
    except (ValueError, TypeError):
        return jsonify({"error": "Revisá que volumen, precio y stock sean números válidos"}), 400

    if not nombre or not marca or volumen_ml <= 0 or precio <= 0 or stock < 0:
        return jsonify({"error": "Completá marca, nombre, volumen, precio y stock correctamente"}), 400

    if precio_descuento is not None and precio_descuento >= precio:
        return jsonify({"error": "El precio con descuento debe ser menor al precio normal"}), 400

    imagen_url = datos.get("imagen_url", "").strip()
    if not imagen_url:
        texto_placeholder = quote_plus(f"{marca} {nombre} {volumen_ml}ml")
        imagen_url = f"https://placehold.co/400x500?text={texto_placeholder}"

    nuevo_perfume = {
        "nombre": nombre,
        "marca": marca,
        "concentracion": concentracion,
        "volumen_ml": volumen_ml,
        "notas_olfativas": datos.get("notas_olfativas", "").strip(),
        "precio": precio,
        "precio_descuento": precio_descuento,
        "stock": stock,
        "imagen_url": imagen_url,
        "activo": True,
        "acordes": datos.get("acordes", [])
    }

    respuesta = supabase.table("productos").insert(nuevo_perfume).execute()
    return jsonify(respuesta.data[0]), 201


@app.route("/api/admin/productos/<int:producto_id>", methods=["PUT"])
def admin_actualizar_producto(producto_id):
    if not es_admin_valido():
        return jsonify({"error": "No autorizado"}), 401

    datos = request.get_json() or {}

    try:
        precio = float(datos.get("precio", 0))
        stock = int(datos.get("stock", 0))
        precio_desc_raw = datos.get("precio_descuento")
        precio_descuento = (
            float(precio_desc_raw)
            if precio_desc_raw not in (None, "", 0, "0")
            else None
        )
    except (ValueError, TypeError):
        return jsonify({"error": "Valores numéricos inválidos"}), 400

    if precio <= 0 or stock < 0:
        return jsonify({"error": "El precio debe ser mayor a 0 y el stock no puede ser negativo"}), 400

    if precio_descuento is not None and precio_descuento >= precio:
        return jsonify({"error": "El precio con descuento debe ser menor al precio normal"}), 400

    campos_actualizar = {
        "precio": precio,
        "precio_descuento": precio_descuento,
        "stock": stock,
    }

    if "activo" in datos:
        campos_actualizar["activo"] = bool(datos["activo"])

    # Si viene desde el formulario de edición completa, actualizamos también ficha y acordes
    if "nombre" in datos and "marca" in datos:
        nombre = datos.get("nombre", "").strip()
        marca = datos.get("marca", "").strip()
        volumen_ml = int(datos.get("volumen_ml", 0))

        if not nombre or not marca or volumen_ml <= 0:
            return jsonify({"error": "Marca, nombre y volumen son obligatorios"}), 400

        imagen_url = datos.get("imagen_url", "").strip()
        if not imagen_url:
            texto_placeholder = quote_plus(f"{marca} {nombre} {volumen_ml}ml")
            imagen_url = f"https://placehold.co/400x500?text={texto_placeholder}"

        campos_actualizar.update({
            "nombre": nombre,
            "marca": marca,
            "concentracion": datos.get("concentracion", "EDP").strip(),
            "volumen_ml": volumen_ml,
            "imagen_url": imagen_url,
            "acordes": datos.get("acordes", [])
        })

    respuesta = (
        supabase.table("productos")
        .update(campos_actualizar)
        .eq("id", producto_id)
        .execute()
    )

    if not respuesta.data:
        return jsonify({"error": "Producto no encontrado"}), 404

    return jsonify(respuesta.data[0])

BUCKET_IMAGENES = "perfumes-img"
MAX_TAMANO_IMAGEN_BYTES = 2 * 1024 * 1024  # 2 MB, igual que el bucket
EXTENSIONES_PERMITIDAS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


@app.route("/api/admin/upload-imagen", methods=["POST"])
def admin_subir_imagen():
    if not es_admin_valido():
        return jsonify({"error": "No autorizado"}), 401

    archivo = request.files.get("imagen")
    if not archivo or not archivo.filename:
        return jsonify({"error": "No se seleccionó ninguna imagen."}), 400

    mime = (archivo.mimetype or "").lower()
    if mime == "image/jpg":
        mime = "image/jpeg"

    if mime not in EXTENSIONES_PERMITIDAS:
        return jsonify({"error": "Formato no permitido. Usá JPG, PNG o WEBP."}), 400

    contenido = archivo.read(MAX_TAMANO_IMAGEN_BYTES + 1)
    if not contenido:
        return jsonify({"error": "El archivo está vacío."}), 400

    if len(contenido) > MAX_TAMANO_IMAGEN_BYTES:
        return jsonify({"error": "La imagen supera el límite máximo de 2 MB."}), 400

    nombre_archivo = f"perfume-{uuid.uuid4().hex}{EXTENSIONES_PERMITIDAS[mime]}"

    try:
        supabase.storage.from_(BUCKET_IMAGENES).upload(
            path=nombre_archivo,
            file=contenido,
            file_options={"content-type": mime},
        )
        url_publica = supabase.storage.from_(BUCKET_IMAGENES).get_public_url(nombre_archivo)
        if isinstance(url_publica, str):
            url_publica = url_publica.rstrip("?")
        return jsonify({"imagen_url": url_publica}), 201
    except Exception as e:
        print("Error subiendo imagen a Supabase Storage:", e)
        return jsonify({"error": "No se pudo subir la imagen a Supabase Storage."}), 500


@app.route("/api/admin/productos/<int:producto_id>", methods=["DELETE"])
def admin_eliminar_producto(producto_id):
    if not es_admin_valido():
        return jsonify({"error": "No autorizado"}), 401

    try:
        respuesta = (
            supabase.table("productos")
            .delete()
            .eq("id", producto_id)
            .execute()
        )
        if not respuesta.data:
            return jsonify({"error": "Producto no encontrado"}), 404

        return jsonify({"mensaje": "Producto eliminado correctamente"})
    except Exception as e:
        error_str = str(e)
        if "23503" in error_str or "foreign key" in error_str.lower():
            return jsonify({
                "error": "No se puede eliminar porque ya tiene órdenes de compra registradas. Destildá 'Visible' para ocultarlo de la tienda."
            }), 409
        return jsonify({"error": "Error al eliminar el producto"}), 500


if __name__ == "__main__":
    app.run(debug=True)

if __name__ == "__main__":
    puerto = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=puerto, debug=True)

