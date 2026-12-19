const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('./db');
const { signToken, requireAuth } = require('./auth');
const { computeMatch } = require('./matching');

const router = express.Router();

const PROFILE_FIELDS = [
  'age', 'gender', 'city', 'bio', 'budget_min', 'budget_max', 'move_in_date',
  'occupation', 'has_room', 'sleep_schedule', 'cleanliness', 'smoking',
  'drinking', 'pets', 'guests', 'noise', 'interests',
];

const emailOk = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// ---------- AUTH ----------
router.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !name.trim()) return res.status(400).json({ error: 'Name is required' });
    if (!emailOk(email)) return res.status(400).json({ error: 'Valid email is required' });
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, LOWER($2), $3) RETURNING id, name, email',
      [name.trim(), email.trim(), hash]
    );
    await pool.query('INSERT INTO profiles (user_id) VALUES ($1)', [rows[0].id]);
    res.json({ token: signToken(rows[0]), user: rows[0] });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email already registered' });
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!emailOk(email) || !password) return res.status(400).json({ error: 'Email and password required' });
    const { rows } = await pool.query('SELECT * FROM users WHERE email = LOWER($1)', [email.trim()]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ token: signToken(user), user: { id: user.id, name: user.name, email: user.email } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- PROFILE ----------
router.get('/profile', requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, p.* FROM users u
     JOIN profiles p ON p.user_id = u.id WHERE u.id = $1`,
    [req.user.id]
  );
  res.json(rows[0] || null);
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const values = [];
    const sets = [];
    for (const f of PROFILE_FIELDS) {
      if (body[f] === undefined) continue;
      let v = body[f];
      if (v === '') v = null;
      if (f === 'interests') {
        v = Array.isArray(v) ? v.map((s) => String(s).trim()).filter(Boolean).slice(0, 15) : [];
      }
      if (f === 'bio' && v) v = String(v).slice(0, 500);
      values.push(v);
      sets.push(`${f} = $${values.length}`);
    }
    if (body.name && body.name.trim()) {
      await pool.query('UPDATE users SET name = $1 WHERE id = $2', [body.name.trim(), req.user.id]);
    }
    if (sets.length) {
      values.push(req.user.id);
      await pool.query(
        `UPDATE profiles SET ${sets.join(', ')}, updated_at = NOW() WHERE user_id = $${values.length}`,
        values
      );
    }
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(400).json({ error: 'Could not save profile. Check the values.' });
  }
});

// ---------- MATCHES ----------
router.get('/matches', requireAuth, async (req, res) => {
  try {
    const meQ = await pool.query('SELECT * FROM profiles WHERE user_id = $1', [req.user.id]);
    const me = meQ.rows[0];
    if (!me || !me.city) {
      return res.status(400).json({ error: 'Complete your profile first (city is required)' });
    }
    const { city, max_budget, has_room } = req.query;
    const params = [req.user.id];
    let where = `u.id <> $1 AND p.city IS NOT NULL AND LOWER(p.city) = LOWER($2)`;
    params.push(city || me.city);
    if (max_budget) {
      params.push(parseInt(max_budget, 10) || 0);
      where += ` AND (p.budget_min IS NULL OR p.budget_min <= $${params.length})`;
    }
    if (has_room === 'true' || has_room === 'false') {
      params.push(has_room === 'true');
      where += ` AND p.has_room = $${params.length}`;
    }
    const { rows } = await pool.query(
      `SELECT u.id, u.name, p.*,
        (SELECT status FROM connections c
          WHERE (c.from_user = $1 AND c.to_user = u.id) OR (c.from_user = u.id AND c.to_user = $1)
          ORDER BY c.id DESC LIMIT 1) AS connection_status
       FROM users u JOIN profiles p ON p.user_id = u.id
       WHERE ${where}`,
      params
    );
    const results = rows
      .map((r) => {
        const { score, breakdown } = computeMatch(me, r);
        const { user_id, updated_at, ...pub } = r;
        return { ...pub, score, breakdown };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 50);
    res.json(results);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- CONNECTIONS ----------
router.post('/connections', requireAuth, async (req, res) => {
  try {
    const to = parseInt(req.body && req.body.to_user, 10);
    if (!to || to === req.user.id) return res.status(400).json({ error: 'Invalid user' });
    const exists = await pool.query('SELECT 1 FROM users WHERE id = $1', [to]);
    if (!exists.rowCount) return res.status(404).json({ error: 'User not found' });
    // If the other person already sent us a request, accept it (mutual interest)
    const reverse = await pool.query(
      `SELECT id, status FROM connections WHERE from_user = $1 AND to_user = $2`,
      [to, req.user.id]
    );
    if (reverse.rowCount) {
      await pool.query(`UPDATE connections SET status = 'accepted' WHERE id = $1`, [reverse.rows[0].id]);
      return res.json({ status: 'accepted' });
    }
    await pool.query(
      `INSERT INTO connections (from_user, to_user) VALUES ($1, $2)
       ON CONFLICT (from_user, to_user) DO NOTHING`,
      [req.user.id, to]
    );
    res.json({ status: 'pending' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/connections', requireAuth, async (req, res) => {
  const me = req.user.id;
  const { rows } = await pool.query(
    `SELECT c.id, c.status, c.created_at,
            (c.from_user = $1) AS sent_by_me,
            u.id AS other_id, u.name AS other_name, p.city, p.occupation, p.budget_min, p.budget_max
     FROM connections c
     JOIN users u ON u.id = CASE WHEN c.from_user = $1 THEN c.to_user ELSE c.from_user END
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE (c.from_user = $1 OR c.to_user = $1) AND c.status <> 'declined'
     ORDER BY c.created_at DESC`,
    [me]
  );
  res.json(rows);
});

router.put('/connections/:id', requireAuth, async (req, res) => {
  const status = req.body && req.body.status;
  if (!['accepted', 'declined'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const { rowCount } = await pool.query(
    `UPDATE connections SET status = $1 WHERE id = $2 AND to_user = $3 AND status = 'pending'`,
    [status, req.params.id, req.user.id]
  );
  if (!rowCount) return res.status(404).json({ error: 'Request not found' });
  res.json({ ok: true });
});

// ---------- MESSAGES (only between accepted connections) ----------
async function areConnected(a, b) {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM connections WHERE status = 'accepted'
     AND ((from_user = $1 AND to_user = $2) OR (from_user = $2 AND to_user = $1))`,
    [a, b]
  );
  return rowCount > 0;
}

