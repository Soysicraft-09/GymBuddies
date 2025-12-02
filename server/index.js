// Backend minimal para GymBuddies - Express + Mongoose (CommonJS)
// Carga .env desde la carpeta actual (server/.env)
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const { PORT = 3000, MONGODB_URI, DB_NAME } = process.env;
if (!MONGODB_URI || typeof MONGODB_URI !== 'string') {
  console.error('MONGODB_URI no está definida. Asegúrate de tener server/.env con MONGODB_URI configurada.');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());
// Confiar en el proxy para obtener IP real (Cloudflare/X-Forwarded-For)
app.set('trust proxy', true);
// Log de peticiones entrantes
app.use((req, _res, next) => {
  try {
    const when = new Date().toISOString();
    const cfIP = req.headers['cf-connecting-ip'];
    const xff = req.headers['x-forwarded-for'];
    const forwarded = Array.isArray(xff) ? xff[0] : (xff ? String(xff).split(',')[0].trim() : undefined);
    const realIP = cfIP || forwarded || req.ip;
    console.log(`[${when}] ${req.method} ${req.originalUrl} from ${realIP} (req.ip=${req.ip})`);
  } catch {}
  next();
});

// Conexión a MongoDB Atlas
mongoose.set('strictQuery', true);
mongoose
  .connect(MONGODB_URI, { serverSelectionTimeoutMS: 8000, dbName: DB_NAME || 'Usuarios' })
  .then(() => console.log('MongoDB conectado'))
  .catch((err) => {
    console.error('Error MongoDB:', err.message);
    process.exit(1);
  });

// Esquema flexible con timestamps para aceptar cualquier forma de JSON que envíe la app
const RegistroSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
const Registro = mongoose.model('Registro', RegistroSchema, 'registros'); // colección "registros"

// Esquema y modelo de Usuario (estructura básica con timestamps)
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true }, // En producción: hashear con bcrypt
  username: { type: String, required: true, trim: true },
  // sexo: 1 = Hombre, 2 = Mujer
  sexo: { type: Number, enum: [1, 2] },
  edad: { type: Number, min: 0, max: 120 },
  peso: { type: Number, min: 0 }, // kg
  altura: { type: Number, min: 0 }, // cm
  // meta: 1 = Aumento masa muscular, 2 = Definición, 3 = Mantenimiento, 4 = Pérdida de peso, 5 = Ganancia de fuerza
  meta: { type: Number, enum: [1, 2, 3, 4, 5] },
  // nivelActividad: 1 = Sedentario, 2 = Ligero, 3 = Moderado, 4 = Activo, 5 = Muy activo
  nivelActividad: { type: Number, enum: [1, 2, 3, 4, 5] },
  diasEntrenamiento: { type: Number, min: 1, max: 7 },
}, { timestamps: true });
const User = mongoose.model('User', UserSchema, 'usuarios'); // colección "usuarios"

// Rutas básicas
app.get('/', (_req, res) => {
  res.type('html').send(`<!doctype html>
  <html lang="es">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>GymBuddies API</title>
      <style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Cantarell,Noto Sans,sans-serif;padding:24px;line-height:1.5;color:#0E2F4A}</style>
    </head>
    <body>
      <h1>GymBuddies API</h1>
      <p>Servidor activo. Prueba <code>/health</code> o los endpoints de la app.</p>
      <ul>
        <li><a href="/health">/health</a></li>
        <li><a href="/usuarios">/usuarios</a> (GET)</li>
        <li><a href="/vids">/vids</a> (GET)</li>
      </ul>
    </body>
  </html>`);
});
app.get('/health', (req, res) => res.json({ ok: true }));

