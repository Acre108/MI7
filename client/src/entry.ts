const params = new URLSearchParams(location.search);
if (['pebble', 'showroom', 'settle', 'debug'].some(key => params.has(key))) {
  document.title = 'Pebble Court';
  void import('./main');
} else {
  void import('./duty/desk');
}
