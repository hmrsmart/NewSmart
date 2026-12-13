var startingLocation = window.location.pathname + window.location.search

//console.log(startingLocation)
renderPage(startingLocation)


function renderPage(mypage) {
 // if(typeof session === 'undefined' || session == null){
// console.log(myuser)
 arpage = mypage.split('?');
 ipage = arpage[0];
  //console.log(mypage);
  //console.log(ipage);
  
  if (ipage == "home" || ipage == "#" || ipage == "/") {
    history.pushState({ page: "home" }, null, "/")
    ipage = "home";
  } else {
    history.pushState({ page: mypage }, null, mypage)
  }
  //console.clear();
  $.get(ipage + '.ejs', function(contsy, status) {
  //console.log(contsy)
    $("#mycontent").html(contsy)
  })

}

// When someone uses the browser back/forward buttons
window.onpopstate = function(event) {
  renderPage(event.state.page)
}

jQuery.cachedScript = function(url, options) {

  // Allow user to set any option except for dataType, cache, and url
  options = $.extend(options || {}, {
    dataType: "script",
    cache: true,
    url: url
  });
  return jQuery.ajax(options);
};

  $.get('/menu', function(contsy) {
// items = JSON.parse(contsy)
//$.each(items, function(key, value) {
//    console.log(key, value);
//});
    $("#myasid").append(contsy)
   // $("#myasid").html(contsy)        
});
