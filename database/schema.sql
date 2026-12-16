-- 1. Tabla de Usuarios (Clientes y Administradores)
CREATE TABLE usuarios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    rol VARCHAR(20) NOT NULL DEFAULT 'cliente' CHECK (rol IN ('cliente', 'admin')),
    direccion TEXT,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Productos (Perfumes)
CREATE TABLE productos (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    marca VARCHAR(100) NOT NULL,
    concentracion VARCHAR(20) NOT NULL, -- Ej: EDT, EDP, Parfum
    volumen_ml INT NOT NULL,            -- Ej: 50, 100
    notas_olfativas TEXT,               -- Salida, corazón y fondo
    precio DECIMAL(10, 2) NOT NULL CHECK (precio >= 0),
    precio_descuento DECIMAL(10, 2),    -- NULL si no está en oferta
    stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
    imagen_url TEXT NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    acordes JSONB DEFAULT '[]'::jsonb   -- Lista de acordes y porcentajes
);

-- 3. Tabla de Órdenes (Cabecera de cada compra)
CREATE TABLE ordenes (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL REFERENCES usuarios(id),
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagada', 'enviada', 'cancelada')),
    total DECIMAL(10, 2) NOT NULL CHECK (total >= 0),
    direccion_envio TEXT NOT NULL,
    id_pago_externo VARCHAR(100)        -- ID de transacción de Mercado Pago / Stripe
);

-- 4. Tabla de Detalles de Órdenes (Qué perfumes y cuántos llevó en cada orden)
CREATE TABLE detalles_ordenes (
    id SERIAL PRIMARY KEY,
    orden_id INT NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    producto_id INT NOT NULL REFERENCES productos(id),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    precio_unitario DECIMAL(10, 2) NOT NULL CHECK (precio_unitario >= 0)
);

-- Datos de prueba iniciales para empezar a maquetar el catálogo
INSERT INTO productos (nombre, marca, concentracion, volumen_ml, notas_olfativas, precio, precio_descuento, stock, imagen_url, acordes)
VALUES 
(
  'Sauvage', 'Dior', 'EDP', 100,
  'Bergamota de Calabria, Pimienta de Sichuan, Ambroxan, Vainilla',
  185000.00, 166500.00, 15,
  'https://placehold.co/400x500?text=Dior+Sauvage+100ml',
  '[{"nombre": "fresco especiado", "porcentaje": 100}, {"nombre": "ámbar", "porcentaje": 72}, {"nombre": "cítrico", "porcentaje": 70}, {"nombre": "aromático", "porcentaje": 65}, {"nombre": "almizclado", "porcentaje": 58}, {"nombre": "amaderado", "porcentaje": 55}, {"nombre": "lavanda", "porcentaje": 48}, {"nombre": "herbal", "porcentaje": 46}, {"nombre": "cálido especiado", "porcentaje": 45}]'::jsonb
),
(
  'Bleu de Chanel', 'Chanel', 'EDP', 100,
  'Pomelo, Incienso, Jengibre, Sándalo, Cedro',
  210000.00, NULL, 8,
  'https://placehold.co/400x500?text=Bleu+de+Chanel+100ml',
  '[{"nombre": "cítrico", "porcentaje": 100}, {"nombre": "amaderado", "porcentaje": 88}, {"nombre": "ámbar", "porcentaje": 75}, {"nombre": "fresco especiado", "porcentaje": 72}, {"nombre": "aromático", "porcentaje": 68}, {"nombre": "cálido especiado", "porcentaje": 55}, {"nombre": "ahumado", "porcentaje": 48}]'::jsonb
),
(
  'Khamrah', 'Lattafa', 'EDP', 100,
  'Canela, Nuez moscada, Dátiles, Praliné, Vainilla, Haba tonka',
  65000.00, 58000.00, 25,
  'https://placehold.co/400x500?text=Lattafa+Khamrah+100ml',
  '[{"nombre": "cálido especiado", "porcentaje": 100}, {"nombre": "dulce", "porcentaje": 95}, {"nombre": "vainilla", "porcentaje": 82}, {"nombre": "ámbar", "porcentaje": 78}, {"nombre": "canela", "porcentaje": 75}, {"nombre": "amaderado", "porcentaje": 62}, {"nombre": "atalcado", "porcentaje": 48}]'::jsonb
);

