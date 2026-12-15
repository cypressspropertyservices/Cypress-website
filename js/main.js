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

  /* Booking: js/booking.js runs the calendar. If online booking isn't switched on yet,
     it calls this, which embeds the old booking page from config.js (if any). */
  cfg.onBookingUnavailable = function () {
    var embed = document.getElementById("booking-embed");
    if (!embed || !cfg.bookingUrl) return;
    var frame = document.createElement("iframe");
    frame.src = cfg.bookingUrl;
    frame.title = "Book an inspection";
    frame.loading = "lazy";
    embed.innerHTML = "";
    embed.appendChild(frame);
    embed.classList.add("has-embed");
    var direct = document.getElementById("booking-direct");
    if (direct) {
      direct.href = cfg.bookingUrl;
      direct.hidden = false;
    }
  };

  /* Free trial form */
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
      if (!cfg.freeTrialFormEndpoint) {
        show("Online requests are not switched on yet. Please call or text " + cfg.phoneDisplay + " to book your free trial.", false);
        return;
      }
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = "Sending…";
      fetch(cfg.freeTrialFormEndpoint, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" }
      }).then(function (res) {
        if (!res.ok) throw new Error("bad status");
        form.reset();
        show("Thank you! We received your request and will confirm your free inspection within one business day.", true);
      }).catch(function () {
        show("Sorry, that didn't go through. Please try again, or call or text " + cfg.phoneDisplay + ".", false);
      }).then(function () {
        btn.disabled = false;
        btn.textContent = "Request my free inspection";
      });
    });
  }

  /* Photo slots: hide the placeholder label once a real photo loads, hide the logo box if no logo file yet */
  var slots = document.querySelectorAll(".brand-logo, .report-thumb");
  Array.prototype.forEach.call(slots, function (el) {
    var bg = getComputedStyle(el).backgroundImage;
    var m = bg && bg.match(/url\(["']?([^"')]+)["']?\)/);
    if (!m) return;
    var img = new Image();
    img.onload = function () { el.classList.add("has-photo"); };
    img.onerror = function () { el.classList.add("no-photo"); };
    img.src = m[1];
  });

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
