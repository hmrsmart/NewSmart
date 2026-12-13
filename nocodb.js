(async () => {
    try {
require('dotenv').config();

var createError = require('http-errors');
var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var session = require('express-session');
var csrf = require('csurf');
var passport = require('passport');
var logger = require('morgan');

process.on('uncaughtException', (error, origin) => {
    console.log('----- Uncaught exception -----')
    console.log(error)
    console.log('----- Exception origin -----')
    console.log(origin)
})

process.on('unhandledRejection', (reason, promise) => {
    console.log('----- Unhandled Rejection at -----')
    console.log(promise)
    console.log('----- Reason -----')
    console.log(reason)
})
const conObject = {
    user: process.env['POSRGRESQL_USER'],
    host: 'localhost',
    database: process.env['POSRGRESQL_DATABASE'],
    password: process.env['POSRGRESQL_PASSWORD'],
    port: process.env['POSRGRESQL_PORTPOSRGRESQL_USER'],
}

// session store and session config
const store = new (require('connect-pg-simple')(session))({
    conObject,
})

var indexRouter = require('./routes/index');
var authRouter = require('./routes/auth');

var app = express();

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.locals.pluralize = require('pluralize');

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'keyboard cat',
  resave: false, // don't save session if unmodified
  saveUninitialized: false, // don't create session until something stored
  store: store //new SQLiteStore({ db: 'sessions.db', dir: 'var/db' })
}));
app.use(csrf());
app.use(passport.authenticate('session'));
app.use(function(req, res, next) {
  var msgs = req.session.messages || [];
  res.locals.messages = msgs;
  res.locals.hasMessages = !! msgs.length;
  req.session.messages = [];
  next();
});
app.use(function(req, res, next) {
  res.locals.csrfToken = req.csrfToken();
  next();
});

const {Noco} = require("nocodb");    

app.use('/', indexRouter);
app.use('/', authRouter);
app.use(await Noco.init({}));

/* GET home page. */
app.get('*', function(req, res, next) {
  if (!req.user) { return res.render('home'); }
  next();
}, function(req, res, next) {
  res.locals.filter = null;
  //console.log('333--------  %o',req.body)
  res.render('index', { user: req.user });

});
// catch 404 and forward to error handler
app.use(function(req, res, next) {
res.status(500).send('هذه الصفحة غير موجودة');
  //next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};

  // render the error page
  res.status(err.status || 500);
  res.render('error');
});
    } catch(e) {
        console.log(e)
    }
})()