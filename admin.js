// ============================================
//   TICKET ZONE — Admin Panel Logic
//   Requires: firebase-config.js loaded first
// ============================================

const ADMIN_USER = "admin";
const ADMIN_PASS = "admin";

// ============================================
//   LOGIN / LOGOUT
// ============================================
document.getElementById("login-form").addEventListener("submit", e => {
  e.preventDefault();
  const u = document.getElementById("admin-username").value.trim();
  const p = document.getElementById("admin-password").value;

  if (u === ADMIN_USER && p === ADMIN_PASS) {
    document.getElementById("login-screen").style.display = "none";
    document.getElementById("admin-panel").style.display  = "block";
    switchTab("dashboard");
  } else {
    const err = document.getElementById("login-error");
    err.textContent = "❌ Wrong username or password!";
    err.classList.add("show");
    document.getElementById("admin-password").value = "";
  }
});

function logout() {
  document.getElementById("login-screen").style.display = "flex";
  document.getElementById("admin-panel").style.display  = "none";
  document.getElementById("admin-username").value = "";
  document.getElementById("admin-password").value = "";
  document.getElementById("login-error").classList.remove("show");
}

// ============================================
//   TABS
// ============================================
function switchTab(name) {
  document.querySelectorAll(".tab-btn").forEach(b =>
    b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".tab-panel").forEach(p =>
    p.classList.toggle("active", p.id === "tab-" + name));

  if (name === "dashboard") loadDashboard();
  if (name === "orders")    loadOrders();
  if (name === "events")    loadEventsAdmin();
}

// ============================================
//   DASHBOARD
// ============================================
function loadDashboard() {
  ["stat-events","stat-orders","stat-tickets","stat-revenue"]
    .forEach(id => document.getElementById(id).textContent = "…");

  const tbody = document.getElementById("recent-orders-body");
  tbody.innerHTML = '<tr class="empty-row"><td colspan="6"><div class="spinner"></div></td></tr>';

  db.ref("events").once("value", snap => {
    document.getElementById("stat-events").textContent = snap.numChildren();
  });

  db.ref("orders").once("value", snap => {
    let orderCount = 0, ticketCount = 0, revenue = 0;
    const orders = [];

    snap.forEach(child => {
      const d = child.val();
      orders.push(d);
      if (d.status === "confirmed") {
        orderCount++;
        ticketCount += parseInt(d.quantity) || 0;
        revenue     += parseFloat(d.totalPrice) || 0;
      }
    });

    document.getElementById("stat-orders").textContent  = orderCount;
    document.getElementById("stat-tickets").textContent = ticketCount;
    document.getElementById("stat-revenue").textContent = `$${revenue.toFixed(2)}`;

    const recent = orders
      .sort((a, b) => (b.purchasedAt || 0) - (a.purchasedAt || 0))
      .slice(0, 8);

    if (!recent.length) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="6">No orders yet.</td></tr>';
      return;
    }

    tbody.innerHTML = recent.map(o => `
      <tr>
        <td><strong style="font-size:0.78rem;letter-spacing:1px;color:var(--accent)">${o.bookingRef || "—"}</strong></td>
        <td>${o.buyerName}</td>
        <td>${o.eventTitle}</td>
        <td>${o.quantity}</td>
        <td style="color:var(--accent)">$${parseFloat(o.totalPrice).toFixed(2)}</td>
        <td><span class="status-badge ${o.status}">${o.status}</span></td>
      </tr>`).join("");
  });
}

