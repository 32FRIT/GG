/* GG push · بيتحمّل جوه sw.js بـ importScripts. بيعرض الإشعار ويفتح اللعبة لما تدوس عليه. */
self.addEventListener("push", function (event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (e) { try { d = { body: event.data.text() }; } catch (_) { d = {}; } }
  var opts = {
    body: d.body || "",
    icon: "./assets/icons/icon-192.png",
    badge: "./assets/icons/icon-192.png",
    lang: "ar",
    dir: "rtl",
    data: { url: d.url || "./" }
  };
  if (d.tag) { opts.tag = d.tag; opts.renotify = true; }
  event.waitUntil(self.registration.showNotification(d.title || "GG", opts));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var scope = self.registration.scope;
  var target = new URL((event.notification.data && event.notification.data.url) || "./", scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(scope) === 0 && "focus" in list[i]) return list[i].focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
