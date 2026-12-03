/* The drum beside the work list on the front page.
 *
 * Five faces on a CSS 3D cylinder, one per row of the list. It turns to the row
 * under the pointer or the keyboard focus; on a screen with no pointer, to the
 * row nearest the middle of the window. It moves only when that row changes.
 * The first time it comes into view it opens with a clip-path, once.
 * With prefers-reduced-motion it changes face without turning.
 */

(function () {
  "use strict";

  var list = document.getElementById("work-list");
  var view = document.querySelector(".drum-view");
  if (!list || !view || !window.IntersectionObserver) return;
  document.documentElement.classList.add("js-drum");

  var wheel = view.querySelector(".drum-wheel");
  var faces = Array.prototype.slice.call(wheel.children);
  var rows = Array.prototype.slice.call(list.children);
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var wide = window.matchMedia("(min-width: 64rem)");
  var STEP = 360 / faces.length;
  var current = -1, angle = 0, target = 0, raf = 0, last = 0, radius = 0;

  function layout() {
    radius = faces[0].offsetHeight / 2 / Math.tan(Math.PI / faces.length) + 6;
    faces.forEach(function (f, i) {
      f.style.transform = "rotateX(" + -i * STEP + "deg) translateZ(" + radius + "px)";
    });
    draw();
  }
  function draw() {
    wheel.style.transform = "translateZ(" + -radius + "px) rotateX(" + angle + "deg)";
  }
  function tick(now) {
    var dt = last ? Math.min(0.034, (now - last) / 1000) : 1 / 60;
    last = now;
    angle += (target - angle) * (1 - Math.exp(-8 * dt));
    if (Math.abs(target - angle) < 0.05) angle = target;
    draw();
    raf = angle === target ? 0 : requestAnimationFrame(tick);
  }
  function show(i) {
    if (i === current || i < 0) return;
    rows.forEach(function (r, k) { r.classList.toggle("is-on", k === i); });
    var turn = i * STEP - target;
    target += turn - 360 * Math.round(turn / 360);      // the short way round
    current = i;
    if (still.matches) { angle = target; draw(); return; }
    last = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  rows.forEach(function (row, i) {
    row.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") show(i); });
    row.addEventListener("focus", function () { show(i); });
  });

  /* no hover: follow the scroll position */
  var queued = false;
  function follow() {
    queued = false;
    if (wide.matches && window.matchMedia("(hover: hover)").matches) return;
    var line = window.innerHeight * 0.55, best = -1, gap = Infinity;
    rows.forEach(function (r, i) {
      var b = r.getBoundingClientRect(), d = Math.abs((b.top + b.bottom) / 2 - line);
      if (d < gap) { gap = d; best = i; }
    });
    show(best);
  }
  window.addEventListener("scroll", function () {
    if (!queued) { queued = true; requestAnimationFrame(follow); }
  }, { passive: true });
  window.addEventListener("resize", function () { layout(); follow(); });

  /* opens once */
  if (!still.matches && view.animate) {
    view.style.clipPath = "inset(46% 42% round 8px)";
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      view.style.clipPath = "";
      view.animate(
        [{ clipPath: "inset(46% 42% round 8px)" }, { clipPath: "inset(0 0 round 0)" }],
        { duration: 700, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
      );
    }, { threshold: 0.4 });
    io.observe(view.parentNode);
  }

  layout();
  show(0);
  angle = target; draw();
})();
