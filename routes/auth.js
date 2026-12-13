const express = require('express');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20');
const pool = require('../db');

const SESSION_COOKIE_NAME = 'smartcity.sid';
const GOOGLE_PROVIDER = 'https://accounts.google.com';

const hasGoogleOAuth = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

const allowedDomains = (process.env.GOOGLE_ALLOWED_DOMAIN || '')
  .split(',')
  .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
  .filter(Boolean);

// Fallback in-memory account directory when PostgreSQL is not configured.
// Accounts are only created after Google verifies the user's identity via OAuth 2.0.
const memoryUsersBySubject = new Map();
let nextMemoryUserId = 1;

const getSafeRedirect = (target) => {
  if (typeof target !== 'string') return '/';
  const trimmed = target.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return '/';
  }
  return trimmed;
};

const isAllowedEmailDomain = (email) => {
  if (allowedDomains.length === 0) return true;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const domain = parts[1].toLowerCase();
  return allowedDomains.includes(domain);
};

const toSessionUser = (user) => ({
  id: user.id,
  username: user.username || user.email,
  email: user.email || user.username,
  name: user.name || '',
  picture: user.picture || '',
  department_id: user.department_id ?? null,
  permission: user.permission ?? 0,
  linked: user.linked ?? 1,
});

const getSessionCookieOptions = (req) => ({
  path: '/',
  httpOnly: true,
  sameSite: req.secure ? 'none' : 'lax',
  secure: Boolean(req.secure),
});

if (hasGoogleOAuth) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || '/oauth2/redirect/google',
    proxy: true,
    scope: ['openid', 'profile', 'email'],
    state: true,
  }, async (accessToken, refreshToken, profile, cb) => {
    try {
      const rawEmail = profile.emails && profile.emails[0] ? profile.emails[0].value : '';
      const email = rawEmail.trim().toLowerCase();
      if (!email) {
        return cb(null, false, { message: 'لم يتم العثور على بريد إلكتروني في حساب Google.' });
      }

      const emailVerified = Boolean(
        profile._json &&
        (profile._json.email_verified === true || profile._json.email_verified === 'true')
      );
      if (!emailVerified) {
        return cb(null, false, { message: 'يرجى تأكيد بريدك الإلكتروني في Google قبل تسجيل الدخول.' });
      }

      if (!isAllowedEmailDomain(email)) {
        return cb(null, false, {
          message: `يُسمح بتسجيل الدخول فقط عبر النطاق الرسمي (${allowedDomains.join(', ')}).`,
        });
      }

      const displayName = (profile.displayName || email.split('@')[0]).trim();
      const picture = profile.photos && profile.photos[0] ? profile.photos[0].value : '';

      // When PostgreSQL is unavailable, store verified Google accounts in memory for this runtime.
      if (!pool.hasPostgresConfig) {
        let user = memoryUsersBySubject.get(profile.id);
        if (!user) {
          user = {
            id: nextMemoryUserId++,
            name: displayName,
            email,
            username: email,
            picture,
            department_id: null,
            permission: 0,
            linked: 1,
          };
          memoryUsersBySubject.set(profile.id, user);
        } else {
          user.name = displayName;
          user.email = email;
          user.username = email;
          user.picture = picture;
        }
        return cb(null, user);
      }

      const credResult = await pool.query(
        'SELECT user_id FROM federated_credentials WHERE provider = $1 AND subject = $2',
        [GOOGLE_PROVIDER, profile.id]
      );

      if (credResult.rowCount === 0) {
        const userResult = await pool.query(
          'INSERT INTO users (name, email, picture, username) VALUES ($1, $2, $3, $4) RETURNING id',
          [displayName, email, picture, email]
        );
        const id = userResult.rows[0] && userResult.rows[0].id;
        if (!id) {
          return cb(null, false, { message: 'تعذر إنشاء حساب المستخدم.' });
        }

        await pool.query(
          'INSERT INTO federated_credentials (user_id, provider, subject) VALUES ($1, $2, $3)',
          [id, GOOGLE_PROVIDER, profile.id]
        );

        const keyId = `${email}_${Date.now()}`;
        await pool.query(
          'INSERT INTO push_service (username, key) VALUES ($1, $2)',
          [email, keyId]
        );

        return cb(null, {
          id,
          name: displayName,
          email,
          username: email,
          picture,
          department_id: null,
          permission: 0,
          linked: 1,
        });
      }

      const userResult = await pool.query(
        'SELECT id, name, email, username, picture, department_id, permission, linked FROM users WHERE id = $1',
        [credResult.rows[0].user_id]
      );
      if (userResult.rowCount === 0) {
        return cb(null, false, { message: 'الحساب المرتبط غير موجود.' });
      }
      return cb(null, userResult.rows[0]);
    } catch (err) {
      return cb(err);
    }
  }));
} else {
  console.warn('[AI Studio] GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET not set — Google OAuth disabled');
}