// Crear registro (guarda el JSON tal cual llega)
app.post('/registros', async (req, res) => {
  try {
    const doc = await Registro.create(req.body);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Listar registros (verificación)
app.get('/registros', async (_req, res) => {
  const docs = await Registro.find().sort({ createdAt: -1 }).lean();
  res.json(docs);
});

// Actualizar un registro por id (parcial)
app.patch('/registros/:id', async (req, res) => {
  try {
    const { id } = req.params || {};
    if (!id) return res.status(400).json({ ok: false, error: 'id requerido' });
    let objectId = null;
    try { objectId = mongoose.Types.ObjectId(id); } catch { objectId = null; }
    const update = req.body || {};
    update.updatedAt = new Date();
    let resultDoc = null;
    if (objectId) {
      resultDoc = await Registro.findOneAndUpdate({ _id: objectId }, { $set: update }, { new: true }).lean();
    }
    if (!resultDoc) {
      // Intentar por campo 'id' string si existe en documento
      resultDoc = await Registro.findOneAndUpdate({ id }, { $set: update }, { new: true }).lean();
    }
    if (!resultDoc) {
      return res.status(404).json({ ok: false, error: 'Registro no encontrado' });
    }
    return res.json({ ok: true, item: resultDoc });
  } catch (err) {
    res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Error al actualizar registro' });
  }
});

// Usuarios: crear y listar
app.post('/usuarios', async (req, res) => {
  try {
    const body = req.body || {};
    const toNum = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));
    const payload = {
      email: (body.email || '').toLowerCase().trim(),
      password: (body.password || '').trim(),
      username: (body.username || '').trim(),
      sexo: toNum(body.sexo),
      edad: toNum(body.edad),
      peso: toNum(body.peso), // kg, sin convertir a double explícito
      altura: toNum(body.altura), // cm
      meta: toNum(body.meta),
      nivelActividad: toNum(body.nivelActividad),
      diasEntrenamiento: toNum(body.diasEntrenamiento),
    };

    const doc = await User.create(payload);
    res.status(201).json({ ok: true, id: doc._id, db: mongoose.connection.name, collection: User.collection.name });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ error: 'Correo ya registrado', details: err.keyValue });
    }
    res.status(400).json({ error: err.message });
  }
});

app.get('/usuarios', async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).lean();
  res.json(users);
});

// Obtener video (Cloudinary) desde colección 'vid' en DB GymBuddies
app.get('/vid', async (_req, res) => {
  try {
    // Forzar uso de la base GymBuddies para la colección 'vid'
    const videoDbName = process.env.VIDEO_DB_NAME || 'GymBuddies';
    const db = mongoose.connection.client.db(videoDbName);
    const coll = db.collection('vid');
    // Obtener el más reciente por _id
    const doc = await coll.find({}).sort({ _id: -1 }).limit(1).next();
    if (!doc) return res.json({ ok: true, url: null });
  const url = doc.url || doc.URL || doc.link || doc.video || doc.video_url || doc.videoUrl || null;
  const errores = (
    doc.errores ??
    doc.Errores ??
    doc.error ??
    doc.errores_comunes ??
    doc.erroresComunes ??
    doc.ErroresComunes ??
    doc['errores comunes'] ??
    doc['Errores comunes'] ??
    null
  );
  return res.json({ ok: true, url, _id: doc._id, nombre: doc.nombre, categoria: doc.categoria, descripcion: doc.descripcion, nivel: doc.nivel, material: doc.material, errores });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'No se pudo obtener el video' });
  }
});

