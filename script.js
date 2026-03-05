// ============================================
//   TICKET ZONE — Main Shop Logic
//   Requires: firebase-config.js loaded first
// ============================================

let allEvents      = {};
let selectedEventId = null;
let activeFilter   = "All";

// ============================================
//   LOAD EVENTS (live listener)
// ============================================
function loadEvents() {
  const grid = document.getElementById("events-grid");
  grid.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading events…</p></div>';

  db.ref("events").on("value", snap => {
    const data = snap.val();
    if (!data) {
      grid.innerHTML = `
        <div class="empty-state">
          <p style="font-size:2rem">🎫</p>
          <p>No events yet. Ask an admin to add some via the
            <a href="admin.html" style="color:var(--accent)">Admin Panel</a>!
          </p>
        </div>`;
      allEvents = {};
      return;
    }
    allEvents = data;
    applyFilters();
  }, err => {
    grid.innerHTML = `
      <div class="empty-state">
        <p style="font-size:2rem">⚠️</p>
        <p><strong>Firebase error:</strong> ${err.message}</p>
        <p style="font-size:0.8rem;margin-top:0.5rem;color:#555">
          → Go to Firebase Console → Realtime Database → Rules<br>
          → Set both "read" and "write" to <code style="color:var(--accent)">true</code> and Publish
        </p>
      </div>`;
  });
}

// ============================================
//   RENDER EVENTS
// ============================================
function renderEvents(evs) {
  const grid    = document.getElementById("events-grid");
  const entries = Object.entries(evs);

  if (!entries.length) {
    grid.innerHTML = '<div class="empty-state"><p style="font-size:2rem">🔍</p><p>No events match your search.</p></div>';
    return;
  }

  grid.innerHTML = entries.map(([id, ev], i) => {
    const avail    = (ev.totalSeats || 0) - (ev.soldSeats || 0);
    const lowStock = avail > 0 && avail <= 10;
    const soldOut  = avail <= 0;

    return `
      <div class="event-card" onclick="openBuyModal('${id}')" style="animation-delay:${i * 0.05}s">
        <div class="card-emoji-banner">
          <span>${ev.emoji || "🎫"}</span>
          <span class="category-tag">${ev.category || ""}</span>
        </div>
        <div class="card-body">
          <h3 class="card-title">${ev.title}</h3>
          <div class="card-meta">
            <span>📅 ${formatDate(ev.date)}${ev.time ? " · " + ev.time : ""}</span>
            <span>📍 ${ev.venue}</span>
          </div>
          <p style="font-size:0.82rem;color:var(--muted);line-height:1.4">${ev.description || ""}</p>
        </div>
        <div class="card-footer">
          <div class="price-tag">
            $${parseFloat(ev.price).toFixed(2)}
            <small>per ticket</small>
          </div>
          <div class="seats-info ${lowStock ? "low" : ""}">
            ${soldOut
              ? '<span style="color:var(--accent2);font-weight:600">SOLD OUT</span>'
              : lowStock
                ? `⚡ Only ${avail} left!`
                : `${avail} seats left`}
          </div>
        </div>
      </div>`;
  }).join("");
}

// ============================================
//   FILTER & SEARCH
// ============================================
function applyFilters() {
  const q        = document.getElementById("search-input").value.toLowerCase().trim();
  const filtered = {};

  for (const [id, ev] of Object.entries(allEvents)) {
    const matchCat   = activeFilter === "All" || ev.category === activeFilter;
    const matchQuery = !q || [ev.title, ev.venue, ev.category, ev.description]
      .some(s => s?.toLowerCase().includes(q));
    if (matchCat && matchQuery) filtered[id] = ev;
  }
  renderEvents(filtered);
}

document.getElementById("search-input").addEventListener("input", applyFilters);

document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    applyFilters();
  });
});

