const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const FCM = require('fcm-node');
const { requireApiAuth } = require('./auth');
const pool = require('../db');

const router = express.Router();
const ensureLoggedIn = requireApiAuth;
const UPLOADS_ROOT = path.resolve(__dirname, '..', 'public', 'uploads');
const VIEWS_DIR = path.resolve(__dirname, '..', 'views');

const MENU_BY_USER = new Map([
  ['hmr761@uoitc.edu.iq', 'hr_menu.ejs'],
  ['hridha76@gmail.com', 'all_menu.ejs'],
]);

const ALLOWED_TABLES = new Set([
  'mailpdf',
  'salary_info',
  'emp_info',
  'leaves',
  'departments',
  'notifications',
]);

const ALLOWED_LEAVE_FIELDS = new Set([
  'leave-type',
  'leavetype',
  'reason',
  'days',
  'starting_at',
  'ending_on',
]);

const ALLOWED_EMP_FIELDS = new Set([
  'emp_name0', 'emp_name1', 'emp_name2', 'emp_name3', 'emp_name4',
  'emp_id', 'emp_dep', 'emp_type', 'emp_dat', 're_emp_dat', 'ret_dat',
  'job_indep', 'birth_dat', 'mar_status', 'religion', 'sex',
  'Email', 'mobile', 'address', 'hous_no', 'st_no', 'av_no',
  'salary', 'vac_credit', 'projects', 'rating',
]);

const serverKey = process.env.FCM_SERVER_KEY;
const fcm = serverKey ? new FCM(serverKey) : null;

// Track active SSE clients in a Map and clean up on close to avoid memory leaks
const sseClients = new Map();

const getUserFolderName = (req) => {
  const raw = (req.user && req.user.username ? req.user.username : 'guest').split('@')[0];
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_') || 'guest';
};

