import os
from dotenv import load_dotenv
from flask import Flask, jsonify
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
    return "Servidor de Perfumería funcionando correctamente"


@app.route("/api/productos")
def obtener_productos():
    # Consulta todos los perfumes activos en Supabase
    respuesta = (
        supabase.table("productos").select("*").eq("activo", True).execute()
    )
    return jsonify(respuesta.data)


if __name__ == "__main__":
    app.run(debug=True)