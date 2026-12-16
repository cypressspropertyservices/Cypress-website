(function () {
  "use strict";
  var cfg = window.CYPRESS_CONFIG || {};

  /* Mobile menu */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* Complimentary inspection request form (complimentary-inspection.html) */
  var form = document.getElementById("trial-form");
  if (form) {
    var dateInput = form.querySelector('input[type="date"]');
    if (dateInput) {
      var t = new Date();
      t.setDate(t.getDate() + 1);
      var pad = function (n) { return (n < 10 ? "0" : "") + n; };
      dateInput.min = t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());
    }

    var status = document.getElementById("trial-status");
    var show = function (msg, ok) {
      status.textContent = msg;
      status.className = "form-status " + (ok ? "is-ok" : "is-error");
      status.hidden = false;
    };

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      var btn = form.querySelector('button[type="submit"]');
      var label = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Sending…";
      // Sent to the site's own backend (functions/api/free-trial.js): it emails the request
      // to the business and a receipt to the client. Nothing is put on the calendar.
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      fetch((cfg.bookingApi || "/api") + "/free-trial", {
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json", Accept: "application/json" }
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (j) {
          if (!res.ok || !j.ok) throw new Error(j.message || "");
          form.reset();
          show("Thank you! We received your request and emailed you a copy. We'll contact you within one business day to confirm your complimentary inspection. It isn't booked until we confirm.", true);
        });
      }).catch(function (err) {
        show((err && err.message ? err.message + " " : "Sorry, that didn't go through. ") + "You can also call or text " + cfg.phoneDisplay + ".", false);
      }).then(function () {
        btn.disabled = false;
        btn.textContent = label;
      });
    });
  }

  /* Photo slots: hide the placeholder label once a real photo loads, hide the logo box if no logo file yet */
  var slots = document.querySelectorAll(".report-thumb");
  Array.prototype.forEach.call(slots, function (el) {
    var bg = getComputedStyle(el).backgroundImage;
    var m = bg && bg.match(/url\(["']?([^"')]+)["']?\)/);
    if (!m) return;
    var img = new Image();
    img.onload = function () { el.classList.add("has-photo"); };
    img.onerror = function () { el.classList.add("no-photo"); };
    img.src = m[1];
  });

  /* Duplicate the photo reel so it loops seamlessly */
  var track = document.querySelector(".reel-track");
  if (track) track.innerHTML += track.innerHTML.replace(/<img /g, '<img aria-hidden="true" ');

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