// Listar todos los videos (solo URLs) desde 'vid'
app.get('/vids', async (req, res) => {
  try {
    const videoDbName = process.env.VIDEO_DB_NAME || 'GymBuddies';
    const db = mongoose.connection.client.db(videoDbName);
    const coll = db.collection('vid');
    const { categoria } = req.query || {};
    let filter = {};
    if (categoria && typeof categoria === 'string' && categoria.trim()) {
      // Coincidencia exacta pero case-insensitive
      const esc = String(categoria.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter = { categoria: { $regex: `^${esc}$`, $options: 'i' } };
    }
    const cursor = coll
  .find(filter, { projection: { url: 1, URL: 1, link: 1, video: 1, video_url: 1, videoUrl: 1, categoria: 1, nombre: 1, descripcion: 1, nivel: 1, material: 1, errores: 1, Errores: 1, error: 1, errores_comunes: 1, erroresComunes: 1, ErroresComunes: 1, 'errores comunes': 1, 'Errores comunes': 1 } })
      .sort({ _id: -1 });
    const items = [];
    await cursor.forEach((d) => {
  const url = d.url || d.URL || d.link || d.video || d.video_url || d.videoUrl || null;
  const errores = (
    d.errores ??
    d.Errores ??
    d.error ??
    d.errores_comunes ??
    d.erroresComunes ??
    d.ErroresComunes ??
    d['errores comunes'] ??
    d['Errores comunes'] ??
    null
  );
  if (url) items.push({ id: d._id, url, categoria: d.categoria, nombre: d.nombre, descripcion: d.descripcion, nivel: d.nivel, material: d.material, errores });
    });
    return res.json({ ok: true, items });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'No se pudo listar videos' });
  }
});

// Rutinas: obtener el primer registro de la colección 'rutinas'
app.get('/rutinas/first', async (_req, res) => {
  try {
    const rutinasDbName = process.env.RUTINAS_DB_NAME || 'GymBuddies';
    const db = mongoose.connection.client.db(rutinasDbName);
    const coll = db.collection('rutinas');
    // "Primer" registro por _id ascendente
    const doc = await coll.find({}).sort({ _id: 1 }).limit(1).next();
    if (!doc) return res.json({ ok: true, item: null });
    return res.json({ ok: true, item: doc });
  } catch (err) {
    console.error('Error /rutinas/first:', err && err.message ? err.message : err);
    res.status(500).json({ ok: false, error: 'No se pudo obtener la primera rutina' });
  }
});

// Rutinas: crear nueva rutina en colección 'rutinas'
app.post('/rutinas', async (req, res) => {
  try {
    const body = req.body || {};
    const nombre = String(body.nombre || body.name || '').trim();
    const ejercicios = Array.isArray(body.ejercicios) ? body.ejercicios : [];
    const total = Number(
      body.total_ejercicios !== undefined ? body.total_ejercicios :
      body.total !== undefined ? body.total : ejercicios.length
    );

    if (!nombre) {
      return res.status(400).json({ ok: false, error: 'nombre requerido' });
    }
    if (!Array.isArray(ejercicios) || ejercicios.length === 0) {
      return res.status(400).json({ ok: false, error: 'ejercicios debe ser un arreglo con al menos un id' });
    }

    const rutinasDbName = process.env.RUTINAS_DB_NAME || 'GymBuddies';
    const db = mongoose.connection.client.db(rutinasDbName);
    const coll = db.collection('rutinas');

    // Documento a guardar (flexible + timestamps simples)
    const now = new Date();
    const doc = {
      nombre,
      total_ejercicios: Number.isFinite(total) ? total : ejercicios.length,
      ejercicios,
      createdAt: now,
      updatedAt: now,
    };
    // Incluir cualquier campo adicional que venga en el body (sin sobrescribir los anteriores)
    for (const [k, v] of Object.entries(body)) {
      if (!(k in doc)) doc[k] = v;
    }

    const result = await coll.insertOne(doc);
    return res.status(201).json({ ok: true, id: result.insertedId, item: { _id: result.insertedId, ...doc } });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Error al crear rutina' });
  }
});

