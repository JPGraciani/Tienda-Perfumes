import os
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template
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


if __name__ == "__main__":
    app.run(debug=True)


