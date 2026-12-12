// Interactive map for /map/. Without this script the page is a plain list of places.
// Leaflet (vendored, served from /map/leaflet.js) draws OpenStreetMap standard tiles; points are
// grouped into clusters by a simple pixel grid that is recomputed on zoom (no marker-cluster plugin).
// OSM tile usage policy: https://operations.osmfoundation.org/policies/tiles/
(function () {
  "use strict";
  var box = document.getElementById("map");
  if (!box) return;
  var CELL = 60; // grid cell in pixels for clustering

  function loadCss(href) {
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    document.head.appendChild(l);
  }
  function loadJs(src) {
    return new Promise(function (ok, ng) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = ng;
      document.head.appendChild(s);
    });
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var base = document.documentElement.dataset.base || "";
  var d = box.dataset;
  loadCss(d.leafletCss);
  Promise.all([loadJs(d.leafletJs), fetch(d.points).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })])
    .then(function (res) { init(res[1]); })
    .catch(function () { /* the list below stays usable */ });

  function popup(group) {
    var html = "";
    group.forEach(function (p) {
      html += '<div class="map-pop"><span class="map-pop-name">' + esc(p.name) + "</span> (" + p.n + " " + esc(d.labelRecords) + ")<ul>";
      p.records.forEach(function (r) { html += '<li><a href="' + esc(base + r[1]) + '">' + esc(r[0]) + "</a></li>"; });
      html += "</ul>";
      if (p.n > p.records.length) html += '<a href="' + esc(base + p.list) + '">' + esc(d.labelMore) + "</a>";
      html += "</div>";
    });
    return html;
  }

  function init(points) {
    var L = window.L;
    if (!L || !points.length) return;
    box.hidden = false;
    var map = L.map(box);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    map.fitBounds(L.latLngBounds(points.map(function (p) { return [p.lat, p.lng]; })), { padding: [30, 30], maxZoom: 14 });
    var layer = L.layerGroup().addTo(map);

    function draw() {
      layer.clearLayers();
      var cells = {};
      points.forEach(function (p) {
        var pt = map.project([p.lat, p.lng]);
        var key = Math.floor(pt.x / CELL) + ":" + Math.floor(pt.y / CELL);
        (cells[key] = cells[key] || []).push(p);
      });
      Object.keys(cells).forEach(function (k) {
        var g = cells[k];
        var n = g.reduce(function (a, p) { return a + p.n; }, 0);
        var lat = g.reduce(function (a, p) { return a + p.lat; }, 0) / g.length;
        var lng = g.reduce(function (a, p) { return a + p.lng; }, 0) / g.length;
        var size = g.length > 1 ? 34 : 22;
        var m = L.marker([lat, lng], {
          icon: L.divIcon({ className: "map-dot", html: g.length > 1 ? String(n) : "", iconSize: [size, size] }),
          title: g.length > 1 ? n + " " + d.labelRecords : g[0].name,
          keyboard: true,
        });
        if (g.length > 1 && map.getZoom() < map.getMaxZoom()) {
          // A cluster zooms in on its points; the places stay reachable in the list below.
          m.on("click", function () { map.fitBounds(L.latLngBounds(g.map(function (p) { return [p.lat, p.lng]; })), { padding: [40, 40] }); box.focus({ preventScroll: true }); });
        } else {
          m.bindPopup(popup(g), { maxWidth: 320 });
        }
        m.addTo(layer);
      });
    }
    map.on("zoomend", draw);
    draw();
  }
})();