// ============================================
//   ORDERS
// ============================================
function loadOrders() {
  const tbody = document.getElementById("orders-body");
  tbody.innerHTML = '<tr class="empty-row"><td colspan="7"><div class="spinner"></div></td></tr>';

  db.ref("orders").orderByChild("purchasedAt").once("value", snap => {
    if (!snap.exists()) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="7">No orders yet. 🎟️</td></tr>';
      return;
    }

    const rows = [];
    snap.forEach(child => rows.unshift({ id: child.key, ...child.val() }));

    tbody.innerHTML = rows.map(o => `
      <tr>
        <td><strong style="font-size:0.78rem;letter-spacing:1px;color:var(--accent)">${o.bookingRef || "—"}</strong></td>
        <td>${o.buyerName}<br><small style="color:var(--muted)">${o.buyerEmail}</small></td>
        <td>${o.eventTitle}</td>
        <td>${formatDate(o.eventDate)}</td>
        <td>${o.quantity}</td>
        <td style="color:var(--accent)">$${parseFloat(o.totalPrice).toFixed(2)}</td>
        <td>
          <span class="status-badge ${o.status}">${o.status}</span>
          ${o.status === "confirmed"
            ? `<button class="btn-icon btn-sm"
                style="margin-left:0.4rem;color:var(--accent2);border-color:rgba(255,94,87,.3)"
                onclick="cancelOrder('${o.id}','${o.eventId}',${o.quantity},this)">
                Cancel
               </button>`
            : ""}
        </td>
      </tr>`).join("");

  }, err => {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="7">❌ ${err.message}</td></tr>`;
  });
}

async function cancelOrder(orderId, eventId, qty, btn) {
  if (!confirm("Cancel this order? The seats will be returned.")) return;
  btn.disabled    = true;
  btn.textContent = "…";

  try {
    await db.ref(`orders/${orderId}/status`).set("cancelled");
    const snap = await db.ref(`events/${eventId}/soldSeats`).once("value");
    const cur  = snap.val() || 0;
    await db.ref(`events/${eventId}/soldSeats`).set(Math.max(0, cur - qty));
    showToast("✅ Order cancelled, seats restored.");
    loadOrders();
  } catch (err) {
    showToast("❌ " + err.message, "error");
    btn.disabled    = false;
    btn.textContent = "Cancel";
  }
}

// ============================================
//   EVENTS ADMIN
// ============================================
function loadEventsAdmin() {
  const tbody = document.getElementById("events-admin-body");
  tbody.innerHTML = '<tr class="empty-row"><td colspan="7"><div class="spinner"></div></td></tr>';

  db.ref("events").once("value", snap => {
    if (!snap.exists()) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="7">No events. Add one below!</td></tr>';
      return;
    }

    const rows = [];
    snap.forEach(child => rows.push({ id: child.key, ...child.val() }));

    tbody.innerHTML = rows.map(ev => {
      const sold = ev.soldSeats || 0;
      const pct  = Math.round((sold / ev.totalSeats) * 100);
      return `
        <tr>
          <td>${ev.emoji || "🎫"} ${ev.title}</td>
          <td><span style="font-size:0.75rem;padding:0.2rem 0.5rem;background:var(--surface);border-radius:99px;border:1px solid var(--border)">${ev.category}</span></td>
          <td>${formatDate(ev.date)}</td>
          <td style="color:var(--accent)">$${parseFloat(ev.price).toFixed(2)}</td>
          <td>${ev.totalSeats}</td>
          <td>
            ${sold} / ${ev.totalSeats}
            <div style="margin-top:3px;height:4px;background:var(--border);border-radius:99px;overflow:hidden;width:80px">
              <div style="height:100%;width:${pct}%;background:var(--accent);border-radius:99px"></div>
            </div>
          </td>
          <td>
            <button class="btn-icon btn-sm"
              style="color:var(--accent2);border-color:rgba(255,94,87,.3)"
              onclick="deleteEvent('${ev.id}', this)">
              Delete
            </button>
          </td>
        </tr>`;
    }).join("");

  }, err => {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="7">❌ ${err.message}</td></tr>`;
  });
}

