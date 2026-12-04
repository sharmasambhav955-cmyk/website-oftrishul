(function () {
  "use strict";

  var C = window.TRISHUL_CONFIG || {};
  var API_BASE = "https://api.counterapi.dev/v2/";
  var workspace = String(C.counterWorkspace || "").trim();

  function fmt(value) {
    var number = Number(value);
    return Number.isFinite(number) ? number.toLocaleString("en-IN") : "0";
  }

  function show(attr, value) {
    document.querySelectorAll("[" + attr + "]").forEach(function (el) {
      el.textContent = value === null ? "Unavailable" : fmt(value);
    });
  }

  function counterUrl(key, action) {
    return API_BASE + encodeURIComponent(workspace) + "/" +
      encodeURIComponent(key) + (action ? "/" + action : "");
  }

  // CounterAPI V2 returns the current count in `value`.
  // Public counters can be accessed without exposing an API key in frontend code.
  function requestCounter(key, action) {
    if (!workspace || workspace === "YOUR_COUNTERAPI_WORKSPACE" || !key) {
      return Promise.resolve(null);
    }

    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timeout = controller ? setTimeout(function () { controller.abort(); }, 7000) : null;

    return fetch(counterUrl(key, action), {
      method: "GET",
      cache: "no-store",
      mode: "cors",
      credentials: "omit",
      signal: controller ? controller.signal : undefined
    })
      .then(function (response) {
        if (!response.ok) throw new Error("CounterAPI request failed: " + response.status);
        return response.json();
      })
      .then(function (data) {
        var value = data && (data.value !== undefined ? data.value :
          (data.data && data.data.value !== undefined ? data.data.value : null));
        return value === null || !Number.isFinite(Number(value)) ? null : Number(value);
      })
      .catch(function (error) {
        console.warn("[Trishul] Counter service unavailable:", error);
        return null;
      })
      .finally(function () {
        if (timeout) clearTimeout(timeout);
      });
  }

  function getCount(key) {
    return requestCounter(key, "");
  }

  function increment(key) {
    return requestCounter(key, "up");
  }

  // Count one website visit per browser session across all pages.
  var viewsPromise;
  try {
    if (!sessionStorage.getItem("trishul_viewed")) {
      viewsPromise = increment(C.viewsKey).then(function (count) {
        if (count !== null) {
          try { sessionStorage.setItem("trishul_viewed", "1"); } catch (_) {}
        }
        return count;
      });
    } else {
      viewsPromise = getCount(C.viewsKey);
    }
  } catch (_) {
    viewsPromise = increment(C.viewsKey);
  }

  if (document.querySelector("[data-views]")) {
    viewsPromise.then(function (count) { show("data-views", count); });
  }

  if (document.querySelector("[data-downloads]")) {
    getCount(C.downloadsKey).then(function (count) {
      show("data-downloads", count);
    });
  }

  // Count a normal download-button activation before navigating away.
  // Modified clicks (new tab/window) are left to the browser.
  document.querySelectorAll("[data-download-windows]").forEach(function (button) {
    if (C.windowsDownloadUrl) button.setAttribute("href", C.windowsDownloadUrl);

    button.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var destination = button.href;
      if (!destination || destination === window.location.href) return;

      event.preventDefault();

      var navigated = false;
      function continueToDownload() {
        if (navigated) return;
        navigated = true;
        window.location.assign(destination);
      }

      // Always continue to the installer, even if the counter service is down.
      var safetyTimer = setTimeout(continueToDownload, 1800);
      increment(C.downloadsKey).then(function (count) {
        clearTimeout(safetyTimer);
        if (count !== null) show("data-downloads", count);
        continueToDownload();
      });
    });
  });

  document.querySelectorAll("[data-version]").forEach(function (el) {
    el.textContent = C.version || "—";
  });

  // Mobile menu
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector(".nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var isOpen = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
  }
})();
