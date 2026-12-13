var startingLocation = window.location.pathname + window.location.search;

renderPage(startingLocation, true);

function renderPage(mypage, skipPush) {
  if (!mypage || typeof mypage !== 'string') return;
  var ipage = mypage.split('?')[0];

  if (ipage === 'home' || ipage === '#' || ipage === '/' || ipage === '') {
    if (!skipPush) {
      history.pushState({ page: 'home' }, null, '/');
    }
    ipage = 'home';
  } else if (!skipPush) {
    history.pushState({ page: mypage }, null, mypage);
  }

  $.get(ipage + '.ejs', function(contsy) {
    $('#mycontent').html(contsy);
  });
}

window.onpopstate = function(event) {
  if (event.state && event.state.page) {
    renderPage(event.state.page, true);
  }
};

jQuery.cachedScript = function(url, options) {
  return jQuery.ajax($.extend(options || {}, {
    dataType: 'script',
    cache: true,
    url: url
  }));
};

$.get('/menu', function(contsy) {
  $('#myasid').append(contsy);
});
