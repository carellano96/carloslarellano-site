// Projects page: expand and collapse the full-page screenshot frames.
document.querySelectorAll('.shot-toggle').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var view = document.getElementById(btn.getAttribute('aria-controls'));
    var frame = btn.closest('.cs-frame');
    var open = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!open));
    btn.textContent = open ? 'Show full page' : 'Collapse';
    view.classList.toggle('is-open', !open);
    frame.classList.toggle('is-open', !open);
    if (open) frame.scrollIntoView({ block: 'nearest' });
  });
});