// Rutinas: eliminar por id (DELETE)
app.delete('/rutinas/:id', async (req, res) => {
  try {
    const { id } = req.params || {};
    if (!id) return res.status(400).json({ ok: false, error: 'id requerido' });
    const rutinasDbName = process.env.RUTINAS_DB_NAME || 'GymBuddies';
    const db = mongoose.connection.client.db(rutinasDbName);
    const coll = db.collection('rutinas');
    // Primero intentar como ObjectId / _id
    let objectId = null;
    try { objectId = mongoose.Types.ObjectId(id); } catch { objectId = null; }
    if (objectId) {
      const result = await coll.deleteOne({ _id: objectId });
      if (result.deletedCount && result.deletedCount > 0) {
        return res.json({ ok: true, deletedCount: result.deletedCount, by: '_id' });
      }
    }

    // Si no se eliminó por _id, intentar eliminar por campo 'nombre' (coincidencia exacta, luego case-insensitive)
    try {
      const exact = await coll.deleteOne({ nombre: id });
      if (exact.deletedCount && exact.deletedCount > 0) {
        return res.json({ ok: true, deletedCount: exact.deletedCount, by: 'nombre' });
      }
      // Intento case-insensitive (coincidencia exacta ignorando mayúsculas)
      const esc = String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`^${esc}$`, 'i');
      const ci = await coll.deleteOne({ nombre: { $regex: regex } });
      if (ci.deletedCount && ci.deletedCount > 0) {
        return res.json({ ok: true, deletedCount: ci.deletedCount, by: 'nombre_ci' });
      }
    } catch (err) {
      // continuar a respuesta de no encontrado
    }

    return res.status(404).json({ ok: false, error: 'Rutina no encontrada' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Error al eliminar rutina' });
  }
});

// Rutinas: listar rutinas (formato { ok, items })
app.get('/rutinas', async (_req, res) => {
  try {
    const rutinasDbName = process.env.RUTINAS_DB_NAME || 'GymBuddies';
    const db = mongoose.connection.client.db(rutinasDbName);
    const coll = db.collection('rutinas');
    const items = await coll.find({}).sort({ createdAt: -1, _id: -1 }).limit(200).toArray();
    return res.json({ ok: true, items });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'No se pudieron listar rutinas' });
  }
});

// Rutinas: alias /rutinas/all (mismo formato)
app.get('/rutinas/all', async (_req, res) => {
  try {
    const rutinasDbName = process.env.RUTINAS_DB_NAME || 'GymBuddies';
    const db = mongoose.connection.client.db(rutinasDbName);
    const coll = db.collection('rutinas');
    const items = await coll.find({}).sort({ createdAt: -1, _id: -1 }).toArray();
    return res.json({ ok: true, items });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'No se pudieron listar rutinas' });
  }
});

// Autenticación básica (plaintext): busca por username o email y compara password
app.post('/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const ident = (username || '').trim();
    if (!ident || !password) {
      return res.status(400).json({ error: 'Usuario y contraseña son requeridos' });
    }
  // Buscar SOLO en GymBuddies.usuarios, comparando username (case-sensitive) y password
  const user = await User.findOne({ username: ident }).lean();
  console.log('LOGIN intento', { username: ident, encontrado: !!user, modo: 'case-sensitive' });
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    if (String(user.password) !== String(password)) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    return res.json({ ok: true, user: { id: user._id, username: user.username, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: 'Error de servidor' });
  }
});

// Diagnóstico: verificar existencia de usuario por username
app.get('/auth/check', async (req, res) => {
  try {
    const q = (req.query.username || req.query.u || '').trim();
    if (!q) return res.status(400).json({ error: 'username requerido ?username=' });
    const esc = String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exact = await User.findOne({ username: q }).lean();
    const insensitive = exact || await User.findOne({ username: { $regex: `^${esc}$`, $options: 'i' } }).lean();
    return res.json({
      ok: true,
      db: mongoose.connection.name,
      collection: User.collection.name,
      username: q,
      foundExact: !!exact,
      foundInsensitive: !!insensitive,
      sample: insensitive ? { id: insensitive._id, username: insensitive.username, email: insensitive.email } : null,
    });
  } catch (err) {
    res.status(500).json({ error: 'Error de servidor' });
  }
});

app.listen(PORT, () => console.log(`API escuchando en http://localhost:${PORT}`));