const resolveUserUploadDir = (req) => {
  const userDir = path.resolve(UPLOADS_ROOT, getUserFolderName(req));
  if (!userDir.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid upload directory');
  }
  return userDir;
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const destDir = resolveUserUploadDir(req);
      fs.mkdirSync(destDir, { recursive: true });
      cb(null, destDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const baseName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._\u0600-\u06FF -]/g, '_');
    cb(null, `${Date.now()}_${baseName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const safeJsonParse = (value) => {
  if (value && typeof value === 'object') return value;
  if (typeof value !== 'string') return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const sendEvent = async (payload, destination) => {
  const clientRes = sseClients.get(destination);
  if (!clientRes || !destination) return false;

  const serialized = JSON.stringify(payload);
  try {
    const notes = await pool.query(
      'INSERT INTO notifications (destination, data) VALUES ($1, $2) RETURNING id',
      [destination, serialized]
    );
    const id = (notes.rows && notes.rows[0] && notes.rows[0].id) || Date.now();
    clientRes.write(`data: ${JSON.stringify({ ...payload, id })}\n\n`);
    return true;
  } catch (err) {
    console.error('[SSE] Failed to dispatch notification:', err.message);
    return false;
  }
};

router.get('/menu', (req, res) => {
  if (!req.user) {
    return res.status(401).send('Unauthorized');
  }
  const page = MENU_BY_USER.get(req.user.username) || 'emp_menu.ejs';
  return res.sendFile(path.join(VIEWS_DIR, page));
});

router.get('/api/push', ensureLoggedIn, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Connection': 'keep-alive',
    'Cache-Control': 'no-cache',
  });

  const clientId = req.user.username;
  sseClients.set(clientId, res);

  req.on('close', () => {
    if (sseClients.get(clientId) === res) {
      sseClients.delete(clientId);
    }
  });
});

router.post('/api/test-push', ensureLoggedIn, asyncHandler(async (req, res) => {
  const targetId = req.body.id;
  if (!targetId) {
    return res.status(400).json({ error: 'Missing recipient id' });
  }
  const payload = {
    url: '1',
    icon: req.user.picture,
    name: req.user.name,
    title: 'عنوان الرسالة',
    body: 'مضمون الرسالة',
    time: new Date().toISOString(),
  };
  const sent = await sendEvent(payload, targetId);
  return res.status(200).json({ sent });
}));

router.post('/api/notifications', ensureLoggedIn, asyncHandler(async (req, res) => {
  const results = await pool.query(
    'SELECT * FROM notifications WHERE destination = $1 AND read = $2',
    [req.user.username, 0]
  );
  return res.status(200).json(results.rows);
}));

router.post('/api/postdata', ensureLoggedIn, asyncHandler(async (req, res) => {
  const table = req.body.tbname;
  if (!ALLOWED_TABLES.has(table)) {
    return res.status(400).json({ error: 'Invalid table name' });
  }
  const results = await pool.query(`SELECT * FROM ${table}`);
  return res.status(200).json(results.rows);
}));

router.post('/api/fcm', ensureLoggedIn, asyncHandler(async (req, res) => {
  const username = req.user.username;
  const rows = await pool.query('SELECT 1 FROM fcm_topics WHERE topic = $1', [username]);
  if (rows.rowCount === 0) {
    await pool.query('INSERT INTO fcm_topics (topic) VALUES ($1)', [username]);
  }

  if (fcm) {
    if (req.body.token) {
      fcm.subscribeToTopic([req.body.token], username, () => {});
    }
    fcm.send({
      to: `/topics/${username}`,
      notification: {
        title: `Message to ${username}`,
        body: `اهلا وسهلا ${req.user.name}`,
      },
      apns: {
        headers: { 'apns-priority': '5' },
        payload: { aps: { category: 'NEW_MESSAGE_CATEGORY' } },
      },
      data: {
        my_key: 'my value',
        my_another_key: 'my another value',
      },
    }, () => {});
  }

  return res.sendStatus(200);
}));

router.post('/api/get-data', ensureLoggedIn, asyncHandler(async (req, res) => {
  const { tbl, id } = req.body;
  const username = req.user.username;

  let queryText;
  let params = [];

  switch (String(tbl)) {
    case '0':
      queryText = 'SELECT * FROM mailpdf WHERE to_id = $1';
      params = [username];
      break;
    case '1':
      queryText = 'SELECT * FROM salary_info';
      break;
    case '2':
      queryText = 'SELECT * FROM salary_info WHERE emp_no = $1';
      params = [id];
      break;
    case '3':
      queryText = 'SELECT * FROM emp_info';
      break;
    case '4':
      if (!id) return res.status(400).send('Not found');
      queryText = 'SELECT * FROM emp_info WHERE emp_no = $1';
      params = [id];
      break;
    case '5':
      queryText = 'SELECT * FROM mailpdf WHERE id = $1 AND to_id = $2';
      params = [id, username];
      break;
    case '6':
      queryText = 'SELECT * FROM leaves WHERE employee = $1';
      params = [username];
      break;
    case '7':
      queryText = 'SELECT * FROM leaves WHERE id = $1';
      params = [id];
      break;
    case '8':
      queryText = 'SELECT * FROM notifications WHERE id = $1 AND destination = $2';
      params = [id, username];
      break;
    case '9':
      queryText = 'SELECT * FROM salary_info WHERE username = $1';
      params = [username];
      break;
    case '10':
      queryText = 'SELECT * FROM departments';
      break;
    case '999':
      queryText = 'SELECT * FROM leaves';
      break;
    default:
      return res.status(400).json({ error: 'Invalid query type' });
  }

  const results = await pool.query(queryText, params);
  return res.status(200).json(results.rows);
}));

router.post('/api/in-data', ensureLoggedIn, asyncHandler(async (req, res) => {
  if (String(req.body.tbl) !== '14') {
    return res.status(400).json({ error: 'Invalid insert type' });
  }

  const data = safeJsonParse(req.body.dat);
  if (!data) {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }

  const entries = Object.entries(data).filter(([key]) => ALLOWED_LEAVE_FIELDS.has(key));
  if (entries.length === 0) {
    return res.status(200).send('لا يوجد تحديث');
  }

  const columns = ['"employee"', ...entries.map(([key]) => `"${key}"`)];
  const values = [req.user.username, ...entries.map(([, val]) => val)];
  const placeholders = values.map((_, idx) => `$${idx + 1}`);

  const leaves = await pool.query(
    `INSERT INTO leaves (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING id, time_added, days, starting_at, reason`,
    values
  );

  const leaveRow = leaves.rows && leaves.rows[0];
  if (leaveRow && req.user.department_id != null) {
    const dept = await pool.query(
      'SELECT manager FROM departments WHERE department_id = $1',
      [req.user.department_id]
    );
    const manager = dept.rows && dept.rows[0] && dept.rows[0].manager;
    if (manager) {
      await sendEvent({
        url: leaveRow.id,
        icon: req.user.picture,
        name: req.user.name,
        title: 'طلب اجازة',
        body: '',
        time: leaveRow.time_added,
        days: leaveRow.days,
        startingat: leaveRow.starting_at,
        reason: leaveRow.reason,
      }, manager);
    }
  }

  return res.status(200).send('تم تحديث البيانات');
}));

router.post('/api/up-data', ensureLoggedIn, asyncHandler(async (req, res) => {
  const { tbl, id, myid, dis, days } = req.body;

  switch (String(tbl)) {
    case '1': {
      const results = await pool.query('SELECT * FROM salary_info');
      return res.status(200).json(results.rows);
    }
    case '2': {
      const data = safeJsonParse(req.body.dat);
      if (!data) return res.status(400).json({ error: 'Invalid JSON payload' });
      const entries = Object.entries(data).filter(([key]) => ALLOWED_EMP_FIELDS.has(key));
      if (entries.length === 0) {
        return res.status(200).send('لا يوجد تحديث');
      }
      const sets = entries.map(([key], idx) => `"${key}" = $${idx + 1}`);
      const values = [...entries.map(([, val]) => val), id];
      await pool.query(
        `UPDATE emp_info SET ${sets.join(', ')} WHERE emp_no = $${values.length}`,
        values
      );
      return res.status(200).send('تم تحديث البيانات');
    }
    case '3': {
      const results = await pool.query('SELECT * FROM emp_info');
      return res.status(200).json(results.rows);
    }
    case '4': {
      const results = await pool.query('SELECT * FROM emp_info WHERE emp_no = $1', [id]);
      return res.status(200).json(results.rows);
    }
    case '5': {
      const leaves = await pool.query('SELECT * FROM leaves WHERE id = $1', [id]);
      const leaveRow = leaves.rows && leaves.rows[0];
      const decision = Number(dis);
      const dayCount = Number(days);
      const element = { id: req.user.username, action: decision, time: new Date().toISOString() };

      if (decision === 1 && dayCount > Number(req.user.permission || 0)) {
        await pool.query(
          'UPDATE leaves SET actions = array_append(actions, $1) WHERE id = $2',
          [element, id]
        );
        if (leaveRow && req.user.department_id != null) {
          const dept = await pool.query(
            'SELECT manager FROM departments WHERE department_id = $1',
            [req.user.department_id]
          );
          const manager = dept.rows && dept.rows[0] && dept.rows[0].manager;
          if (manager) {
            await sendEvent({
              url: id,
              icon: req.user.picture,
              name: req.user.name,
              title: `طلب اجازة  ${leaveRow.employee}`,
              time: leaveRow.time_added,
              days: leaveRow.days,
              startingat: leaveRow.starting_at,
              body: leaveRow.reason,
            }, manager);
          }
        }
      } else {
        await pool.query(
          'UPDATE leaves SET action = $1, actions = array_append(actions, $2) WHERE id = $3',
          [decision, element, id]
        );
      }
      return res.status(200).send('تم تحديث البيانات');
    }
    case '6': {
      await pool.query(
        'UPDATE notifications SET read = $1 WHERE id = $2 AND destination = $3',
        [1, id, req.user.username]
      );
      return res.status(200).send('تم تحديث البيانات');
    }
    case '7': {
      await pool.query('UPDATE emp_info SET username = $1 WHERE id = $2', [req.user.username, myid]);
      await pool.query('UPDATE users SET linked = $1 WHERE username = $2', [1, req.user.username]);
      return res.status(200).send('تم تحديث البيانات');
    }
    default:
      return res.status(400).json({ error: 'Invalid update type' });
  }
}));

router.post('/api/upload', ensureLoggedIn, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  return res.status(200).send(req.file.filename);
});

router.post('/api/dupload', ensureLoggedIn, (req, res) => {
  const rawName = req.body.name;
  if (typeof rawName !== 'string' || !rawName) {
    return res.status(400).json({ error: 'Missing file name' });
  }
  const userDir = resolveUserUploadDir(req);
  const filePath = path.resolve(userDir, path.basename(rawName));
  if (!filePath.startsWith(userDir + path.sep)) {
    return res.status(400).json({ error: 'Invalid file path' });
  }
  fs.unlink(filePath, (err) => {
    if (err) {
      if (err.code === 'ENOENT') {
        return res.status(404).json({ error: 'File not found' });
      }
      return res.status(500).json({ error: 'Failed to delete file' });
    }
    return res.status(200).send('file deleted successfully');
  });
});

router.post('/api/search', ensureLoggedIn, asyncHandler(async (req, res) => {
  const search = `${req.body.search || ''}%`;
  const results = await pool.query(
    'SELECT emp_nam AS label, emp_no AS value FROM emp_info WHERE emp_nam LIKE $1',
    [search]
  );
  return res.status(200).json(results.rows);
}));

router.post('/api/sendbook', ensureLoggedIn, asyncHandler(async (req, res) => {
  const { to_id, subject, attachs } = req.body;
  await pool.query(
    'INSERT INTO mailpdf (to_id, subject, attachments, from_name, from_id) VALUES ($1, $2, $3, $4, $5)',
    [to_id, subject, attachs, req.user.name, req.user.username]
  );
  return res.status(200).send('تم ارسال الكتاب');
}));

router.get('/api/links', ensureLoggedIn, asyncHandler(async (req, res) => {
  const term = `${req.query.term || ''}%`;
  const results = await pool.query(
    'SELECT emp_nam AS label, id AS value FROM emp_info WHERE emp_nam LIKE $1',
    [term]
  );
  return res.json(results.rows);
}));

router.get('/', (req, res) => {
  if (!req.user) {
    return res.render('home');
  }
  res.locals.filter = null;
  return res.render('index', { user: req.user });
});

module.exports = router;
