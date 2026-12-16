import os
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from supabase import Client, create_client

# Cargar variables desde el archivo .env
load_dotenv()

app = Flask(__name__)

# Inicializar conexión con Supabase
url = os.environ.get("SUPABASE_URL")
key = os.environ.get("SUPABASE_KEY")
supabase: Client = create_client(url, key)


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


if __name__ == "__main__":
    app.run(debug=True)


