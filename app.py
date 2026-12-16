import os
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
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin1234")


def es_admin_valido():
    clave_recibida = request.headers.get("X-Admin-Password", "")
    return bool(ADMIN_PASSWORD) and clave_recibida == ADMIN_PASSWORD



@app.route("/")
def inicio():
    return render_template("index.html")


@app.route("/api/productos")
def obtener_productos():
    # Consulta todos los perfumes activos en Supabase
    respuesta = (
        supabase.table("productos").select("*").eq("activo", True).execute()
    )
    return jsonify(respuesta.data)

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

        return jsonify({
            "mensaje": "Orden registrada con éxito",
            "orden_id": orden_id,
            "total": total_orden
        }), 201

    except Exception as e:
        print("Error al procesar la orden:", e)
        return jsonify({"error": "Ocurrió un error interno al procesar la compra"}), 500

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


