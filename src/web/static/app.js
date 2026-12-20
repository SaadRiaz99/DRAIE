/* DRAIE interface behaviour: theme, navigation, filters, motion and small UX
   helpers. No build step and no dependencies. Everything is progressive
   enhancement: with JavaScript off every page and form still works, and with
   "reduce motion" on every value is shown in its final state straight away. */
(function () {
  "use strict";

  const root = document.documentElement;
  const body = document.body;
  const motionQuery = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

  function motionOK() {
    return !(motionQuery && motionQuery.matches);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function announce(message) {
    const region = document.querySelector("[data-announcer]");
    if (!region) return;
    region.textContent = "";
    window.setTimeout(function () {
      region.textContent = message;
    }, 30);
  }

  /* ------------------------------------------------------------------ */
  /* Theme: cross-fade colour tokens, morph the sun/moon icon            */
  /* ------------------------------------------------------------------ */
  const themeButtons = Array.from(document.querySelectorAll("[data-theme-toggle]"));
  let themeTimer = null;

  function syncThemeButtons() {
    const isDark = root.dataset.theme === "dark";
    themeButtons.forEach(function (button) {
      button.setAttribute("aria-pressed", String(isDark));
      button.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      const text = button.querySelector("[data-theme-label]");
      if (text) text.textContent = isDark ? "Light mode" : "Dark mode";
    });
  }

  themeButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      if (motionOK()) {
        root.classList.add("theme-transition");
        window.clearTimeout(themeTimer);
        themeTimer = window.setTimeout(function () {
          root.classList.remove("theme-transition");
        }, 420);
      }
      root.dataset.theme = next;
      try {
        window.localStorage.setItem("draie-theme", next);
      } catch (error) {
        /* storage can be blocked; the theme still applies for this page */
      }
      syncThemeButtons();
      const themeMeta = document.querySelector('meta[name="theme-color"][data-dark]');
      if (themeMeta) themeMeta.content = themeMeta.dataset[next] || themeMeta.content;
    });
  });
  syncThemeButtons();

  /* ------------------------------------------------------------------ */
  /* Mobile sidebar drawer                                               */
  /* ------------------------------------------------------------------ */
  const sidebar = document.getElementById("sidebar");
  const menuToggle = document.querySelector("[data-menu-toggle]");

  function setMenu(open) {
    const wasOpen = body.classList.contains("menu-open");
    if (wasOpen === open) return;
    body.classList.toggle("menu-open", open);
    if (menuToggle) menuToggle.setAttribute("aria-expanded", String(open));
    if (open && sidebar) {
      const target = sidebar.querySelector(".nav-item.active") || sidebar.querySelector("a, button, select");
      if (target) window.setTimeout(function () { target.focus(); }, 60);
    } else if (!open && sidebar && sidebar.contains(document.activeElement) && menuToggle) {
      menuToggle.focus();
    }
  }

  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      setMenu(!body.classList.contains("menu-open"));
    });
  }
  document.querySelectorAll("[data-menu-close]").forEach(function (element) {
    element.addEventListener("click", function () { setMenu(false); });
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && body.classList.contains("menu-open")) setMenu(false);
  });

  /* ------------------------------------------------------------------ */
  /* Toasts / flash messages                                             */
  /* ------------------------------------------------------------------ */
  const TOAST_MS = 6000;

  function dismissFlash(element) {
    if (!element || element.classList.contains("is-leaving")) return;
    element.classList.add("is-leaving");
    window.setTimeout(function () {
      const region = element.parentElement;
      element.remove();
      if (region && region.classList.contains("toast-region") && !region.children.length) {
        region.remove();
      }
    }, motionOK() ? 260 : 0);
  }

  document.querySelectorAll("[data-dismiss]").forEach(function (button) {
    button.addEventListener("click", function () {
      dismissFlash(button.closest(".flash"));
    });
  });

  document.querySelectorAll(".flash[data-autohide]").forEach(function (element) {
    let remaining = TOAST_MS;
    let startedAt = Date.now();
    let timer = window.setTimeout(function () { dismissFlash(element); }, remaining);
    element.style.setProperty("--toast-duration", TOAST_MS + "ms");

    function pause() {
      if (!timer) return;
      window.clearTimeout(timer);
      timer = null;
      remaining -= Date.now() - startedAt;
      element.classList.add("is-paused");
    }
    function resume() {
      if (timer || element.contains(document.activeElement)) return;
      startedAt = Date.now();
      timer = window.setTimeout(function () { dismissFlash(element); }, Math.max(800, remaining));
      element.classList.remove("is-paused");
    }
    element.addEventListener("mouseenter", pause);
    element.addEventListener("mouseleave", resume);
    element.addEventListener("focusin", pause);
    element.addEventListener("focusout", function () { window.setTimeout(resume, 0); });
  });

  /* ------------------------------------------------------------------ */
  /* Password visibility                                                 */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll("[data-toggle-password]").forEach(function (button) {
    button.addEventListener("click", function () {
      const controlled = button.getAttribute("aria-controls");
      const wrap = button.closest(".input-wrap") || button.parentElement;
      const input = (controlled && document.getElementById(controlled)) ||
        (wrap ? wrap.querySelector("input") : null);
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", String(show));
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
      if (!button.querySelector(".eye-swap")) {
        const open = button.querySelector('[data-eye="open"]');
        const closed = button.querySelector('[data-eye="closed"]');
        if (open) open.hidden = show;
        if (closed) closed.hidden = !show;
      }
    });
  });

  /* ------------------------------------------------------------------ */
  /* Caps Lock hint on password fields (a hint only)                     */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll("[data-caps-watch]").forEach(function (input) {
    const field = input.closest(".form-field");
    const hint = field ? field.querySelector("[data-caps-hint]") : null;
    if (!hint) return;
    const check = function (event) {
      if (typeof event.getModifierState !== "function") return;
      const on = event.getModifierState("CapsLock");
      if (hint.hidden === !on) return;
      hint.hidden = !on;
      if (on) announce("Caps Lock is on");
    };
    input.addEventListener("keydown", check);
    input.addEventListener("keyup", check);
    input.addEventListener("blur", function () { hint.hidden = true; });
  });

  /* ------------------------------------------------------------------ */
  /* Table status filter chips                                           */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll("[data-table-filter]").forEach(function (group) {
    const panel = group.closest(".panel");
    const table = panel ? panel.querySelector(".data-table") : null;
    if (!table) return;
    group.setAttribute("role", "group");
    group.querySelectorAll("[data-filter]").forEach(function (chip) {
      chip.setAttribute("aria-pressed", String(chip.classList.contains("is-active")));
    });

    group.addEventListener("click", function (event) {
      const chip = event.target.closest("[data-filter]");
      if (!chip) return;
      group.querySelectorAll("[data-filter]").forEach(function (item) {
        const active = item === chip;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      const value = chip.dataset.filter;
      let shown = 0;
      table.querySelectorAll("tbody tr[data-status]").forEach(function (row) {
        const hide = value !== "all" && row.dataset.status !== value;
        row.hidden = hide;
        row.classList.remove("row-reveal");
        if (!hide && motionOK()) {
          row.style.setProperty("--i", String(Math.min(shown, 10)));
          void row.offsetWidth; /* restart the reveal animation */
          row.classList.add("row-reveal");
        }
        if (!hide) shown += 1;
      });
      announce(shown + (shown === 1 ? " row" : " rows") + " shown");
    });
  });

  /* ------------------------------------------------------------------ */
  /* Demo account quick fill (fills, never submits)                      */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll("[data-fill-user]").forEach(function (button) {
    button.addEventListener("click", function () {
      const form = (button.dataset.fillTarget && document.querySelector(button.dataset.fillTarget)) ||
        button.closest("form") || document.querySelector("form");
      if (!form) return;
      const username = form.querySelector('[name="username"]');
      const password = form.querySelector('[name="password"]');
      [username, password].forEach(function (input) {
        if (!input) return;
        input.value = input === username ? (button.dataset.fillUser || "") : (button.dataset.fillPassword || "");
        input.removeAttribute("aria-invalid");
        input.classList.remove("is-filled");
        void input.offsetWidth;
        input.classList.add("is-filled");
      });
      document.querySelectorAll("[data-fill-user]").forEach(function (chip) {
        chip.classList.toggle("is-selected", chip === button);
      });
      const submit = form.querySelector('[type="submit"]');
      if (submit) submit.focus();
      announce("Filled in the " + (button.dataset.fillUser || "demo") + " account. Press Sign in to continue.");
    });
  });

  /* Confirm-password match hint */
  const confirmInput = document.querySelector("[data-confirm-for]");
  const matchHint = document.querySelector("[data-match-hint]");
  const matchDefault = matchHint ? matchHint.textContent.trim() : "";

  function updateMatch() {
    if (!confirmInput || !matchHint) return;
    const source = document.querySelector(confirmInput.dataset.confirmFor);
    const value = confirmInput.value;
    let state = "";
    let text = matchDefault;
    if (value && source) {
      if (value === source.value) {
        state = "match";
        text = "Passwords match.";
      } else if (source.value.indexOf(value) !== 0 || value.length >= source.value.length) {
        state = "mismatch";
        text = "Passwords don't match yet.";
      }
    }
    matchHint.dataset.state = state;
    if (matchHint.textContent.trim() !== text) matchHint.textContent = text;
  }
  if (confirmInput) confirmInput.addEventListener("input", updateMatch);

  /* ------------------------------------------------------------------ */
  /* Password strength meter (an indicator only — never blocks submit)   */
  /* ------------------------------------------------------------------ */
  const strengthInput = document.querySelector("[data-strength-input]");
  if (strengthInput) {
    const meter = document.querySelector("[data-strength-meter]") || document.querySelector("[data-strength-bar]");
    const label = document.querySelector("[data-strength-label]");
    const words = [
      "Use 8+ characters. Strength is a guide only.",
      "Weak — add length, numbers or symbols.",
      "Fair — a little longer or more varied is better.",
      "Strong password."
    ];

    const update = function () {
      const value = strengthInput.value || "";
      let score = 0;
      if (value.length >= 8) score += 1;
      if (value.length >= 12) score += 1;
      if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
      if (/\d/.test(value)) score += 1;
      if (/[^A-Za-z0-9]/.test(value)) score += 1;
      /* 0 empty · 1 weak · 2 fair · 3 strong */
      let level = 0;
      if (value.length) level = value.length < 8 || score <= 2 ? 1 : (score === 3 ? 2 : 3);
      if (meter) meter.dataset.level = String(level);
      if (label && label.textContent.trim() !== words[level]) label.textContent = words[level];
      updateMatch();
    };

    strengthInput.addEventListener("input", update);
    update();
  }


  /* ------------------------------------------------------------------ */
  /* Two-step registration (progressive: without JS both steps show)     */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll("form[data-steps]").forEach(function (form) {
    const steps = Array.from(form.querySelectorAll("[data-step]"));
    const stepper = document.querySelector("[data-stepper]");
    if (steps.length < 2) return;
    let current = 0;

    form.classList.add("is-stepped");
    form.noValidate = true; /* we run the same native checks per step */
    if (stepper) stepper.hidden = false;
    document.querySelectorAll("[data-step-only]").forEach(function (el) { el.hidden = false; });

    function fieldsOf(step) {
      return Array.from(step.querySelectorAll("input, select, textarea"))
        .filter(function (el) { return el.type !== "hidden" && !el.disabled; });
    }

    function stepIsValid(index) {
      const invalid = fieldsOf(steps[index]).find(function (el) { return !el.checkValidity(); });
      if (!invalid) return true;
      if (index !== current) show(index, false);
      window.setTimeout(function () { invalid.reportValidity(); invalid.focus(); }, 30);
      return false;
    }

    function updateSummary() {
      const target = form.querySelector("[data-step-summary-text]");
      if (!target) return;
      const value = function (name) {
        const el = form.querySelector('[name="' + name + '"]' + (name === "plan" ? ":checked" : ""));
        return el ? el.value.trim() : "";
      };
      const parts = [value("name"), value("code").toUpperCase(), value("plan") && value("plan") + " plan"]
        .filter(Boolean);
      target.textContent = parts.join(" · ");
    }

    function show(index, focus) {
      const forward = index > current;
      steps.forEach(function (step, i) {
        const active = i === index;
        step.hidden = !active;
        step.classList.remove("step-in-forward", "step-in-back");
        if (active && motionOK() && index !== current) {
          void step.offsetWidth;
          step.classList.add(forward ? "step-in-forward" : "step-in-back");
        }
      });
      current = index;
      if (stepper) {
        stepper.dataset.current = String(index + 1);
        stepper.querySelectorAll("[data-step-indicator]").forEach(function (item) {
          const n = Number(item.dataset.stepIndicator) - 1;
          item.classList.toggle("is-current", n === index);
          item.classList.toggle("is-done", n < index);
          if (n === index) item.setAttribute("aria-current", "step");
          else item.removeAttribute("aria-current");
        });
      }
      if (index === 1) updateSummary();
      if (focus) {
        const first = fieldsOf(steps[index]).find(function (el) { return !el.value; }) || fieldsOf(steps[index])[0];
        if (first) window.setTimeout(function () { first.focus(); }, 60);
        const legend = steps[index].querySelector("legend");
        announce("Step " + (index + 1) + " of " + steps.length + (legend ? ": " + legend.textContent.trim() : ""));
      }
    }

    form.querySelectorAll("[data-step-next]").forEach(function (button) {
      button.addEventListener("click", function () {
        if (stepIsValid(current)) show(current + 1, true);
      });
    });
    form.querySelectorAll("[data-step-prev]").forEach(function (button) {
      button.addEventListener("click", function () { show(current - 1, true); });
    });

    /* "Go to field" in the server error opens the right step first. */
    document.querySelectorAll("[data-step-jump]").forEach(function (link) {
      link.addEventListener("click", function (event) {
        const field = document.querySelector(link.getAttribute("href"));
        const step = field ? field.closest("[data-step]") : null;
        if (!step) return;
        event.preventDefault();
        show(steps.indexOf(step), false);
        window.setTimeout(function () { field.focus(); }, 60);
      });
    });

    /* Enter on step 1 moves on instead of submitting; on the last step
       every step is checked before the form is allowed to submit. Runs in
       the capture phase so it can stop the loading-state handler. */
    form.addEventListener("submit", function (event) {
      const last = steps.length - 1;
      if (current < last) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (stepIsValid(current)) show(current + 1, true);
        return;
      }
      for (let i = 0; i <= last; i += 1) {
        if (!stepIsValid(i)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
      }
    }, true);

    const start = Math.min(steps.length, Math.max(1, Number(form.dataset.startStep) || 1)) - 1;
    current = start;
    show(start, false);
  });

  /* ------------------------------------------------------------------ */
  /* Submit loading state                                                */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll("form[data-loading-form]").forEach(function (form) {
    form.addEventListener("submit", function (event) {
      if (form.dataset.submitting === "true") {
        event.preventDefault();
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      if (!button) return;
      form.dataset.submitting = "true";
      button.classList.add("is-loading");
      button.setAttribute("aria-busy", "true");
      if (!button.querySelector(".btn-spinner")) {
        const spinner = document.createElement("span");
        spinner.className = "btn-spinner";
        spinner.setAttribute("aria-hidden", "true");
        button.insertBefore(spinner, button.firstChild);
      }
      const label = button.querySelector(".btn-label");
      if (label && button.dataset.loadingText) {
        label.dataset.original = label.innerHTML;
        label.textContent = button.dataset.loadingText;
      }
    });
  });

  /* Coming back through the browser history must not leave a spinner. */
  window.addEventListener("pageshow", function () {
    document.querySelectorAll("form[data-submitting]").forEach(function (form) {
      delete form.dataset.submitting;
      const button = form.querySelector(".is-loading");
      if (!button) return;
      button.classList.remove("is-loading");
      button.removeAttribute("aria-busy");
      const label = button.querySelector(".btn-label");
      if (label && label.dataset.original) label.innerHTML = label.dataset.original;
    });
  });

  /* ------------------------------------------------------------------ */
  /* Confirm dialog for destructive forms                                */
  /* ------------------------------------------------------------------ */
  let confirmDialog = null;

  function buildDialog() {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog";
    dialog.setAttribute("aria-labelledby", "confirm-title");
    dialog.setAttribute("aria-describedby", "confirm-message");
    dialog.innerHTML =
      '<div class="confirm-body">' +
        '<span class="confirm-icon" aria-hidden="true">' +
          '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>' +
        "</span>" +
        "<div>" +
          '<h2 id="confirm-title"></h2>' +
          '<p id="confirm-message"></p>' +
        "</div>" +
      "</div>" +
      '<div class="confirm-actions">' +
        '<button type="button" class="btn btn-ghost" data-confirm-cancel>Cancel</button>' +
        '<button type="button" class="btn btn-danger-solid" data-confirm-ok>Delete</button>' +
      "</div>";
    body.appendChild(dialog);
    return dialog;
  }

  function closeDialog(dialog) {
    if (!dialog.open || dialog.classList.contains("is-closing")) return;
    if (!motionOK()) {
      dialog.close();
      return;
    }
    dialog.classList.add("is-closing");
    window.setTimeout(function () {
      dialog.classList.remove("is-closing");
      dialog.close();
    }, 180);
  }

  function askToConfirm(form, trigger) {
    if (typeof HTMLDialogElement !== "function") {
      if (window.confirm(form.dataset.confirm)) HTMLFormElement.prototype.submit.call(form);
      return;
    }
    if (!confirmDialog) {
      confirmDialog = buildDialog();
      confirmDialog.addEventListener("cancel", function (event) {
        event.preventDefault();
        closeDialog(confirmDialog);
      });
      confirmDialog.addEventListener("click", function (event) {
        if (event.target === confirmDialog) closeDialog(confirmDialog);
      });
      confirmDialog.querySelector("[data-confirm-cancel]").addEventListener("click", function () {
        closeDialog(confirmDialog);
      });
      confirmDialog.addEventListener("close", function () {
        if (confirmDialog.returnFocus && document.contains(confirmDialog.returnFocus)) {
          confirmDialog.returnFocus.focus();
        }
      });
    }
    confirmDialog.querySelector("#confirm-title").textContent = form.dataset.confirmTitle || "Are you sure?";
    confirmDialog.querySelector("#confirm-message").textContent = form.dataset.confirm;
    const ok = confirmDialog.querySelector("[data-confirm-ok]");
    const fresh = ok.cloneNode(true);
    ok.replaceWith(fresh);
    fresh.addEventListener("click", function () {
      fresh.classList.add("is-loading");
      confirmDialog.returnFocus = null;
      HTMLFormElement.prototype.submit.call(form);
    });
    confirmDialog.returnFocus = trigger;
    confirmDialog.showModal();
    confirmDialog.querySelector("[data-confirm-cancel]").focus();
  }

  document.querySelectorAll("form[data-confirm]").forEach(function (form) {
    form.onsubmit = null; /* replace the native confirm() fallback */
    form.removeAttribute("onsubmit");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      askToConfirm(form, event.submitter || form.querySelector('[type="submit"]'));
    });
  });

  /* ------------------------------------------------------------------ */
  /* Press ripple on buttons                                             */
  /* ------------------------------------------------------------------ */
  document.addEventListener("pointerdown", function (event) {
    if (!motionOK() || event.button !== 0) return;
    const target = event.target.closest(".btn, .demo-card, .chip, .quick-action");
    if (!target || target.disabled) return;
    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2;
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.width = ripple.style.height = size + "px";
    ripple.style.left = event.clientX - rect.left - size / 2 + "px";
    ripple.style.top = event.clientY - rect.top - size / 2 + "px";
    target.appendChild(ripple);
    ripple.addEventListener("animationend", function () { ripple.remove(); });
    window.setTimeout(function () { ripple.remove(); }, 800);
  }, { passive: true });

  /* ------------------------------------------------------------------ */
  /* Counters and number ticks                                           */
  /* ------------------------------------------------------------------ */
  const running = new WeakMap();
  const formatter = new Intl.NumberFormat();

  function parseNumber(text) {
    const value = Number(String(text || "").replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(value) ? value : 0;
  }

  function animateNumber(element, from, to, duration, format, done) {
    const previous = running.get(element);
    if (previous) window.cancelAnimationFrame(previous);
    const start = performance.now();
    const decimals = Math.floor(to) === to ? 0 : 1;
    const frame = function (now) {
      const progress = Math.min(1, (now - start) / duration);
      const current = from + (to - from) * easeOutCubic(progress);
      element.textContent = format(progress < 1 ? Number(current.toFixed(decimals)) : to);
      if (progress < 1) {
        running.set(element, window.requestAnimationFrame(frame));
      } else {
        running.delete(element);
        if (done) done();
      }
    };
    running.set(element, window.requestAnimationFrame(frame));
  }

  function countUp(element) {
    const target = Number(element.dataset.count);
    const suffix = element.dataset.countSuffix || "";
    element.dataset.value = String(target);
    if (!Number.isFinite(target) || target <= 0 || !motionOK()) return;
    animateNumber(element, 0, target, 700, function (value) {
      return formatter.format(value) + suffix;
    });
  }

  const counters = Array.from(document.querySelectorAll("[data-count]"));
  if (counters.length) {
    if ("IntersectionObserver" in window && motionOK()) {
      const counterObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          counterObserver.unobserve(entry.target);
          countUp(entry.target);
        });
      }, { threshold: 0.4 });
      counters.forEach(function (element) { counterObserver.observe(element); });
    } else {
      counters.forEach(countUp);
    }
  }

  /* Gently tick a number to a new value (used by the live network view). */
  function tickNumber(element, value, text) {
    const finalText = text != null ? text : formatter.format(value);
    const from = element.dataset.value != null ? Number(element.dataset.value) : parseNumber(element.textContent);
    element.dataset.value = String(value);
    if (!motionOK() || from === value) {
      const previous = running.get(element);
      if (previous) window.cancelAnimationFrame(previous);
      element.textContent = finalText;
      return;
    }
    element.classList.remove("is-ticking", "is-up", "is-down");
    void element.offsetWidth;
    element.classList.add("is-ticking", value > from ? "is-up" : "is-down");
    animateNumber(element, from, value, 450, function (current) {
      return formatter.format(current);
    }, function () {
      element.textContent = finalText;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Reveal panels as they scroll into view                              */
  /* ------------------------------------------------------------------ */
  if ("IntersectionObserver" in window && motionOK()) {
    const panels = Array.from(document.querySelectorAll(
      ".page-content > .panel, .split-grid > .panel, .dashboard-grid > .panel"
    ));
    const fold = window.innerHeight;
    const revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -6% 0px" });
    panels.forEach(function (panel) {
      if (panel.getBoundingClientRect().top < fold * 0.92) return;
      panel.classList.add("reveal");
      revealObserver.observe(panel);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Network page: manual refresh button                                 */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll("[data-live-refresh]").forEach(function (button) {
    button.addEventListener("click", function () {
      button.classList.remove("is-spinning");
      void button.offsetWidth;
      button.classList.add("is-spinning");
      window.setTimeout(function () { button.classList.remove("is-spinning"); }, 700);
    });
  });

  window.DRAIE = Object.freeze({ tickNumber: tickNumber, motionOK: motionOK });
})();
