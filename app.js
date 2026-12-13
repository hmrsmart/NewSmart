require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const csrf = require('csurf');
const passport = require('passport');
const logger = require('morgan');
const pluralize = require('pluralize');

const pool = require('./db');
const indexRouter = require('./routes/index');
const authRouter = require('./routes/auth');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[Server] Uncaught Exception:', error);
});

// Session store: reuse shared PostgreSQL config when available
let store;
if (pool.hasPostgresConfig) {
  try {
    const pgSession = require('connect-pg-simple')(session);
    store = pool.pgConfig.connectionString
      ? new pgSession({ conString: pool.pgConfig.connectionString })
      : new pgSession({ conObject: pool.pgConfig });
  } catch (err) {
    console.warn('[AI Studio] PostgreSQL session store unavailable — using in-memory store:', err.message);
  }
}

// Optional PostGraphile endpoint when DATABASE_URL is configured
if (process.env.DATABASE_URL) {
  try {
    const { postgraphile } = require('postgraphile');
    app.use('/api', postgraphile(process.env.DATABASE_URL, 'public', {
      watchPg: true,
      graphiql: process.env.NODE_ENV !== 'production',
      enhanceGraphiql: process.env.NODE_ENV !== 'production',
      simpleCollections: 'both',
      appendPlugins: [require('@graphile-contrib/pg-simplify-inflector')],
    }));
  } catch (err) {
    console.warn('[AI Studio] PostGraphile disabled:', err.message);
  }
}

// View engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');
app.locals.pluralize = pluralize;

app.use(logger(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public'), { etag: true }));

const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
app.use(session({
  name: authRouter.SESSION_COOKIE_NAME,
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  rolling: false,
  cookie: {
    httpOnly: true,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    secure: 'auto',
  },
  ...(store ? { store } : {}),
}));

app.use((req, res, next) => {
  if (req.session && req.session.cookie) {
    req.session.cookie.sameSite = req.secure ? 'none' : 'lax';
    req.session.cookie.secure = Boolean(req.secure);
  }
  next();
});

app.use(csrf());
app.use(passport.authenticate('session'));

app.use((req, res, next) => {
  const msgs = req.session.messages || [];
  res.locals.messages = msgs;
  res.locals.hasMessages = msgs.length > 0;
  res.locals.csrfToken = req.csrfToken();
  res.locals.googleAuthEnabled = authRouter.isGoogleAuthEnabled;
  res.locals.allowedDomains = authRouter.allowedDomains;
  req.session.messages = [];
  next();
});

app.use('/', indexRouter);
app.use('/', authRouter);

// SPA fallback for GET requests
app.get('*', (req, res) => {
  if (!req.user) {
    return res.render('home');
  }
  res.locals.filter = null;
  return res.render('index', { user: req.user });
});

// 404 handler for unmatched non-GET routes
app.use((req, res) => {
  res.status(404).send('هذه الصفحة غير موجودة');
});

// Error handler (including CSRF errors)
app.use((err, req, res, next) => {
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({ error: 'Invalid or missing CSRF token' });
  }
  const status = err.status || 500;
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};
  res.status(status).render('error');
});

module.exports = app;
