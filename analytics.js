// Google Analytics 4. Runs only on the live domain so previews and local tests don't count as visits.
(function () {
  if (!/(^|\.)carloslarellano\.com$/.test(location.hostname)) return;
  var id = 'G-X1STJ1GKVW';
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
})();
