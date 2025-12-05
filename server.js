
const express = require('express');
const multer = require('multer');
const path = require('path');
const cors = require('cors');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const app = express();
const PORT = process.env.PORT || 3000;

// ====== CONFIG LOGIN (CAMBIA ESTO) ======
const ADMIN_USER = "admin";                       // usuario para login
// contraseña = 12345  (cámbiala si quieres)
const ADMIN_PASSWORD_HASH = bcrypt.hashSync("070822", 10);
const JWT_SECRET = "CAMBIA_ESTE_TEXTO_POR_ALGO_MAS_LARGO_Y_SECRETO";

// ====== MIDDLEWARE GENERAL ======
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ====== CARPETA UPLOADS ======
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// ====== MULTER (SUBIR AUDIO) ======
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, uuidv4() + ext);
  }
});

const allowedMimeTypes = [
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
  'audio/ogg'
];

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter: (req, file, cb) => {
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Tipo de archivo no permitido. Solo audio.'));
    }
  }
});

// ====== ESTÁTICOS (FRONTEND + AUDIO) ======
app.use('/uploads', express.static(uploadDir));
app.use(express.static(path.join(__dirname, 'public')));

// Ruta raíz -> index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ====== LOGIN (DEVUELVE TOKEN) ======
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;

  if (username !== ADMIN_USER) {
    return res.status(401).json({ error: 'Usuario incorrecto' });
  }

  const validPassword = await bcrypt.compare(password, ADMIN_PASSWORD_HASH);
  if (!validPassword) {
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }

  const token = jwt.sign({ user: ADMIN_USER }, JWT_SECRET, {
    expiresIn: '2h'
  });

  res.json({ token });
});

// Middleware para proteger rutas
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No autorizado' });

  const token = authHeader.split(' ')[1];
  try {
    jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido' });
  }
}

// ====== "BASE DE DATOS" EN MEMORIA ======
let tracks = [];

// Listar temas (público)
app.get('/api/tracks', (req, res) => {
  res.json(tracks);
});

// Subir tema (solo admin)
app.post('/api/upload', upload.single('track'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se recibió ningún archivo.' });
    }

    const { title, artist } = req.body;

    const track = {
      id: uuidv4(),
      title: title && title.trim() !== '' ? title.trim() : req.file.originalname,
      artist: artist && artist.trim() !== '' ? artist.trim() : 'Unknown',
      url: `/uploads/${req.file.filename}`,
      size: req.file.size,
      mimetype: req.file.mimetype,
      createdAt: new Date().toISOString()
    };

    tracks.unshift(track);

    res.status(201).json(track);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al subir el archivo.' });
  }
});

// Borrar tema (solo admin)
app.delete('/api/tracks/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const index = tracks.findIndex(t => t.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Tema no encontrado.' });
  }

  const track = tracks[index];
  const filePath = path.join(__dirname, track.url.replace(/^\//, ''));

  fs.unlink(filePath, err => {
    if (err) {
      console.error('Error borrando archivo:', err);
    }
  });

  tracks.splice(index, 1);
  res.json({ ok: true });
});

// ====== ARRANCAR SERVIDOR ======
app.listen(PORT, () => {
  console.log(`Servidor arrancado en http://localhost:${PORT}`);
});