// ============================================
//   BUY MODAL
// ============================================
function openBuyModal(id) {
  const ev = allEvents[id];
  if (!ev) return;

  const avail = (ev.totalSeats || 0) - (ev.soldSeats || 0);
  if (avail <= 0) { showToast("❌ This event is sold out!", "error"); return; }

  selectedEventId = id;

  document.getElementById("ticket-form").reset();
  document.getElementById("ticket-qty").max   = Math.min(10, avail);
  document.getElementById("ticket-qty").value = 1;
  document.getElementById("modal-event-emoji").textContent = ev.emoji || "🎫";
  document.getElementById("modal-event-name").textContent  = ev.title;
  document.getElementById("modal-event-meta").textContent  =
    `${formatDate(ev.date)}${ev.time ? " · " + ev.time : ""} · ${ev.venue}`;
  updateTotal();

  document.getElementById("modal-overlay").classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeModal() {
  document.getElementById("modal-overlay").classList.remove("open");
  document.body.style.overflow = "";
  selectedEventId = null;
}

document.getElementById("modal-overlay").addEventListener("click", e => {
  if (e.target === document.getElementById("modal-overlay")) closeModal();
});

document.getElementById("ticket-qty").addEventListener("input", updateTotal);

function updateTotal() {
  if (!selectedEventId) return;
  const qty   = parseInt(document.getElementById("ticket-qty").value) || 1;
  const price = allEvents[selectedEventId]?.price || 0;
  const el    = document.getElementById("order-total-price");
  if (el) el.textContent = `$${(price * qty).toFixed(2)}`;
}

// ============================================
//   SUBMIT ORDER
// ============================================
document.getElementById("ticket-form").addEventListener("submit", async e => {
  e.preventDefault();

  const name  = document.getElementById("buyer-name").value.trim();
  const email = document.getElementById("buyer-email").value.trim();
  const qty   = parseInt(document.getElementById("ticket-qty").value);
  const btn   = document.getElementById("submit-btn");
  if (!selectedEventId || !name || !email || !qty) return;

  btn.disabled = true;
  btn.innerHTML = '<div style="width:18px;height:18px;border:2px solid #0004;border-top-color:#000;border-radius:50%;animation:spin 0.8s linear infinite;display:inline-block"></div> Processing…';

  try {
    const ev    = allEvents[selectedEventId];
    const avail = (ev.totalSeats || 0) - (ev.soldSeats || 0);

    if (qty > avail) {
      showToast("⚠️ Not enough seats available!", "error");
      btn.disabled = false;
      btn.innerHTML = "✅ Confirm Purchase";
      return;
    }

    const bookingRef = Math.random().toString(36).substr(2, 8).toUpperCase();

    await db.ref("orders").push({
      eventId:    selectedEventId,
      eventTitle: ev.title,
      eventDate:  ev.date,
      eventVenue: ev.venue,
      buyerName:  name,
      buyerEmail: email,
      quantity:   qty,
      priceEach:  ev.price,
      totalPrice: (ev.price * qty).toFixed(2),
      bookingRef: bookingRef,
      purchasedAt: Date.now(),
      status: "confirmed"
    });

    await db.ref(`events/${selectedEventId}/soldSeats`).set((ev.soldSeats || 0) + qty);

    // Show success screen
    document.getElementById("modal-body").innerHTML = `
      <div class="success-box">
        <div class="success-icon">🎉</div>
        <h3>BOOKING CONFIRMED!</h3>
        <p>Thanks, ${name}! Your tickets are booked.</p>
        <p>Confirmation sent to <strong>${email}</strong></p>
        <div class="booking-ref">
          Booking Reference<br>
          <strong>${bookingRef}</strong>
        </div>
        <p style="font-size:0.8rem;color:var(--muted);margin-bottom:1.2rem">
          📍 ${ev.venue} · ${formatDate(ev.date)}<br>
          🎟️ ${qty} ticket${qty > 1 ? "s" : ""} ·
          <span style="color:var(--accent)">Total: $${(ev.price * qty).toFixed(2)}</span>
        </p>
        <button class="btn btn-primary" onclick="closeModal()">Close</button>
      </div>`;

  } catch (err) {
    console.error(err);
    showToast("❌ Error: " + err.message, "error");
    btn.disabled = false;
    btn.innerHTML = "✅ Confirm Purchase";
  }
});

// ============================================
//   HELPERS
// ============================================
function formatDate(d) {
  if (!d) return "TBA";
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric"
  });
}

function showToast(msg, type = "success") {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div");
  t.className   = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => {
    t.style.opacity    = "0";
    t.style.transition = "opacity 0.3s";
    setTimeout(() => t.remove(), 300);
  }, 3500);
}

// ============================================
//   INIT
// ============================================
document.addEventListener("DOMContentLoaded", loadEvents);