// ============================================
//   ADD EVENT
// ============================================
document.getElementById("add-event-form").addEventListener("submit", async e => {
  e.preventDefault();
  const btn = document.getElementById("add-event-btn");
  btn.disabled    = true;
  btn.textContent = "Adding…";

  try {
    await db.ref("events").push({
      title:       document.getElementById("ev-title").value.trim(),
      category:    document.getElementById("ev-category").value,
      emoji:       document.getElementById("ev-emoji").value.trim() || "🎫",
      date:        document.getElementById("ev-date").value,
      time:        document.getElementById("ev-time").value,
      venue:       document.getElementById("ev-venue").value.trim(),
      price:       parseFloat(document.getElementById("ev-price").value),
      totalSeats:  parseInt(document.getElementById("ev-seats").value),
      soldSeats:   0,
      description: document.getElementById("ev-desc").value.trim()
    });
    showToast("✅ Event added successfully!");
    document.getElementById("add-event-form").reset();
    loadEventsAdmin();
    loadDashboard();
  } catch (err) {
    showToast("❌ " + err.message, "error");
  }

  btn.disabled    = false;
  btn.textContent = "➕ Add Event";
});

// ============================================
//   DELETE EVENT
// ============================================
async function deleteEvent(id, btn) {
  if (!confirm("Delete this event? This cannot be undone.")) return;
  btn.disabled = true;

  try {
    await db.ref(`events/${id}`).remove();
    showToast("🗑️ Event deleted.");
    loadEventsAdmin();
    loadDashboard();
  } catch (err) {
    showToast("❌ " + err.message, "error");
    btn.disabled = false;
  }
}

// ============================================
//   SEED SAMPLE EVENTS
// ============================================
async function seedSampleEvents() {
  if (!confirm("Add 6 sample events to your database?")) return;

  const events = [
    { title:"Neon Nights Music Festival", date:"2026-04-15", time:"20:00", venue:"Central Park Arena",    price:49.99, category:"Music",      emoji:"🎵", totalSeats:200, soldSeats:0, description:"An epic night of live music with top DJs and bands from around the world." },
    { title:"Tech Summit 2026",           date:"2026-04-22", time:"09:00", venue:"Innovation Center",     price:79.99, category:"Conference", emoji:"💻", totalSeats:150, soldSeats:0, description:"Join the brightest minds in technology for talks, workshops and networking." },
    { title:"Stand-Up Comedy Night",      date:"2026-05-03", time:"19:30", venue:"The Laugh Factory",     price:24.99, category:"Comedy",     emoji:"😂", totalSeats:100, soldSeats:0, description:"A hilarious evening with award-winning comedians. Bring your friends!" },
    { title:"Modern Art Exhibition",      date:"2026-05-10", time:"10:00", venue:"City Art Gallery",      price:14.99, category:"Art",        emoji:"🎨", totalSeats:300, soldSeats:0, description:"Explore stunning contemporary artworks from emerging and established artists." },
    { title:"Football Championship Final",date:"2026-05-20", time:"18:00", venue:"National Stadium",      price:59.99, category:"Sports",     emoji:"⚽", totalSeats:500, soldSeats:0, description:"Don't miss the most anticipated match of the season. Cheer your team to glory!" },
    { title:"Classic Cinema Evening",     date:"2026-06-01", time:"21:00", venue:"Rooftop Cinema Club",   price:19.99, category:"Film",       emoji:"🎬", totalSeats:80,  soldSeats:0, description:"Watch timeless films under the stars with wine and popcorn." }
  ];

  try {
    for (const ev of events) await db.ref("events").push(ev);
    showToast("✅ 6 sample events added!");
    loadEventsAdmin();
    loadDashboard();
  } catch (err) {
    showToast("❌ " + err.message, "error");
  }
}

// ============================================
//   HELPERS
// ============================================
function formatDate(d) {
  if (!d) return "TBA";
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric"
  });
}

function showToast(msg, type = "success") {
  document.querySelector(".toast")?.remove();
  const t       = document.createElement("div");
  t.className   = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => {
    t.style.opacity    = "0";
    t.style.transition = "opacity 0.3s";
    setTimeout(() => t.remove(), 300);
  }, 3500);
}
