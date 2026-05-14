const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const sharp = require('sharp');
const crypto = require('crypto');
const pool = require('../db');
const { uploadFile } = require('../services/minio');

const router = express.Router();
const VALID_TYPES = ['pothole', 'crime', 'garbage', 'accident', 'lighting', 'other', 'flood'];

function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try { req.user = jwt.verify(header.slice(7), process.env.JWT_SECRET); } catch {}
  }
  next();
}

// POST /api/mobile/auth/signup
router.post('/auth/signup', async (req, res) => {
  const { email, password, full_name } = req.body || {};
  if (!email || !password || !full_name)
    return res.status(400).json({ error: 'email, password y full_name son requeridos' });
  if (password.length < 8)
    return res.status(400).json({ error: 'La contrasena debe tener al menos 8 caracteres' });
  // I2: email format validation
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRe.test(email))
    return res.status(400).json({ error: 'Correo no válido' });
  try {
    const { rows: ex } = await pool.query('SELECT id FROM profiles WHERE email = $1', [email]);
    if (ex.length) return res.status(409).json({ error: 'Este correo ya esta registrado' });
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO profiles (id, email, password_hash, full_name, role)
       VALUES (gen_random_uuid(), $1, $2, $3, 'user')
       RETURNING id, email, full_name, role`,
      [email, hash, full_name]
    );
    const user = rows[0];
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('[mobile]', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// GET /api/mobile/incidents
router.get('/incidents', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT id, tracking_id, type, severity, description,
             lat, lng, upvotes, downvotes, status, created_at, media_urls
      FROM incidents
      WHERE status != 'resolved' AND lat IS NOT NULL AND lng IS NOT NULL
      ORDER BY created_at DESC
      LIMIT 500
    `);
    res.json(rows);
  } catch (err) {
    console.error('[mobile]', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// POST /api/mobile/incidents
router.post('/incidents', optionalAuth, async (req, res) => {
  // I5: media_urls validation
  const { type, lat, lng } = req.body || {};
  const media_urls = Array.isArray(req.body?.media_urls) ? req.body.media_urls.slice(0, 10) : [];
  if (!type || lat == null || lng == null)
    return res.status(400).json({ error: 'type, lat y lng son requeridos' });
  if (!VALID_TYPES.includes(type))
    return res.status(400).json({ error: `type debe ser uno de: ${VALID_TYPES.join(', ')}` });
  // I3: lat/lng range validation
  const latN = parseFloat(lat), lngN = parseFloat(lng);
  if (isNaN(latN) || isNaN(lngN) || latN < -90 || latN > 90 || lngN < -180 || lngN > 180)
    return res.status(400).json({ error: 'Coordenadas no válidas' });
  try {
    // C2: crypto-based tracking_id (4 billion values)
    const tracking_id = `MC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const wkt = `POINT(${lngN} ${latN})`;
    const { rows } = await pool.query(
      `INSERT INTO incidents
         (tracking_id, type, severity, description, status,
          location, lat, lng, media_urls, is_anonymous, user_id)
       VALUES ($1, $2, 'medium', $3, 'pending',
               ST_GeomFromText($4, 4326), $5, $6, $7, $8, $9)
       RETURNING id, tracking_id, type, severity, status,
                 lat, lng, upvotes, downvotes, created_at, media_urls`,
      [tracking_id, type, `Reporte de ${type} en Puebla`,
       wkt, latN, lngN, media_urls, !req.user, req.user?.id ?? null]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('[mobile]', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// POST /api/mobile/incidents/:id/vote
router.post('/incidents/:id/vote', async (req, res) => {
  const { vote_type } = req.body || {};
  if (!['up', 'down'].includes(vote_type))
    return res.status(400).json({ error: 'vote_type debe ser "up" o "down"' });
  const col = vote_type === 'up' ? 'upvotes' : 'downvotes';
  try {
    const { rows } = await pool.query(
      `UPDATE incidents SET ${col} = ${col} + 1
       WHERE id = $1 RETURNING id, upvotes, downvotes`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Incidente no encontrado' });
    res.json(rows[0]);
  } catch (err) {
    console.error('[mobile]', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// POST /api/mobile/storage/upload
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post('/storage/upload', optionalAuth, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No se recibio archivo' });
  try {
    let { buffer, originalname, mimetype } = req.file;
    if (mimetype.startsWith('image/')) {
      buffer = await sharp(buffer)
        .resize({ width: 1920, withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer();
      originalname = originalname.replace(/\.[^.]+$/, '') + '.jpg';
      mimetype = 'image/jpeg';
    }
    const url = await uploadFile(buffer, originalname, mimetype);
    res.json({ url });
  } catch (err) {
    console.error('[mobile]', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;