passport.serializeUser((user, cb) => {
  process.nextTick(() => cb(null, toSessionUser(user)));
});

passport.deserializeUser((user, cb) => {
  process.nextTick(() => cb(null, user));
});

const requireApiAuth = (req, res, next) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return next();
  }
  return res.status(401).json({ error: 'Authentication required' });
};

const requirePageAuth = (req, res, next) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return next();
  }
  if (req.session) {
    req.session.returnTo = getSafeRedirect(req.originalUrl);
  }
  return res.redirect('/login');
};

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.user) {
    return res.redirect('/');
  }
  return res.render('login');
});

router.get('/auth/me', (req, res) => {
  if (!req.user) {
    return res.status(200).json({
      authenticated: false,
      googleAuthEnabled: hasGoogleOAuth,
      user: null,
    });
  }
  return res.status(200).json({
    authenticated: true,
    googleAuthEnabled: hasGoogleOAuth,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email || req.user.username,
      username: req.user.username,
      picture: req.user.picture,
    },
  });
});

router.get('/login/federated/google', (req, res, next) => {
  if (!hasGoogleOAuth) {
    if (req.session) {
      req.session.messages = [
        'لم يتم إعداد تسجيل الدخول عبر Google بعد. يرجى ضبط متغيري GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET.',
      ];
    }
    return res.redirect('/login');
  }
  if (req.session && req.query.next) {
    req.session.returnTo = getSafeRedirect(req.query.next);
  }
  return passport.authenticate('google', { prompt: 'select_account' })(req, res, next);
});

router.get('/oauth2/redirect/google', (req, res, next) => {
  if (!hasGoogleOAuth) {
    return res.redirect('/login');
  }

  passport.authenticate('google', (err, user, info) => {
    if (err) {
      console.error('[Auth] Google OAuth error:', err.message);
      if (req.session) {
        req.session.messages = ['حدث خطأ أثناء تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.'];
      }
      return res.redirect('/login');
    }

    if (!user) {
      const msg = (info && info.message) || 'تم إلغاء تسجيل الدخول أو تعذر التحقق من حساب Google.';
      if (req.session) {
        req.session.messages = [msg];
      }
      return res.redirect('/login');
    }

    const returnTo = getSafeRedirect(req.session && req.session.returnTo);

    // Regenerate session ID after successful authentication to prevent session fixation.
    const finalizeLogin = () => {
      req.logIn(user, (loginErr) => {
        if (loginErr) {
          console.error('[Auth] Session login error:', loginErr.message);
          return next(loginErr);
        }
        return res.redirect(returnTo);
      });
    };

    if (req.session && typeof req.session.regenerate === 'function') {
      return req.session.regenerate((regenErr) => {
        if (regenErr) {
          return next(regenErr);
        }
        return finalizeLogin();
      });
    }
    return finalizeLogin();
  })(req, res, next);
});

router.post('/logout', (req, res) => {
  const clearAndRedirect = () => {
    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
    return res.redirect('/login');
  };

  const finishLogout = () => {
    if (req.session && typeof req.session.destroy === 'function') {
      return req.session.destroy(clearAndRedirect);
    }
    return clearAndRedirect();
  };

  if (typeof req.logout === 'function') {
    if (req.logout.length > 0) {
      return req.logout(finishLogout);
    }
    req.logout();
  }
  return finishLogout();
});

router.SESSION_COOKIE_NAME = SESSION_COOKIE_NAME;
router.isGoogleAuthEnabled = hasGoogleOAuth;
router.allowedDomains = allowedDomains;
router.requireApiAuth = requireApiAuth;
router.requirePageAuth = requirePageAuth;
router.getSessionCookieOptions = getSessionCookieOptions;

module.exports = router;