router.get('/messages/:userId', requireAuth, async (req, res) => {
  const other = parseInt(req.params.userId, 10);
  if (!other || !(await areConnected(req.user.id, other))) {
    return res.status(403).json({ error: 'You can chat only after a request is accepted' });
  }
  const { rows } = await pool.query(
    `SELECT id, from_user, to_user, body, created_at FROM messages
     WHERE (from_user = $1 AND to_user = $2) OR (from_user = $2 AND to_user = $1)
     ORDER BY created_at ASC LIMIT 300`,
    [req.user.id, other]
  );
  res.json(rows);
});

router.post('/messages/:userId', requireAuth, async (req, res) => {
  const other = parseInt(req.params.userId, 10);
  const body = ((req.body && req.body.body) || '').toString().trim();
  if (!body) return res.status(400).json({ error: 'Message is empty' });
  if (body.length > 1000) return res.status(400).json({ error: 'Message too long' });
  if (!other || !(await areConnected(req.user.id, other))) {
    return res.status(403).json({ error: 'You can chat only after a request is accepted' });
  }
  const { rows } = await pool.query(
    `INSERT INTO messages (from_user, to_user, body) VALUES ($1, $2, $3)
     RETURNING id, from_user, to_user, body, created_at`,
    [req.user.id, other, body]
  );
  res.json(rows[0]);
});

module.exports = router;
