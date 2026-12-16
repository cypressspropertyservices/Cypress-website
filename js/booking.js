/*
 * Cypress booking calendar.
 * Homepage: #booking-app inside the Schedule section (pick a time, fill the form, confirm).
 * booking.html: #manage-app (see, reschedule or cancel a booking from the email link).
 * Talks to the Cloudflare Pages Functions in /functions/api.
 */
(function () {
  "use strict";
  var cfg = window.CYPRESS_CONFIG || {};
  var API = (cfg.bookingApi || "/api").replace(/\/+$/, "");
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function api(path, body) {
    var opts = body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {};
    return fetch(API + path, opts).then(function (res) {
      return res.json().catch(function () { return { ok: false }; }).then(function (j) {
        j = j || {};
        j.httpStatus = res.status;
        return j;
      });
    }, function () { return { ok: false, httpStatus: 0 }; });
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(y, m, d) { return y + "-" + pad(m) + "-" + pad(d); }
  function parse(s) { var p = s.split("-"); return { y: +p[0], m: +p[1], d: +p[2] }; }
  function daysIn(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  function fmt(iso, tz, opts) {
    var o = { timeZone: tz };
    for (var k in opts) o[k] = opts[k];
    return new Intl.DateTimeFormat("en-US", o).format(new Date(iso));
  }
  function fmtTime(iso, tz) { return fmt(iso, tz, { hour: "numeric", minute: "2-digit" }); }
  function fmtDay(key) {
    var p = parse(key);
    return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" })
      .format(new Date(Date.UTC(p.y, p.m - 1, p.d)));
  }
  function fmtWhen(iso, tz) {
    return fmt(iso, tz, { weekday: "long", month: "long", day: "numeric" }) + " at " + fmt(iso, tz, { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  }

  var ICON_CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  var ICON_CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  var ICON_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>';

  /*
   * Date and time picker.
   * opts: { exclude: {id, t}, onPick: function (iso), initial: {settings, slots} }
   */
  function Picker(root, opts) {
    this.root = root;
    this.opts = opts || {};
    this.cache = {};
    this.settings = null;
    this.selectedDate = null;
  }

  Picker.prototype.load = function (from, to) {
    var key = from + "_" + to;
    if (this.cache[key]) return Promise.resolve(this.cache[key]);
    var q = "?from=" + from + "&to=" + to;
    if (this.opts.exclude) q += "&exclude=" + encodeURIComponent(this.opts.exclude.id) + "&t=" + encodeURIComponent(this.opts.exclude.t);
    var self = this;
    return api("/availability" + q).then(function (j) {
      if (j.ok) self.cache[key] = j;
      return j;
    });
  };

  Picker.prototype.monthRange = function (y, m) {
    var s = this.settings;
    var from = ymd(y, m, 1), to = ymd(y, m, daysIn(y, m));
    if (from < s.firstDate) from = s.firstDate;
    if (to > s.lastDate) to = s.lastDate;
    return { from: from, to: to };
  };

  /* Loads the first month, skipping ahead once if it has no open times. Resolves false if booking is unavailable. */
  Picker.prototype.start = function () {
    var self = this;
    return api("/availability").then(function (j) {
      if (!j.ok) return j;
      self.settings = j.settings;
      var f = parse(j.settings.firstDate);
      self.year = f.y; self.month = f.m;
      var r = self.monthRange(f.y, f.m);
      return self.load(r.from, r.to).then(function (mj) {
        if (!mj.ok) return mj;
        if (!Object.keys(mj.slots).length && self.canGo(1)) {
          self.shift(1, true);
          var r2 = self.monthRange(self.year, self.month);
          return self.load(r2.from, r2.to);
        }
        return mj;
      });
    }).then(function (j) {
      if (j.ok) self.render(true);
      return j;
    });
  };

  Picker.prototype.canGo = function (dir) {
    var s = this.settings;
    var y = this.year, m = this.month + dir;
    if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
    var first = ymd(y, m, 1), last = ymd(y, m, daysIn(y, m));
    return last >= s.firstDate && first <= s.lastDate;
  };

  Picker.prototype.shift = function (dir, quiet) {
    if (!this.canGo(dir)) return;
    this.month += dir;
    if (this.month < 1) { this.month = 12; this.year--; }
    if (this.month > 12) { this.month = 1; this.year++; }
    this.selectedDate = null;
    if (!quiet) this.render(true);
  };

  Picker.prototype.render = function (autoSelect) {
    var self = this, s = this.settings;
    var r = this.monthRange(this.year, this.month);
    var cached = this.cache[r.from + "_" + r.to];
    var monthName = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(Date.UTC(this.year, this.month - 1, 1)));

    if (!this.root.querySelector(".bk-pick")) {
      this.root.innerHTML =
        '<div class="bk-pick">' +
          '<div class="bk-cal">' +
            '<div class="bk-cal-nav">' +
              '<button type="button" class="bk-nav-btn" data-dir="-1" aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>' +
              '<h4 class="bk-month" aria-live="polite"></h4>' +
              '<button type="button" class="bk-nav-btn" data-dir="1" aria-label="Next month"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>' +
            '</div>' +
            '<div class="bk-weekdays" aria-hidden="true">' + WEEKDAYS.map(function (w) { return "<span>" + w.charAt(0) + "<span class=\"bk-wd-rest\">" + w.slice(1) + "</span></span>"; }).join("") + "</div>" +
            '<div class="bk-days"></div>' +
          "</div>" +
          '<div class="bk-times" aria-live="polite"></div>' +
        "</div>";
      this.root.addEventListener("click", function (e) {
        var nav = e.target.closest(".bk-nav-btn");
        if (nav && !nav.disabled) { self.shift(+nav.getAttribute("data-dir")); return; }
        var day = e.target.closest(".bk-day");
        if (day && !day.disabled) { self.selectedDate = day.getAttribute("data-date"); self.render(false); self.focusTimes(); return; }
        var time = e.target.closest(".bk-time");
        if (time && self.opts.onPick) self.opts.onPick(time.getAttribute("data-start"));
      });
    }

    this.root.querySelector(".bk-month").textContent = monthName;
    this.root.querySelector('[data-dir="-1"]').disabled = !this.canGo(-1);
    this.root.querySelector('[data-dir="1"]').disabled = !this.canGo(1);

    var daysEl = this.root.querySelector(".bk-days");
    var timesEl = this.root.querySelector(".bk-times");

    if (!cached) {
      daysEl.innerHTML = '<div class="bk-loading">Loading open times…</div>';
      timesEl.innerHTML = "";
      this.load(r.from, r.to).then(function (j) {
        if (j.ok) self.render(true);
        else daysEl.innerHTML = '<div class="bk-loading">' + esc(j.message || "Couldn't load the calendar.") + ' <button type="button" class="bk-link bk-retry">Try again</button></div>';
        var retry = daysEl.querySelector(".bk-retry");
        if (retry) retry.addEventListener("click", function () { self.render(true); });
      });
      return;
    }

    var slots = cached.slots;
    if (autoSelect && !this.selectedDate) {
      var keys = Object.keys(slots).sort();
      if (keys.length) this.selectedDate = keys[0];
    }

    var firstDow = new Date(Date.UTC(this.year, this.month - 1, 1)).getUTCDay();
    var html = "";
    for (var i = 0; i < firstDow; i++) html += '<span class="bk-day-pad"></span>';
    var n = daysIn(this.year, this.month);
    for (var d = 1; d <= n; d++) {
      var key = ymd(this.year, this.month, d);
      var open = !!(slots[key] && slots[key].length);
      var sel = key === this.selectedDate;
      html += '<button type="button" class="bk-day' + (open ? " is-open" : "") + (sel ? " is-selected" : "") + '" data-date="' + key + '"' +
        (open ? "" : " disabled") + (sel ? ' aria-pressed="true"' : "") +
        ' aria-label="' + esc(fmtDay(key)) + (open ? ", " + slots[key].length + " times open" : ", no times") + '">' + d + "</button>";
    }
    daysEl.innerHTML = html;

    if (!this.selectedDate || !slots[this.selectedDate]) {
      var any = Object.keys(slots).length;
      timesEl.innerHTML = '<div class="bk-times-empty">' + ICON_CAL + "<p>" +
        (any ? "Pick a day to see open times." : "No open times this month." + (this.canGo(1) ? " Try the next month." : "")) + "</p></div>";
      return;
    }
    var list = slots[this.selectedDate].map(function (iso) {
      return '<button type="button" class="bk-time" data-start="' + iso + '">' + esc(fmtTime(iso, s.timezone)) + "</button>";
    }).join("");
    timesEl.innerHTML = '<h4 class="bk-times-day">' + esc(fmtDay(this.selectedDate)) + "</h4>" +
      '<p class="bk-times-note">' + s.durationMinutes / 60 + "-hour inspection · " + esc(s.timezoneLabel) + "</p>" +
      '<div class="bk-time-list">' + list + "</div>";
  };

  Picker.prototype.focusTimes = function () {
    var first = this.root.querySelector(".bk-time");
    if (first && window.matchMedia("(max-width: 760px)").matches) {
      this.root.querySelector(".bk-times").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  /* Cloudflare Turnstile spam check, only when a site key is set in config.js. */
  var turnstileLoading = null;
  function renderTurnstile(el) {
    if (!cfg.turnstileSiteKey || !el) return null;
    if (!turnstileLoading) {
      turnstileLoading = new Promise(function (resolve) {
        window.cpsTurnstileReady = resolve;
        var sc = document.createElement("script");
        sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=cpsTurnstileReady";
        sc.async = true;
        document.head.appendChild(sc);
      });
    }
    var state = { token: "" };
    turnstileLoading.then(function () {
      state.widget = window.turnstile.render(el, {
        sitekey: cfg.turnstileSiteKey,
        callback: function (t) { state.token = t; },
        "expired-callback": function () { state.token = ""; }
      });
    });
    return state;
  }

  /* ---------- Homepage booking flow ---------- */
  function initBooking(app) {
    var fallback = document.getElementById("booking-embed");
    var picker;
    // What the client has typed so far. Kept when they go back to change the time.
    var draft = {};
    var FIELDS = ["type", "name", "email", "company", "phone", "address", "properties", "access"];

    app.innerHTML =
      '<div class="bk-card">' +
        '<div class="bk-steps" aria-hidden="true"><span class="is-active">1. Pick a time</span><span>2. Your details</span><span>3. Confirmed</span></div>' +
        '<div class="bk-stage bk-stage-pick"></div>' +
        '<div class="bk-stage bk-stage-form" hidden></div>' +
        '<div class="bk-stage bk-stage-done" hidden></div>' +
      "</div>";
    var stages = {
      pick: app.querySelector(".bk-stage-pick"),
      form: app.querySelector(".bk-stage-form"),
      done: app.querySelector(".bk-stage-done")
    };
    var steps = app.querySelectorAll(".bk-steps span");

    function show(name) {
      var order = ["pick", "form", "done"];
      order.forEach(function (k, i) {
        stages[k].hidden = k !== name;
        steps[i].className = k === name ? "is-active" : order.indexOf(name) > i ? "is-done" : "";
      });
      var top = app.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.6) app.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // Show a loading state right away; fall back to the call/text card if the calendar can't load.
    stages.pick.innerHTML = '<div class="bk-loading">Loading open times…</div>';
    app.hidden = false;
    if (fallback) fallback.hidden = true;
    picker = new Picker(stages.pick, { onPick: function (iso) { showForm(iso); } });
    picker.start().then(function (j) {
      if (j && j.ok) return;
      app.hidden = true;
      if (fallback) fallback.hidden = false;
      if (window.console) console.warn("Booking calendar unavailable:", j && (j.error || j.httpStatus), "- open /api/status to check the setup.");
    });

    function showForm(iso) {
      var s = picker.settings;
      var types = s.inspectionTypes.map(function (t, i) {
        return '<label class="bk-chip"><input type="radio" name="type" value="' + esc(t) + '" required><span>' + esc(t) + "</span></label>";
      }).join("");
      stages.form.innerHTML =
        '<button type="button" class="bk-back-btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back to times</button>' +
        '<div class="bk-summary">' +
          '<div class="bk-summary-when">' + ICON_CLOCK + "<div><strong>" + esc(fmtWhen(iso, s.timezone)) + "</strong><span>" + s.durationMinutes / 60 + "-hour inspection</span></div></div>" +
          '<button type="button" class="bk-link bk-change">Change time</button>' +
        "</div>" +
        '<form class="bk-form" novalidate>' +
          '<fieldset class="bk-types"><legend>Inspection type</legend><div class="bk-chips">' + types + "</div>" +
            '<p class="bk-hint">First inspection with us? <a href="#free-trial">Request a complimentary inspection</a> instead.</p></fieldset>' +
          '<div class="bk-fields">' +
            '<label>Full name<input type="text" name="name" required autocomplete="name" maxlength="100"></label>' +
            '<label>Email<input type="email" name="email" required autocomplete="email" maxlength="200"></label>' +
            '<label>Company name<input type="text" name="company" required autocomplete="organization" maxlength="150"></label>' +
            '<label>Company phone<input type="tel" name="phone" required autocomplete="tel" maxlength="40"></label>' +
            '<label class="full">Property address<input type="text" name="address" required placeholder="Street, unit, city, ZIP" autocomplete="street-address" maxlength="300"></label>' +
            '<label><span>Number of properties <span class="opt">(optional)</span></span><input type="text" name="properties" placeholder="e.g. 1, or 12 units" maxlength="60"></label>' +
            '<label class="full">Key pickup / lockbox details<textarea name="access" rows="3" required maxlength="1000" placeholder="Where we pick up keys, or the lockbox location and code"></textarea></label>' +
          "</div>" +
          '<input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
          '<div class="bk-turnstile"></div>' +
          '<button type="submit" class="btn btn-accent btn-block">Confirm booking</button>' +
          '<p class="form-status is-error bk-error" role="alert" hidden></p>' +
          '<p class="bk-fine">You\'ll get a confirmation email with a link to reschedule or cancel.</p>' +
        "</form>";
      show("form");

      var form = stages.form.querySelector("form");
      var err = stages.form.querySelector(".bk-error");
      var ts = renderTurnstile(stages.form.querySelector(".bk-turnstile"));
      // Fill in anything typed before going back, and remember new typing.
      FIELDS.forEach(function (k) {
        if (!draft[k]) return;
        var el = form.elements[k];
        if (k === "type") {
          var r = form.querySelector('input[name="type"][value="' + draft.type.replace(/"/g, '\\"') + '"]');
          if (r) r.checked = true;
        } else if (el) el.value = draft[k];
      });
      function save() { FIELDS.forEach(function (k) { if (form.elements[k]) draft[k] = form.elements[k].value; }); }
      form.addEventListener("input", save);
      form.addEventListener("change", save);
      function back() { save(); show("pick"); }
      stages.form.querySelector(".bk-change").addEventListener("click", back);
      stages.form.querySelector(".bk-back-btn").addEventListener("click", back);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        err.hidden = true;
        if (!form.type.value) { err.textContent = "Please choose an inspection type."; err.hidden = false; return; }
        if (!form.reportValidity()) return;
        if (cfg.turnstileSiteKey && !(ts && ts.token)) { err.textContent = "Please complete the spam check."; err.hidden = false; return; }
        var btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = "Booking…";
        var body = { start: iso, turnstileToken: ts && ts.token };
        ["type", "name", "email", "company", "phone", "address", "properties", "access", "website"].forEach(function (k) {
          body[k] = form.elements[k].value;
        });
        api("/book", body).then(function (j) {
          if (j.ok) { showDone(j, body); return; }
          err.textContent = j.message || "Sorry, that didn't go through. Please try again, or call " + (cfg.phoneDisplay || "us") + ".";
          err.hidden = false;
          btn.disabled = false;
          btn.textContent = "Confirm booking";
          if (ts && ts.widget != null && window.turnstile) { window.turnstile.reset(ts.widget); ts.token = ""; }
          if (j.error === "slot_taken") {
            picker.cache = {};
            picker.selectedDate = null;
            picker.render(true);
            err.innerHTML = esc(j.message) + ' <button type="button" class="bk-link bk-repick">Pick another time</button>';
            err.querySelector(".bk-repick").addEventListener("click", back);
          }
        });
      });
    }

    function showDone(j, body) {
      draft = {};
      var s = picker.settings;
      stages.done.innerHTML =
        '<div class="bk-done">' + ICON_CHECK +
          "<h3>You're booked</h3>" +
          '<p class="bk-done-when">' + esc(fmtWhen(j.start, s.timezone)) + "</p>" +
          '<ul class="bk-done-list">' +
            "<li>" + ICON_CLOCK + "<span>" + esc(body.type + " Inspection") + ", about " + s.durationMinutes / 60 + " hour</span></li>" +
            "<li>" + ICON_PIN + "<span>" + esc(body.address) + "</span></li>" +
          "</ul>" +
          "<p>We've emailed a confirmation and calendar invite to <strong>" + esc(j.email) + "</strong>, and we'll send a reminder the day before.</p>" +
          '<div class="bk-done-actions"><a class="btn btn-outline" href="' + esc(j.manageUrl) + '" target="_blank" rel="noopener">Reschedule or cancel (opens in a new tab)</a></div>' +
        "</div>";
      show("done");
      picker.cache = {};
    }
  }

  /* ---------- booking.html: manage an existing booking ---------- */
  function initManage(app) {
    var params = new URLSearchParams(location.search);
    var id = params.get("id"), t = params.get("t");
    var tz = "America/Los_Angeles";

    function card(inner) { app.innerHTML = '<div class="bk-card bk-manage">' + inner + "</div>"; }
    function message(title, text) {
      card('<div class="bk-done">' + ICON_CAL + "<h3>" + esc(title) + "</h3><p>" + text + '</p><div class="bk-done-actions"><a class="btn btn-accent" href="/#schedule">Book an inspection</a></div></div>');
    }

    if (!id || !t) { message("Booking link incomplete", "Please open the full link from your confirmation email, or call " + esc(cfg.phoneDisplay || "") + "."); return; }

    card('<div class="bk-loading">Loading your booking…</div>');
    api("/booking?id=" + encodeURIComponent(id) + "&t=" + encodeURIComponent(t)).then(function (j) {
      if (!j.ok) { message("We couldn't find that booking", esc(j.message || "Please try again later.")); return; }
      var b = j.booking;
      if (b.status === "cancelled") { message("This booking is cancelled", "This inspection has been cancelled. You're welcome to book a new time."); return; }
      if (b.status === "past") { message("This inspection has passed", "Thanks for booking with us. Need another inspection?"); return; }
      showDetails(b);
    });

    function details(b) {
      return '<h2 class="bk-manage-title">Your inspection</h2>' +
        '<ul class="bk-done-list bk-manage-list">' +
          "<li>" + ICON_CAL + "<span><strong>" + esc(b.when) + "</strong></span></li>" +
          "<li>" + ICON_CLOCK + "<span>" + esc(b.type) + "</span></li>" +
          "<li>" + ICON_PIN + "<span>" + esc(b.address) + "</span></li>" +
        "</ul>";
    }

    function showDetails(b, note) {
      card((note ? '<p class="form-status is-ok">' + esc(note) + "</p>" : "") + details(b) +
        '<div class="bk-done-actions bk-manage-actions">' +
          '<button type="button" class="btn btn-accent bk-resched">Reschedule</button>' +
          '<button type="button" class="btn btn-outline bk-cancel">Cancel booking</button>' +
        "</div>");
      app.querySelector(".bk-resched").addEventListener("click", function () { showReschedule(b); });
      app.querySelector(".bk-cancel").addEventListener("click", function () { showCancel(b); });
    }

    function showReschedule(b) {
      card('<div class="bk-summary"><div class="bk-summary-when">' + ICON_CAL + "<div><span>Currently</span><strong>" + esc(b.when) + "</strong></div></div>" +
        '<button type="button" class="bk-link bk-back">Back</button></div>' +
        '<h2 class="bk-manage-title">Pick a new time</h2><div class="bk-stage bk-picker-host"></div>' +
        '<p class="form-status is-error bk-error" role="alert" hidden></p>');
      app.querySelector(".bk-back").addEventListener("click", function () { showDetails(b); });
      var err = app.querySelector(".bk-error");
      var picker = new Picker(app.querySelector(".bk-picker-host"), {
        exclude: { id: id, t: t },
        onPick: function (iso) { confirmReschedule(b, iso, picker.settings.timezone); }
      });
      picker.start().then(function (j) {
        if (!j.ok) { err.textContent = j.message || "Couldn't load open times."; err.hidden = false; }
      });
    }

    function confirmReschedule(b, iso, zone) {
      tz = zone || tz;
      card(details(b) +
        '<div class="bk-move"><span>Move to</span><strong>' + esc(fmtWhen(iso, tz)) + "</strong></div>" +
        '<div class="bk-done-actions bk-manage-actions">' +
          '<button type="button" class="btn btn-accent bk-yes">Confirm new time</button>' +
          '<button type="button" class="btn btn-outline bk-back">Pick a different time</button>' +
        "</div>" + '<p class="form-status is-error bk-error" role="alert" hidden></p>');
      app.querySelector(".bk-back").addEventListener("click", function () { showReschedule(b); });
      app.querySelector(".bk-yes").addEventListener("click", function () {
        var btn = this, err = app.querySelector(".bk-error");
        btn.disabled = true; btn.textContent = "Saving…";
        api("/reschedule", { id: id, t: t, start: iso }).then(function (j) {
          if (j.ok) {
            b.when = j.when; b.start = j.start;
            showDetails(b, "Done. Your inspection has moved, and we've emailed you the new details.");
            return;
          }
          err.textContent = j.message || "That didn't work. Please try again."; err.hidden = false;
          btn.disabled = false; btn.textContent = "Confirm new time";
        });
      });
    }

    function showCancel(b) {
      card(details(b) +
        '<label class="bk-reason">Reason for cancelling <span class="opt">(optional)</span><textarea rows="3" maxlength="500"></textarea></label>' +
        '<div class="bk-done-actions bk-manage-actions">' +
          '<button type="button" class="btn btn-danger bk-yes">Cancel inspection</button>' +
          '<button type="button" class="btn btn-outline bk-back">Keep my booking</button>' +
        "</div>" + '<p class="form-status is-error bk-error" role="alert" hidden></p>');
      app.querySelector(".bk-back").addEventListener("click", function () { showDetails(b); });
      app.querySelector(".bk-yes").addEventListener("click", function () {
        var btn = this, err = app.querySelector(".bk-error");
        btn.disabled = true; btn.textContent = "Cancelling…";
        api("/cancel", { id: id, t: t, reason: app.querySelector("textarea").value }).then(function (j) {
          if (j.ok) { message("Your inspection is cancelled", "We've emailed you a confirmation. You're welcome to book a new time whenever you're ready."); return; }
          err.textContent = j.message || "That didn't work. Please try again."; err.hidden = false;
          btn.disabled = false; btn.textContent = "Cancel inspection";
        });
      });
    }
  }

  var bookingApp = document.getElementById("booking-app");
  if (bookingApp) initBooking(bookingApp);
  var manageApp = document.getElementById("manage-app");
  if (manageApp) initManage(manageApp);
})();
