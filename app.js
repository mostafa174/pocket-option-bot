const $ = (id) => document.getElementById(id);

let registration = null;
let pollTimer = null;
let lastSuccessfulFetch = 0;

const API_URL = "https://biquote.io/api/EURUSD";
const POLL_INTERVAL_MS = 5000;
const MAX_ACCEPTABLE_AGE_SECONDS = 120;

function setText(id, value) {
  const node = $(id);
  if (node) node.textContent = value;
}

function formatPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(5) : "—";
}

function formatAge(seconds) {
  const n = Number(seconds);
  return Number.isFinite(n) ? `${Math.max(0, Math.round(n))} ثانیه` : "نامشخص";
}

function formatTimestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "زمان نامعتبر";
  return date.toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "medium" });
}

function setMarketError(message) {
  setText("marketState", `خطا در دریافت قیمت: ${message}`);
}

async function fetchQuote() {
  const refreshButton = $("refresh");
  if (refreshButton) refreshButton.disabled = true;

  try {
    const response = await fetch(API_URL, {
      method: "GET",
      cache: "no-store",
      headers: { "Accept": "application/json" }
    });

    if (!response.ok) {
      throw new Error(`پاسخ سرور ${response.status}`);
    }

    const quote = await response.json();

    if (!quote || quote.symbol !== "EURUSD" ||
        !Number.isFinite(Number(quote.bid)) ||
        !Number.isFinite(Number(quote.ask)) ||
        !Number.isFinite(Number(quote.mid))) {
      throw new Error("ساختار اطلاعات دریافتی معتبر نیست");
    }

    const age = Number(quote.quoteAgeSeconds);
    const stale = quote.stale === true ||
      quote.marketState === "closed" ||
      (Number.isFinite(age) && age > MAX_ACCEPTABLE_AGE_SECONDS);

    setText("symbol", quote.symbol);
    setText("mid", formatPrice(quote.mid));
    setText("bid", formatPrice(quote.bid));
    setText("ask", formatPrice(quote.ask));
    setText("spread", formatPrice(quote.spread));
    setText("source", quote.source || "نامشخص");
    setText("quoteTime", quote.timestamp ? formatTimestamp(quote.timestamp) : "نامشخص");
    setText("quoteAge", formatAge(age));

    if (stale) {
      setText("marketState", "قیمت دریافت شد، اما داده قدیمی یا بازار بسته است؛ برای سیگنال‌گیری مناسب نیست.");
    } else {
      setText("marketState", "اتصال برقرار است؛ آخرین قیمت دریافت شد. این فقط نمایش قیمت است.");
    }

    lastSuccessfulFetch = Date.now();
  } catch (error) {
    setMarketError(error && error.message ? error.message : "خطای ناشناخته");
    if (lastSuccessfulFetch && Date.now() - lastSuccessfulFetch > 30000) {
      setText("quoteAge", "بیش از ۳۰ ثانیه از آخرین دریافت موفق گذشته است");
    }
  } finally {
    if (refreshButton) refreshButton.disabled = false;
  }
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  fetchQuote();
  pollTimer = setInterval(fetchQuote, POLL_INTERVAL_MS);
}

async function init() {
  if ("serviceWorker" in navigator) {
    try {
      registration = await navigator.serviceWorker.register("./sw.js");
      setText("notifState", `Service Worker ثبت شد. مجوز اعلان: ${Notification.permission}`);
    } catch (error) {
      setText("notifState", `ثبت Service Worker ناموفق: ${error.message}`);
    }
  } else {
    setText("notifState", "این مرورگر از Service Worker پشتیبانی نمی‌کند.");
  }
  startPolling();
}

$("refresh").addEventListener("click", fetchQuote);

$("enable").addEventListener("click", async () => {
  if (!("Notification" in window)) {
    alert("اعلان در این مرورگر پشتیبانی نمی‌شود");
    return;
  }
  const permission = await Notification.requestPermission();
  setText("notifState", `وضعیت مجوز اعلان: ${permission}`);
  if (permission === "granted" && registration) {
    await registration.showNotification("اعلان فعال شد", {
      body: "اعلان آزمایشی ربات آماده است."
    });
  }
});

async function localNotice(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    alert("ابتدا مجوز اعلان را فعال کنید.");
    return;
  }
  if (!registration) registration = await navigator.serviceWorker.ready;
  await registration.showNotification(title, { body, tag: "local-test" });
}

$("test").addEventListener("click", () =>
  localNotice("آزمایش ربات", "اعلان آزمایشی اندروید درخواست شد.")
);
$("call").addEventListener("click", () =>
  localNotice("سیگنال آزمایشی CALL", "این فقط اعلان آزمایشی است؛ سیگنال بازار نیست.")
);
$("put").addEventListener("click", () =>
  localNotice("سیگنال آزمایشی PUT", "این فقط اعلان آزمایشی است؛ سیگنال بازار نیست.")
);

function b64ToBytes(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

$("subscribe").addEventListener("click", async () => {
  const server = $("server").value.trim().replace(/\/$/, "");
  const vapidKey = $("vapid").value.trim();

  if (!server.startsWith("https://") || !vapidKey) {
    setText("subState", "آدرس HTTPS و کلید عمومی VAPID سرور را وارد کنید.");
    return;
  }
  if (!("PushManager" in window)) {
    setText("subState", "Push API در این مرورگر پشتیبانی نمی‌شود.");
    return;
  }

  try {
    if (!registration) registration = await navigator.serviceWorker.ready;
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    if (permission !== "granted") throw new Error("مجوز اعلان داده نشد");

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64ToBytes(vapidKey)
    });

    const response = await fetch(`${server}/api/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription)
    });
    if (!response.ok) throw new Error(`پاسخ سرور ${response.status}`);
    setText("subState", "این گوشی برای دریافت Push ثبت شد.");
  } catch (error) {
    setText("subState", `ثبت ناموفق: ${error.message}`);
  }
});

init();
