/* Small touches for the phlebotomist app: tap ripple on buttons. */
(function () {
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.btn, .big, .grid button'); if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(), s = document.createElement('span'); s.className = 'rip'; s.style.left = (e.clientX - r.left) + 'px'; s.style.top = (e.clientY - r.top) + 'px';
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative'; b.appendChild(s); setTimeout(function () { s.remove(); }, 650);
  }, { passive: true });
})();
